import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothExtensionManagerService } from '@thoth/extension-manager/lib/browser/thoth-extension-manager-service';
import {
    DbDialect,
    DbQueryResult,
    DockerStatusResult,
    ThothInfraStudioBackendService
} from '../common/infra-studio-protocol';

@injectable()
export class ThothInfraStudioWidget extends ReactWidget {
    static readonly ID = 'thoth-infra-studio:widget';
    static readonly LABEL = 'Database & Docker Studio';

    @inject(ThothInfraStudioBackendService)
    protected readonly backend: ThothInfraStudioBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    private tab: 'db' | 'docker' = 'db';
    private dialect: DbDialect = 'sqlite';
    private dbTarget = ':memory:';
    private sqlInput = "SELECT name, sql FROM sqlite_master WHERE type='table';";
    private tables: string[] = [];
    private dbResult: DbQueryResult | undefined;

    private dockerStatus: DockerStatusResult | undefined;
    private dockerLogs = '';

    @postConstruct()
    protected init(): void {
        this.id = ThothInfraStudioWidget.ID;
        this.title.label = ThothInfraStudioWidget.LABEL;
        this.title.caption = 'Database & SQL + Docker & Compose Studio';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-database';

        this.toDispose.push(this.extensionManager.onDidChange(() => this.update()));
        void this.detectDefaults();
    }

    setTab(tab: 'db' | 'docker'): void {
        this.tab = tab;
        if (tab === 'docker') {
            void this.refreshDocker();
        }
        this.update();
    }

    private getWorkspacePath(): string {
        return this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
    }

    private isPaidAllowed(extId: string): boolean {
        const rec = this.extensionManager.getAllExtensions().find(e => e.manifest.id === extId);
        return !rec || rec.status === 'active';
    }

    private async detectDefaults(): Promise<void> {
        const hint = await this.backend.detectDbConnectionHint(this.getWorkspacePath());
        this.dialect = hint.dialect;
        this.dbTarget = hint.target;
        if (hint.dialect === 'sqlite') {
            this.tables = await this.backend.listSqliteTables(this.dbTarget);
        }
        this.update();
    }

    private async runSql(): Promise<void> {
        this.dbResult = await this.backend.executeSql(this.dialect, this.dbTarget, this.sqlInput);
        if (this.dialect === 'sqlite') {
            this.tables = await this.backend.listSqliteTables(this.dbTarget);
        }
        this.update();
    }

    private async refreshDocker(): Promise<void> {
        this.dockerStatus = await this.backend.getDockerStatus(this.getWorkspacePath());
        this.update();
    }

    protected render(): React.ReactNode {
        return (
            <div className="thoth-infra-root">
                <div className="thoth-infra-tabs">
                    <button type="button" className={this.tab === 'db' ? 'active' : ''} onClick={() => this.setTab('db')}>
                        Database &amp; SQL
                    </button>
                    <button type="button" className={this.tab === 'docker' ? 'active' : ''} onClick={() => this.setTab('docker')}>
                        Docker &amp; Compose
                    </button>
                </div>

                {this.tab === 'db' && (
                    !this.isPaidAllowed('@thoth/ui-db-studio')
                        ? (
                            <div className="thoth-infra-gated">
                                <h4>Database &amp; SQL Studio — Paid License Required</h4>
                                <p>Activate a USER, DEV, or ADMIN license via Help → License to unlock live SQL querying and schema browsing.</p>
                            </div>
                        )
                        : (
                            <div className="thoth-infra-panel">
                                <div className="thoth-infra-row">
                                    <select className="theia-select" value={this.dialect} onChange={e => { this.dialect = e.target.value as DbDialect; this.update(); }}>
                                        <option value="sqlite">SQLite (built-in)</option>
                                        <option value="postgres">PostgreSQL (psql)</option>
                                        <option value="mysql">MySQL (mysql)</option>
                                    </select>
                                    <input className="theia-input thoth-infra-grow" value={this.dbTarget} onChange={e => { this.dbTarget = e.target.value; this.update(); }} />
                                    <button type="button" className="theia-button" onClick={() => void this.runSql()}>Execute SQL</button>
                                </div>
                                {this.tables.length > 0 && (
                                    <div className="thoth-infra-tables">
                                        {this.tables.map(t => (
                                            <button
                                                key={t}
                                                type="button"
                                                className="theia-button secondary"
                                                onClick={() => {
                                                    this.sqlInput = `SELECT * FROM "${t}" LIMIT 50;`;
                                                    void this.runSql();
                                                }}
                                            >
                                                {t}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <textarea className="theia-input thoth-infra-sql" value={this.sqlInput} onChange={e => { this.sqlInput = e.target.value; this.update(); }} />
                                {this.dbResult && (
                                    <div className="thoth-infra-card">
                                        {this.dbResult.error ? (
                                            <pre className="thoth-infra-err">{this.dbResult.error}</pre>
                                        ) : (
                                            <>
                                                <div className="thoth-infra-meta">{this.dbResult.rowCount} row(s) in {this.dbResult.durationMs}ms</div>
                                                <div className="thoth-infra-table-wrap">
                                                    <table className="thoth-infra-table">
                                                        <thead>
                                                            <tr>{this.dbResult.columns.map(c => <th key={c}>{c}</th>)}</tr>
                                                        </thead>
                                                        <tbody>
                                                            {this.dbResult.rows.map((r, i) => (
                                                                <tr key={i}>
                                                                    {this.dbResult!.columns.map(c => <td key={c}>{String(r[c] ?? '')}</td>)}
                                                                </tr>
                                                            ))}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        )
                )}

                {this.tab === 'docker' && (
                    !this.isPaidAllowed('@thoth/ui-docker-studio')
                        ? (
                            <div className="thoth-infra-gated">
                                <h4>Docker &amp; Compose Studio — Paid License Required</h4>
                                <p>Activate a USER, DEV, or ADMIN license via Help → License to manage containers and Compose stacks.</p>
                            </div>
                        )
                        : (
                            <div className="thoth-infra-panel">
                                <div className="thoth-infra-row">
                                    <button type="button" className="theia-button" onClick={() => void this.refreshDocker()}>Refresh Containers</button>
                                    {this.dockerStatus?.hasComposeFile && (
                                        <>
                                            <button
                                                type="button"
                                                className="theia-button secondary"
                                                onClick={async () => {
                                                    this.dockerLogs = await this.backend.runDockerCompose(this.getWorkspacePath(), 'up');
                                                    await this.refreshDocker();
                                                }}
                                            >
                                                Compose Up -d
                                            </button>
                                            <button
                                                type="button"
                                                className="theia-button secondary"
                                                onClick={async () => {
                                                    this.dockerLogs = await this.backend.runDockerCompose(this.getWorkspacePath(), 'down');
                                                    await this.refreshDocker();
                                                }}
                                            >
                                                Compose Down
                                            </button>
                                        </>
                                    )}
                                </div>
                                {this.dockerStatus && !this.dockerStatus.available && (
                                    <div className="thoth-infra-card">Docker unavailable: {this.dockerStatus.error}</div>
                                )}
                                {this.dockerStatus?.containers.map(c => (
                                    <div key={c.id} className="thoth-infra-card thoth-infra-container">
                                        <div>
                                            <strong>{c.name}</strong> ({c.image}) — <span className={`thoth-c-state ${c.state}`}>{c.status}</span>
                                        </div>
                                        <div className="thoth-infra-row">
                                            <button type="button" className="theia-button secondary" onClick={async () => { await this.backend.controlDockerContainer(c.id, 'start'); await this.refreshDocker(); }}>Start</button>
                                            <button type="button" className="theia-button secondary" onClick={async () => { await this.backend.controlDockerContainer(c.id, 'stop'); await this.refreshDocker(); }}>Stop</button>
                                            <button type="button" className="theia-button secondary" onClick={async () => { this.dockerLogs = await this.backend.getDockerContainerLogs(c.id); this.update(); }}>Logs</button>
                                        </div>
                                    </div>
                                ))}
                                {this.dockerLogs && <pre className="thoth-infra-pre">{this.dockerLogs}</pre>}
                            </div>
                        )
                )}
            </div>
        );
    }
}
