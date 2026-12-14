import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    EnvEntry,
    FileHashInfo,
    HttpRequestPayload,
    HttpResponsePayload,
    TaskItem,
    TaskRunResult,
    TestSuiteItem,
    ThothFunctionalBackendService,
    TodoItem
} from '../common/functional-protocol';

const execFileAsync = promisify(execFile);
const IGNORED = new Set(['node_modules', '.git', 'target', 'build', 'out', 'lib', '.gradle', 'dist']);
const TEXT_EXTS = new Set(['.java', '.ts', '.tsx', '.js', '.jsx', '.py', '.rs', '.go', '.c', '.cpp', '.h', '.hpp', '.md']);

@injectable()
export class ThothFunctionalBackendServiceImpl implements ThothFunctionalBackendService {
    async discoverTasks(workspacePath: string): Promise<TaskItem[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const tasks: TaskItem[] = [];
        const isWin = process.platform === 'win32';

        const pkgPath = path.join(workspacePath, 'package.json');
        if (fs.existsSync(pkgPath)) {
            try {
                const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> };
                for (const [name, script] of Object.entries(pkg.scripts ?? {})) {
                    tasks.push({
                        id: `npm:${name}`,
                        label: `npm run ${name} (${script})`,
                        source: 'npm',
                        command: isWin ? 'npm.cmd' : 'npm',
                        args: ['run', name]
                    });
                }
            } catch {
                // Ignore malformed package.json
            }
        }

        if (fs.existsSync(path.join(workspacePath, 'pom.xml'))) {
            const mvn = isWin ? 'mvn.cmd' : 'mvn';
            for (const goal of ['compile', 'test', 'package', 'clean']) {
                tasks.push({ id: `mvn:${goal}`, label: `mvn ${goal}`, source: 'maven', command: mvn, args: [goal] });
            }
        }

        if (fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'))) {
            const gradlew = path.join(workspacePath, isWin ? 'gradlew.bat' : 'gradlew');
            const cmd = fs.existsSync(gradlew) ? gradlew : (isWin ? 'gradle.bat' : 'gradle');
            for (const goal of ['build', 'test', 'run', 'clean']) {
                tasks.push({ id: `gradle:${goal}`, label: `gradle ${goal}`, source: 'gradle', command: cmd, args: [goal] });
            }
        }

        return tasks;
    }

    async runTask(workspacePath: string, command: string, args: string[]): Promise<TaskRunResult> {
        const start = Date.now();
        const isWinScript = process.platform === 'win32' && /\.(cmd|bat)$/i.test(command);
        try {
            const { stdout, stderr } = await execFileAsync(
                isWinScript ? 'cmd.exe' : command,
                isWinScript ? ['/c', command, ...args] : args,
                { cwd: workspacePath, timeout: 60000, windowsHide: true }
            );
            return {
                success: true,
                exitCode: 0,
                output: [stdout, stderr].filter(Boolean).join('\n'),
                durationMs: Date.now() - start
            };
        } catch (err: unknown) {
            const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
            return {
                success: false,
                exitCode: typeof e.code === 'number' ? e.code : 1,
                output: [e.stdout, e.stderr, e.message].filter(Boolean).join('\n'),
                durationMs: Date.now() - start
            };
        }
    }

    async scanTodos(workspacePath: string): Promise<TodoItem[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const results: TodoItem[] = [];
        const files = this.walkFiles(workspacePath, TEXT_EXTS, 400);
        const regex = /\b(TODO|FIXME|HACK|NOTE)\b[:\s-]*(.*)$/;

        for (const file of files) {
            try {
                const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
                for (let i = 0; i < lines.length; i++) {
                    const m = lines[i].match(regex);
                    if (m) {
                        results.push({
                            filePath: file,
                            relativePath: path.relative(workspacePath, file),
                            line: i + 1,
                            tag: m[1] as TodoItem['tag'],
                            text: m[2].trim() || '(no details)'
                        });
                    }
                }
            } catch {
                // Skip unreadable file
            }
        }
        return results;
    }

    async sendHttpRequest(req: HttpRequestPayload): Promise<HttpResponsePayload> {
        const start = Date.now();
        try {
            const headers: Record<string, string> = req.headersJson.trim()
                ? JSON.parse(req.headersJson)
                : {};
            const hasBody = !['GET', 'HEAD'].includes(req.method.toUpperCase()) && req.body.length > 0;
            const response = await fetch(req.url, {
                method: req.method,
                headers,
                body: hasBody ? req.body : undefined
            });
            const text = await response.text();
            const respHeaders: Record<string, string> = {};
            response.headers.forEach((v, k) => {
                respHeaders[k] = v;
            });
            return {
                ok: response.ok,
                status: response.status,
                statusText: response.statusText,
                durationMs: Date.now() - start,
                headers: respHeaders,
                body: text
            };
        } catch (err) {
            return {
                ok: false,
                status: 0,
                statusText: 'Network Error',
                durationMs: Date.now() - start,
                headers: {},
                body: '',
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async inspectEnv(workspacePath: string): Promise<EnvEntry[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const entries: EnvEntry[] = [];
        const envKeys = new Set<string>();
        const envFiles = ['.env', '.env.local', '.env.development', '.env.example'];

        for (const fileName of envFiles) {
            const full = path.join(workspacePath, fileName);
            if (!fs.existsSync(full)) {
                continue;
            }
            const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed || trimmed.startsWith('#')) {
                    continue;
                }
                const eqIdx = trimmed.indexOf('=');
                if (eqIdx <= 0) {
                    continue;
                }
                const key = trimmed.slice(0, eqIdx).trim();
                const value = trimmed.slice(eqIdx + 1).trim();
                if (fileName !== '.env.example') {
                    envKeys.add(key);
                }
                entries.push({
                    file: fileName,
                    key,
                    value,
                    missingFromEnv: fileName === '.env.example' && !envKeys.has(key)
                });
            }
        }
        return entries;
    }

    async inspectFileHashes(filePath: string): Promise<FileHashInfo> {
        if (!filePath || !fs.existsSync(filePath)) {
            return {
                filePath,
                sizeBytes: 0,
                md5: '',
                sha1: '',
                sha256: '',
                hexPreview: '',
                error: 'File not found.'
            };
        }
        try {
            const buf = fs.readFileSync(filePath);
            const slice = buf.subarray(0, 256);
            const hexLines: string[] = [];
            for (let i = 0; i < slice.length; i += 16) {
                const chunk = slice.subarray(i, i + 16);
                const hex = Array.from(chunk).map(b => b.toString(16).padStart(2, '0')).join(' ');
                const ascii = Array.from(chunk).map(b => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.')).join('');
                hexLines.push(`${i.toString(16).padStart(4, '0')}  ${hex.padEnd(47, ' ')}  ${ascii}`);
            }
            return {
                filePath,
                sizeBytes: buf.length,
                md5: crypto.createHash('md5').update(buf).digest('hex'),
                sha1: crypto.createHash('sha1').update(buf).digest('hex'),
                sha256: crypto.createHash('sha256').update(buf).digest('hex'),
                hexPreview: hexLines.join('\n')
            };
        } catch (err) {
            return {
                filePath,
                sizeBytes: 0,
                md5: '',
                sha1: '',
                sha256: '',
                hexPreview: '',
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async discoverTests(workspacePath: string): Promise<TestSuiteItem[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const files = this.walkFiles(workspacePath, TEXT_EXTS, 500);
        const suites: TestSuiteItem[] = [];
        const hasMaven = fs.existsSync(path.join(workspacePath, 'pom.xml'));
        const hasGradle = fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'));

        for (const file of files) {
            const base = path.basename(file);
            if (/Test\.java$/.test(base)) {
                suites.push({
                    filePath: file,
                    relativePath: path.relative(workspacePath, file),
                    runner: hasGradle ? 'gradle' : 'maven'
                });
            } else if (/\.(test|spec)\.(ts|tsx|js|jsx|mjs)$/.test(base)) {
                suites.push({
                    filePath: file,
                    relativePath: path.relative(workspacePath, file),
                    runner: 'npm'
                });
            } else if (/^test_.*\.py$/.test(base) || /_test\.py$/.test(base)) {
                suites.push({
                    filePath: file,
                    relativePath: path.relative(workspacePath, file),
                    runner: 'python'
                });
            }
            void hasMaven;
        }
        return suites;
    }

    private walkFiles(dir: string, exts: Set<string>, limit: number, acc: string[] = []): string[] {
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
                this.walkFiles(full, exts, limit, acc);
            } else if (entry.isFile() && exts.has(path.extname(entry.name).toLowerCase())) {
                acc.push(full);
            }
        }
        return acc;
    }
}
