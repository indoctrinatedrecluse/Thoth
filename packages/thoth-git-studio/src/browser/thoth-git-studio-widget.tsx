import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    GitBranchEntry,
    GitCommitNode,
    GitFileEntry,
    GitStatusSummary,
    GitStudioBackendService,
    GitWorkflowRun
} from '../common/git-studio-protocol';

type StudioTab = 'changes' | 'tree' | 'workflows';

const LANE_COLORS = ['#d4af37', '#2dd4bf', '#f59e0b', '#60a5fa', '#c084fc'];

@injectable()
export class ThothGitStudioWidget extends ReactWidget {
    static readonly ID = 'thoth-git-studio:widget';
    static readonly LABEL = 'Git Studio';

    @inject(GitStudioBackendService)
    protected readonly gitBackend: GitStudioBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private activeTab: StudioTab = 'changes';
    private status: GitStatusSummary | undefined;
    private commits: GitCommitNode[] = [];
    private branches: GitBranchEntry[] = [];
    private workflows: GitWorkflowRun[] = [];
    private commitMessage = '';
    private newBranchName = '';
    private selectedDiff: { path: string; staged: boolean; content: string } | undefined;
    private loading = false;

    @postConstruct()
    protected init(): void {
        this.id = ThothGitStudioWidget.ID;
        this.title.label = ThothGitStudioWidget.LABEL;
        this.title.caption = 'Thoth Visual Git Studio';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-source-control';

        this.toDispose.push(
            this.workspaceService.onWorkspaceChanged(() => void this.refreshAll())
        );
        void this.refreshAll();
    }

    private getRepoPath(): string | undefined {
        return this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath();
    }

    async refreshAll(): Promise<void> {
        const repoPath = this.getRepoPath();
        if (!repoPath) {
            this.status = {
                isRepo: false,
                branch: '',
                ahead: 0,
                behind: 0,
                staged: [],
                unstaged: [],
                error: 'Open a folder to use Visual Git Studio.'
            };
            this.commits = [];
            this.branches = [];
            this.workflows = [];
            this.update();
            return;
        }

        this.loading = true;
        this.update();

        try {
            const [status, commits, branches, workflows] = await Promise.all([
                this.gitBackend.getStatus(repoPath),
                this.gitBackend.getCommitGraph(repoPath, 40),
                this.gitBackend.getBranches(repoPath),
                this.gitBackend.getWorkflowRuns(repoPath)
            ]);
            this.status = status;
            this.commits = commits;
            this.branches = branches;
            this.workflows = workflows;
        } finally {
            this.loading = false;
            this.update();
        }
    }

    protected render(): React.ReactNode {
        return (
            <div className="thoth-git-studio">
                <header className="thoth-git-header">
                    <div className="thoth-git-title-row">
                        <h2>Thoth Git Studio</h2>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.refreshAll()}
                            disabled={this.loading}
                        >
                            {this.loading ? 'Syncing...' : 'Refresh'}
                        </button>
                    </div>
                    {this.status?.isRepo && (
                        <div className="thoth-git-branch-pill">
                            <span>Branch: <strong>{this.status.branch}</strong></span>
                            {(this.status.ahead > 0 || this.status.behind > 0) && (
                                <span> (+{this.status.ahead} / -{this.status.behind})</span>
                            )}
                        </div>
                    )}
                </header>

                {!this.status?.isRepo ? (
                    <p className="thoth-git-empty">{this.status?.error ?? 'Not a Git repository.'}</p>
                ) : (
                    <>
                        <div className="thoth-git-tabs">
                            <button
                                type="button"
                                className={`thoth-git-tab ${this.activeTab === 'changes' ? 'is-active' : ''}`}
                                onClick={() => {
                                    this.activeTab = 'changes';
                                    this.update();
                                }}
                            >
                                Staging ({this.status.staged.length + this.status.unstaged.length})
                            </button>
                            <button
                                type="button"
                                className={`thoth-git-tab ${this.activeTab === 'tree' ? 'is-active' : ''}`}
                                onClick={() => {
                                    this.activeTab = 'tree';
                                    this.update();
                                }}
                            >
                                Tree &amp; Branches ({this.commits.length})
                            </button>
                            <button
                                type="button"
                                className={`thoth-git-tab ${this.activeTab === 'workflows' ? 'is-active' : ''}`}
                                onClick={() => {
                                    this.activeTab = 'workflows';
                                    this.update();
                                }}
                            >
                                Workflows ({this.workflows.length})
                            </button>
                        </div>

                        {this.activeTab === 'changes' && this.renderChangesTab(this.status)}
                        {this.activeTab === 'tree' && this.renderTreeTab()}
                        {this.activeTab === 'workflows' && this.renderWorkflowsTab()}
                    </>
                )}
            </div>
        );
    }

    private renderChangesTab(status: GitStatusSummary): React.ReactNode {
        const repoPath = this.getRepoPath()!;
        return (
            <div className="thoth-git-body">
                <div className="thoth-git-commit-box">
                    <textarea
                        className="theia-input thoth-git-commit-input"
                        rows={3}
                        placeholder="Commit message... (Ctrl+Enter to commit)"
                        value={this.commitMessage}
                        onChange={e => {
                            this.commitMessage = e.target.value;
                            this.update();
                        }}
                        onKeyDown={async e => {
                            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                                e.preventDefault();
                                const res = await this.gitBackend.commit(repoPath, this.commitMessage);
                                if (res.success) {
                                    this.commitMessage = '';
                                    this.messages.info('Committed changes.');
                                } else {
                                    this.messages.error(res.output);
                                }
                                await this.refreshAll();
                            }
                        }}
                    />
                    <div className="thoth-git-commit-actions">
                        <button
                            type="button"
                            className="theia-button"
                            onClick={async () => {
                                const res = await this.gitBackend.commit(repoPath, this.commitMessage);
                                if (res.success) {
                                    this.commitMessage = '';
                                    this.messages.info('Committed changes.');
                                } else {
                                    this.messages.error(res.output);
                                }
                                await this.refreshAll();
                            }}
                        >
                            Commit
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={async () => {
                                const res = await this.gitBackend.pull(repoPath);
                                res.success ? this.messages.info('Pulled.') : this.messages.error(res.output);
                                await this.refreshAll();
                            }}
                        >
                            Pull
                        </button>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={async () => {
                                const res = await this.gitBackend.push(repoPath);
                                res.success ? this.messages.info('Pushed.') : this.messages.error(res.output);
                                await this.refreshAll();
                            }}
                        >
                            Push
                        </button>
                    </div>
                </div>

                <section className="thoth-git-section">
                    <div className="thoth-git-section-head">
                        <span>Staged Changes ({status.staged.length})</span>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={async () => {
                                await this.gitBackend.unstageAll(repoPath);
                                await this.refreshAll();
                            }}
                        >
                            Unstage All
                        </button>
                    </div>
                    {this.renderFileList(repoPath, status.staged, true)}
                </section>

                <section className="thoth-git-section">
                    <div className="thoth-git-section-head">
                        <span>Working Tree ({status.unstaged.length})</span>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={async () => {
                                await this.gitBackend.stageAll(repoPath);
                                await this.refreshAll();
                            }}
                        >
                            Stage All
                        </button>
                    </div>
                    {this.renderFileList(repoPath, status.unstaged, false)}
                </section>

                {this.selectedDiff && (
                    <section className="thoth-git-diff">
                        <div className="thoth-git-section-head">
                            <span>Diff: {this.selectedDiff.path}</span>
                            <button
                                type="button"
                                className="theia-button secondary"
                                onClick={() => {
                                    this.selectedDiff = undefined;
                                    this.update();
                                }}
                            >
                                Close Diff
                            </button>
                        </div>
                        <pre className="thoth-git-diff-pre">{this.selectedDiff.content}</pre>
                    </section>
                )}
            </div>
        );
    }

    private renderFileList(repoPath: string, files: GitFileEntry[], staged: boolean): React.ReactNode {
        if (files.length === 0) {
            return <p className="thoth-git-empty">None</p>;
        }
        return (
            <ul className="thoth-git-file-list">
                {files.map(file => (
                    <li key={`${staged ? 's' : 'u'}:${file.path}`} className="thoth-git-file-row">
                        <span className={`thoth-git-flag thoth-git-flag--${file.flag === '?' ? 'U' : file.flag}`}>
                            {file.flag}
                        </span>
                        <button
                            type="button"
                            className="thoth-git-file-path"
                            onClick={async () => {
                                const content = await this.gitBackend.getDiff(repoPath, file.path, staged);
                                this.selectedDiff = { path: file.path, staged, content };
                                this.update();
                            }}
                        >
                            {file.path}
                        </button>
                        <div className="thoth-git-file-actions">
                            {staged ? (
                                <button
                                    type="button"
                                    className="theia-button secondary"
                                    title="Unstage"
                                    onClick={async () => {
                                        await this.gitBackend.unstageFile(repoPath, file.path);
                                        await this.refreshAll();
                                    }}
                                >
                                    -
                                </button>
                            ) : (
                                <>
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        title="Stage"
                                        onClick={async () => {
                                            await this.gitBackend.stageFile(repoPath, file.path);
                                            await this.refreshAll();
                                        }}
                                    >
                                        +
                                    </button>
                                    {file.flag !== '?' && (
                                        <button
                                            type="button"
                                            className="theia-button secondary"
                                            title="Discard changes"
                                            onClick={async () => {
                                                await this.gitBackend.discardFile(repoPath, file.path);
                                                await this.refreshAll();
                                            }}
                                        >
                                            &#8634;
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
        );
    }

    private renderTreeTab(): React.ReactNode {
        const repoPath = this.getRepoPath()!;
        const rowH = 34;
        const laneW = 16;
        const hashToIndex = new Map<string, number>();
        this.commits.forEach((c, idx) => hashToIndex.set(c.hash, idx));

        // Compute simple lane assignment per commit
        const laneMap = new Map<string, number>();
        let nextLane = 0;
        for (const c of this.commits) {
            if (!laneMap.has(c.hash)) {
                laneMap.set(c.hash, nextLane % LANE_COLORS.length);
                nextLane++;
            }
            const myLane = laneMap.get(c.hash)!;
            c.parents.forEach((p, idx) => {
                if (!laneMap.has(p)) {
                    laneMap.set(p, idx === 0 ? myLane : (myLane + idx) % LANE_COLORS.length);
                }
            });
        }

        const svgHeight = Math.max(40, this.commits.length * rowH);

        return (
            <div className="thoth-git-body">
                <section className="thoth-git-section">
                    <div className="thoth-git-section-head">
                        <span>Branches</span>
                    </div>
                    <div className="thoth-git-new-branch">
                        <input
                            type="text"
                            className="theia-input"
                            placeholder="New branch name..."
                            value={this.newBranchName}
                            onChange={e => {
                                this.newBranchName = e.target.value;
                                this.update();
                            }}
                        />
                        <button
                            type="button"
                            className="theia-button"
                            onClick={async () => {
                                const res = await this.gitBackend.createBranch(repoPath, this.newBranchName);
                                if (res.success) {
                                    this.newBranchName = '';
                                } else {
                                    this.messages.error(res.output);
                                }
                                await this.refreshAll();
                            }}
                        >
                            Create
                        </button>
                    </div>
                    <div className="thoth-git-branches">
                        {this.branches.map(b => (
                            <button
                                key={b.name}
                                type="button"
                                className={`thoth-git-branch-chip ${b.current ? 'is-current' : ''}`}
                                onClick={async () => {
                                    if (b.current) {
                                        return;
                                    }
                                    const res = await this.gitBackend.checkoutBranch(repoPath, b.name);
                                    if (!res.success) {
                                        this.messages.error(res.output);
                                    }
                                    await this.refreshAll();
                                }}
                            >
                                {b.current ? `* ${b.name}` : b.name}
                            </button>
                        ))}
                    </div>
                </section>

                <section className="thoth-git-section">
                    <div className="thoth-git-section-head">
                        <span>Visual Commit Tree</span>
                    </div>
                    <div className="thoth-git-graph-wrap">
                        <svg
                            className="thoth-git-graph-svg"
                            width={90}
                            height={svgHeight}
                        >
                            {this.commits.map((c, idx) => {
                                const x1 = 14 + (laneMap.get(c.hash) ?? 0) * laneW;
                                const y1 = idx * rowH + rowH / 2;
                                return c.parents.map(p => {
                                    const pIdx = hashToIndex.get(p);
                                    if (pIdx === undefined) {
                                        return null;
                                    }
                                    const x2 = 14 + (laneMap.get(p) ?? 0) * laneW;
                                    const y2 = pIdx * rowH + rowH / 2;
                                    const color = LANE_COLORS[(laneMap.get(p) ?? 0) % LANE_COLORS.length];
                                    const d = `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2}`;
                                    return <path key={`${c.hash}-${p}`} d={d} stroke={color} strokeWidth={2} fill="none" />;
                                });
                            })}
                            {this.commits.map((c, idx) => {
                                const lane = laneMap.get(c.hash) ?? 0;
                                const cx = 14 + lane * laneW;
                                const cy = idx * rowH + rowH / 2;
                                const color = LANE_COLORS[lane % LANE_COLORS.length];
                                return (
                                    <circle
                                        key={`dot-${c.hash}`}
                                        cx={cx}
                                        cy={cy}
                                        r={4.5}
                                        fill={color}
                                        stroke="#0b0d14"
                                        strokeWidth={1.5}
                                    />
                                );
                            })}
                        </svg>
                        <div className="thoth-git-commit-rows">
                            {this.commits.map(c => (
                                <div key={c.hash} className="thoth-git-commit-row" style={{ height: `${rowH}px` }}>
                                    <div className="thoth-git-commit-top">
                                        <code className="thoth-git-hash">{c.shortHash}</code>
                                        <span className="thoth-git-subject">{c.subject}</span>
                                        {c.refs.map(ref => (
                                            <span key={ref} className="thoth-git-ref-pill">{ref}</span>
                                        ))}
                                    </div>
                                    <div className="thoth-git-commit-meta">
                                        {c.author} &bull; {c.relativeDate}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        );
    }

    private renderWorkflowsTab(): React.ReactNode {
        return (
            <div className="thoth-git-body">
                {this.workflows.length === 0 ? (
                    <p className="thoth-git-empty">
                        No GitHub Actions workflow runs or .github/workflows definitions found.
                    </p>
                ) : (
                    <ul className="thoth-git-file-list">
                        {this.workflows.map(run => (
                            <li key={run.id} className="thoth-git-workflow-card">
                                <div className="thoth-git-commit-top">
                                    <strong>{run.name}</strong>
                                    <span className="thoth-git-ref-pill">
                                        {run.conclusion || run.status}
                                    </span>
                                </div>
                                <div className="thoth-git-commit-meta">
                                    Branch: {run.branch} &bull; Event: {run.event} &bull; Source: {run.source}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        );
    }
}
