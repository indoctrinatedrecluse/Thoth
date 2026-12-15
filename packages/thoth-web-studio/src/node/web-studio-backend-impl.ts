import * as fs from 'fs';
import * as http from 'http';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import * as chokidar from 'chokidar';
import * as ts from 'typescript';
import * as prettier from 'prettier';
import { WebSocketServer, WebSocket } from 'ws';
import {
    DiscoveredEndpoint,
    FormatResult,
    JsTsDiagnostic,
    LiveReloadStatus,
    RestRequestPayload,
    RestResponsePayload,
    TestCaseResult,
    TestRunSummary,
    ThothWebStudioBackendService,
    WebProjectKind
} from '../common/web-studio-protocol';
import {
    convertJavaDtoToTypeScript,
    parseNodeTapOutput,
    parseSurefireXml,
    scanSourceForEndpoints
} from '../common/web-studio-parsers';

const execFileAsync = promisify(execFile);

@injectable()
export class ThothWebStudioBackendImpl implements ThothWebStudioBackendService {
    private watcher: chokidar.FSWatcher | undefined;
    private httpServer: http.Server | undefined;
    private wss: WebSocketServer | undefined;
    private debounceTimer: NodeJS.Timeout | undefined;
    private status: LiveReloadStatus = {
        running: false,
        port: 0,
        wsUrl: '',
        snippetScriptUrl: '',
        projectKind: 'static-web',
        reloadCount: 0
    };

    async startLiveReload(workspacePath: string): Promise<LiveReloadStatus> {
        await this.stopLiveReload();
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return this.status;
        }

        const projectKind = this.detectWebProjectKind(workspacePath);
        const port = await this.startWsServer();
        const wsUrl = `ws://127.0.0.1:${port}`;
        const snippetScriptUrl = `http://127.0.0.1:${port}/thoth-hotwire.js`;

        this.status = {
            running: true,
            port,
            wsUrl,
            snippetScriptUrl,
            projectKind,
            lastEvent: `Watching (${projectKind})`,
            reloadCount: 0
        };

        this.watcher = chokidar.watch(workspacePath, {
            ignored: [
                '**/node_modules/**',
                '**/.git/**',
                '**/target/**',
                '**/build/**',
                '**/dist/**',
                '**/lib/**'
            ],
            ignoreInitial: true,
            persistent: true
        });

        this.watcher.on('all', (_event, changedPath) => {
            if (this.debounceTimer) {
                clearTimeout(this.debounceTimer);
            }
            this.debounceTimer = setTimeout(() => {
                void this.handleFileChange(workspacePath, changedPath, projectKind);
            }, 220);
        });

        return this.status;
    }

    async stopLiveReload(): Promise<LiveReloadStatus> {
        if (this.debounceTimer) {
            clearTimeout(this.debounceTimer);
            this.debounceTimer = undefined;
        }
        if (this.watcher) {
            await this.watcher.close();
            this.watcher = undefined;
        }
        if (this.wss) {
            this.wss.close();
            this.wss = undefined;
        }
        if (this.httpServer) {
            await new Promise<void>(resolve => this.httpServer!.close(() => resolve()));
            this.httpServer = undefined;
        }
        this.status = {
            ...this.status,
            running: false,
            lastEvent: 'Stopped'
        };
        return this.status;
    }

    async getLiveReloadStatus(): Promise<LiveReloadStatus> {
        return this.status;
    }

    async triggerManualReload(reason = 'manual'): Promise<LiveReloadStatus> {
        this.broadcastWs({ type: 'reload', reason, timestamp: Date.now() });
        this.status = {
            ...this.status,
            lastEvent: `Reload (${reason})`,
            reloadCount: this.status.reloadCount + 1
        };
        return this.status;
    }

    private async handleFileChange(workspacePath: string, changedPath: string, kind: WebProjectKind): Promise<void> {
        const ext = path.extname(changedPath).toLowerCase();
        if (ext === '.css') {
            this.broadcastWs({ type: 'css-swap', file: path.basename(changedPath), timestamp: Date.now() });
            this.status = {
                ...this.status,
                lastChangedFile: changedPath,
                lastEvent: `CSS Hot-Swap (${path.basename(changedPath)})`,
                reloadCount: this.status.reloadCount + 1
            };
            return;
        }

        if (ext === '.java' && (kind === 'spring-boot' || kind === 'quarkus' || kind === 'maven-java' || kind === 'gradle-java')) {
            try {
                if (kind === 'gradle-java' || fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'))) {
                    const gradleCmd = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'gradlew.bat'))
                        ? path.join(workspacePath, 'gradlew.bat')
                        : 'gradle';
                    const { stdout } = await execFileAsync(gradleCmd, ['classes', '--quiet'], { cwd: workspacePath, timeout: 60000, windowsHide: true });
                    this.broadcastWs({ type: 'reload', reason: 'java-compile', file: path.basename(changedPath) });
                    this.status = {
                        ...this.status,
                        lastChangedFile: changedPath,
                        lastRebuildSuccess: true,
                        lastRebuildOutput: stdout.trim() || 'Gradle classes compiled',
                        lastEvent: `Java Hotwire (${path.basename(changedPath)})`,
                        reloadCount: this.status.reloadCount + 1
                    };
                } else {
                    const mvnCmd = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'mvnw.cmd'))
                        ? path.join(workspacePath, 'mvnw.cmd')
                        : (process.platform === 'win32' ? 'mvn.cmd' : 'mvn');
                    const { stdout } = await execFileAsync(mvnCmd, ['compile', '-q'], { cwd: workspacePath, timeout: 60000, windowsHide: true });
                    this.broadcastWs({ type: 'reload', reason: 'java-compile', file: path.basename(changedPath) });
                    this.status = {
                        ...this.status,
                        lastChangedFile: changedPath,
                        lastRebuildSuccess: true,
                        lastRebuildOutput: stdout.trim() || 'Maven classes compiled',
                        lastEvent: `Java Hotwire (${path.basename(changedPath)})`,
                        reloadCount: this.status.reloadCount + 1
                    };
                }
            } catch (err) {
                this.status = {
                    ...this.status,
                    lastChangedFile: changedPath,
                    lastRebuildSuccess: false,
                    lastRebuildOutput: err instanceof Error ? err.message : String(err),
                    lastEvent: `Java compile error (${path.basename(changedPath)})`
                };
            }
            return;
        }

        this.broadcastWs({ type: 'reload', file: path.basename(changedPath), timestamp: Date.now() });
        this.status = {
            ...this.status,
            lastChangedFile: changedPath,
            lastEvent: `Reload (${path.basename(changedPath)})`,
            reloadCount: this.status.reloadCount + 1
        };
    }

    private startWsServer(): Promise<number> {
        return new Promise((resolve, reject) => {
            const server = http.createServer((req, res) => {
                if (req.url === '/thoth-hotwire.js') {
                    res.writeHead(200, { 'Content-Type': 'application/javascript', 'Access-Control-Allow-Origin': '*' });
                    res.end(
                        `(function(){var ws=new WebSocket('${`ws://127.0.0.1:${(server.address() as { port: number }).port}`}');` +
                        `ws.onmessage=function(e){var d=JSON.parse(e.data);` +
                        `if(d.type==='css-swap'){document.querySelectorAll('link[rel="stylesheet"]').forEach(function(l){var u=new URL(l.href);u.searchParams.set('_thoth',Date.now());l.href=u.toString();});}` +
                        `else if(d.type==='reload'){location.reload();}};})();`
                    );
                    return;
                }
                res.writeHead(200, { 'Content-Type': 'text/plain' });
                res.end('Thoth Hotwire Live Reload Server');
            });

            const wss = new WebSocketServer({ server });
            server.on('error', reject);
            server.listen(0, '127.0.0.1', () => {
                this.httpServer = server;
                this.wss = wss;
                const addr = server.address() as { port: number };
                resolve(addr.port);
            });
        });
    }

    private broadcastWs(payload: unknown): void {
        if (!this.wss) {
            return;
        }
        const msg = JSON.stringify(payload);
        for (const client of this.wss.clients) {
            if (client.readyState === WebSocket.OPEN) {
                client.send(msg);
            }
        }
    }

    private detectWebProjectKind(workspacePath: string): WebProjectKind {
        const pomPath = path.join(workspacePath, 'pom.xml');
        if (fs.existsSync(pomPath)) {
            const pom = fs.readFileSync(pomPath, 'utf8');
            if (pom.includes('spring-boot')) return 'spring-boot';
            if (pom.includes('quarkus')) return 'quarkus';
            return 'maven-java';
        }
        if (fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'))) {
            return 'gradle-java';
        }
        const pkgPath = path.join(workspacePath, 'package.json');
        if (fs.existsSync(pkgPath)) {
            const pkg = fs.readFileSync(pkgPath, 'utf8');
            if (pkg.includes('"next"')) return 'nextjs';
            if (pkg.includes('"vite"')) return 'vite';
            if (pkg.includes('"express"') || pkg.includes('"fastify"')) return 'node-express';
        }
        return 'static-web';
    }

    async formatWithPrettier(filePath: string, content: string): Promise<FormatResult> {
        const ext = path.extname(filePath).toLowerCase();
        const parser = ext === '.ts' || ext === '.tsx' ? 'typescript'
            : ext === '.js' || ext === '.jsx' || ext === '.mjs' || ext === '.cjs' ? 'babel'
            : ext === '.json' ? 'json'
            : ext === '.css' || ext === '.scss' ? 'css'
            : ext === '.html' ? 'html'
            : ext === '.md' ? 'markdown'
            : '';

        if (!parser) {
            return { formatted: content, changed: false, parser: 'none', error: `Unsupported extension for Prettier: ${ext}` };
        }
        try {
            const formatted = await prettier.format(content, {
                parser,
                tabWidth: 4,
                singleQuote: true,
                trailingComma: 'none'
            });
            return { formatted, changed: formatted !== content, parser };
        } catch (err) {
            return {
                formatted: content,
                changed: false,
                parser,
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async checkTypeScriptDiagnostics(filePath: string, content: string): Promise<JsTsDiagnostic[]> {
        const scriptKind = filePath.endsWith('.tsx') ? ts.ScriptKind.TSX
            : filePath.endsWith('.jsx') ? ts.ScriptKind.JSX
            : filePath.endsWith('.js') || filePath.endsWith('.mjs') ? ts.ScriptKind.JS
            : ts.ScriptKind.TS;

        const result = ts.transpileModule(content, {
            fileName: filePath,
            reportDiagnostics: true,
            compilerOptions: {
                target: ts.ScriptTarget.ES2022,
                module: ts.ModuleKind.ESNext,
                jsx: ts.JsxEmit.React,
                allowJs: true,
                strict: true
            }
        });

        const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.ES2022, true, scriptKind);
        void sf;
        return (result.diagnostics ?? []).map(d => {
            const pos = d.file && d.start !== undefined
                ? d.file.getLineAndCharacterOfPosition(d.start)
                : { line: 0, character: 0 };
            return {
                filePath,
                line: pos.line + 1,
                column: pos.character + 1,
                message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
                severity: d.category === ts.DiagnosticCategory.Error ? 'error' : 'warning',
                code: d.code
            };
        });
    }

    async scanEndpoints(workspacePath: string): Promise<DiscoveredEndpoint[]> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return [];
        }
        const files = this.collectSourceFiles(workspacePath, 250);
        const endpoints: DiscoveredEndpoint[] = [];
        for (const f of files) {
            try {
                const content = fs.readFileSync(f, 'utf8');
                endpoints.push(...scanSourceForEndpoints(f, content));
            } catch {
                // Skip unreadable files
            }
        }
        return endpoints;
    }

    async executeRestRequest(req: RestRequestPayload): Promise<RestResponsePayload> {
        const start = performance.now();
        try {
            const init: RequestInit = {
                method: req.method || 'GET',
                headers: req.headers ?? {}
            };
            if (req.body && !['GET', 'HEAD'].includes((req.method || 'GET').toUpperCase())) {
                init.body = req.body;
            }
            const res = await fetch(req.url, init);
            const text = await res.text();
            const headers: Record<string, string> = {};
            res.headers.forEach((v, k) => { headers[k] = v; });
            return {
                status: res.status,
                statusText: res.statusText,
                durationMs: Math.round(performance.now() - start),
                headers,
                body: text
            };
        } catch (err) {
            return {
                status: 0,
                statusText: 'Network Error',
                durationMs: Math.round(performance.now() - start),
                headers: {},
                body: '',
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async generateTsClientFromJavaDto(javaSource: string, baseUrl?: string): Promise<string> {
        return convertJavaDtoToTypeScript(javaSource, baseUrl);
    }

    async runWorkspaceTests(workspacePath: string): Promise<TestRunSummary> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return { runner: 'none', total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0, cases: [], rawOutput: 'No workspace open.' };
        }
        const start = performance.now();

        if (fs.existsSync(path.join(workspacePath, 'pom.xml'))) {
            const mvn = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'mvnw.cmd'))
                ? path.join(workspacePath, 'mvnw.cmd')
                : (process.platform === 'win32' ? 'mvn.cmd' : 'mvn');
            let raw = '';
            try {
                const res = await execFileAsync(mvn, ['test'], { cwd: workspacePath, timeout: 120000, windowsHide: true });
                raw = `${res.stdout}\n${res.stderr}`;
            } catch (err: unknown) {
                const e = err as { stdout?: string; stderr?: string; message?: string };
                raw = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`;
            }
            const cases = this.readSurefireReports(path.join(workspacePath, 'target', 'surefire-reports'));
            return this.buildSummary('maven', cases, Math.round(performance.now() - start), raw);
        }

        if (fs.existsSync(path.join(workspacePath, 'build.gradle')) || fs.existsSync(path.join(workspacePath, 'build.gradle.kts'))) {
            const gradle = process.platform === 'win32' && fs.existsSync(path.join(workspacePath, 'gradlew.bat'))
                ? path.join(workspacePath, 'gradlew.bat')
                : 'gradle';
            let raw = '';
            try {
                const res = await execFileAsync(gradle, ['test'], { cwd: workspacePath, timeout: 120000, windowsHide: true });
                raw = `${res.stdout}\n${res.stderr}`;
            } catch (err: unknown) {
                const e = err as { stdout?: string; stderr?: string; message?: string };
                raw = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`;
            }
            const cases = this.readSurefireReports(path.join(workspacePath, 'build', 'test-results', 'test'));
            return this.buildSummary('gradle', cases, Math.round(performance.now() - start), raw);
        }

        const pkgPath = path.join(workspacePath, 'package.json');
        if (fs.existsSync(pkgPath)) {
            const pkg = fs.readFileSync(pkgPath, 'utf8');
            if (pkg.includes('vitest')) {
                const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
                let raw = '';
                try {
                    const res = await execFileAsync(npx, ['vitest', 'run', '--reporter=json'], { cwd: workspacePath, timeout: 120000, windowsHide: true });
                    raw = res.stdout;
                } catch (err: unknown) {
                    const e = err as { stdout?: string; stderr?: string };
                    raw = e.stdout ?? e.stderr ?? '';
                }
                const cases = this.parseVitestOrJestJson(raw);
                return this.buildSummary('vitest', cases, Math.round(performance.now() - start), raw);
            }
            let raw = '';
            const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
            try {
                const res = await execFileAsync(npm, ['test'], { cwd: workspacePath, timeout: 120000, windowsHide: true });
                raw = `${res.stdout}\n${res.stderr}`;
            } catch (err: unknown) {
                const e = err as { stdout?: string; stderr?: string; message?: string };
                raw = `${e.stdout ?? ''}\n${e.stderr ?? ''}\n${e.message ?? ''}`;
            }
            const cases = parseNodeTapOutput(raw);
            return this.buildSummary('node-test', cases, Math.round(performance.now() - start), raw);
        }

        return { runner: 'none', total: 0, passed: 0, failed: 0, skipped: 0, durationMs: 0, cases: [], rawOutput: 'No Maven, Gradle, or Node test runner detected.' };
    }

    private readSurefireReports(dir: string): TestCaseResult[] {
        if (!fs.existsSync(dir)) {
            return [];
        }
        const cases: TestCaseResult[] = [];
        for (const file of fs.readdirSync(dir)) {
            if (file.endsWith('.xml')) {
                cases.push(...parseSurefireXml(fs.readFileSync(path.join(dir, file), 'utf8'), file.replace(/\.xml$/, '')));
            }
        }
        return cases;
    }

    private parseVitestOrJestJson(raw: string): TestCaseResult[] {
        const cases: TestCaseResult[] = [];
        try {
            const jsonStart = raw.indexOf('{');
            if (jsonStart < 0) return cases;
            const parsed = JSON.parse(raw.slice(jsonStart)) as {
                testResults?: Array<{
                    name?: string;
                    assertionResults?: Array<{ title?: string; status?: string; duration?: number; failureMessages?: string[] }>;
                }>;
            };
            for (const suite of parsed.testResults ?? []) {
                const suiteName = path.basename(suite.name ?? 'Suite');
                for (const ar of suite.assertionResults ?? []) {
                    const status: TestCaseResult['status'] = ar.status === 'passed' ? 'passed' : ar.status === 'pending' ? 'skipped' : 'failed';
                    cases.push({
                        name: ar.title ?? 'test',
                        suite: suiteName,
                        status,
                        durationMs: Math.round(ar.duration ?? 0),
                        filePath: suite.name,
                        errorMessage: ar.failureMessages?.join('\n').slice(0, 400)
                    });
                }
            }
        } catch {
            // Non-JSON output
        }
        return cases;
    }

    private buildSummary(runner: TestRunSummary['runner'], cases: TestCaseResult[], durationMs: number, rawOutput: string): TestRunSummary {
        return {
            runner,
            total: cases.length,
            passed: cases.filter(c => c.status === 'passed').length,
            failed: cases.filter(c => c.status === 'failed').length,
            skipped: cases.filter(c => c.status === 'skipped').length,
            durationMs,
            cases,
            rawOutput: rawOutput.slice(-6000)
        };
    }

    private collectSourceFiles(root: string, limit: number): string[] {
        const found: string[] = [];
        const skip = new Set(['node_modules', '.git', 'target', 'build', 'dist', 'lib', '.theia']);
        const walk = (dir: string) => {
            if (found.length >= limit) return;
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
