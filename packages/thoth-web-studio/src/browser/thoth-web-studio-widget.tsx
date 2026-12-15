import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { EditorManager } from '@theia/editor/lib/browser';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothExtensionManagerService } from '@thoth/extension-manager/lib/browser/thoth-extension-manager-service';
import { ThothNotificationsEngine } from '@thoth/notifications/lib/browser/thoth-notifications-engine';
import {
    DiscoveredEndpoint,
    LiveReloadStatus,
    RestResponsePayload,
    TestRunSummary,
    ThothWebStudioBackendService
} from '../common/web-studio-protocol';

export type WebStudioTab = 'browser' | 'hotwire' | 'endpoints' | 'tests';
type ViewportPreset = 'desktop' | 'tablet' | 'mobile';

@injectable()
export class ThothWebStudioWidget extends ReactWidget {
    static readonly ID = 'thoth-web-studio:widget';
    static readonly LABEL = 'Web & Full-Stack Studio';

    @inject(ThothWebStudioBackendService)
    protected readonly backend: ThothWebStudioBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    @inject(ThothNotificationsEngine)
    protected readonly notifications: ThothNotificationsEngine;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private activeTab: WebStudioTab = 'browser';
    private browserUrl = 'http://localhost:8080';
    private urlInput = 'http://localhost:8080';
    private viewport: ViewportPreset = 'desktop';
    private webviewEl: (HTMLElement & {
        src?: string;
        reload?: () => void;
        goBack?: () => void;
        goForward?: () => void;
    }) | null = null;
    private reloadWs: WebSocket | undefined;

    private liveStatus: LiveReloadStatus = {
        running: false,
        port: 0,
        wsUrl: '',
        snippetScriptUrl: '',
        projectKind: 'static-web',
        reloadCount: 0
    };

    private endpoints: DiscoveredEndpoint[] = [];
    private restMethod = 'GET';
    private restUrl = 'http://localhost:8080/api/health';
    private restBody = '{\n  "sample": true\n}';
    private restResponse: RestResponsePayload | undefined;
    private javaDtoInput = 'public record UserDto(Long id, String username, String email, boolean active) {}';
    private generatedTs = '';

    private testSummary: TestRunSummary | undefined;
    private runningTests = false;

    @postConstruct()
    protected init(): void {
        this.id = ThothWebStudioWidget.ID;
        this.title.label = ThothWebStudioWidget.LABEL;
        this.title.caption = 'Thoth Web & Full-Stack Studio';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-globe';

        this.toDispose.pushAll([
            this.extensionManager.onDidChange(() => this.update()),
            { dispose: () => this.closeWs() }
        ]);
        void this.refreshLiveStatus();
    }

    setTab(tab: WebStudioTab): void {
        this.activeTab = tab;
        if (tab === 'endpoints' && this.endpoints.length === 0) {
            void this.scanEndpoints();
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

    private async refreshLiveStatus(): Promise<void> {
        this.liveStatus = await this.backend.getLiveReloadStatus();
        this.syncWsClient();
        this.update();
    }

    private closeWs(): void {
        if (this.reloadWs) {
            this.reloadWs.close();
            this.reloadWs = undefined;
        }
    }

    private syncWsClient(): void {
        this.closeWs();
        if (!this.liveStatus.running || !this.liveStatus.wsUrl) {
            return;
        }
        try {
            const ws = new WebSocket(this.liveStatus.wsUrl);
            ws.onmessage = ev => {
                try {
                    const data = JSON.parse(String(ev.data)) as { type?: string };
                    if (data.type === 'reload' || data.type === 'css-swap') {
                        this.webviewEl?.reload?.();
                        void this.backend.getLiveReloadStatus().then(s => {
                            this.liveStatus = s;
                            this.update();
                        });
                    }
                } catch {
                    // Ignore malformed WS message
                }
            };
            this.reloadWs = ws;
        } catch {
            // Non-fatal WS connect error
        }
    }

    private async toggleLiveReload(): Promise<void> {
        const ws = this.getWorkspacePath();
        if (!ws) {
            this.messages.warn('Open a Java or JS workspace first to start Live Reload.');
            return;
        }
        this.liveStatus = this.liveStatus.running
            ? await this.backend.stopLiveReload()
            : await this.backend.startLiveReload(ws);
        this.syncWsClient();
        this.update();
    }

    private async scanEndpoints(): Promise<void> {
        const ws = this.getWorkspacePath();
        if (!ws) return;
        this.endpoints = await this.backend.scanEndpoints(ws);
        this.update();
    }

    private async sendRest(): Promise<void> {
        this.restResponse = await this.backend.executeRestRequest({
            method: this.restMethod,
            url: this.restUrl,
            headers: { 'Content-Type': 'application/json' },
            body: ['GET', 'HEAD'].includes(this.restMethod) ? undefined : this.restBody
        });
        this.update();
    }

    private async runTests(): Promise<void> {
        const ws = this.getWorkspacePath();
        if (!ws) {
            this.messages.warn('Open a workspace first to run tests.');
            return;
        }
        this.runningTests = true;
        this.update();
        this.testSummary = await this.backend.runWorkspaceTests(ws);
        this.runningTests = false;
        this.update();
    }

    private attachWebviewRef = (el: HTMLElement | null): void => {
        if (!el || this.webviewEl === el) {
            return;
        }
        this.webviewEl = el as HTMLElement & {
            src?: string;
            reload?: () => void;
            goBack?: () => void;
            goForward?: () => void;
        };
        el.addEventListener('console-message', (ev: Event) => {
            const ce = ev as CustomEvent & { level?: number; message?: string };
            if ((ce.level ?? 0) >= 2 && ce.message) {
                this.notifications.notify({
                    title: 'Internal Browser Console Error',
                    detail: ce.message,
                    severity: 'warning',
                    source: 'Thoth Browser'
                });
            }
        });
        el.addEventListener('did-fail-load', (ev: Event) => {
            const fe = ev as CustomEvent & { errorDescription?: string; validatedURL?: string };
            if (fe.errorDescription && fe.errorDescription !== 'ERR_ABORTED') {
                this.notifications.notify({
                    title: 'Browser Load Failed',
                    detail: `${fe.validatedURL ?? this.browserUrl}: ${fe.errorDescription}`,
                    severity: 'warning',
                    source: 'Thoth Browser'
                });
            }
        });
    };

    private renderGatedCard(title: string): React.ReactNode {
        return (
            <div className="thoth-ws-gated">
                <h4>{title} — Paid License Required</h4>
                <p>This UI Studio is gated in Trial/Expired mode. Activate a USER, DEV, or ADMIN license via Help → License to unlock it live without restarting.</p>
            </div>
        );
    }

    protected render(): React.ReactNode {
        return (
            <div className="thoth-ws-root">
                <div className="thoth-ws-tabs">
                    <button type="button" className={this.activeTab === 'browser' ? 'active' : ''} onClick={() => this.setTab('browser')}>
                        Internal Browser
                    </button>
                    <button type="button" className={this.activeTab === 'hotwire' ? 'active' : ''} onClick={() => this.setTab('hotwire')}>
                        Live Reload ({this.liveStatus.running ? 'ON' : 'OFF'})
                    </button>
                    <button type="button" className={this.activeTab === 'endpoints' ? 'active' : ''} onClick={() => this.setTab('endpoints')}>
                        Endpoints &amp; DTO
                    </button>
                    <button type="button" className={this.activeTab === 'tests' ? 'active' : ''} onClick={() => this.setTab('tests')}>
                        Test Explorer
                    </button>
                </div>

                {this.activeTab === 'browser' && (
                    !this.isPaidAllowed('@thoth/ui-browser')
                        ? this.renderGatedCard('Thoth Internal Chromium Browser')
                        : (
                            <div className="thoth-ws-browser">
                                <div className="thoth-ws-toolbar">
                                    <button type="button" className="theia-button secondary" onClick={() => this.webviewEl?.goBack?.()}>◀</button>
                                    <button type="button" className="theia-button secondary" onClick={() => this.webviewEl?.goForward?.()}>▶</button>
                                    <button type="button" className="theia-button secondary" onClick={() => this.webviewEl?.reload?.()}>↻</button>
                                    <input
                                        className="theia-input thoth-ws-url"
                                        value={this.urlInput}
                                        onChange={e => { this.urlInput = e.target.value; this.update(); }}
                                        onKeyDown={e => {
                                            if (e.key === 'Enter') {
                                                this.browserUrl = this.urlInput.includes('://') ? this.urlInput : `http://${this.urlInput}`;
                                                this.update();
                                            }
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="theia-button"
                                        onClick={() => {
                                            this.browserUrl = this.urlInput.includes('://') ? this.urlInput : `http://${this.urlInput}`;
                                            this.update();
                                        }}
                                    >
                                        Go
                                    </button>
                                    <select
                                        className="theia-select"
                                        value={this.viewport}
                                        onChange={e => { this.viewport = e.target.value as ViewportPreset; this.update(); }}
                                    >
                                        <option value="desktop">Desktop (100%)</option>
                                        <option value="tablet">Tablet (768px)</option>
                                        <option value="mobile">Mobile (390px)</option>
                                    </select>
                                </div>
                                <div className={`thoth-ws-viewport thoth-vp-${this.viewport}`}>
                                    {React.createElement('webview', {
                                        ref: this.attachWebviewRef,
                                        src: this.browserUrl,
                                        className: 'thoth-ws-webview'
                                    })}
                                </div>
                            </div>
                        )
                )}

                {this.activeTab === 'hotwire' && (
                    <div className="thoth-ws-panel">
                        <div className="thoth-ws-toolbar">
                            <button type="button" className="theia-button" onClick={() => void this.toggleLiveReload()}>
                                {this.liveStatus.running ? 'Stop Live Reload' : 'Start Live Reload'}
                            </button>
                            <button
                                type="button"
                                className="theia-button secondary"
                                disabled={!this.liveStatus.running}
                                onClick={() => void this.backend.triggerManualReload('manual').then(s => { this.liveStatus = s; this.update(); })}
                            >
                                Broadcast Reload
                            </button>
                        </div>
                        <div className="thoth-ws-card">
                            <p><strong>Status:</strong> {this.liveStatus.running ? `Running on port ${this.liveStatus.port}` : 'Stopped'}</p>
                            <p><strong>Detected Stack:</strong> {this.liveStatus.projectKind}</p>
                            <p><strong>Reloads Fired:</strong> {this.liveStatus.reloadCount}</p>
                            <p><strong>Last Event:</strong> {this.liveStatus.lastEvent ?? 'None'}</p>
                            {this.liveStatus.lastRebuildOutput && (
                                <pre className="thoth-ws-pre">{this.liveStatus.lastRebuildOutput}</pre>
                            )}
                            {this.liveStatus.running && (
                                <p>
                                    <strong>HTML Hotwire Script:</strong>{' '}
                                    <code>{`<script src="${this.liveStatus.snippetScriptUrl}"></script>`}</code>
                                </p>
                            )}
                        </div>
                    </div>
                )}

                {this.activeTab === 'endpoints' && (
                    !this.isPaidAllowed('@thoth/ui-endpoint-studio')
                        ? this.renderGatedCard('Full-Stack Endpoint & DTO Studio')
                        : (
                            <div className="thoth-ws-panel">
                                <div className="thoth-ws-toolbar">
                                    <button type="button" className="theia-button" onClick={() => void this.scanEndpoints()}>
                                        Scan Workspace Routes ({this.endpoints.length})
                                    </button>
                                </div>
                                <div className="thoth-ws-split">
                                    <div className="thoth-ws-card">
                                        <h4>Discovered Endpoints</h4>
                                        {this.endpoints.length === 0 ? <p className="thoth-ws-muted">No Spring, Express, or Next.js routes scanned yet.</p> : (
                                            <ul className="thoth-ws-list">
                                                {this.endpoints.map((ep, idx) => (
                                                    <li key={idx} onClick={() => {
                                                        this.restMethod = ep.method === 'ALL' ? 'GET' : ep.method;
                                                        this.restUrl = `http://localhost:8080${ep.path.startsWith('/') ? ep.path : '/' + ep.path}`;
                                                        this.update();
                                                    }}>
                                                        <span className="thoth-ws-badge">{ep.method}</span>
                                                        <span>{ep.path}</span>
                                                        <button
                                                            type="button"
                                                            className="theia-button secondary"
                                                            onClick={e => {
                                                                e.stopPropagation();
                                                                void this.editorManager.open(URI.fromFilePath(ep.sourceFile), { selection: { start: { line: ep.line - 1, character: 0 } } });
                                                            }}
                                                        >
                                                            Open
                                                        </button>
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </div>
                                    <div className="thoth-ws-card">
                                        <h4>REST Client</h4>
                                        <div className="thoth-ws-toolbar">
                                            <select className="theia-select" value={this.restMethod} onChange={e => { this.restMethod = e.target.value; this.update(); }}>
                                                <option>GET</option><option>POST</option><option>PUT</option><option>DELETE</option><option>PATCH</option>
                                            </select>
                                            <input className="theia-input thoth-ws-url" value={this.restUrl} onChange={e => { this.restUrl = e.target.value; this.update(); }} />
                                            <button type="button" className="theia-button" onClick={() => void this.sendRest()}>Send</button>
                                        </div>
                                        {!['GET', 'HEAD'].includes(this.restMethod) && (
                                            <textarea className="theia-input thoth-ws-textarea" value={this.restBody} onChange={e => { this.restBody = e.target.value; this.update(); }} />
                                        )}
                                        {this.restResponse && (
                                            <pre className="thoth-ws-pre">
                                                {`HTTP ${this.restResponse.status} ${this.restResponse.statusText} (${this.restResponse.durationMs}ms)\n` +
                                                    (this.restResponse.error ?? this.restResponse.body.slice(0, 4000))}
                                            </pre>
                                        )}
                                    </div>
                                </div>
                                <div className="thoth-ws-card">
                                    <h4>Java DTO → TypeScript Client Generator</h4>
                                    <textarea className="theia-input thoth-ws-textarea" value={this.javaDtoInput} onChange={e => { this.javaDtoInput = e.target.value; this.update(); }} />
                                    <button
                                        type="button"
                                        className="theia-button"
                                        onClick={async () => {
                                            this.generatedTs = await this.backend.generateTsClientFromJavaDto(this.javaDtoInput);
                                            this.update();
                                        }}
                                    >
                                        Generate TypeScript Client
                                    </button>
                                    {this.generatedTs && <pre className="thoth-ws-pre">{this.generatedTs}</pre>}
                                </div>
                            </div>
                        )
                )}

                {this.activeTab === 'tests' && (
                    !this.isPaidAllowed('@thoth/ui-test-explorer')
                        ? this.renderGatedCard('Unified Java & JS Test Explorer')
                        : (
                            <div className="thoth-ws-panel">
                                <div className="thoth-ws-toolbar">
                                    <button type="button" className="theia-button" disabled={this.runningTests} onClick={() => void this.runTests()}>
                                        {this.runningTests ? 'Running Tests...' : 'Run All Workspace Tests'}
                                    </button>
                                </div>
                                {this.testSummary && (
                                    <div className="thoth-ws-card">
                                        <p>
                                            <strong>Runner:</strong> {this.testSummary.runner} |{' '}
                                            <strong>Total:</strong> {this.testSummary.total} |{' '}
                                            <span className="thoth-ws-pass">Passed: {this.testSummary.passed}</span> |{' '}
                                            <span className="thoth-ws-fail">Failed: {this.testSummary.failed}</span> |{' '}
                                            <span>Duration: {this.testSummary.durationMs}ms</span>
                                        </p>
                                        <ul className="thoth-ws-list">
                                            {this.testSummary.cases.map((tc, i) => (
                                                <li key={i}>
                                                    <span className={`thoth-ws-badge ${tc.status}`}>{tc.status.toUpperCase()}</span>
                                                    <span>{tc.suite} › {tc.name} ({tc.durationMs}ms)</span>
                                                </li>
                                            ))}
                                        </ul>
                                        {this.testSummary.rawOutput && <pre className="thoth-ws-pre">{this.testSummary.rawOutput}</pre>}
                                    </div>
                                )}
                            </div>
                        )
                )}
            </div>
        );
    }
}
