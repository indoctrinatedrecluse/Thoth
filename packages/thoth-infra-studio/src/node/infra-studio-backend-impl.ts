import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    DbDialect,
    DbQueryResult,
    DockerContainerInfo,
    DockerStatusResult,
    ThothInfraStudioBackendService
} from '../common/infra-studio-protocol';

const execFileAsync = promisify(execFile);

@injectable()
export class ThothInfraStudioBackendImpl implements ThothInfraStudioBackendService {
    async detectDbConnectionHint(workspacePath: string): Promise<{ dialect: DbDialect; target: string }> {
        if (workspacePath && fs.existsSync(workspacePath)) {
            const envPath = path.join(workspacePath, '.env');
            if (fs.existsSync(envPath)) {
                const env = fs.readFileSync(envPath, 'utf8');
                const m = env.match(/^DATABASE_URL\s*=\s*["']?([^\r\n"']+)["']?/m);
                if (m) {
                    const url = m[1];
                    if (url.startsWith('postgres')) return { dialect: 'postgres', target: url };
                    if (url.startsWith('mysql')) return { dialect: 'mysql', target: url };
                    if (url.startsWith('file:')) return { dialect: 'sqlite', target: path.resolve(workspacePath, url.slice(5)) };
                }
            }
            for (const f of fs.readdirSync(workspacePath)) {
                if (/\.(db|sqlite|sqlite3)$/i.test(f)) {
                    return { dialect: 'sqlite', target: path.join(workspacePath, f) };
                }
            }
        }
        return {
            dialect: 'sqlite',
            target: workspacePath ? path.join(workspacePath, 'thoth-local.db') : ':memory:'
        };
    }

    async listSqliteTables(dbPath: string): Promise<string[]> {
        const res = await this.executeSql('sqlite', dbPath, "SELECT name FROM sqlite_master WHERE type='table' ORDER BY name;");
        return res.rows.map(r => String(r.name ?? '')).filter(Boolean);
    }

    async executeSql(dialect: DbDialect, target: string, sql: string): Promise<DbQueryResult> {
        const start = performance.now();
        if (dialect === 'sqlite') {
            try {
                // Built-in Node 24 node:sqlite (zero native compilation needed)
                const sqliteMod = await import('node:sqlite' as string) as {
                    DatabaseSync: new (path: string) => {
                        prepare(sql: string): { all(): Array<Record<string, unknown>>; run(): { changes: number } };
                        exec(sql: string): void;
                        close(): void;
                    };
                };
                const db = new sqliteMod.DatabaseSync(target || ':memory:');
                try {
                    const trimmed = sql.trim();
                    const isQuery = /^(select|pragma|with|explain)\b/i.test(trimmed);
                    if (isQuery) {
                        const rows = db.prepare(trimmed).all();
                        const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
                        return {
                            columns,
                            rows,
                            rowCount: rows.length,
                            durationMs: Math.round(performance.now() - start)
                        };
                    }
                    db.exec(trimmed);
                    return {
                        columns: ['status'],
                        rows: [{ status: 'Executed successfully' }],
                        rowCount: 1,
                        durationMs: Math.round(performance.now() - start)
                    };
                } finally {
                    db.close();
                }
            } catch (err) {
                return {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    durationMs: Math.round(performance.now() - start),
                    error: err instanceof Error ? err.message : String(err)
                };
            }
        }

        if (dialect === 'postgres') {
            try {
                const { stdout } = await execFileAsync(
                    'psql',
                    [target, '-c', sql, '--csv'],
                    { timeout: 15000, windowsHide: true }
                );
                return this.parseCsvOutput(stdout, Math.round(performance.now() - start));
            } catch (err) {
                return {
                    columns: [],
                    rows: [],
                    rowCount: 0,
                    durationMs: Math.round(performance.now() - start),
                    error: err instanceof Error ? err.message : String(err)
                };
            }
        }

        // mysql
        try {
            const { stdout } = await execFileAsync(
                'mysql',
                ['-e', sql, target],
                { timeout: 15000, windowsHide: true }
            );
            const lines = stdout.trim().split(/\r?\n/);
            const columns = lines[0] ? lines[0].split('\t') : [];
            const rows = lines.slice(1).map(l => {
                const vals = l.split('\t');
                const obj: Record<string, unknown> = {};
                columns.forEach((c, idx) => { obj[c] = vals[idx] ?? ''; });
                return obj;
            });
            return { columns, rows, rowCount: rows.length, durationMs: Math.round(performance.now() - start) };
        } catch (err) {
            return {
                columns: [],
                rows: [],
                rowCount: 0,
                durationMs: Math.round(performance.now() - start),
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    private parseCsvOutput(csv: string, durationMs: number): DbQueryResult {
        const lines = csv.trim().split(/\r?\n/).filter(Boolean);
        if (lines.length === 0) {
            return { columns: [], rows: [], rowCount: 0, durationMs };
        }
        const columns = lines[0].split(',');
        const rows = lines.slice(1).map(l => {
            const vals = l.split(',');
            const obj: Record<string, unknown> = {};
            columns.forEach((c, i) => { obj[c] = vals[i] ?? ''; });
            return obj;
        });
        return { columns, rows, rowCount: rows.length, durationMs };
    }

    async getDockerStatus(workspacePath: string): Promise<DockerStatusResult> {
        const hasComposeFile = Boolean(
            workspacePath &&
            ['docker-compose.yml', 'docker-compose.yaml', 'compose.yml', 'compose.yaml']
                .some(f => fs.existsSync(path.join(workspacePath, f)))
        );
        try {
            const { stdout } = await execFileAsync(
                'docker',
                ['ps', '-a', '--format', '{{json .}}'],
                { timeout: 6000, windowsHide: true }
            );
            const containers: DockerContainerInfo[] = stdout
                .split(/\r?\n/)
                .filter(Boolean)
                .map(line => {
                    const raw = JSON.parse(line) as Record<string, string>;
                    return {
                        id: raw.ID ?? '',
                        name: raw.Names ?? '',
                        image: raw.Image ?? '',
                        state: raw.State ?? '',
                        status: raw.Status ?? '',
                        ports: raw.Ports ?? ''
                    };
                });
            return { available: true, containers, hasComposeFile };
        } catch (err) {
            return {
                available: false,
                containers: [],
                hasComposeFile,
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async controlDockerContainer(containerId: string, action: 'start' | 'stop' | 'restart'): Promise<string> {
        const { stdout, stderr } = await execFileAsync('docker', [action, containerId], { timeout: 20000, windowsHide: true });
        return (stdout || stderr || `${action}ed ${containerId}`).trim();
    }

    async getDockerContainerLogs(containerId: string): Promise<string> {
        const { stdout, stderr } = await execFileAsync('docker', ['logs', '--tail', '80', containerId], { timeout: 10000, windowsHide: true });
        return (stdout + '\n' + stderr).trim();
    }

    async runDockerCompose(workspacePath: string, action: 'up' | 'down'): Promise<string> {
        const args = action === 'up' ? ['compose', 'up', '-d'] : ['compose', 'down'];
        const { stdout, stderr } = await execFileAsync('docker', args, { cwd: workspacePath, timeout: 60000, windowsHide: true });
        return (stdout + '\n' + stderr).trim() || `docker compose ${action} completed.`;
    }
}
