export const INFRA_STUDIO_SERVICE_PATH = '/services/thoth-infra-studio';
export const ThothInfraStudioBackendService = Symbol('ThothInfraStudioBackendService');

export type DbDialect = 'sqlite' | 'postgres' | 'mysql';

export interface DbQueryResult {
    readonly columns: string[];
    readonly rows: Array<Record<string, unknown>>;
    readonly rowCount: number;
    readonly durationMs: number;
    readonly error?: string;
}

export interface DockerContainerInfo {
    readonly id: string;
    readonly name: string;
    readonly image: string;
    readonly state: string;
    readonly status: string;
    readonly ports: string;
}

export interface DockerStatusResult {
    readonly available: boolean;
    readonly containers: DockerContainerInfo[];
    readonly hasComposeFile: boolean;
    readonly error?: string;
}

export interface ThothInfraStudioBackendService {
    detectDbConnectionHint(workspacePath: string): Promise<{ dialect: DbDialect; target: string }>;
    listSqliteTables(dbPath: string): Promise<string[]>;
    executeSql(dialect: DbDialect, target: string, sql: string): Promise<DbQueryResult>;

    getDockerStatus(workspacePath: string): Promise<DockerStatusResult>;
    controlDockerContainer(containerId: string, action: 'start' | 'stop' | 'restart'): Promise<string>;
    getDockerContainerLogs(containerId: string): Promise<string>;
    runDockerCompose(workspacePath: string, action: 'up' | 'down'): Promise<string>;
}
