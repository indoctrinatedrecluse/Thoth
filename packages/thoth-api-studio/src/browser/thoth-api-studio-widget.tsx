import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { ThothExtensionManagerService } from '@thoth/extension-manager/lib/browser/thoth-extension-manager-service';
import {
    ApiEnvironment,
    ApiRequestSpec,
    ApiResponseResult,
    ApiStudioWorkspaceData,
    AuthMode,
    BodyMode,
    HttpMethod,
    KeyValueRow,
    ThothApiStudioBackendService
} from '../common/api-studio-protocol';

type ReqTab = 'params' | 'auth' | 'headers' | 'body';
type ResTab = 'pretty' | 'raw' | 'headers' | 'cookies' | 'curl';

@injectable()
export class ThothApiStudioWidget extends ReactWidget {
    static readonly ID = 'thoth-api-studio:widget';
    static readonly LABEL = 'API Studio';

    @inject(ThothApiStudioBackendService)
    protected readonly backend: ThothApiStudioBackendService;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private data: ApiStudioWorkspaceData = {
        collections: [],
        environments: [],
        activeEnvironmentId: '',
        history: []
    };

    private activeReq: ApiRequestSpec = this.createBlankRequest();
    private reqTab: ReqTab = 'params';
    private resTab: ResTab = 'pretty';
    private sidebarTab: 'collections' | 'history' | 'env' = 'collections';
    private sending = false;
    private response: ApiResponseResult | undefined;
    private curlPreview = '';

    @postConstruct()
    protected init(): void {
        this.id = ThothApiStudioWidget.ID;
        this.title.label = ThothApiStudioWidget.LABEL;
        this.title.caption = 'Thoth API Studio (Postman / Insomnia)';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-send';

        this.toDispose.push(this.extensionManager.onDidChange(() => this.update()));
        void this.loadInitial();
    }

    private createBlankRequest(): ApiRequestSpec {
        return {
            id: `req-${Date.now()}`,
            name: 'Untitled Request',
            method: 'GET',
            url: '{{baseUrl}}/api/health',
            params: [],
            headers: [{ id: 'h-accept', key: 'Accept', value: 'application/json', enabled: true }],
            auth: { mode: 'none' },
            bodyMode: 'none',
            bodyText: '{\n  "key": "value"\n}',
            formRows: []
        };
    }

    private isPaidAllowed(): boolean {
        const rec = this.extensionManager.getAllExtensions().find(e => e.manifest.id === '@thoth/ui-api-studio');
        return !rec || rec.status === 'active';
    }

    private getActiveEnv(): ApiEnvironment | undefined {
        return this.data.environments.find(e => e.id === this.data.activeEnvironmentId);
    }

    private async loadInitial(): Promise<void> {
        this.data = await this.backend.loadStudioData();
        const first = this.data.collections[0]?.requests[0];
        if (first) {
            this.activeReq = first;
        }
        this.curlPreview = await this.backend.buildCurlPreview(this.activeReq, this.getActiveEnv());
        this.update();
    }

    private async persist(): Promise<void> {
        await this.backend.saveStudioData(this.data);
    }

    private async sendRequest(): Promise<void> {
        this.sending = true;
        this.update();

        const env = this.getActiveEnv();
        const res = await this.backend.executeRequest(this.activeReq, env);
        this.response = res;
        this.curlPreview = res.curlCommand;
        this.sending = false;

        this.data = {
            ...this.data,
            history: [
                {
                    id: `hist-${Date.now()}`,
                    timestamp: new Date().toISOString(),
                    request: this.activeReq,
                    status: res.status,
                    durationMs: res.durationMs
                },
                ...this.data.history
            ].slice(0, 40)
        };
        await this.persist();
        this.update();
    }

    private async saveCurrentToCollection(): Promise<void> {
        const cols = [...this.data.collections];
        if (cols.length === 0) {
            cols.push({ id: 'col-default', name: 'Saved Requests', requests: [this.activeReq] });
        } else {
            const first = cols[0];
            const idx = first.requests.findIndex(r => r.id === this.activeReq.id);
            const updatedReqs = idx >= 0
                ? first.requests.map((r, i) => (i === idx ? this.activeReq : r))
                : [...first.requests, this.activeReq];
            cols[0] = { ...first, requests: updatedReqs };
        }
        this.data = { ...this.data, collections: cols };
        await this.persist();
        this.messages.info(`Saved "${this.activeReq.name}" to ${cols[0].name}.`);
        this.update();
    }

    private updateReq(patch: Partial<ApiRequestSpec>): void {
        this.activeReq = { ...this.activeReq, ...patch };
        this.update();
    }

    private renderKvEditor(rows: KeyValueRow[], onChange: (next: KeyValueRow[]) => void): React.ReactNode {
        return (
            <div className="thoth-api-kv">
                <table>
                    <thead>
                        <tr><th></th><th>Key</th><th>Value</th><th></th></tr>
                    </thead>
                    <tbody>
                        {rows.map((row, idx) => (
                            <tr key={row.id}>
                                <td>
                                    <input
                                        type="checkbox"
                                        checked={row.enabled}
                                        onChange={e => onChange(rows.map((r, i) => i === idx ? { ...r, enabled: e.target.checked } : r))}
                                    />
                                </td>
                                <td>
                                    <input
                                        className="theia-input"
                                        value={row.key}
                                        placeholder="Key"
                                        onChange={e => onChange(rows.map((r, i) => i === idx ? { ...r, key: e.target.value } : r))}
                                    />
                                </td>
                                <td>
                                    <input
                                        className="theia-input"
                                        value={row.value}
                                        placeholder="Value (supports {{var}})"
                                        onChange={e => onChange(rows.map((r, i) => i === idx ? { ...r, value: e.target.value } : r))}
                                    />
                                </td>
                                <td>
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        onClick={() => onChange(rows.filter((_, i) => i !== idx))}
                                    >
                                        ✕
                                    </button>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
                <button
                    type="button"
                    className="theia-button secondary"
                    onClick={() => onChange([...rows, { id: `kv-${Date.now()}`, key: '', value: '', enabled: true }])}
                >
                    + Add Row
                </button>
            </div>
        );
    }

    private formatResponsePretty(raw: string): string {
        try {
            return JSON.stringify(JSON.parse(raw), null, 2);
        } catch {
            return raw;
        }
    }

    protected render(): React.ReactNode {
        if (!this.isPaidAllowed()) {
            return (
                <div className="thoth-api-gated">
                    <h3>Thoth API Studio — Paid License Required</h3>
                    <p>This Postman/Insomnia-style HTTP &amp; Collection Studio is gated in Trial/Expired mode. Activate a USER, DEV, or ADMIN license via Help → License to unlock it live without restarting.</p>
                </div>
            );
        }

        const activeEnv = this.getActiveEnv();
        const statusOk = (this.response?.status ?? 0) >= 200 && (this.response?.status ?? 0) < 300;

        return (
            <div className="thoth-api-root">
                <aside className="thoth-api-sidebar">
                    <div className="thoth-api-env-bar">
                        <select
                            className="theia-select"
                            value={this.data.activeEnvironmentId}
                            onChange={async e => {
                                this.data = { ...this.data, activeEnvironmentId: e.target.value };
                                await this.persist();
                                this.update();
                            }}
                        >
                            {this.data.environments.map(env => (
                                <option key={env.id} value={env.id}>{env.name}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => {
                                this.activeReq = this.createBlankRequest();
                                this.response = undefined;
                                this.update();
                            }}
                        >
                            + New
                        </button>
                    </div>

                    <div className="thoth-api-side-tabs">
                        <button type="button" className={this.sidebarTab === 'collections' ? 'active' : ''} onClick={() => { this.sidebarTab = 'collections'; this.update(); }}>Collections</button>
                        <button type="button" className={this.sidebarTab === 'history' ? 'active' : ''} onClick={() => { this.sidebarTab = 'history'; this.update(); }}>History</button>
                        <button type="button" className={this.sidebarTab === 'env' ? 'active' : ''} onClick={() => { this.sidebarTab = 'env'; this.update(); }}>Env Vars</button>
                    </div>

                    <div className="thoth-api-side-body">
                        {this.sidebarTab === 'collections' && this.data.collections.map(col => (
                            <div key={col.id} className="thoth-api-col">
                                <div className="thoth-api-col-title">{col.name}</div>
                                {col.requests.map(req => (
                                    <div
                                        key={req.id}
                                        className={`thoth-api-req-item ${req.id === this.activeReq.id ? 'selected' : ''}`}
                                        onClick={() => {
                                            this.activeReq = req;
                                            this.update();
                                        }}
                                    >
                                        <span className={`thoth-method m-${req.method}`}>{req.method}</span>
                                        <span className="thoth-api-req-name">{req.name}</span>
                                    </div>
                                ))}
                            </div>
                        ))}

                        {this.sidebarTab === 'history' && this.data.history.map(h => (
                            <div
                                key={h.id}
                                className="thoth-api-req-item"
                                onClick={() => { this.activeReq = h.request; this.update(); }}
                            >
                                <span className={`thoth-method m-${h.request.method}`}>{h.request.method}</span>
                                <span className="thoth-api-req-name">{h.request.url}</span>
                                <span className="thoth-api-hist-meta">{h.status || 'ERR'} · {h.durationMs}ms</span>
                            </div>
                        ))}

                        {this.sidebarTab === 'env' && activeEnv && (
                            <div className="thoth-api-env-editor">
                                <h5>{activeEnv.name} Variables</h5>
                                {this.renderKvEditor(activeEnv.variables, async nextVars => {
                                    this.data = {
                                        ...this.data,
                                        environments: this.data.environments.map(e =>
                                            e.id === activeEnv.id ? { ...e, variables: nextVars } : e
                                        )
                                    };
                                    await this.persist();
                                    this.update();
                                })}
                            </div>
                        )}
                    </div>
                </aside>

                <main className="thoth-api-main">
                    <div className="thoth-api-name-row">
                        <input
                            className="theia-input thoth-api-name-input"
                            value={this.activeReq.name}
                            onChange={e => this.updateReq({ name: e.target.value })}
                        />
                        <button type="button" className="theia-button secondary" onClick={() => void this.saveCurrentToCollection()}>
                            Save to Collection
                        </button>
                    </div>

                    <div className="thoth-api-url-bar">
                        <select
                            className={`theia-select thoth-method-select m-${this.activeReq.method}`}
                            value={this.activeReq.method}
                            onChange={e => this.updateReq({ method: e.target.value as HttpMethod })}
                        >
                            {(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'] as HttpMethod[]).map(m => (
                                <option key={m} value={m}>{m}</option>
                            ))}
                        </select>
                        <input
                            className="theia-input thoth-api-url-input"
                            value={this.activeReq.url}
                            placeholder="https://api.example.com/v1/resource or {{baseUrl}}/..."
                            onChange={e => this.updateReq({ url: e.target.value })}
                            onKeyDown={e => { if (e.key === 'Enter') void this.sendRequest(); }}
                        />
                        <button
                            type="button"
                            className="theia-button thoth-api-send-btn"
                            disabled={this.sending}
                            onClick={() => void this.sendRequest()}
                        >
                            {this.sending ? 'Sending...' : 'Send'}
                        </button>
                    </div>

                    <div className="thoth-api-subtabs">
                        <button type="button" className={this.reqTab === 'params' ? 'active' : ''} onClick={() => { this.reqTab = 'params'; this.update(); }}>
                            Params ({this.activeReq.params.filter(p => p.enabled).length})
                        </button>
                        <button type="button" className={this.reqTab === 'auth' ? 'active' : ''} onClick={() => { this.reqTab = 'auth'; this.update(); }}>
                            Auth ({this.activeReq.auth.mode})
                        </button>
                        <button type="button" className={this.reqTab === 'headers' ? 'active' : ''} onClick={() => { this.reqTab = 'headers'; this.update(); }}>
                            Headers ({this.activeReq.headers.filter(h => h.enabled).length})
                        </button>
                        <button type="button" className={this.reqTab === 'body' ? 'active' : ''} onClick={() => { this.reqTab = 'body'; this.update(); }}>
                            Body ({this.activeReq.bodyMode})
                        </button>
                    </div>

                    <div className="thoth-api-req-body">
                        {this.reqTab === 'params' && this.renderKvEditor(this.activeReq.params, params => this.updateReq({ params }))}
                        {this.reqTab === 'headers' && this.renderKvEditor(this.activeReq.headers, headers => this.updateReq({ headers }))}
                        {this.reqTab === 'auth' && (
                            <div className="thoth-api-auth-panel">
                                <select
                                    className="theia-select"
                                    value={this.activeReq.auth.mode}
                                    onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, mode: e.target.value as AuthMode } })}
                                >
                                    <option value="none">No Auth</option>
                                    <option value="bearer">Bearer Token</option>
                                    <option value="basic">Basic Auth</option>
                                    <option value="apikey">API Key</option>
                                </select>
                                {this.activeReq.auth.mode === 'bearer' && (
                                    <input
                                        className="theia-input"
                                        placeholder="Bearer token or {{token}}"
                                        value={this.activeReq.auth.bearerToken ?? ''}
                                        onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, bearerToken: e.target.value } })}
                                    />
                                )}
                                {this.activeReq.auth.mode === 'basic' && (
                                    <div className="thoth-api-basic-grid">
                                        <input
                                            className="theia-input"
                                            placeholder="Username"
                                            value={this.activeReq.auth.basicUser ?? ''}
                                            onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, basicUser: e.target.value } })}
                                        />
                                        <input
                                            type="password"
                                            className="theia-input"
                                            placeholder="Password"
                                            value={this.activeReq.auth.basicPass ?? ''}
                                            onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, basicPass: e.target.value } })}
                                        />
                                    </div>
                                )}
                                {this.activeReq.auth.mode === 'apikey' && (
                                    <div className="thoth-api-basic-grid">
                                        <input
                                            className="theia-input"
                                            placeholder="Key Name (e.g. X-API-Key)"
                                            value={this.activeReq.auth.apiKeyName ?? ''}
                                            onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, apiKeyName: e.target.value } })}
                                        />
                                        <input
                                            className="theia-input"
                                            placeholder="Key Value"
                                            value={this.activeReq.auth.apiKeyValue ?? ''}
                                            onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, apiKeyValue: e.target.value } })}
                                        />
                                        <select
                                            className="theia-select"
                                            value={this.activeReq.auth.apiKeyIn ?? 'header'}
                                            onChange={e => this.updateReq({ auth: { ...this.activeReq.auth, apiKeyIn: e.target.value as 'header' | 'query' } })}
                                        >
                                            <option value="header">Header</option>
                                            <option value="query">Query Param</option>
                                        </select>
                                    </div>
                                )}
                            </div>
                        )}
                        {this.reqTab === 'body' && (
                            <div className="thoth-api-body-panel">
                                <div className="thoth-api-body-modes">
                                    {(['none', 'json', 'raw', 'urlencoded'] as BodyMode[]).map(bm => (
                                        <label key={bm}>
                                            <input
                                                type="radio"
                                                name="thoth-body-mode"
                                                checked={this.activeReq.bodyMode === bm}
                                                onChange={() => this.updateReq({ bodyMode: bm })}
                                            />
                                            {bm}
                                        </label>
                                    ))}
                                    {this.activeReq.bodyMode === 'json' && (
                                        <button
                                            type="button"
                                            className="theia-button secondary"
                                            onClick={() => {
                                                try {
                                                    this.updateReq({ bodyText: JSON.stringify(JSON.parse(this.activeReq.bodyText), null, 2) });
                                                } catch {
                                                    this.messages.warn('Body is not valid JSON.');
                                                }
                                            }}
                                        >
                                            Prettify JSON
                                        </button>
                                    )}
                                </div>
                                {(this.activeReq.bodyMode === 'json' || this.activeReq.bodyMode === 'raw') && (
                                    <textarea
                                        className="theia-input thoth-api-editor"
                                        value={this.activeReq.bodyText}
                                        onChange={e => this.updateReq({ bodyText: e.target.value })}
                                    />
                                )}
                                {this.activeReq.bodyMode === 'urlencoded' && this.renderKvEditor(this.activeReq.formRows, formRows => this.updateReq({ formRows }))}
                            </div>
                        )}
                    </div>

                    <div className="thoth-api-response-pane">
                        <div className="thoth-api-res-header">
                            <div className="thoth-api-subtabs">
                                <button type="button" className={this.resTab === 'pretty' ? 'active' : ''} onClick={() => { this.resTab = 'pretty'; this.update(); }}>Pretty</button>
                                <button type="button" className={this.resTab === 'raw' ? 'active' : ''} onClick={() => { this.resTab = 'raw'; this.update(); }}>Raw</button>
                                <button type="button" className={this.resTab === 'headers' ? 'active' : ''} onClick={() => { this.resTab = 'headers'; this.update(); }}>
                                    Headers ({Object.keys(this.response?.headers ?? {}).length})
                                </button>
                                <button type="button" className={this.resTab === 'cookies' ? 'active' : ''} onClick={() => { this.resTab = 'cookies'; this.update(); }}>
                                    Cookies ({this.response?.cookies.length ?? 0})
                                </button>
                                <button
                                    type="button"
                                    className={this.resTab === 'curl' ? 'active' : ''}
                                    onClick={async () => {
                                        this.curlPreview = await this.backend.buildCurlPreview(this.activeReq, activeEnv);
                                        this.resTab = 'curl';
                                        this.update();
                                    }}
                                >
                                    cURL
                                </button>
                            </div>
                            {this.response && (
                                <div className="thoth-api-res-metrics">
                                    <span className={`thoth-api-status ${statusOk ? 'ok' : 'err'}`}>
                                        {this.response.status} {this.response.statusText}
                                    </span>
                                    <span>{this.response.durationMs} ms</span>
                                    <span>{this.response.sizeBytes} B</span>
                                </div>
                            )}
                        </div>

                        <div className="thoth-api-res-body">
                            {this.resTab === 'curl' && <pre className="thoth-api-pre">{this.curlPreview || this.response?.curlCommand || ''}</pre>}
                            {this.resTab !== 'curl' && !this.response && (
                                <p className="thoth-api-empty">Send a request to inspect status, timing, headers, cookies, and formatted JSON.</p>
                            )}
                            {this.response && this.resTab === 'pretty' && (
                                <pre className="thoth-api-pre">
                                    {this.response.error ?? this.formatResponsePretty(this.response.body)}
                                </pre>
                            )}
                            {this.response && this.resTab === 'raw' && (
                                <pre className="thoth-api-pre">{this.response.error ?? this.response.body}</pre>
                            )}
                            {this.response && this.resTab === 'headers' && (
                                <table className="thoth-api-table">
                                    <tbody>
                                        {Object.entries(this.response.headers).map(([k, v]) => (
                                            <tr key={k}><td><strong>{k}</strong></td><td>{v}</td></tr>
                                        ))}
                                    </tbody>
                                </table>
                            )}
                            {this.response && this.resTab === 'cookies' && (
                                this.response.cookies.length === 0
                                    ? <p className="thoth-api-empty">No Set-Cookie headers returned.</p>
                                    : (
                                        <table className="thoth-api-table">
                                            <thead><tr><th>Name</th><th>Value</th><th>Attributes</th></tr></thead>
                                            <tbody>
                                                {this.response.cookies.map((c, i) => (
                                                    <tr key={i}><td>{c.name}</td><td>{c.value}</td><td>{c.attributes}</td></tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    )
                            )}
                        </div>
                    </div>
                </main>
            </div>
        );
    }
}
