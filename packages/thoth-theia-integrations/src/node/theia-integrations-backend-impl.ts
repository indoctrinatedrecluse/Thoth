import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    CallHierarchyResult,
    DetectedTaskSpec,
    GitTimelineEntry,
    HierarchyNodeSpec,
    ThothTheiaIntegrationsBackend,
    TypeHierarchyResult
} from '../common/theia-integrations-protocol';

const execFileAsync = promisify(execFile);

@injectable()
export class ThothTheiaIntegrationsBackendImpl implements ThothTheiaIntegrationsBackend {
    async getProjectTasks(workspacePath: string): Promise<DetectedTaskSpec[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const tasks: DetectedTaskSpec[] = [];

        if (fs.existsSync(path.join(workspacePath, 'pom.xml'))) {
            const mvn = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'mvnw.cmd'))
                ? '.\\mvnw.cmd'
                : 'mvn';
            tasks.push(
                { label: 'Thoth: Maven Compile', command: `${mvn} compile`, group: 'build', detail: 'Compile Maven Java sources' },
                { label: 'Thoth: Maven Test', command: `${mvn} test`, group: 'test', detail: 'Run Maven Surefire tests' },
                { label: 'Thoth: Maven Package', command: `${mvn} package -DskipTests`, group: 'build', detail: 'Build JAR/WAR artifact' }
            );
        }

        if (fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'))) {
            const gradle = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'gradlew.bat'))
                ? '.\\gradlew.bat'
                : 'gradle';
            tasks.push(
                { label: 'Thoth: Gradle Build', command: `${gradle} build`, group: 'build', detail: 'Build Gradle project' },
                { label: 'Thoth: Gradle Test', command: `${gradle} test`, group: 'test', detail: 'Run Gradle test suite' }
            );
        }

        const pkgPath = path.join(workspacePath, 'package.json');
        if (fs.existsSync(pkgPath)) {
            try {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> };
                for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
                    tasks.push({
                        label: `Thoth npm: ${name}`,
                        command: `npm run ${name}`,
                        group: /test|spec/i.test(name) ? 'test' : 'build',
                        detail: script
                    });
                }
            } catch {
                // Ignore malformed package.json
            }
        }

        return tasks;
    }

    async getFileGitTimeline(filePath: string, workspacePath: string): Promise<GitTimelineEntry[]> {
        if (!filePath || !workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        try {
            const rel = path.relative(workspacePath, filePath);
            const { stdout } = await execFileAsync(
                'git',
                ['log', '-n', '20', '--follow', '--format=%H%x09%ct%x09%an%x09%s', '--', rel],
                { cwd: workspacePath, timeout: 6000, windowsHide: true }
            );
            return stdout
                .split(/\r?\n/)
                .filter(Boolean)
                .map(line => {
                    const [hash, sec, author, ...rest] = line.split('\t');
                    return {
                        hash: hash ?? '',
                        timestampMs: (parseInt(sec ?? '0', 10) || 0) * 1000,
                        author: author ?? 'Unknown',
                        subject: rest.join('\t')
                    };
                });
        } catch {
            return [];
        }
    }

    async resolveTypeHierarchy(workspacePath: string, filePath: string, line: number): Promise<TypeHierarchyResult> {
        if (!fs.existsSync(filePath)) {
            return { parents: [], children: [] };
        }
        const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
        const targetLine = lines[Math.max(0, line)] ?? '';
        const declMatch = targetLine.match(/\b(class|interface|record)\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+extends\s+([A-Za-z0-9_,\s]+?))?(?:\s+implements\s+([A-Za-z0-9_,\s]+?))?(?:\s*\{|$)/);
        if (!declMatch) {
            return { parents: [], children: [] };
        }

        const kind = declMatch[1] === 'interface' ? 'interface' : 'class';
        const rootName = declMatch[2];
        const parentNames = new Set<string>();
        for (const group of [declMatch[3], declMatch[4]]) {
            if (group) {
                for (const p of group.split(',')) {
                    const clean = p.trim().split(/[\s<]/)[0];
                    if (clean) parentNames.add(clean);
                }
            }
        }

        const allFiles = this.collectSourceFiles(workspacePath || path.dirname(filePath), 200);
        const parents: HierarchyNodeSpec[] = [];
        const children: HierarchyNodeSpec[] = [];

        for (const f of allFiles) {
            try {
                const fileLines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
                for (let i = 0; i < fileLines.length; i++) {
                    const l = fileLines[i];
                    const m = l.match(/\b(class|interface|record)\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s+extends\s+([A-Za-z0-9_,\s]+?))?(?:\s+implements\s+([A-Za-z0-9_,\s]+?))?(?:\s*\{|$)/);
                    if (!m) continue;
                    const name = m[2];
                    const k = m[1] === 'interface' ? 'interface' : 'class';
                    if (parentNames.has(name)) {
                        parents.push({ name, detail: path.basename(f), filePath: f, line: i, kind: k });
                    }
                    const extOrImpl = `${m[3] ?? ''} ${m[4] ?? ''}`;
                    if (name !== rootName && new RegExp(`\\b${rootName}\\b`).test(extOrImpl)) {
                        children.push({ name, detail: path.basename(f), filePath: f, line: i, kind: k });
                    }
                }
            } catch {
                // Skip unreadable
            }
        }

        return {
            root: { name: rootName, detail: path.basename(filePath), filePath, line, kind },
            parents,
            children
        };
    }

    async resolveCallHierarchy(workspacePath: string, filePath: string, line: number, character: number): Promise<CallHierarchyResult> {
        if (!fs.existsSync(filePath)) {
            return { callers: [], callees: [] };
        }
        const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
        const targetLine = lines[Math.max(0, line)] ?? '';
        const symbol = this.extractWordAt(targetLine, character);
        if (!symbol) {
            return { callers: [], callees: [] };
        }

        const root: HierarchyNodeSpec = {
            name: symbol,
            detail: path.basename(filePath),
            filePath,
            line,
            kind: 'method'
        };

        const callers: Array<{ node: HierarchyNodeSpec; line: number }> = [];
        const callRegex = new RegExp(`\\b${symbol}\\s*\\(`);
        const allFiles = this.collectSourceFiles(workspacePath || path.dirname(filePath), 200);

        for (const f of allFiles) {
            try {
                const fLines = fs.readFileSync(f, 'utf8').split(/\r?\n/);
                for (let i = 0; i < fLines.length && callers.length < 30; i++) {
                    if (f === filePath && i === line) continue;
                    if (callRegex.test(fLines[i])) {
                        callers.push({
                            node: {
                                name: fLines[i].trim().slice(0, 60),
                                detail: `${path.basename(f)}:${i + 1}`,
                                filePath: f,
                                line: i,
                                kind: 'function'
                            },
                            line: i
                        });
                    }
                }
            } catch {
                // Skip unreadable
            }
        }

        return { root, callers, callees: [] };
    }

    private extractWordAt(line: string, col: number): string {
        if (!line) return '';
        let start = Math.min(col, line.length);
        let end = start;
        while (start > 0 && /[A-Za-z0-9_$]/.test(line[start - 1])) start--;
        while (end < line.length && /[A-Za-z0-9_$]/.test(line[end])) end++;
        return line.slice(start, end);
    }

    private collectSourceFiles(root: string, limit: number): string[] {
        const found: string[] = [];
        const skip = new Set(['node_modules', '.git', 'target', 'build', 'dist', 'lib', '.theia']);
        const walk = (dir: string) => {
            if (found.length >= limit || !fs.existsSync(dir)) return;
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                if (found.length >= limit) return;
                if (entry.isDirectory()) {
                    if (!skip.has(entry.name)) walk(path.join(dir, entry.name));
                } else if (/\.(java|ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
                    found.push(path.join(dir, entry.name));
                }
            }
        };
        walk(root);
        return found;
    }
}
