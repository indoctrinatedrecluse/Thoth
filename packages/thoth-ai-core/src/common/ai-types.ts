export const AI_CORE_SERVICE_PATH = '/services/thoth-ai-core';
export const ThothAiCoreBackendService = Symbol('ThothAiCoreBackendService');

export type AiProviderId =
    | 'gemini'
    | 'openai'
    | 'anthropic'
    | 'deepseek'
    | 'openrouter'
    | 'ollama';

export interface AiProviderConfig {
    readonly id: AiProviderId;
    readonly name: string;
    readonly defaultEndpoint: string;
    readonly requiresKey: boolean;
    readonly defaultModels: string[];
}

export const DEFAULT_AI_PROVIDERS: AiProviderConfig[] = [
    {
        id: 'gemini',
        name: 'Google AI Studio (Gemini)',
        defaultEndpoint: 'https://generativelanguage.googleapis.com/v1beta',
        requiresKey: true,
        defaultModels: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash']
    },
    {
        id: 'openai',
        name: 'OpenAI & Compatible',
        defaultEndpoint: 'https://api.openai.com/v1',
        requiresKey: true,
        defaultModels: ['gpt-4.1', 'gpt-4o', 'o4-mini']
    },
    {
        id: 'anthropic',
        name: 'Anthropic (Claude)',
        defaultEndpoint: 'https://api.anthropic.com/v1',
        requiresKey: true,
        defaultModels: ['claude-sonnet-4-20250514', 'claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest']
    },
    {
        id: 'deepseek',
        name: 'DeepSeek',
        defaultEndpoint: 'https://api.deepseek.com/v1',
        requiresKey: true,
        defaultModels: ['deepseek-chat', 'deepseek-reasoner']
    },
    {
        id: 'openrouter',
        name: 'OpenRouter & Compatible',
        defaultEndpoint: 'https://openrouter.ai/api/v1',
        requiresKey: true,
        defaultModels: ['anthropic/claude-sonnet-4', 'google/gemini-2.5-flash', 'deepseek/deepseek-r1']
    },
    {
        id: 'ollama',
        name: 'Ollama (Local)',
        defaultEndpoint: 'http://localhost:11434/v1',
        requiresKey: false,
        defaultModels: ['llama3.2', 'qwen2.5-coder:7b', 'deepseek-r1:8b']
    }
];

export interface StoredProviderSecret {
    readonly providerId: AiProviderId;
    readonly apiKey: string;
    readonly customEndpoint: string;
    readonly queriedModels: string[];
}

export interface ConnectionTestResult {
    readonly ok: boolean;
    readonly message: string;
    readonly latencyMs: number;
    readonly models: string[];
}

export type ChatToolEventKind = 'command' | 'write' | 'read' | 'search' | 'tool';

export interface ChatToolEvent {
    readonly id: string;
    readonly kind: ChatToolEventKind;
    readonly title: string;
    readonly detail: string;
    readonly filePath?: string;
    readonly beforeContent?: string;
    readonly afterContent?: string;
    readonly status: 'running' | 'success' | 'error' | 'denied';
}

export interface ChatMessage {
    readonly id: string;
    readonly role: 'user' | 'assistant';
    readonly content: string;
    readonly reasoning?: string;
    readonly toolEvents?: ChatToolEvent[];
    readonly timestamp: string;
}

export interface ChatSessionRecord {
    readonly id: string;
    readonly namespace: 'aichat' | 'antigravity';
    readonly workspaceKey: string;
    readonly title: string;
    readonly createdAt: string;
    readonly updatedAt: string;
    readonly archived: boolean;
    readonly truncatedCount: number;
    readonly messages: ChatMessage[];
}

export interface ChatSessionSummary {
    readonly id: string;
    readonly title: string;
    readonly updatedAt: string;
    readonly messageCount: number;
    readonly archived: boolean;
}

export interface WorkspaceFileEntry {
    readonly relativePath: string;
    readonly fullPath: string;
}

export interface ThothAiCoreBackendService {
    getProviderSecrets(): Promise<StoredProviderSecret[]>;
    saveProviderSecret(providerId: AiProviderId, apiKey: string, customEndpoint: string, queriedModels?: string[]): Promise<void>;
    deleteProviderSecret(providerId: AiProviderId): Promise<void>;
    testProviderConnection(providerId: AiProviderId, apiKey: string, customEndpoint: string): Promise<ConnectionTestResult>;

    listChats(namespace: 'aichat' | 'antigravity', workspacePath: string): Promise<ChatSessionSummary[]>;
    loadChat(namespace: 'aichat' | 'antigravity', workspacePath: string, chatId: string): Promise<ChatSessionRecord | undefined>;
    saveChat(session: ChatSessionRecord, workspacePath: string): Promise<ChatSessionRecord>;
    archiveChat(namespace: 'aichat' | 'antigravity', workspacePath: string, chatId: string): Promise<void>;
    deleteChat(namespace: 'aichat' | 'antigravity', workspacePath: string, chatId: string): Promise<void>;

    listWorkspaceFiles(workspacePath: string, query?: string): Promise<WorkspaceFileEntry[]>;
    readWorkspaceFile(filePath: string): Promise<string>;
}
