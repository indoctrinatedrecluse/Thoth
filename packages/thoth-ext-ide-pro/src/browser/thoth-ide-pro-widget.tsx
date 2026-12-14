import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { EditorManager } from '@theia/editor/lib/browser';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    ConstellationGraph,
    DependencyEntry,
    RuntimeProcessEntry,
    ThothIdeProBackendService
} from '../common/ide-pro-protocol';

export type IdeProTab = 'deps' | 'procs' | 'constellation' | 'sparklines';

@injectable()
export class ThothIdeProWidget extends ReactWidget {
    static readonly ID = 'thoth-ide-pro:widget';
    static readonly LABEL = 'Java & JS Inspector';

    @inject(ThothIdeProBackendService)
    protected readonly backend: ThothIdeProBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private activeTab: IdeProTab = 'deps';
    private deps: DependencyEntry[] = [];
    private outdatedReport = '';
    private procs: RuntimeProcessEntry[] = [];
    private graph: ConstellationGraph = { nodes: [], edges: [] };
    private memHistory = new Map<number, number[]>();
    private pollTimer: number | undefined;

    @postConstruct()
    protected init(): void {
        this.id = ThothIdeProWidget.ID;
        this.title.label = ThothIdeProWidget.LABEL;
        this.title.caption = 'Thoth Java & JS Pro Inspector';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-symbol-class';

        this.toDispose.push(
            this.workspaceService.onWorkspaceChanged(() => void this.refresh())
        );
        void this.refresh();
    }

    override dispose(): void {
        if (this.pollTimer !== undefined) {
            window.clearInterval(this.pollTimer);
            this.pollTimer = undefined;
        }
        super.dispose();
    }

    setTab(tab: IdeProTab): void {
        this.activeTab = tab;
        if (this.pollTimer !== undefined) {
            window.clearInterval(this.pollTimer);
            this.pollTimer = undefined;
        }
        if (tab === 'sparklines') {
            this.pollTimer = window.setInterval(() => void this.refreshProcesses(), 2500);
        }
        void this.refresh();
    }

    private getWorkspacePath(): string | undefined {
        return this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath();
    }

    async refresh(): Promise<void> {
        try {
            const ws = this.getWorkspacePath();
            if (this.activeTab === 'deps' && ws) {
                this.deps = await this.backend.inspectDependencies(ws);
            } else if (this.activeTab === 'procs' || this.activeTab === 'sparklines') {
                await this.refreshProcesses();
            } else if (this.activeTab === 'constellation' && ws) {
                this.graph = await this.backend.buildConstellationGraph(ws);
            }
        } catch {
            // Ignore transient RPC startup errors
        }
        this.update();
    }

    private async refreshProcesses(): Promise<void> {
        this.procs = await this.backend.listRuntimeProcesses();
        for (const p of this.procs) {
            const hist = this.memHistory.get(p.pid) ?? [];
            hist.push(p.memoryMb);
            if (hist.length > 24) {
                hist.shift();
            }
            this.memHistory.set(p.pid, hist);
        }
        this.update();
    }

    protected render(): React.ReactNode {
        const tabs: Array<{ id: IdeProTab; label: string }> = [
            { id: 'deps', label: 'Dependencies' },
            { id: 'procs', label: 'JVM / Node Procs' },
            { id: 'constellation', label: 'Constellation' },
            { id: 'sparklines', label: 'Memory Sparklines' }
        ];

        return (
            <div className="thoth-idepro-root">
                <div className="thoth-idepro-tabs">
                    {tabs.map(t => (
                        <button
                            key={t.id}
                            type="button"
                            className={`thoth-idepro-tab ${this.activeTab === t.id ? 'is-active' : ''}`}
                            onClick={() => this.setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="thoth-idepro-body">
                    {this.activeTab === 'deps' && this.renderDeps()}
                    {this.activeTab === 'procs' && this.renderProcs()}
                    {this.activeTab === 'constellation' && this.renderConstellation()}
                    {this.activeTab === 'sparklines' && this.renderSparklines()}
                </div>
            </div>
        );
    }

    private renderDeps(): React.ReactNode {
        const ws = this.getWorkspacePath();
        return (
            <div>
                <div className="thoth-idepro-head">
                    <span>Dependencies ({this.deps.length})</span>
                    <div className="thoth-idepro-btns">
                        <button type="button" className="theia-button secondary" onClick={() => void this.refresh()}>
                            Scan
                        </button>
                        <button
                            type="button"
                            className="theia-button"
                            onClick={async () => {
                                if (!ws) {
                                    return;
                                }
                                this.outdatedReport = 'Running dependency tree / outdated check...';
                                this.update();
                                this.outdatedReport = await this.backend.runOutdatedCheck(ws);
                                this.update();
                            }}
                        >
                            Check Tree / Outdated
                        </button>
                    </div>
                </div>
                <ul className="thoth-idepro-list">
                    {this.deps.map((d, idx) => (
                        <li key={`${d.ecosystem}:${d.name}:${idx}`} className="thoth-idepro-card thoth-idepro-row">
                            <span><strong>[{d.ecosystem}]</strong> {d.name}</span>
                            <code>{d.version} ({d.scope})</code>
                        </li>
                    ))}
                </ul>
                {this.outdatedReport && (
                    <pre className="thoth-idepro-pre">{this.outdatedReport}</pre>
                )}
            </div>
        );
    }

    private renderProcs(): React.ReactNode {
        return (
            <div>
                <div className="thoth-idepro-head">
                    <span>Active JVM &amp; Node Processes ({this.procs.length})</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refresh()}>
                        Refresh
                    </button>
                </div>
                <ul className="thoth-idepro-list">
                    {this.procs.map(p => (
                        <li key={p.pid} className="thoth-idepro-card thoth-idepro-row">
                            <div>
                                <strong>[{p.runtime.toUpperCase()}] {p.name}</strong>
                                <div className="thoth-idepro-sub">PID {p.pid} &bull; {p.memoryMb} MB</div>
                            </div>
                            <button
                                type="button"
                                className="theia-button secondary"
                                onClick={async () => {
                                    const ok = await this.backend.killRuntimeProcess(p.pid);
                                    if (ok) {
                                        this.messages.info(`Terminated PID ${p.pid}`);
                                    } else {
                                        this.messages.error(`Could not terminate PID ${p.pid}`);
                                    }
                                    await this.refreshProcesses();
                                }}
                            >
                                Kill
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderConstellation(): React.ReactNode {
        const nodes = this.graph.nodes;
        const size = 460;
        const cx = size / 2;
        const cy = size / 2;
        const radius = 170;

        const posMap = new Map<string, { x: number; y: number }>();
        nodes.forEach((n, i) => {
            const angle = (i / Math.max(1, nodes.length)) * Math.PI * 2;
            posMap.set(n.id, {
                x: cx + Math.cos(angle) * radius,
                y: cy + Math.sin(angle) * radius
            });
        });

        return (
            <div>
                <div className="thoth-idepro-head">
                    <span>Constellation ({nodes.length} files, {this.graph.edges.length} links)</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refresh()}>
                        Rebuild Graph
                    </button>
                </div>
                {nodes.length === 0 ? (
                    <p className="thoth-idepro-empty">Open a Java or JS/TS workspace to visualize imports.</p>
                ) : (
                    <svg className="thoth-constellation-svg" viewBox={`0 0 ${size} ${size}`}>
                        {this.graph.edges.map((e, idx) => {
                            const p1 = posMap.get(e.from);
                            const p2 = posMap.get(e.to);
                            if (!p1 || !p2) {
                                return null;
                            }
                            return (
                                <line
                                    key={idx}
                                    x1={p1.x}
                                    y1={p1.y}
                                    x2={p2.x}
                                    y2={p2.y}
                                    stroke="rgba(212, 175, 55, 0.35)"
                                    strokeWidth={1.25}
                                />
                            );
                        })}
                        {nodes.map(n => {
                            const p = posMap.get(n.id)!;
                            const fill = n.kind === 'java' ? '#f59e0b' : '#2dd4bf';
                            return (
                                <g
                                    key={n.id}
                                    className="thoth-constellation-node"
                                    onClick={() => void this.editorManager.open(URI.fromFilePath(n.filePath))}
                                >
                                    <circle cx={p.x} cy={p.y} r={5 + Math.min(6, n.degree)} fill={fill} />
                                    <text x={p.x} y={p.y - 10} textAnchor="middle" fill="#f4ebd0" fontSize="9">
                                        {n.label}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
                )}
            </div>
        );
    }

    private renderSparklines(): React.ReactNode {
        return (
            <div>
                <div className="thoth-idepro-head">
                    <span>Live Memory Sparklines (2.5s poll)</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refreshProcesses()}>
                        Sample Now
                    </button>
                </div>
                <ul className="thoth-idepro-list">
                    {this.procs.map(p => {
                        const hist = this.memHistory.get(p.pid) ?? [p.memoryMb];
                        const max = Math.max(10, ...hist);
                        const w = 180;
                        const h = 36;
                        const pts = hist
                            .map((v, idx) => {
                                const x = hist.length > 1 ? (idx / (hist.length - 1)) * w : w;
                                const y = h - (v / max) * (h - 6) - 3;
                                return `${x},${y}`;
                            })
                            .join(' ');
                        return (
                            <li key={p.pid} className="thoth-idepro-card thoth-idepro-row">
                                <div>
                                    <strong>{p.name} (PID {p.pid})</strong>
                                    <div className="thoth-idepro-sub">{p.memoryMb} MB</div>
                                </div>
                                <svg width={w} height={h} className="thoth-sparkline-svg">
                                    <polyline fill="none" stroke="#2dd4bf" strokeWidth="2" points={pts} />
                                </svg>
                            </li>
                        );
                    })}
                </ul>
            </div>
        );
    }
}
