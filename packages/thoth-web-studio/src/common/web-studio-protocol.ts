export const WEB_STUDIO_SERVICE_PATH = '/services/thoth-web-studio';
export const ThothWebStudioBackendService = Symbol('ThothWebStudioBackendService');

export type WebProjectKind = 'spring-boot' | 'quarkus' | 'maven-java' | 'gradle-java' | 'vite' | 'nextjs' | 'node-express' | 'static-web';

export interface LiveReloadStatus {
    readonly running: boolean;
    readonly port: number;
    readonly wsUrl: string;
    readonly snippetScriptUrl: string;
    readonly projectKind: WebProjectKind;
    readonly lastEvent?: string;
    readonly lastChangedFile?: string;
    readonly lastRebuildSuccess?: boolean;
    readonly lastRebuildOutput?: string;
    readonly reloadCount: number;
}

export interface JsTsDiagnostic {
    readonly filePath: string;
    readonly line: number;
    readonly column: number;
    readonly message: string;
    readonly severity: 'error' | 'warning';
    readonly code: number;
}

export interface FormatResult {
    readonly formatted: string;
    readonly changed: boolean;
    readonly parser: string;
    readonly error?: string;
}

export interface DiscoveredEndpoint {
    readonly method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'ALL';
    readonly path: string;
    readonly sourceFile: string;
    readonly line: number;
    readonly framework: 'spring' | 'express' | 'nextjs';
    readonly handlerName: string;
}

export interface RestRequestPayload {
    readonly method: string;
    readonly url: string;
    readonly headers: Record<string, string>;
    readonly body?: string;
}

export interface RestResponsePayload {
    readonly status: number;
    readonly statusText: string;
    readonly durationMs: number;
    readonly headers: Record<string, string>;
    readonly body: string;
    readonly error?: string;
}

export interface TestCaseResult {
    readonly name: string;
    readonly suite: string;
    readonly status: 'passed' | 'failed' | 'skipped';
    readonly durationMs: number;
    readonly filePath?: string;
    readonly line?: number;
    readonly errorMessage?: string;
}

export interface TestRunSummary {
    readonly runner: 'maven' | 'gradle' | 'vitest' | 'jest' | 'node-test' | 'none';
    readonly total: number;
    readonly passed: number;
    readonly failed: number;
    readonly skipped: number;
    readonly durationMs: number;
    readonly cases: TestCaseResult[];
    readonly rawOutput: string;
}

export interface ThothWebStudioBackendService {
    startLiveReload(workspacePath: string): Promise<LiveReloadStatus>;
    stopLiveReload(): Promise<LiveReloadStatus>;
    getLiveReloadStatus(): Promise<LiveReloadStatus>;
    triggerManualReload(reason?: string): Promise<LiveReloadStatus>;

    formatWithPrettier(filePath: string, content: string): Promise<FormatResult>;
    checkTypeScriptDiagnostics(filePath: string, content: string): Promise<JsTsDiagnostic[]>;

    scanEndpoints(workspacePath: string): Promise<DiscoveredEndpoint[]>;
    executeRestRequest(req: RestRequestPayload): Promise<RestResponsePayload>;
    generateTsClientFromJavaDto(javaSource: string, baseUrl?: string): Promise<string>;

    runWorkspaceTests(workspacePath: string): Promise<TestRunSummary>;
}
