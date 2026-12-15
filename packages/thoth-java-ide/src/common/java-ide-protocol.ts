export const JAVA_IDE_SERVICE_PATH = '/services/thoth-java-ide';
export const JavaIdeBackendService = Symbol('JavaIdeBackendService');

export type JavaProjectKind = 'maven' | 'gradle' | 'javac' | 'unknown';

export interface JavaProjectInfo {
    readonly rootPath: string;
    readonly kind: JavaProjectKind;
    readonly buildFile?: string;
    readonly javaFileCount: number;
    readonly mainClassCandidates: string[];
}

export interface JavaExecutionResult {
    readonly success: boolean;
    readonly exitCode: number;
    readonly command: string;
    readonly stdout: string;
    readonly stderr: string;
    readonly durationMs: number;
}

export interface JavaIdeBackendService {
    inspectWorkspace(workspacePath: string): Promise<JavaProjectInfo>;
    buildProject(workspacePath: string): Promise<JavaExecutionResult>;
    runProject(workspacePath: string, mainClass?: string, debugPort?: number): Promise<JavaExecutionResult>;
    runSingleFile(filePath: string, debugPort?: number): Promise<JavaExecutionResult>;
}
