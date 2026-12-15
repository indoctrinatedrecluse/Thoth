import * as fs from 'fs';
import * as path from 'path';
import { ChildProcess, execFile, spawn } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import { ChatToolEvent } from '@thoth/ai-core/lib/common/ai-types';
import { RegistrySecretStore } from '@thoth/ai-core/lib/node/registry-secret-store';
import {
    AgyInstallResult,
    AgyRunRequest,
    AgyRunResult,
    AgyStatusResult,
    AntigravityBackendService,
    AntigravityFrontendClient
} from '../common/antigravity-protocol';

const execFileAsync = promisify(execFile);
const AGY_EXE_KEY = 'antigravity_agy_exe_path';

@injectable()
export class AntigravityBackendServiceImpl implements AntigravityBackendService {
    private readonly secretStore = new RegistrySecretStore();
    private client: AntigravityFrontendClient | undefined;
    private readonly activeProcs = new Map<string, ChildProcess>();
    private readonly pendingApprovals = new Map<string, (approved: boolean) => void>();

    setClient(client: AntigravityFrontendClient): void {
        this.client = client;
    }

    async resolvePermission(approvalId: string, approved: boolean): Promise<void> {
        const resolver = this.pendingApprovals.get(approvalId);
        if (resolver) {
            this.pendingApprovals.delete(approvalId);
            resolver(approved);
        }
    }

    async abortRun(runId: string): Promise<void> {
        const proc = this.activeProcs.get(runId);
        if (proc) {
            proc.kill();
            this.activeProcs.delete(runId);
        }
    }

    async checkStatus(): Promise<AgyStatusResult> {
        const savedPath = await this.secretStore.getSecret(AGY_EXE_KEY);
        let rememberedPathMissing = false;
        let missingRememberedPath: string | undefined;

        if (savedPath) {
            if (fs.existsSync(savedPath)) {
                const savedCheck = await this.probeAgyExecutable(savedPath);
                if (savedCheck.valid) {
                    return {
                        state: savedCheck.loggedIn ? 'ready' : 'not-logged-in',
                        executablePath: savedPath,
                        version: savedCheck.version,
                        authInfo: savedCheck.authInfo,
                        message: savedCheck.loggedIn
                            ? 'Antigravity ACP is ready.'
                            : 'agy is installed, but Google account authentication is required.'
                    };
                }
            }
            // Remembered path no longer exists or is invalid: clear it and revert to auto-check
            rememberedPathMissing = true;
            missingRememberedPath = savedPath;
            await this.secretStore.setSecret(AGY_EXE_KEY, '');
        }

        const pathExe = this.findAgyOnPath();
        if (pathExe) {
            const pathCheck = await this.probeAgyExecutable(pathExe);
            if (pathCheck.valid) {
                // Remember the auto-detected path
                await this.secretStore.setSecret(AGY_EXE_KEY, pathExe);
                return {
                    state: pathCheck.loggedIn ? 'ready' : 'not-logged-in',
                    executablePath: pathExe,
                    version: pathCheck.version,
                    authInfo: pathCheck.authInfo,
                    message: pathCheck.loggedIn
                        ? 'Antigravity ACP is ready.'
                        : 'agy is installed, but Google account authentication is required.',
                    rememberedPathMissing,
                    missingRememberedPath
                };
            }
        }

        return {
            state: 'not-installed',
            message: rememberedPathMissing
                ? `Remembered agy executable was not found at "${missingRememberedPath}". Reverted to auto-checks; agy CLI was not found on PATH.`
                : 'agy CLI was not found on PATH or configured manually.',
            rememberedPathMissing,
            missingRememberedPath
        };
    }

    async validateAndSetExecutable(exePath: string): Promise<AgyStatusResult> {
        if (!exePath || !fs.existsSync(exePath)) {
            return {
                state: 'not-installed',
                message: 'Selected file does not exist.'
            };
        }
        const check = await this.probeAgyExecutable(exePath);
        if (!check.valid) {
            return {
                state: 'not-installed',
                message: `Selected executable is not a valid agy ACP binary (${check.reason ?? 'validation failed'}).`
            };
        }

        await this.secretStore.setSecret(AGY_EXE_KEY, exePath);
        return this.checkStatus();
    }

    async autoInstallAndAddToPath(): Promise<AgyInstallResult> {
        const isWin = process.platform === 'win32';
        try {
            if (isWin) {
                await execFileAsync(
                    'winget',
                    ['install', '--id', 'Google.Antigravity', '--silent', '--accept-package-agreements', '--accept-source-agreements'],
                    { timeout: 120000, windowsHide: true }
                );
            } else {
                await execFileAsync('npm', ['install', '-g', '@google/antigravity'], {
                    timeout: 120000,
                    windowsHide: true
                });
            }

            const detected = this.findAgyOnPath();
            if (detected) {
                await this.secretStore.setSecret(AGY_EXE_KEY, detected);
                await this.ensureDirInUserPath(path.dirname(detected));
                return {
                    success: true,
                    message: `Installed agy at ${detected} and added to PATH.`,
                    executablePath: detected
                };
            }
            return {
                success: false,
                message: 'Installer ran, but agy was not detected on PATH. Please select the executable manually.'
            };
        } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            return {
                success: false,
                message: `Automatic install did not complete (${msg.split('\n')[0]}). You can install Antigravity manually and select agy.exe.`
            };
        }
    }

    async runAcpPrompt(req: AgyRunRequest): Promise<AgyRunResult> {
        const status = await this.checkStatus();
        if (status.state !== 'ready' || !status.executablePath) {
            return {
                content: '',
                reasoning: '',
                toolEvents: [],
                error: status.message
            };
        }

        const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(status.executablePath);
        const proc = spawn(
            isCmd ? 'cmd.exe' : status.executablePath,
            isCmd ? ['/c', status.executablePath, 'acp'] : ['acp'],
            {
                cwd: req.workspacePath || process.cwd(),
                stdio: ['pipe', 'pipe', 'pipe'],
                windowsHide: true
            }
        );

        this.activeProcs.set(req.runId, proc);

        let rpcId = 1;
        let fullContent = '';
        let fullReasoning = '';
        const toolEvents: ChatToolEvent[] = [];
        const writeSnapshots = new Map<string, { filePath?: string; beforeContent?: string }>();
        const pendingRpc = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();

        const sendRpc = (method: string, params: unknown): Promise<unknown> => {
            const id = rpcId++;
            const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
            return new Promise((resolve, reject) => {
                pendingRpc.set(id, { resolve, reject });
                proc.stdin.write(payload);
            });
        };

        const sendResponse = (id: number | string, result: unknown): void => {
            proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
        };

        let stdoutBuf = '';
        proc.stdout.on('data', (chunk: Buffer) => {
            stdoutBuf += chunk.toString('utf8');
            const lines = stdoutBuf.split(/\r?\n/);
            stdoutBuf = lines.pop() ?? '';

            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) {
                    continue;
                }
                try {
                    const msg = JSON.parse(trimmed) as {
                        id?: number;
                        method?: string;
                        result?: unknown;
                        error?: { message?: string };
                        params?: Record<string, unknown>;
                    };

                    if (msg.id !== undefined && !msg.method) {
                        const waiter = pendingRpc.get(msg.id);
                        if (waiter) {
                            pendingRpc.delete(msg.id);
                            if (msg.error) {
                                waiter.reject(new Error(msg.error.message ?? 'ACP RPC error'));
                            } else {
                                waiter.resolve(msg.result);
                            }
                        }
                        continue;
                    }

                    if (msg.method === 'session/update' && msg.params) {
                        const update = (msg.params.update ?? msg.params) as {
                            sessionUpdate?: string;
                            content?: { text?: string };
                            toolCallId?: string;
                            title?: string;
                            kind?: string;
                            status?: string;
                            locations?: Array<{ path?: string }>;
                            rawInput?: Record<string, unknown>;
                        };
                        if (update.sessionUpdate === 'agent_message_chunk' && update.content?.text) {
                            fullContent += update.content.text;
                            this.client?.onStreamDelta(req.runId, update.content.text);
                        } else if (update.sessionUpdate === 'agent_thought_chunk' && update.content?.text) {
                            fullReasoning += update.content.text;
                            this.client?.onReasoningDelta(req.runId, update.content.text);
                        } else if (update.sessionUpdate === 'tool_call' || update.sessionUpdate === 'tool_call_update') {
                            const callId = update.toolCallId ?? `acp-${toolEvents.length}`;
                            const isEdit = update.kind === 'edit';
                            let snap = writeSnapshots.get(callId);
                            const rawPath = update.locations?.[0]?.path
                                ?? (typeof update.rawInput?.path === 'string' ? update.rawInput.path : undefined)
                                ?? (typeof update.rawInput?.file_path === 'string' ? update.rawInput.file_path : undefined)
                                ?? (typeof update.rawInput?.TargetFile === 'string' ? update.rawInput.TargetFile : undefined);
                            const resolvedPath = rawPath
                                ? (path.isAbsolute(rawPath) ? rawPath : (req.workspacePath ? path.join(req.workspacePath, rawPath) : rawPath))
                                : snap?.filePath;

                            if (isEdit && !snap) {
                                let beforeContent: string | undefined;
                                if (resolvedPath && fs.existsSync(resolvedPath)) {
                                    try { beforeContent = fs.readFileSync(resolvedPath, 'utf8'); } catch { /* ignore */ }
                                } else {
                                    beforeContent = '';
                                }
                                snap = { filePath: resolvedPath, beforeContent };
                                writeSnapshots.set(callId, snap);
                            } else if (snap && !snap.filePath && resolvedPath) {
                                snap.filePath = resolvedPath;
                            }

                            let afterContent: string | undefined;
                            if (isEdit && update.status === 'completed' && resolvedPath && fs.existsSync(resolvedPath)) {
                                try { afterContent = fs.readFileSync(resolvedPath, 'utf8'); } catch { /* ignore */ }
                            }

                            const ev: ChatToolEvent = {
                                id: callId,
                                kind: isEdit ? 'write' : update.kind === 'execute' ? 'command' : 'tool',
                                title: update.title ?? 'ACP Tool',
                                detail: JSON.stringify(update, null, 2),
                                filePath: isEdit ? resolvedPath : undefined,
                                beforeContent: snap?.beforeContent,
                                afterContent,
                                status: update.status === 'completed' ? 'success' : update.status === 'failed' ? 'error' : 'running'
                            };
                            const idx = toolEvents.findIndex(t => t.id === ev.id);
                            if (idx >= 0) {
                                toolEvents[idx] = ev;
                            } else {
                                toolEvents.push(ev);
                            }
                            this.client?.onToolEvent(req.runId, ev);
                        }
                    } else if (msg.method === 'session/request_permission' && msg.id !== undefined) {
                        const reqId = msg.id;
                        if (req.mode === 'auto') {
                            sendResponse(reqId, { outcome: { outcome: 'selected', optionId: 'allow_once' } });
                        } else {
                            const approvalId = `acp-apr-${Date.now()}`;
                            const title = String((msg.params?.toolCall as { title?: string } | undefined)?.title ?? 'Execute ACP action');
                            this.pendingApprovals.set(approvalId, approved => {
                                sendResponse(reqId, {
                                    outcome: {
                                        outcome: 'selected',
                                        optionId: approved ? 'allow_once' : 'reject_once'
                                    }
                                });
                            });
                            this.client?.onCommandApprovalRequest(req.runId, approvalId, title);
                        }
                    }
                } catch {
                    // Ignore non-JSON lines
                }
            }
        });

        let stderrText = '';
        proc.stderr.on('data', (chunk: Buffer) => {
            stderrText += chunk.toString('utf8');
        });

        try {
            await sendRpc('initialize', {
                protocolVersion: 1,
                clientCapabilities: { fs: { readTextFile: true, writeTextFile: true } },
                clientInfo: { name: 'Thoth IDE', version: '0.1.0' }
            });

            const sessionRes = (await sendRpc('session/new', {
                cwd: req.workspacePath || process.cwd(),
                mcpServers: []
            })) as { sessionId?: string };

            const contextPrefix = req.mentionedFiles.length > 0
                ? req.mentionedFiles.map(f => `@${f.relativePath}:\n\`\`\`\n${f.content}\n\`\`\``).join('\n\n') + '\n\n'
                : '';

            const historyPrefix = req.history.length > 0
                ? req.history.map(h => `${h.role.toUpperCase()}: ${h.content}`).join('\n') + '\n\n'
                : '';

            await sendRpc('session/prompt', {
                sessionId: sessionRes.sessionId,
                prompt: [{ type: 'text', text: `${historyPrefix}${contextPrefix}${req.prompt}` }]
            });

            return { content: fullContent, reasoning: fullReasoning, toolEvents };
        } catch (err) {
            return {
                content: fullContent,
                reasoning: fullReasoning,
                toolEvents,
                error: err instanceof Error ? err.message : (stderrText || String(err))
            };
        } finally {
            this.activeProcs.delete(req.runId);
            proc.kill();
        }
    }

    private findAgyOnPath(): string | undefined {
        const isWin = process.platform === 'win32';
        const dirs = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
        const names = isWin ? ['agy.exe', 'agy.cmd', 'agy.bat'] : ['agy'];

        for (const dir of dirs) {
            for (const name of names) {
                const full = path.join(dir, name);
                if (fs.existsSync(full) && fs.statSync(full).isFile()) {
                    return full;
                }
            }
        }
        return undefined;
    }

    private async probeAgyExecutable(exePath: string): Promise<{
        valid: boolean;
        loggedIn: boolean;
        version?: string;
        authInfo?: string;
        reason?: string;
    }> {
        const isCmd = process.platform === 'win32' && /\.(cmd|bat)$/i.test(exePath);
        try {
            const { stdout, stderr } = await execFileAsync(
                isCmd ? 'cmd.exe' : exePath,
                isCmd ? ['/c', exePath, 'acp', '--help'] : ['acp', '--help'],
                { timeout: 4000, windowsHide: true }
            );
            const output = `${stdout}\n${stderr}`.trim();
            const looksLikeAgy = /acp|antigravity|agent/i.test(output) || path.basename(exePath).toLowerCase().startsWith('agy');
            if (!looksLikeAgy) {
                return { valid: false, loggedIn: false, reason: 'acp subcommand not recognized' };
            }

            // Check auth status if supported
            let loggedIn = true;
            let authInfo: string | undefined;
            try {
                const authRes = await execFileAsync(
                    isCmd ? 'cmd.exe' : exePath,
                    isCmd ? ['/c', exePath, 'auth', 'status'] : ['auth', 'status'],
                    { timeout: 4000, windowsHide: true }
                );
                const authText = `${authRes.stdout}\n${authRes.stderr}`.trim();
                authInfo = authText;
                if (/not logged in|unauthenticated|login required/i.test(authText)) {
                    loggedIn = false;
                }
            } catch (authErr: unknown) {
                const e = authErr as { stdout?: string; stderr?: string };
                const txt = `${e.stdout ?? ''}\n${e.stderr ?? ''}`;
                if (/not logged in|unauthenticated|login required/i.test(txt)) {
                    loggedIn = false;
                    authInfo = txt.trim();
                }
            }

            return {
                valid: true,
                loggedIn,
                version: output.split(/\r?\n/)[0],
                authInfo
            };
        } catch (err) {
            return {
                valid: false,
                loggedIn: false,
                reason: err instanceof Error ? err.message : String(err)
            };
        }
    }

    private async ensureDirInUserPath(dir: string): Promise<void> {
        if (process.platform !== 'win32') {
            return;
        }
        try {
            const currentPath = process.env.PATH ?? '';
            if (!currentPath.toLowerCase().includes(dir.toLowerCase())) {
                process.env.PATH = `${dir}${path.delimiter}${currentPath}`;
            }
            await execFileAsync(
                'powershell.exe',
                [
                    '-NoProfile',
                    '-Command',
                    `$p = [Environment]::GetEnvironmentVariable('Path', 'User'); if ($p -notlike '*${dir}*') { [Environment]::SetEnvironmentVariable('Path', ($p + ';${dir}').Trim(';'), 'User') }`
                ],
                { windowsHide: true }
            );
        } catch {
            // Non-fatal if registry PATH update fails
        }
    }
}
