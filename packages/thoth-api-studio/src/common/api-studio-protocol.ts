export const API_STUDIO_SERVICE_PATH = '/services/thoth-api-studio';
export const ThothApiStudioBackendService = Symbol('ThothApiStudioBackendService');

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH' | 'HEAD' | 'OPTIONS';
export type AuthMode = 'none' | 'bearer' | 'basic' | 'apikey';
export type BodyMode = 'none' | 'json' | 'raw' | 'urlencoded';

export interface KeyValueRow {
    readonly id: string;
    readonly key: string;
    readonly value: string;
    readonly enabled: boolean;
}

export interface ApiAuthConfig {
    readonly mode: AuthMode;
    readonly bearerToken?: string;
    readonly basicUser?: string;
    readonly basicPass?: string;
    readonly apiKeyName?: string;
    readonly apiKeyValue?: string;
    readonly apiKeyIn?: 'header' | 'query';
}

export interface ApiRequestSpec {
    readonly id: string;
    readonly name: string;
    readonly method: HttpMethod;
    readonly url: string;
    readonly params: KeyValueRow[];
    readonly headers: KeyValueRow[];
    readonly auth: ApiAuthConfig;
    readonly bodyMode: BodyMode;
    readonly bodyText: string;
    readonly formRows: KeyValueRow[];
}

export interface ApiCollection {
    readonly id: string;
    readonly name: string;
    readonly requests: ApiRequestSpec[];
}

export interface ApiEnvironment {
    readonly id: string;
    readonly name: string;
    readonly variables: KeyValueRow[];
}

export interface ParsedCookie {
    readonly name: string;
    readonly value: string;
    readonly attributes: string;
}

export interface ApiResponseResult {
    readonly status: number;
    readonly statusText: string;
    readonly durationMs: number;
    readonly sizeBytes: number;
    readonly headers: Record<string, string>;
    readonly cookies: ParsedCookie[];
    readonly body: string;
    readonly resolvedUrl: string;
    readonly curlCommand: string;
    readonly error?: string;
}

export interface ApiHistoryEntry {
    readonly id: string;
    readonly timestamp: string;
    readonly request: ApiRequestSpec;
    readonly status: number;
    readonly durationMs: number;
}

export interface ApiStudioWorkspaceData {
    readonly collections: ApiCollection[];
    readonly environments: ApiEnvironment[];
    readonly activeEnvironmentId: string;
    readonly history: ApiHistoryEntry[];
}

export interface ThothApiStudioBackendService {
    loadStudioData(): Promise<ApiStudioWorkspaceData>;
    saveStudioData(data: ApiStudioWorkspaceData): Promise<void>;
    executeRequest(request: ApiRequestSpec, environment?: ApiEnvironment): Promise<ApiResponseResult>;
    buildCurlPreview(request: ApiRequestSpec, environment?: ApiEnvironment): Promise<string>;
}
