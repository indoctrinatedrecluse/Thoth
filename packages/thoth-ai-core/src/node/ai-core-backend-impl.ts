import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { injectable } from '@theia/core/shared/inversify';
import {
    AiProviderId,
    ChatSessionRecord,
    ChatSessionSummary,
    ConnectionTestResult,
    DEFAULT_AI_PROVIDERS,
    StoredProviderSecret,
    ThothAiCoreBackendService,
    WorkspaceFileEntry
} from '../common/ai-types';
import { enforceChatLengthLimits } from '../common/chat-history-limits';
import { RegistrySecretStore } from './registry-secret-store';

const IGNORED_DIRS = new Set(['node_modules', '.git', 'target', 'build', 'out', 'lib', '.gradle', 'dist']);

@injectable()
export class ThothAiCoreBackendServiceImpl implements ThothAiCoreBackendService {
    private readonly secretStore = new RegistrySecretStore();

    async getProviderSecrets(): Promise<StoredProviderSecret[]> {
        const results: StoredProviderSecret[] = [];
        for (const provider of DEFAULT_AI_PROVIDERS) {
            const raw = await this.secretStore.getSecret(`provider_${provider.id}`);
            if (!raw) {
                continue;
            }
            try {
                const parsed = JSON.parse(raw) as Partial<StoredProviderSecret>;
                results.push({
                    providerId: provider.id,
                    apiKey: parsed.apiKey ?? '',
                    customEndpoint: parsed.customEndpoint ?? provider.defaultEndpoint,
                    queriedModels: Array.isArray(parsed.queriedModels) ? parsed.queriedModels : []
                });
            } catch {
                // Skip corrupted entry
            }
        }
        return results;
    }

    async saveProviderSecret(
        providerId: AiProviderId,
        apiKey: string,
        customEndpoint: string,
        queriedModels?: string[]
    ): Promise<void> {
        const existing = (await this.getProviderSecrets()).find(s => s.providerId === providerId);
        const provider = DEFAULT_AI_PROVIDERS.find(p => p.id === providerId);
        const payload: StoredProviderSecret = {
            providerId,
            apiKey,
            customEndpoint: customEndpoint.trim() || provider?.defaultEndpoint || '',
            queriedModels: queriedModels ?? existing?.queriedModels ?? []
        };
        await this.secretStore.setSecret(`provider_${providerId}`, JSON.stringify(payload));
    }

    async deleteProviderSecret(providerId: AiProviderId): Promise<void> {
        await this.secretStore.deleteSecret(`provider_${providerId}`);
    }

    async testProviderConnection(
        providerId: AiProviderId,
        apiKey: string,
        customEndpoint: string
    ): Promise<ConnectionTestResult> {
        const provider = DEFAULT_AI_PROVIDERS.find(p => p.id === providerId);
        const base = (customEndpoint.trim() || provider?.defaultEndpoint || '').replace(/\/+$/, '');
        if (!base) {
            return { ok: false, message: 'Endpoint URL is required.', latencyMs: 0, models: [] };
        }
        if (provider?.requiresKey && !apiKey.trim()) {
            return { ok: false, message: 'API Key is required for this provider.', latencyMs: 0, models: [] };
        }

        const start = Date.now();
        try {
            let models: string[] = [];

            if (providerId === 'gemini') {
                const url = `${base}/models?key=${encodeURIComponent(apiKey.trim())}`;
                const resp = await fetch(url);
                if (!resp.ok) {
                    const txt = await resp.text();
                    return { ok: false, message: `HTTP ${resp.status}: ${txt.slice(0, 200)}`, latencyMs: Date.now() - start, models: [] };
                }
                const data = (await resp.json()) as { models?: Array<{ name: string }> };
                models = (data.models ?? [])
                    .map(m => m.name.replace(/^models\//, ''))
                    .filter(Boolean);
            } else if (providerId === 'anthropic') {
                const resp = await fetch(`${base}/models`, {
                    headers: {
                        'x-api-key': apiKey.trim(),
                        'anthropic-version': '2023-06-01'
                    }
                });
                if (!resp.ok) {
                    const txt = await resp.text();
                    return { ok: false, message: `HTTP ${resp.status}: ${txt.slice(0, 200)}`, latencyMs: Date.now() - start, models: [] };
                }
                const data = (await resp.json()) as { data?: Array<{ id: string }> };
                models = (data.data ?? []).map(m => m.id).filter(Boolean);
            } else {
                const headers: Record<string, string> = {};
                if (apiKey.trim()) {
                    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
                }
                const resp = await fetch(`${base}/models`, { headers });
                if (!resp.ok) {
                    const txt = await resp.text();
                    return { ok: false, message: `HTTP ${resp.status}: ${txt.slice(0, 200)}`, latencyMs: Date.now() - start, models: [] };
                }
                const data = (await resp.json()) as { data?: Array<{ id: string }>; models?: Array<{ name: string }> };
                models = (data.data ?? []).map(m => m.id).filter(Boolean);
                if (models.length === 0 && data.models) {
                    models = data.models.map(m => m.name).filter(Boolean);
                }
            }

            if (models.length > 0) {
                await this.saveProviderSecret(providerId, apiKey, base, models.slice(0, 60));
            }

            return {
                ok: true,
                message: `Connected (${models.length} models queried).`,
                latencyMs: Date.now() - start,
                models: models.slice(0, 60)
            };
        } catch (err) {
            return {
                ok: false,
                message: err instanceof Error ? err.message : String(err),
                latencyMs: Date.now() - start,
                models: []
            };
        }
    }

    async listChats(namespace: 'aichat' | 'antigravity', workspacePath: string): Promise<ChatSessionSummary[]> {
        const dir = this.getWorkspaceChatDir(namespace, workspacePath);
        if (!fs.existsSync(dir)) {
            return [];
        }
        const summaries: ChatSessionSummary[] = [];
        for (const file of fs.readdirSync(dir)) {
            if (!file.endsWith('.json')) {
                continue;
            }
            try {
                const parsed = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8')) as ChatSessionRecord;
                summaries.push({
                    id: parsed.id,
                    title: parsed.title,
                    updatedAt: parsed.updatedAt,
                    messageCount: parsed.messages.length,
                    archived: parsed.archived
                });
            } catch {
                // Skip invalid file
            }
        }
        return summaries.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    }

    async loadChat(
        namespace: 'aichat' | 'antigravity',
        workspacePath: string,
        chatId: string
    ): Promise<ChatSessionRecord | undefined> {
        const file = path.join(this.getWorkspaceChatDir(namespace, workspacePath), `${chatId}.json`);
        if (!fs.existsSync(file)) {
            return undefined;
        }
        try {
            return JSON.parse(fs.readFileSync(file, 'utf8')) as ChatSessionRecord;
        } catch {
            return undefined;
        }
    }

    async saveChat(session: ChatSessionRecord, workspacePath: string): Promise<ChatSessionRecord> {
        const bounded = enforceChatLengthLimits(session);
        const dir = this.getWorkspaceChatDir(bounded.namespace, workspacePath);
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(
            path.join(dir, `${bounded.id}.json`),
            JSON.stringify(bounded, null, 2),
            'utf8'
        );
        return bounded;
    }

    async archiveChat(
        namespace: 'aichat' | 'antigravity',
        workspacePath: string,
        chatId: string
    ): Promise<void> {
        const existing = await this.loadChat(namespace, workspacePath, chatId);
        if (!existing) {
            return;
        }
        await this.saveChat({ ...existing, archived: true }, workspacePath);
    }

    async deleteChat(
        namespace: 'aichat' | 'antigravity',
        workspacePath: string,
        chatId: string
    ): Promise<void> {
        const file = path.join(this.getWorkspaceChatDir(namespace, workspacePath), `${chatId}.json`);
        if (fs.existsSync(file)) {
            fs.unlinkSync(file);
        }
    }

    async listWorkspaceFiles(workspacePath: string, query = ''): Promise<WorkspaceFileEntry[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const results: WorkspaceFileEntry[] = [];
        const q = query.trim().toLowerCase();
        this.walkFiles(workspacePath, workspacePath, q, results, 60);
        return results;
    }

    async readWorkspaceFile(filePath: string): Promise<string> {
        if (!filePath || !fs.existsSync(filePath)) {
            return '';
        }
        const content = fs.readFileSync(filePath, 'utf8');
        return content.slice(0, 16_000);
    }

    private getWorkspaceChatDir(namespace: 'aichat' | 'antigravity', workspacePath: string): string {
        const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), '.local', 'share');
        const folderName = namespace === 'aichat' ? '.AIChat' : '.Antigravity';
        const safeName = (path.basename(workspacePath || 'global') || 'global').replace(/[^a-zA-Z0-9_-]/g, '_');
        const hash = crypto.createHash('sha1').update(workspacePath || 'global').digest('hex').slice(0, 8);
        return path.join(localAppData, 'Thoth', folderName, `${safeName}-${hash}`);
    }

    private walkFiles(
        root: string,
        dir: string,
        query: string,
        acc: WorkspaceFileEntry[],
        limit: number
    ): void {
        if (acc.length >= limit) {
            return;
        }
        let entries: fs.Dirent[] = [];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return;
        }
        for (const entry of entries) {
            if (acc.length >= limit) {
                break;
            }
            if (IGNORED_DIRS.has(entry.name)) {
                continue;
            }
            const fullPath = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                this.walkFiles(root, fullPath, query, acc, limit);
            } else if (entry.isFile()) {
                const relativePath = path.relative(root, fullPath).replace(/\\/g, '/');
                if (!query || relativePath.toLowerCase().includes(query)) {
                    acc.push({ relativePath, fullPath });
                }
            }
        }
    }
}
