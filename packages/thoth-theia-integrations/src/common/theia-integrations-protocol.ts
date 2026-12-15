export const THEIA_INTEGRATIONS_PATH = '/services/thoth-theia-integrations';
export const ThothTheiaIntegrationsBackend = Symbol('ThothTheiaIntegrationsBackend');

export interface DetectedTaskSpec {
    readonly label: string;
    readonly command: string;
    readonly group: 'build' | 'test';
    readonly detail: string;
}

export interface GitTimelineEntry {
    readonly hash: string;
    readonly timestampMs: number;
    readonly author: string;
    readonly subject: string;
}

export interface HierarchyNodeSpec {
    readonly name: string;
    readonly detail: string;
    readonly filePath: string;
    readonly line: number;
    readonly kind: 'class' | 'interface' | 'method' | 'function';
}

export interface TypeHierarchyResult {
    readonly root?: HierarchyNodeSpec;
    readonly parents: HierarchyNodeSpec[];
    readonly children: HierarchyNodeSpec[];
}

export interface CallHierarchyResult {
    readonly root?: HierarchyNodeSpec;
    readonly callers: Array<{ node: HierarchyNodeSpec; line: number }>;
    readonly callees: Array<{ node: HierarchyNodeSpec; line: number }>;
}

export interface ThothTheiaIntegrationsBackend {
    getProjectTasks(workspacePath: string): Promise<DetectedTaskSpec[]>;
    getFileGitTimeline(filePath: string, workspacePath: string): Promise<GitTimelineEntry[]>;
    resolveTypeHierarchy(workspacePath: string, filePath: string, line: number): Promise<TypeHierarchyResult>;
    resolveCallHierarchy(workspacePath: string, filePath: string, line: number, character: number): Promise<CallHierarchyResult>;
}
