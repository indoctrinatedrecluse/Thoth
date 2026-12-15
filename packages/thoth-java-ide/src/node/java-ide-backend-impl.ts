import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    JavaExecutionResult,
    JavaIdeBackendService,
    JavaProjectInfo,
    JavaProjectKind
} from '../common/java-ide-protocol';

const execFileAsync = promisify(execFile);
const IGNORED_DIRS = new Set(['node_modules', '.git', 'target', 'build', 'out', '.gradle', '.idea']);

@injectable()
export class JavaIdeBackendServiceImpl implements JavaIdeBackendService {
    async inspectWorkspace(workspacePath: string): Promise<JavaProjectInfo> {
        if (!workspacePath || !fs.existsSync(workspacePath)) {
            return {
                rootPath: workspacePath,
                kind: 'unknown',
                javaFileCount: 0,
                mainClassCandidates: []
            };
        }

        const pomPath = path.join(workspacePath, 'pom.xml');
        const gradlePath = path.join(workspacePath, 'build.gradle');
        const gradleKtsPath = path.join(workspacePath, 'build.gradle.kts');

        let kind: JavaProjectKind = 'unknown';
        let buildFile: string | undefined;

        if (fs.existsSync(pomPath)) {
            kind = 'maven';
            buildFile = 'pom.xml';
        } else if (fs.existsSync(gradlePath)) {
            kind = 'gradle';
            buildFile = 'build.gradle';
        } else if (fs.existsSync(gradleKtsPath)) {
            kind = 'gradle';
            buildFile = 'build.gradle.kts';
        }

        const javaFiles = this.findJavaFiles(workspacePath);
        if (kind === 'unknown' && javaFiles.length > 0) {
            kind = 'javac';
        }

        const mainClassCandidates = this.detectMainClasses(javaFiles);
        return {
            rootPath: workspacePath,
            kind,
            buildFile,
            javaFileCount: javaFiles.length,
            mainClassCandidates
        };
    }

    async buildProject(workspacePath: string): Promise<JavaExecutionResult> {
        const info = await this.inspectWorkspace(workspacePath);
        const isWin = process.platform === 'win32';

        if (info.kind === 'maven') {
            return this.execCommand(workspacePath, isWin ? 'mvn.cmd' : 'mvn', ['compile'], isWin);
        }

        if (info.kind === 'gradle') {
            const gradlew = path.join(workspacePath, isWin ? 'gradlew.bat' : 'gradlew');
            const cmd = fs.existsSync(gradlew) ? gradlew : (isWin ? 'gradle.bat' : 'gradle');
            return this.execCommand(workspacePath, cmd, ['build'], isWin);
        }

        if (info.kind === 'javac') {
            const javaFiles = this.findJavaFiles(workspacePath);
            if (javaFiles.length === 0) {
                return {
                    success: false,
                    exitCode: 1,
                    command: 'javac',
                    stdout: '',
                    stderr: 'No .java source files found in workspace.',
                    durationMs: 0
                };
            }
            const outDir = path.join(workspacePath, 'out');
            fs.mkdirSync(outDir, { recursive: true });
            return this.execCommand(workspacePath, 'javac', ['-d', outDir, ...javaFiles], false);
        }

        return {
            success: false,
            exitCode: 1,
            command: 'none',
            stdout: '',
            stderr: 'No Java, Maven, or Gradle project detected in current workspace.',
            durationMs: 0
        };
    }

    async runProject(
        workspacePath: string,
        mainClass?: string,
        debugPort?: number
    ): Promise<JavaExecutionResult> {
        const info = await this.inspectWorkspace(workspacePath);
        const isWin = process.platform === 'win32';
        const targetMain = mainClass ?? info.mainClassCandidates[0];

        if (info.kind === 'maven' && !debugPort) {
            return this.execCommand(workspacePath, isWin ? 'mvn.cmd' : 'mvn', ['compile', 'exec:java'], isWin);
        }

        if (info.kind === 'gradle' && !debugPort) {
            const gradlew = path.join(workspacePath, isWin ? 'gradlew.bat' : 'gradlew');
            const cmd = fs.existsSync(gradlew) ? gradlew : (isWin ? 'gradle.bat' : 'gradle');
            return this.execCommand(workspacePath, cmd, ['run'], isWin);
        }

        if (!targetMain) {
            return {
                success: false,
                exitCode: 1,
                command: 'java',
                stdout: '',
                stderr: 'No main(String[] args) entry point found in workspace.',
                durationMs: 0
            };
        }

        const buildRes = await this.buildProject(workspacePath);
        if (!buildRes.success) {
            return buildRes;
        }

        const cp = info.kind === 'maven'
            ? path.join(workspacePath, 'target', 'classes')
            : info.kind === 'gradle'
                ? path.join(workspacePath, 'build', 'classes', 'java', 'main')
                : path.join(workspacePath, 'out');

        const args: string[] = [];
        if (debugPort) {
            args.push(`-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=*:${debugPort}`);
        }
        args.push('-cp', cp, targetMain);

        return this.execCommand(workspacePath, 'java', args, false);
    }

    async runSingleFile(filePath: string, debugPort?: number): Promise<JavaExecutionResult> {
        if (!filePath || !fs.existsSync(filePath)) {
            return {
                success: false,
                exitCode: 1,
                command: `java "${filePath}"`,
                stdout: '',
                stderr: `File not found: ${filePath}`,
                durationMs: 0
            };
        }

        const start = Date.now();
        const cwd = path.dirname(filePath);
        const content = fs.readFileSync(filePath, 'utf8');
        const pkgMatch = content.match(/^\s*package\s+([a-zA-Z0-9_.]+)\s*;/m);
        const clsMatch = content.match(/\b(?:public\s+)?class\s+([A-Za-z_][A-Za-z0-9_]*)/);
        const className = clsMatch?.[1] ?? path.basename(filePath, '.java');
        const fqcn = pkgMatch ? `${pkgMatch[1]}.${className}` : className;

        const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), 'thoth-java-single-'));
        try {
            const compileRes = await this.execCommand(cwd, 'javac', ['-d', tmpOut, filePath], false);
            if (!compileRes.success) {
                return {
                    ...compileRes,
                    durationMs: Date.now() - start
                };
            }

            const args: string[] = [];
            if (debugPort) {
                args.push(`-agentlib:jdwp=transport=dt_socket,server=y,suspend=y,address=*:${debugPort}`);
            }
            args.push('-cp', tmpOut, fqcn);
            const runRes = await this.execCommand(cwd, 'java', args, false);
            return {
                ...runRes,
                durationMs: Date.now() - start
            };
        } finally {
            try {
                fs.rmSync(tmpOut, { recursive: true, force: true });
            } catch {
                // Ignore temp cleanup errors
            }
        }
    }

    private findJavaFiles(dir: string, acc: string[] = []): string[] {
        let entries: fs.Dirent[] = [];
        try {
            entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
            return acc;
        }

        for (const entry of entries) {
            if (IGNORED_DIRS.has(entry.name)) {
                continue;
            }
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                this.findJavaFiles(full, acc);
            } else if (entry.isFile() && entry.name.endsWith('.java')) {
                acc.push(full);
            }
        }
        return acc;
    }

    private detectMainClasses(files: string[]): string[] {
        const results: string[] = [];
        const mainRegex = /public\s+static\s+void\s+main\s*\(\s*String(\s*\[\s*\]|\s*\.\.\.)\s+\w+\s*\)/;
        const pkgRegex = /^\s*package\s+([a-zA-Z_][\w.]*)\s*;/m;

        for (const file of files) {
            try {
                const content = fs.readFileSync(file, 'utf8');
                if (!mainRegex.test(content)) {
                    continue;
                }
                const clsName = path.basename(file, '.java');
                const pkgMatch = content.match(pkgRegex);
                results.push(pkgMatch ? `${pkgMatch[1]}.${clsName}` : clsName);
            } catch {
                // Skip unreadable file
            }
        }
        return results;
    }

    private async execCommand(
        cwd: string,
        executable: string,
        args: string[],
        useCmdShell: boolean
    ): Promise<JavaExecutionResult> {
        const start = Date.now();
        const commandStr = `${executable} ${args.join(' ')}`;
        try {
            const { stdout, stderr } = await execFileAsync(
                useCmdShell ? 'cmd.exe' : executable,
                useCmdShell ? ['/c', executable, ...args] : args,
                { cwd, timeout: 60000, windowsHide: true }
            );
            return {
                success: true,
                exitCode: 0,
                command: commandStr,
                stdout,
                stderr,
                durationMs: Date.now() - start
            };
        } catch (err: unknown) {
            const e = err as { code?: number; stdout?: string; stderr?: string; message?: string };
            return {
                success: false,
                exitCode: typeof e.code === 'number' ? e.code : 1,
                command: commandStr,
                stdout: e.stdout ?? '',
                stderr: e.stderr ?? e.message ?? String(err),
                durationMs: Date.now() - start
            };
        }
    }
}
