import * as fs from 'fs';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    GitBranchEntry,
    GitCommandResult,
    GitCommitNode,
    GitFileEntry,
    GitFileFlag,
    GitStatusSummary,
    GitStudioBackendService,
    GitWorkflowRun
} from '../common/git-studio-protocol';

const execFileAsync = promisify(execFile);

@injectable()
export class GitStudioBackendServiceImpl implements GitStudioBackendService {
    async getStatus(repoPath: string): Promise<GitStatusSummary> {
        if (!repoPath || !fs.existsSync(repoPath)) {
            return { isRepo: false, branch: '', ahead: 0, behind: 0, staged: [], unstaged: [], error: 'No workspace open.' };
        }

        const res = await this.execGit(repoPath, ['status', '--porcelain=v1', '-b']);
        if (!res.success) {
            return {
                isRepo: false,
                branch: '',
                ahead: 0,
                behind: 0,
                staged: [],
                unstaged: [],
                error: res.output || 'Not a git repository.'
            };
        }

        const lines = res.output.split(/\r?\n/).filter(Boolean);
        let branch = 'HEAD';
        let ahead = 0;
        let behind = 0;
        const staged: GitFileEntry[] = [];
        const unstaged: GitFileEntry[] = [];

        for (const line of lines) {
            if (line.startsWith('## ')) {
                const header = line.slice(3);
                const branchPart = header.split('...')[0];
                branch = branchPart.replace(/^No commits yet on /, '');
                const aheadMatch = header.match(/ahead (\d+)/);
                const behindMatch = header.match(/behind (\d+)/);
                ahead = aheadMatch ? Number(aheadMatch[1]) : 0;
                behind = behindMatch ? Number(behindMatch[1]) : 0;
                continue;
            }

            if (line.length < 4) {
                continue;
            }
            const x = line[0];
            const y = line[1];
            const rawPath = line.slice(3);
            const filePath = rawPath.includes(' -> ') ? rawPath.split(' -> ')[1] : rawPath;

            if (x === '?' && y === '?') {
                unstaged.push({ path: filePath, flag: '?', staged: false });
                continue;
            }

            if (x !== ' ' && x !== '?') {
                staged.push({ path: filePath, flag: this.mapFlag(x), staged: true });
            }
            if (y !== ' ' && y !== '?') {
                unstaged.push({ path: filePath, flag: this.mapFlag(y), staged: false });
            }
        }

        return { isRepo: true, branch, ahead, behind, staged, unstaged };
    }

    async stageFile(repoPath: string, filePath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['add', '--', filePath]);
    }

    async unstageFile(repoPath: string, filePath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['restore', '--staged', '--', filePath]);
    }

    async stageAll(repoPath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['add', '-A']);
    }

    async unstageAll(repoPath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['reset', 'HEAD']);
    }

    async discardFile(repoPath: string, filePath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['checkout', '--', filePath]);
    }

    async commit(repoPath: string, message: string): Promise<GitCommandResult> {
        if (!message.trim()) {
            return { success: false, output: 'Commit message cannot be empty.' };
        }
        return this.execGit(repoPath, ['commit', '-m', message]);
    }

    async pull(repoPath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['pull']);
    }

    async push(repoPath: string): Promise<GitCommandResult> {
        return this.execGit(repoPath, ['push']);
    }

    async getDiff(repoPath: string, filePath: string, staged: boolean): Promise<string> {
        const args = staged
            ? ['diff', '--cached', '--', filePath]
            : ['diff', '--', filePath];
        const res = await this.execGit(repoPath, args);
        if (res.output.trim()) {
            return res.output;
        }
        // Fallback for untracked files: show file contents prefixed with +
        const full = path.join(repoPath, filePath);
        if (!staged && fs.existsSync(full) && fs.statSync(full).isFile()) {
            const content = fs.readFileSync(full, 'utf8').split(/\r?\n/).slice(0, 200);
            return content.map(l => `+ ${l}`).join('\n');
        }
        return '(No diff output)';
    }

    async getCommitGraph(repoPath: string, limit = 40): Promise<GitCommitNode[]> {
        const sep = '\x1f';
        const format = ['%H', '%h', '%P', '%s', '%an', '%ar', '%D'].join(sep);
        const res = await this.execGit(repoPath, [
            'log',
            '--all',
            `--max-count=${limit}`,
            `--pretty=format:${format}`
        ]);
        if (!res.success || !res.output.trim()) {
            return [];
        }

        return res.output
            .split(/\r?\n/)
            .filter(Boolean)
            .map(line => {
                const [hash, shortHash, parentsRaw, subject, author, relativeDate, refsRaw] = line.split(sep);
                const parents = parentsRaw ? parentsRaw.trim().split(/\s+/).filter(Boolean) : [];
                const refs = refsRaw
                    ? refsRaw.split(',').map(r => r.trim()).filter(Boolean)
                    : [];
                return { hash, shortHash, parents, subject, author, relativeDate, refs };
            });
    }

    async getBranches(repoPath: string): Promise<GitBranchEntry[]> {
        const res = await this.execGit(repoPath, ['branch', '-a']);
        if (!res.success) {
            return [];
        }
        return res.output
            .split(/\r?\n/)
            .map(l => l.trim())
            .filter(l => Boolean(l) && !l.includes(' -> '))
            .map(line => {
                const current = line.startsWith('* ');
                const clean = current ? line.slice(2).trim() : line;
                return {
                    name: clean,
                    current,
                    remote: clean.startsWith('remotes/')
                };
            });
    }

    async checkoutBranch(repoPath: string, branch: string): Promise<GitCommandResult> {
        const target = branch.replace(/^remotes\/origin\//, '');
        return this.execGit(repoPath, ['checkout', target]);
    }

    async createBranch(repoPath: string, branch: string): Promise<GitCommandResult> {
        if (!branch.trim()) {
            return { success: false, output: 'Branch name cannot be empty.' };
        }
        return this.execGit(repoPath, ['checkout', '-b', branch.trim()]);
    }

    async getWorkflowRuns(repoPath: string): Promise<GitWorkflowRun[]> {
        const runs: GitWorkflowRun[] = [];

        try {
            const { stdout } = await execFileAsync(
                'gh',
                [
                    'run',
                    'list',
                    '--limit',
                    '15',
                    '--json',
                    'databaseId,name,status,conclusion,headBranch,event,url,createdAt'
                ],
                { cwd: repoPath, timeout: 8000, windowsHide: true }
            );
            const parsed = JSON.parse(stdout) as Array<{
                databaseId: number;
                name: string;
                status: string;
                conclusion: string;
                headBranch: string;
                event: string;
                url: string;
                createdAt: string;
            }>;
            for (const r of parsed) {
                runs.push({
                    id: String(r.databaseId),
                    name: r.name,
                    status: r.status,
                    conclusion: r.conclusion || 'in_progress',
                    branch: r.headBranch,
                    event: r.event,
                    url: r.url,
                    createdAt: r.createdAt,
                    source: 'gh'
                });
            }
            return runs;
        } catch {
            // Fallback: inspect local .github/workflows/*.yml files
            const wfDir = path.join(repoPath, '.github', 'workflows');
            if (fs.existsSync(wfDir)) {
                for (const file of fs.readdirSync(wfDir)) {
                    if (file.endsWith('.yml') || file.endsWith('.yaml')) {
                        runs.push({
                            id: file,
                            name: file,
                            status: 'configured',
                            conclusion: 'local-definition',
                            branch: '—',
                            event: 'workflow_file',
                            source: 'local-workflow'
                        });
                    }
                }
            }
            return runs;
        }
    }

    private mapFlag(code: string): GitFileFlag {
        if (code === 'A' || code === 'D' || code === 'R' || code === 'U') {
            return code;
        }
        return 'M';
    }

    private async execGit(cwd: string, args: string[]): Promise<GitCommandResult> {
        try {
            const { stdout, stderr } = await execFileAsync('git', args, {
                cwd,
                timeout: 15000,
                windowsHide: true
            });
            return { success: true, output: stdout || stderr || '' };
        } catch (err: unknown) {
            const e = err as { stdout?: string; stderr?: string; message?: string };
            return {
                success: false,
                output: e.stderr || e.stdout || e.message || String(err)
            };
        }
    }
}
