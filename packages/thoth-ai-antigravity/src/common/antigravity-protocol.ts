import { ChatToolEvent } from '@thoth/ai-core/lib/common/ai-types';

export const ANTIGRAVITY_SERVICE_PATH = '/services/thoth-ai-antigravity';
export const AntigravityBackendService = Symbol('AntigravityBackendService');

export type AgySetupState = 'not-installed' | 'not-logged-in' | 'ready';

export interface AgyStatusResult {
    readonly state: AgySetupState;
    readonly executablePath?: string;
    readonly version?: string;
    readonly authInfo?: string;
    readonly message: string;
    readonly rememberedPathMissing?: boolean;
    readonly missingRememberedPath?: string;
}

export interface AgyInstallResult {
    readonly success: boolean;
    readonly message: string;
    readonly executablePath?: string;
}

export interface AgyRunRequest {
    readonly runId: string;
    readonly mode: 'default' | 'auto';
    readonly workspacePath: string;
    readonly prompt: string;
    readonly history: Array<{ role: 'user' | 'assistant'; content: string }>;
    readonly mentionedFiles: Array<{ relativePath: string; content: string }>;
}

export interface AgyRunResult {
    readonly content: string;
    readonly reasoning: string;
    readonly toolEvents: ChatToolEvent[];
    readonly error?: string;
}

export interface AntigravityFrontendClient {
    onStreamDelta(runId: string, delta: string): void;
    onReasoningDelta(runId: string, delta: string): void;
    onToolEvent(runId: string, event: ChatToolEvent): void;
    onCommandApprovalRequest(runId: string, approvalId: string, command: string): void;
}

export interface AntigravityBackendService {
    setClient(client: AntigravityFrontendClient): void;
    checkStatus(): Promise<AgyStatusResult>;
    validateAndSetExecutable(exePath: string): Promise<AgyStatusResult>;
    autoInstallAndAddToPath(): Promise<AgyInstallResult>;
    runAcpPrompt(req: AgyRunRequest): Promise<AgyRunResult>;
    resolvePermission(approvalId: string, approved: boolean): Promise<void>;
    abortRun(runId: string): Promise<void>;
}
