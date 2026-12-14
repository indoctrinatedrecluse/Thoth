import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import { ThothCompilerProbe } from '../common/extension-types';
import { CompilerDetectionService, DetectedCompiler } from '../common/compiler-detection-protocol';

const execFileAsync = promisify(execFile);

const DEFAULT_PROBES: ThothCompilerProbe[] = [
    {
        id: 'javac',
        name: 'Java Compiler (javac)',
        executables: ['javac'],
        envVars: ['JAVA_HOME', 'JDK_HOME'],
        versionArgs: ['-version']
    },
    {
        id: 'java',
        name: 'Java Runtime (java)',
        executables: ['java'],
        envVars: ['JAVA_HOME', 'JDK_HOME'],
        versionArgs: ['-version']
    },
    {
        id: 'maven',
        name: 'Apache Maven (mvn)',
        executables: ['mvn'],
        envVars: ['MAVEN_HOME', 'M2_HOME'],
        versionArgs: ['-version']
    },
    {
        id: 'gradle',
        name: 'Gradle',
        executables: ['gradle'],
        envVars: ['GRADLE_HOME'],
        versionArgs: ['--version']
    },
    {
        id: 'node',
        name: 'Node.js Runtime',
        executables: ['node'],
        envVars: ['NODE_HOME'],
        versionArgs: ['--version']
    },
    {
        id: 'tsc',
        name: 'TypeScript Compiler (tsc)',
        executables: ['tsc'],
        versionArgs: ['--version']
    },
    {
        id: 'kotlinc',
        name: 'Kotlin Compiler (kotlinc)',
        executables: ['kotlinc'],
        envVars: ['KOTLIN_HOME'],
        versionArgs: ['-version']
    },
    {
        id: 'scalac',
        name: 'Scala Compiler (scalac)',
        executables: ['scalac'],
        envVars: ['SCALA_HOME'],
        versionArgs: ['-version']
    },
    {
        id: 'zig',
        name: 'Zig Compiler (zig)',
        executables: ['zig'],
        versionArgs: ['version']
    },
    {
        id: 'dotnet',
        name: '.NET SDK (dotnet)',
        executables: ['dotnet'],
        versionArgs: ['--version']
    },
    {
        id: 'pwsh',
        name: 'PowerShell',
        executables: ['pwsh', 'powershell'],
        versionArgs: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()']
    }
];

@injectable()
export class CompilerDetectionServiceImpl implements CompilerDetectionService {
    private readonly probes = new Map<string, ThothCompilerProbe>();
    private cachedResults: DetectedCompiler[] = [];

    constructor() {
        for (const probe of DEFAULT_PROBES) {
            this.probes.set(probe.id, probe);
        }
    }

    async registerProbe(probe: ThothCompilerProbe): Promise<void> {
        this.probes.set(probe.id, probe);
    }

    async getDetectedCompilers(): Promise<DetectedCompiler[]> {
        if (this.cachedResults.length === 0) {
            return this.scanCompilers();
        }
        return this.cachedResults;
    }

    async scanCompilers(extraProbes?: ThothCompilerProbe[]): Promise<DetectedCompiler[]> {
        if (extraProbes) {
            for (const p of extraProbes) {
                this.probes.set(p.id, p);
            }
        }

        const results: DetectedCompiler[] = [];
        const pathEntries = (process.env.PATH ?? '')
            .split(path.delimiter)
            .map(p => p.trim())
            .filter(Boolean);

        const isWindows = process.platform === 'win32';
        const pathext = isWindows
            ? (process.env.PATHEXT ?? '.EXE;.CMD;.BAT;.COM').split(';').filter(Boolean)
            : [''];

        for (const probe of this.probes.values()) {
            const seenPaths = new Set<string>();
            const candidates: Array<{ dir: string; source: 'PATH' | 'ENV' }> = [];

            for (const envVar of probe.envVars ?? []) {
                const envVal = process.env[envVar];
                if (envVal) {
                    candidates.push({ dir: path.join(envVal, 'bin'), source: 'ENV' });
                }
            }
            for (const dir of pathEntries) {
                candidates.push({ dir, source: 'PATH' });
            }

            let foundForProbe = false;
            for (const { dir, source } of candidates) {
                if (foundForProbe) {
                    break;
                }
                for (const exe of probe.executables) {
                    const resolved = this.resolveExecutable(dir, exe, pathext, isWindows);
                    if (!resolved) {
                        continue;
                    }
                    const normalized = path.normalize(resolved).toLowerCase();
                    if (seenPaths.has(normalized)) {
                        continue;
                    }
                    seenPaths.add(normalized);

                    const version = await this.readVersion(resolved, probe.versionArgs ?? ['--version'], isWindows);
                    results.push({
                        probeId: probe.id,
                        name: probe.name,
                        executablePath: resolved,
                        version,
                        source,
                        detectedAt: new Date().toISOString()
                    });
                    foundForProbe = true;
                    break;
                }
            }
        }

        this.cachedResults = results;
        return results;
    }

    private resolveExecutable(
        dir: string,
        exeName: string,
        pathext: string[],
        isWindows: boolean
    ): string | undefined {
        if (!fs.existsSync(dir)) {
            return undefined;
        }
        const candidates = isWindows && !path.extname(exeName)
            ? pathext.map(ext => `${exeName}${ext.toLowerCase()}`)
            : [exeName];

        for (const name of candidates) {
            const fullPath = path.join(dir, name);
            try {
                const stat = fs.statSync(fullPath);
                if (stat.isFile()) {
                    return fullPath;
                }
            } catch {
                // Ignore inaccessible paths
            }
        }
        return undefined;
    }

    private async readVersion(
        executablePath: string,
        args: string[],
        isWindows: boolean
    ): Promise<string> {
        try {
            const isScript = isWindows && /\.(cmd|bat)$/i.test(executablePath);
            const { stdout, stderr } = await execFileAsync(
                isScript ? 'cmd.exe' : executablePath,
                isScript ? ['/c', executablePath, ...args] : args,
                { timeout: 3000, windowsHide: true }
            );
            const combined = `${stdout}\n${stderr}`
                .split(/\r?\n/)
                .map(line => line.trim())
                .filter(Boolean);
            return combined[0] ?? 'detected (version unknown)';
        } catch (err) {
            const message = err instanceof Error ? err.message : String(err);
            return `detected (version check failed: ${message.split('\n')[0]})`;
        }
    }
}
