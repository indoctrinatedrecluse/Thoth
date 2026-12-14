export const GIT_STUDIO_SERVICE_PATH = '/services/thoth-git-studio';
export const GitStudioBackendService = Symbol('GitStudioBackendService');

export type GitFileFlag = 'M' | 'A' | 'D' | 'R' | '?' | 'U';

export interface GitFileEntry {
    readonly path: string;
    readonly flag: GitFileFlag;
    readonly staged: boolean;
}

export interface GitStatusSummary {
    readonly isRepo: boolean;
    readonly branch: string;
    readonly ahead: number;
    readonly behind: number;
    readonly staged: GitFileEntry[];
    readonly unstaged: GitFileEntry[];
    readonly error?: string;
}

export interface GitCommitNode {
    readonly hash: string;
    readonly shortHash: string;
    readonly parents: string[];
    readonly subject: string;
    readonly author: string;
    readonly relativeDate: string;
    readonly refs: string[];
}

export interface GitBranchEntry {
    readonly name: string;
    readonly current: boolean;
    readonly remote: boolean;
}

export interface GitWorkflowRun {
    readonly id: string;
    readonly name: string;
    readonly status: string;
    readonly conclusion: string;
    readonly branch: string;
    readonly event: string;
    readonly url?: string;
    readonly createdAt?: string;
    readonly source: 'gh' | 'local-workflow';
}

export interface GitCommandResult {
    readonly success: boolean;
    readonly output: string;
}

export interface GitStudioBackendService {
    getStatus(repoPath: string): Promise<GitStatusSummary>;
    stageFile(repoPath: string, filePath: string): Promise<GitCommandResult>;
    unstageFile(repoPath: string, filePath: string): Promise<GitCommandResult>;
    stageAll(repoPath: string): Promise<GitCommandResult>;
    unstageAll(repoPath: string): Promise<GitCommandResult>;
    discardFile(repoPath: string, filePath: string): Promise<GitCommandResult>;
    commit(repoPath: string, message: string): Promise<GitCommandResult>;
    pull(repoPath: string): Promise<GitCommandResult>;
    push(repoPath: string): Promise<GitCommandResult>;
    getDiff(repoPath: string, filePath: string, staged: boolean): Promise<string>;
    getCommitGraph(repoPath: string, limit?: number): Promise<GitCommitNode[]>;
    getBranches(repoPath: string): Promise<GitBranchEntry[]>;
    checkoutBranch(repoPath: string, branch: string): Promise<GitCommandResult>;
    createBranch(repoPath: string, branch: string): Promise<GitCommandResult>;
    getWorkflowRuns(repoPath: string): Promise<GitWorkflowRun[]>;
}
