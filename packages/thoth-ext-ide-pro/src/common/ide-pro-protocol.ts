export const IDE_PRO_SERVICE_PATH = '/services/thoth-ide-pro';
export const ThothIdeProBackendService = Symbol('ThothIdeProBackendService');

export interface DependencyEntry {
    readonly ecosystem: 'npm' | 'maven' | 'gradle';
    readonly name: string;
    readonly version: string;
    readonly scope: string;
}

export interface RuntimeProcessEntry {
    readonly pid: number;
    readonly runtime: 'java' | 'node';
    readonly name: string;
    readonly memoryMb: number;
}

export interface ConstellationNode {
    readonly id: string;
    readonly label: string;
    readonly filePath: string;
    readonly kind: 'java' | 'jsts';
    readonly degree: number;
}

export interface ConstellationEdge {
    readonly from: string;
    readonly to: string;
}

export interface ConstellationGraph {
    readonly nodes: ConstellationNode[];
    readonly edges: ConstellationEdge[];
}

export interface ThothIdeProBackendService {
    inspectDependencies(workspacePath: string): Promise<DependencyEntry[]>;
    runOutdatedCheck(workspacePath: string): Promise<string>;
    listRuntimeProcesses(): Promise<RuntimeProcessEntry[]>;
    killRuntimeProcess(pid: number): Promise<boolean>;
    buildConstellationGraph(workspacePath: string): Promise<ConstellationGraph>;
}
