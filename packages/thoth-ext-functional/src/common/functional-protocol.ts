export const FUNCTIONAL_SERVICE_PATH = '/services/thoth-functional';
export const ThothFunctionalBackendService = Symbol('ThothFunctionalBackendService');

export interface TaskItem {
    readonly id: string;
    readonly label: string;
    readonly source: 'npm' | 'maven' | 'gradle' | 'make';
    readonly command: string;
    readonly args: string[];
}

export interface TaskRunResult {
    readonly success: boolean;
    readonly exitCode: number;
    readonly output: string;
    readonly durationMs: number;
}

export interface TodoItem {
    readonly filePath: string;
    readonly relativePath: string;
    readonly line: number;
    readonly tag: 'TODO' | 'FIXME' | 'HACK' | 'NOTE';
    readonly text: string;
}

export interface HttpRequestPayload {
    readonly method: string;
    readonly url: string;
    readonly headersJson: string;
    readonly body: string;
}

export interface HttpResponsePayload {
    readonly ok: boolean;
    readonly status: number;
    readonly statusText: string;
    readonly durationMs: number;
    readonly headers: Record<string, string>;
    readonly body: string;
    readonly error?: string;
}

export interface EnvEntry {
    readonly file: string;
    readonly key: string;
    readonly value: string;
    readonly missingFromEnv?: boolean;
}

export interface FileHashInfo {
    readonly filePath: string;
    readonly sizeBytes: number;
    readonly md5: string;
    readonly sha1: string;
    readonly sha256: string;
    readonly hexPreview: string;
    readonly error?: string;
}

export interface TestSuiteItem {
    readonly filePath: string;
    readonly relativePath: string;
    readonly runner: 'maven' | 'gradle' | 'npm' | 'python';
}

export interface ThothFunctionalBackendService {
    discoverTasks(workspacePath: string): Promise<TaskItem[]>;
    runTask(workspacePath: string, command: string, args: string[]): Promise<TaskRunResult>;
    scanTodos(workspacePath: string): Promise<TodoItem[]>;
    sendHttpRequest(req: HttpRequestPayload): Promise<HttpResponsePayload>;
    inspectEnv(workspacePath: string): Promise<EnvEntry[]>;
    inspectFileHashes(filePath: string): Promise<FileHashInfo>;
    discoverTests(workspacePath: string): Promise<TestSuiteItem[]>;
}
