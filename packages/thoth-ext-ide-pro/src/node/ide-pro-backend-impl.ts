import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    ConstellationEdge,
    ConstellationGraph,
    ConstellationNode,
    DependencyEntry,
    RuntimeProcessEntry,
    ThothIdeProBackendService
} from '../common/ide-pro-protocol';

const execFileAsync = promisify(execFile);
const IGNORED = new Set(['node_modules', '.git', 'target', 'build', 'out', 'lib', '.gradle', 'dist']);

@injectable()
export class ThothIdeProBackendServiceImpl implements ThothIdeProBackendService {
    async inspectDependencies(workspacePath: string): Promise<DependencyEntry[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const deps: DependencyEntry[] = [];

        // 1. npm package.json
        const pkgPath = path.join(workspacePath, 'package.json');
        if (fs.existsSync(pkgPath)) {
            try {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
                    dependencies?: Record<string, string>;
                    devDependencies?: Record<string, string>;
                };
                for (const [name, version] of Object.entries(pkg.dependencies ?? {})) {
                    deps.push({ ecosystem: 'npm', name, version, scope: 'runtime' });
                }
                for (const [name, version] of Object.entries(pkg.devDependencies ?? {})) {
                    deps.push({ ecosystem: 'npm', name, version, scope: 'dev' });
                }
            } catch {
                // Ignore malformed package.json
            }
        }

        // 2. Maven pom.xml
        const pomPath = path.join(workspacePath, 'pom.xml');
        if (fs.existsSync(pomPath)) {
            try {
                const xml = fs.readFileSync(pomPath, 'utf8');
                const depBlocks = xml.match(/<dependency>[\s\S]*?<\/dependency>/g) ?? [];
                for (const block of depBlocks) {
                    const group = block.match(/<groupId>([^<]+)<\/groupId>/)?.[1]?.trim() ?? '';
                    const artifact = block.match(/<artifactId>([^<]+)<\/artifactId>/)?.[1]?.trim() ?? '';
                    const version = block.match(/<version>([^<]+)<\/version>/)?.[1]?.trim() ?? 'managed';
                    const scope = block.match(/<scope>([^<]+)<\/scope>/)?.[1]?.trim() ?? 'compile';
                    if (artifact) {
                        deps.push({
                            ecosystem: 'maven',
                            name: group ? `${group}:${artifact}` : artifact,
                            version,
                            scope
                        });
                    }
                }
            } catch {
                // Ignore unreadable pom.xml
            }
        }

        // 3. Gradle build.gradle / build.gradle.kts
        for (const gradleFile of ['build.gradle', 'build.gradle.kts']) {
            const gPath = path.join(workspacePath, gradleFile);
            if (!fs.existsSync(gPath)) {
                continue;
            }
            try {
                const content = fs.readFileSync(gPath, 'utf8');
                const regex = /^\s*(implementation|api|testImplementation|compileOnly|runtimeOnly)\s*\(?['"]([^'"]+)['"]\)?/gm;
                let m: RegExpExecArray | null;
                while ((m = regex.exec(content)) !== null) {
                    const parts = m[2].split(':');
                    const name = parts.length >= 2 ? `${parts[0]}:${parts[1]}` : m[2];
                    const version = parts[2] ?? 'unspecified';
                    deps.push({ ecosystem: 'gradle', name, version, scope: m[1] });
                }
            } catch {
                // Ignore
            }
        }

        return deps;
    }

    async runOutdatedCheck(workspacePath: string): Promise<string> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return 'No workspace open.';
        }
        const isWin = process.platform === 'win32';
        if (fs.existsSync(path.join(workspacePath, 'pom.xml'))) {
            try {
                const { stdout } = await execFileAsync(
                    isWin ? 'cmd.exe' : 'mvn',
                    isWin ? ['/c', 'mvn.cmd', 'dependency:tree'] : ['dependency:tree'],
                    { cwd: workspacePath, timeout: 45000, windowsHide: true }
                );
                return stdout.slice(0, 12000);
            } catch (err: unknown) {
                const e = err as { stdout?: string; stderr?: string; message?: string };
                return e.stdout || e.stderr || e.message || String(err);
            }
        }
        if (fs.existsSync(path.join(workspacePath, 'package.json'))) {
            try {
                const { stdout } = await execFileAsync(
                    isWin ? 'cmd.exe' : 'npm',
                    isWin ? ['/c', 'npm.cmd', 'outdated'] : ['outdated'],
                    { cwd: workspacePath, timeout: 30000, windowsHide: true }
                );
                return stdout || 'All npm dependencies are up to date.';
            } catch (err: unknown) {
                const e = err as { stdout?: string; stderr?: string; message?: string };
                return e.stdout || e.stderr || e.message || 'npm outdated check complete.';
            }
        }
        return 'No package.json or pom.xml found in workspace.';
    }

    async listRuntimeProcesses(): Promise<RuntimeProcessEntry[]> {
        const procs: RuntimeProcessEntry[] = [];

        // 1. Query JVM processes via jps -l
        try {
            const { stdout } = await execFileAsync('jps', ['-l'], {
                timeout: 4000,
                windowsHide: true
            });
            for (const line of stdout.split(/\r?\n/)) {
                const trimmed = line.trim();
                if (!trimmed) {
                    continue;
                }
                const spaceIdx = trimmed.indexOf(' ');
                const pid = Number(spaceIdx > 0 ? trimmed.slice(0, spaceIdx) : trimmed);
                const name = spaceIdx > 0 ? trimmed.slice(spaceIdx + 1).trim() : 'JVM Process';
                if (!Number.isNaN(pid) && pid > 0) {
                    procs.push({ pid, runtime: 'java', name: name || 'Java', memoryMb: 0 });
                }
            }
        } catch {
            // jps not available on PATH
        }

        // 2. Query memory + Node processes
        if (process.platform === 'win32') {
            try {
                const { stdout } = await execFileAsync(
                    'powershell.exe',
                    [
                        '-NoProfile',
                        '-Command',
                        'Get-Process -Name java,javaw,node -ErrorAction SilentlyContinue | Select-Object Id,ProcessName,@{N="MemMB";E={[math]::Round($_.WorkingSet64/1MB,1)}} | ConvertTo-Json -Compress'
                    ],
                    { timeout: 5000, windowsHide: true }
                );
                if (stdout.trim()) {
                    const parsed = JSON.parse(stdout) as
                        | { Id: number; ProcessName: string; MemMB: number }
                        | Array<{ Id: number; ProcessName: string; MemMB: number }>;
                    const list = Array.isArray(parsed) ? parsed : [parsed];
                    for (const p of list) {
                        const existing = procs.find(x => x.pid === p.Id);
                        if (existing) {
                            (existing as { memoryMb: number }).memoryMb = p.MemMB;
                        } else {
                            procs.push({
                                pid: p.Id,
                                runtime: p.ProcessName.toLowerCase().startsWith('java') ? 'java' : 'node',
                                name: p.ProcessName,
                                memoryMb: p.MemMB
                            });
                        }
                    }
                }
            } catch {
                // Ignore PowerShell query error
            }
        }

        return procs.sort((a, b) => b.memoryMb - a.memoryMb);
    }

    async killRuntimeProcess(pid: number): Promise<boolean> {
        try {
            process.kill(pid);
            return true;
        } catch {
            return false;
        }
    }

    async buildConstellationGraph(workspacePath: string): Promise<ConstellationGraph> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return { nodes: [], edges: [] };
        }
        const files = this.walkSourceFiles(workspacePath, 60);
        const nodesMap = new Map<string, { id: string; label: string; filePath: string; kind: 'java' | 'jsts'; imports: string[] }>();
        const labelToId = new Map<string, string>();

        for (const file of files) {
            const rel = path.relative(workspacePath, file).replace(/\\/g, '/');
            const ext = path.extname(file).toLowerCase();
            const kind: 'java' | 'jsts' = ext === '.java' ? 'java' : 'jsts';
            const label = path.basename(file, ext);
            const imports: string[] = [];

            try {
                const content = fs.readFileSync(file, 'utf8');
                if (kind === 'java') {
                    const mAll = content.match(/^\s*import\s+([a-zA-Z0-9_.]+)\s*;/gm) ?? [];
                    for (const line of mAll) {
                        const imp = line.replace(/^\s*import\s+/, '').replace(/;\s*$/, '').trim();
                        const short = imp.split('.').pop();
                        if (short) {
                            imports.push(short);
                        }
                    }
                } else {
                    const mAll = content.match(/from\s+['"]([^'"]+)['"]/g) ?? [];
                    for (const line of mAll) {
                        const target = line.replace(/^from\s+['"]/, '').replace(/['"]$/, '');
                        const short = path.basename(target).replace(/\.(ts|tsx|js|jsx)$/, '');
                        if (short) {
                            imports.push(short);
                        }
                    }
                }
            } catch {
                // Skip unreadable
            }

            nodesMap.set(rel, { id: rel, label, filePath: file, kind, imports });
            labelToId.set(label, rel);
        }

        const edges: ConstellationEdge[] = [];
        const degreeMap = new Map<string, number>();

        for (const node of nodesMap.values()) {
            for (const imp of node.imports) {
                const targetId = labelToId.get(imp);
                if (targetId && targetId !== node.id) {
                    edges.push({ from: node.id, to: targetId });
                    degreeMap.set(node.id, (degreeMap.get(node.id) ?? 0) + 1);
                    degreeMap.set(targetId, (degreeMap.get(targetId) ?? 0) + 1);
                }
            }
        }

        const nodes: ConstellationNode[] = Array.from(nodesMap.values()).map(n => ({
            id: n.id,
            label: n.label,
            filePath: n.filePath,
            kind: n.kind,
            degree: degreeMap.get(n.id) ?? 0
        }));

        return { nodes, edges };
    }

    private walkSourceFiles(dir: string, limit: number, acc: string[] = []): string[] {
        if (acc.length >= limit) {
            return acc;
        }
        let entries: fs.Dirent[] = [];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return acc;
        }
        for (const entry of entries) {
            if (acc.length >= limit) {
                break;
            }
            if (IGNORED.has(entry.name)) {
                continue;
            }
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                this.walkSourceFiles(full, limit, acc);
            } else if (entry.isFile() && /\.(java|ts|tsx|js|jsx)$/i.test(entry.name)) {
                acc.push(full);
            }
        }
        return acc;
    }
}
