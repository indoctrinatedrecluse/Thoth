import { AiProviderId, ChatToolEvent } from '@thoth/ai-core/lib/common/ai-types';

export const AI_CHAT_SERVICE_PATH = '/services/thoth-ai-chat';
export const AiChatBackendService = Symbol('AiChatBackendService');

export interface AiChatRunRequest {
    readonly runId: string;
    readonly providerId: AiProviderId;
    readonly model: string;
    readonly mode: 'default' | 'auto';
    readonly workspacePath: string;
    readonly history: Array<{ role: 'user' | 'assistant'; content: string }>;
    readonly prompt: string;
    readonly mentionedFiles: Array<{ relativePath: string; content: string }>;
}

export interface AiChatRunResult {
    readonly content: string;
    readonly reasoning: string;
    readonly toolEvents: ChatToolEvent[];
    readonly error?: string;
}

export interface AiChatFrontendClient {
    onStreamDelta(runId: string, textDelta: string): void;
    onReasoningDelta(runId: string, reasoningDelta: string): void;
    onToolEvent(runId: string, event: ChatToolEvent): void;
    onCommandApprovalRequest(runId: string, approvalId: string, command: string): void;
}

export interface AiChatBackendService {
    setClient(client: AiChatFrontendClient): void;
    runChat(req: AiChatRunRequest): Promise<AiChatRunResult>;
    resolveCommandApproval(approvalId: string, approved: boolean): Promise<void>;
    abortRun(runId: string): Promise<void>;
}
