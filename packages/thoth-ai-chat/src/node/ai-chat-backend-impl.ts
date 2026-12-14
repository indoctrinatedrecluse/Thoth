import * as fs from 'fs';
import * as path from 'path';
import { exec } from 'child_process';
import { promisify } from 'util';
import { inject, injectable } from '@theia/core/shared/inversify';
import { stepCountIs, streamText, tool } from 'ai';
import { createAnthropic } from '@ai-sdk/anthropic';
import { createDeepSeek } from '@ai-sdk/deepseek';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createOpenAI } from '@ai-sdk/openai';
import { createOpenAICompatible } from '@ai-sdk/openai-compatible';
import { z } from 'zod';
import {
    AiProviderId,
    ChatToolEvent,
    DEFAULT_AI_PROVIDERS,
    ThothAiCoreBackendService
} from '@thoth/ai-core/lib/common/ai-types';
import {
    AiChatBackendService,
    AiChatFrontendClient,
    AiChatRunRequest,
    AiChatRunResult
} from '../common/ai-chat-protocol';

const execAsync = promisify(exec);

@injectable()
export class AiChatBackendServiceImpl implements AiChatBackendService {
    @inject(ThothAiCoreBackendService)
    protected readonly aiCore: ThothAiCoreBackendService;

    private client: AiChatFrontendClient | undefined;
    private readonly pendingApprovals = new Map<string, (approved: boolean) => void>();
    private readonly activeAborts = new Map<string, AbortController>();

    setClient(client: AiChatFrontendClient): void {
        this.client = client;
    }

    async resolveCommandApproval(approvalId: string, approved: boolean): Promise<void> {
        const resolver = this.pendingApprovals.get(approvalId);
        if (resolver) {
            this.pendingApprovals.delete(approvalId);
            resolver(approved);
        }
    }

    async abortRun(runId: string): Promise<void> {
        this.activeAborts.get(runId)?.abort();
    }

    async runChat(req: AiChatRunRequest): Promise<AiChatRunResult> {
        const secrets = await this.aiCore.getProviderSecrets();
        const stored = secrets.find(s => s.providerId === req.providerId);
        const provider = DEFAULT_AI_PROVIDERS.find(p => p.id === req.providerId)!;
        const apiKey = stored?.apiKey?.trim() ?? '';
        const endpoint = (stored?.customEndpoint || provider.defaultEndpoint).replace(/\/+$/, '');

        if (provider.requiresKey && !apiKey) {
            return {
                content: '',
                reasoning: '',
                toolEvents: [],
                error: `No API key configured for ${provider.name}. Open "Thoth AI API Keys..." to add one.`
            };
        }

        const abortController = new AbortController();
        this.activeAborts.set(req.runId, abortController);

        const toolEvents: ChatToolEvent[] = [];
        let fullContent = '';
        let fullReasoning = '';

        const emitTool = (ev: ChatToolEvent) => {
            const idx = toolEvents.findIndex(e => e.id === ev.id);
            if (idx >= 0) {
                toolEvents[idx] = ev;
            } else {
                toolEvents.push(ev);
            }
            this.client?.onToolEvent(req.runId, ev);
        };

        const ws = req.workspacePath;
        const tools = {
            read_file: tool({
                description: 'Read a file inside the current workspace.',
                inputSchema: z.object({
                    path: z.string().describe('Relative path in workspace')
                }),
                execute: async ({ path: rel }) => {
                    const id = `read-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const target = this.resolveWorkspacePath(ws, rel);
                    if (!target || !fs.existsSync(target)) {
                        emitTool({ id, kind: 'read', title: rel, detail: 'File not found', status: 'error' });
                        return `Error: File not found: ${rel}`;
                    }
                    const content = fs.readFileSync(target, 'utf8').slice(0, 16_000);
                    emitTool({ id, kind: 'read', title: rel, detail: `Read ${content.length} chars`, status: 'success' });
                    return content;
                }
            }),
            write_file: tool({
                description: 'Write or overwrite a file inside the current workspace.',
                inputSchema: z.object({
                    path: z.string().describe('Relative path in workspace'),
                    content: z.string().describe('Full file content')
                }),
                execute: async ({ path: rel, content }) => {
                    const id = `write-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const target = this.resolveWorkspacePath(ws, rel);
                    if (!target) {
                        emitTool({ id, kind: 'write', title: rel, detail: 'Invalid workspace path', status: 'error' });
                        return 'Error: Invalid workspace path';
                    }
                    const beforeContent = fs.existsSync(target) ? fs.readFileSync(target, 'utf8') : '';
                    fs.mkdirSync(path.dirname(target), { recursive: true });
                    fs.writeFileSync(target, content, 'utf8');
                    emitTool({
                        id,
                        kind: 'write',
                        title: rel,
                        detail: `Wrote ${content.length} chars to ${rel}`,
                        filePath: target,
                        beforeContent,
                        afterContent: content,
                        status: 'success'
                    });
                    return `Successfully wrote ${rel}`;
                }
            }),
            list_files: tool({
                description: 'List files in a workspace directory.',
                inputSchema: z.object({
                    dir: z.string().optional().describe('Relative directory (default ".")')
                }),
                execute: async ({ dir }) => {
                    const rel = dir ?? '.';
                    const id = `list-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    const target = this.resolveWorkspacePath(ws, rel);
                    if (!target || !fs.existsSync(target)) {
                        emitTool({ id, kind: 'read', title: rel, detail: 'Directory not found', status: 'error' });
                        return `Error: Directory not found: ${rel}`;
                    }
                    const entries = fs.readdirSync(target).slice(0, 100);
                    emitTool({ id, kind: 'read', title: rel, detail: entries.join('\n'), status: 'success' });
                    return entries.join('\n');
                }
            }),
            run_command: tool({
                description: 'Execute a shell command in the workspace root.',
                inputSchema: z.object({
                    command: z.string().describe('Shell command to execute')
                }),
                execute: async ({ command }) => {
                    const id = `cmd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    if (req.mode !== 'auto') {
                        const approvalId = `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                        emitTool({ id, kind: 'command', title: command, detail: 'Awaiting approval...', status: 'running' });
                        const approved = await new Promise<boolean>(resolve => {
                            this.pendingApprovals.set(approvalId, resolve);
                            this.client?.onCommandApprovalRequest(req.runId, approvalId, command);
                        });
                        if (!approved) {
                            emitTool({ id, kind: 'command', title: command, detail: 'Denied by user.', status: 'denied' });
                            return 'Command execution was denied by the user.';
                        }
                    }
                    try {
                        const { stdout, stderr } = await execAsync(command, {
                            cwd: ws || process.cwd(),
                            timeout: 30000,
                            windowsHide: true
                        });
                        const combined = [stdout, stderr].filter(Boolean).join('\n').slice(0, 8000);
                        emitTool({ id, kind: 'command', title: command, detail: combined || '(no output)', status: 'success' });
                        return combined || '(exit 0)';
                    } catch (err: unknown) {
                        const e = err as { stdout?: string; stderr?: string; message?: string };
                        const out = [e.stdout, e.stderr, e.message].filter(Boolean).join('\n').slice(0, 8000);
                        emitTool({ id, kind: 'command', title: command, detail: out, status: 'error' });
                        return `Command failed:\n${out}`;
                    }
                }
            }),
            web_search: tool({
                description: 'Search the web for documentation or facts.',
                inputSchema: z.object({
                    query: z.string().describe('Search query')
                }),
                execute: async ({ query }) => {
                    const id = `web-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                    if (req.mode !== 'auto') {
                        const approvalId = `apr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
                        const approved = await new Promise<boolean>(resolve => {
                            this.pendingApprovals.set(approvalId, resolve);
                            this.client?.onCommandApprovalRequest(req.runId, approvalId, `web_search: ${query}`);
                        });
                        if (!approved) {
                            emitTool({ id, kind: 'search', title: query, detail: 'Denied by user.', status: 'denied' });
                            return 'Web search denied by user.';
                        }
                    }
                    try {
                        const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1`;
                        const r = await fetch(url);
                        const txt = (await r.text()).slice(0, 6000);
                        emitTool({ id, kind: 'search', title: query, detail: txt, status: 'success' });
                        return txt;
                    } catch (err) {
                        const msg = err instanceof Error ? err.message : String(err);
                        emitTool({ id, kind: 'search', title: query, detail: msg, status: 'error' });
                        return `Search error: ${msg}`;
                    }
                }
            })
        };

        const systemPrompt = [
            'You are Thoth AI, an expert software engineering assistant inside Thoth IDE.',
            ws ? `Active workspace: ${ws}` : 'No workspace folder is currently open.',
            'Use tools when inspecting or modifying workspace files. Be concise and accurate.'
        ].join('\n');

        const contextPrefix = req.mentionedFiles.length > 0
            ? req.mentionedFiles.map(f => `[Attached @${f.relativePath}]\n\`\`\`\n${f.content}\n\`\`\``).join('\n\n') + '\n\n'
            : '';

        try {
            const model = this.createLanguageModel(req.providerId, req.model, apiKey, endpoint);
            const result = streamText({
                model,
                system: systemPrompt,
                messages: [
                    ...req.history.map(m => ({ role: m.role, content: m.content })),
                    { role: 'user' as const, content: `${contextPrefix}${req.prompt}` }
                ],
                tools,
                stopWhen: stepCountIs(6),
                abortSignal: abortController.signal
            });

            for await (const part of result.fullStream) {
                if (part.type === 'reasoning-delta') {
                    fullReasoning += part.text;
                    this.client?.onReasoningDelta(req.runId, part.text);
                } else if (part.type === 'text-delta') {
                    fullContent += part.text;
                    this.client?.onStreamDelta(req.runId, part.text);
                }
            }

            return { content: fullContent, reasoning: fullReasoning, toolEvents };
        } catch (err) {
            return {
                content: fullContent,
                reasoning: fullReasoning,
                toolEvents,
                error: err instanceof Error ? err.message : String(err)
            };
        } finally {
            this.activeAborts.delete(req.runId);
        }
    }

    private createLanguageModel(
        providerId: AiProviderId,
        modelId: string,
        apiKey: string,
        endpoint: string
    ) {
        switch (providerId) {
            case 'gemini': {
                const google = createGoogleGenerativeAI({ apiKey, baseURL: endpoint });
                return google(modelId);
            }
            case 'anthropic': {
                const anthropic = createAnthropic({ apiKey, baseURL: endpoint });
                return anthropic(modelId);
            }
            case 'deepseek': {
                const deepseek = createDeepSeek({ apiKey, baseURL: endpoint });
                return deepseek(modelId);
            }
            case 'openai': {
                const openai = createOpenAI({ apiKey, baseURL: endpoint });
                return openai(modelId);
            }
            case 'openrouter':
            case 'ollama':
            default: {
                const compat = createOpenAICompatible({
                    name: providerId,
                    baseURL: endpoint,
                    apiKey: apiKey || 'ollama'
                });
                return compat.chatModel(modelId);
            }
        }
    }

    private resolveWorkspacePath(workspacePath: string, rel: string): string | undefined {
        if (!workspacePath) {
            return undefined;
        }
        const resolved = path.resolve(workspacePath, rel);
        const normRoot = path.resolve(workspacePath);
        if (!resolved.startsWith(normRoot)) {
            return undefined;
        }
        return resolved;
    }
}
