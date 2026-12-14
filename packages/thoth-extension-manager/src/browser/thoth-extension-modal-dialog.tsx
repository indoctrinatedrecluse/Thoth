import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';
import { ThothExtensionManagerService } from './thoth-extension-manager-service';
import { ThothExtensionRecord } from '../common/extension-types';

type ModalTab = 'extensions' | 'conflicts' | 'compilers';

@injectable()
export class ThothExtensionModalDialog extends AbstractDialog<void> {
    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    private reactRoot: ReactDOMClient.Root | undefined;
    private activeTab: ModalTab = 'extensions';
    private searchQuery = '';
    private scanning = false;

    constructor() {
        super({
            title: 'Thoth Extension Sanctuary'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    @postConstruct()
    protected init(): void {
        this.toDispose.push(
            this.extensionManager.onDidChange(() => this.renderContent())
        );
    }

    get value(): void {
        return undefined;
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        this.renderContent();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }
        const extensions = this.extensionManager.getAllExtensions();
        const conflicts = this.extensionManager.getConflicts();
        const compilers = this.extensionManager.getDetectedCompilers();

        const filtered = extensions.filter(r => {
            if (!this.searchQuery.trim()) {
                return true;
            }
            const q = this.searchQuery.toLowerCase();
            return (
                r.manifest.name.toLowerCase().includes(q) ||
                r.manifest.id.toLowerCase().includes(q) ||
                r.manifest.kind.toLowerCase().includes(q)
            );
        });

        this.reactRoot.render(
            <div className="thoth-ext-modal">
                <div className="thoth-ext-modal-tabs">
                    <button
                        type="button"
                        className={`thoth-ext-tab ${this.activeTab === 'extensions' ? 'is-active' : ''}`}
                        onClick={() => {
                            this.activeTab = 'extensions';
                            this.renderContent();
                        }}
                    >
                        Extensions ({extensions.length})
                    </button>
                    <button
                        type="button"
                        className={`thoth-ext-tab ${this.activeTab === 'conflicts' ? 'is-active' : ''}`}
                        onClick={() => {
                            this.activeTab = 'conflicts';
                            this.renderContent();
                        }}
                    >
                        Conflict Resolution ({conflicts.length})
                    </button>
                    <button
                        type="button"
                        className={`thoth-ext-tab ${this.activeTab === 'compilers' ? 'is-active' : ''}`}
                        onClick={() => {
                            this.activeTab = 'compilers';
                            this.renderContent();
                        }}
                    >
                        Detected Compilers ({compilers.length})
                    </button>
                </div>

                {this.activeTab === 'extensions' && (
                    <div className="thoth-ext-modal-body">
                        <input
                            type="text"
                            className="theia-input thoth-ext-search"
                            placeholder="Filter extensions by name, ID, or kind..."
                            value={this.searchQuery}
                            onChange={e => {
                                this.searchQuery = e.target.value;
                                this.renderContent();
                            }}
                        />
                        {filtered.length === 0 ? (
                            <p className="thoth-ext-empty">No matching extensions registered.</p>
                        ) : (
                            <ul className="thoth-ext-list">
                                {filtered.map(rec => this.renderExtensionCard(rec))}
                            </ul>
                        )}
                    </div>
                )}

                {this.activeTab === 'conflicts' && (
                    <div className="thoth-ext-modal-body">
                        {conflicts.length === 0 ? (
                            <p className="thoth-ext-empty">
                                No parser or file-extension conflicts detected across active extensions.
                            </p>
                        ) : (
                            <ul className="thoth-ext-list">
                                {conflicts.map(conflict => (
                                    <li key={conflict.target} className="thoth-ext-card">
                                        <div className="thoth-ext-card-top">
                                            <span className="thoth-ext-name">Target: {conflict.target}</span>
                                            <span className="thoth-ext-badge thoth-ext-badge--active">
                                                Winner: {conflict.winnerExtensionId} ({conflict.strategy})
                                            </span>
                                        </div>
                                        <p className="thoth-ext-desc">
                                            {conflict.hasDifferentParserModes
                                                ? 'Competing parser modes detected. Select preferred provider:'
                                                : 'Multiple extensions target this file type:'}
                                        </p>
                                        <div className="thoth-ext-conflict-choices">
                                            {conflict.contenders.map(c => (
                                                <button
                                                    key={c.extensionId}
                                                    type="button"
                                                    className={`theia-button ${c.extensionId === conflict.winnerExtensionId ? '' : 'secondary'}`}
                                                    onClick={() => this.extensionManager.setPreferredExtensionForTarget(conflict.target, c.extensionId)}
                                                >
                                                    {c.extensionName} ({c.rule.parserMode}, p={c.rule.priority})
                                                </button>
                                            ))}
                                            {conflict.strategy === 'manual-override' && (
                                                <button
                                                    type="button"
                                                    className="theia-button secondary"
                                                    onClick={() => this.extensionManager.clearPreferredExtensionForTarget(conflict.target)}
                                                >
                                                    Reset Override
                                                </button>
                                            )}
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}

                {this.activeTab === 'compilers' && (
                    <div className="thoth-ext-modal-body">
                        <div className="thoth-ext-toolbar">
                            <span>Scanning OS PATH &amp; toolchain environment variables</span>
                            <button
                                type="button"
                                className="theia-button"
                                disabled={this.scanning}
                                onClick={async () => {
                                    this.scanning = true;
                                    this.renderContent();
                                    await this.extensionManager.refreshCompilers();
                                    this.scanning = false;
                                    this.renderContent();
                                }}
                            >
                                {this.scanning ? 'Scanning...' : 'Re-scan PATH'}
                            </button>
                        </div>
                        {compilers.length === 0 ? (
                            <p className="thoth-ext-empty">
                                No compilers detected on PATH yet. Click Re-scan PATH or check your environment.
                            </p>
                        ) : (
                            <ul className="thoth-ext-list">
                                {compilers.map(c => (
                                    <li key={`${c.probeId}:${c.executablePath}`} className="thoth-ext-card">
                                        <div className="thoth-ext-card-top">
                                            <span className="thoth-ext-name">{c.name}</span>
                                            <span className="thoth-ext-badge thoth-ext-badge--active">{c.source}</span>
                                        </div>
                                        <div className="thoth-ext-meta">
                                            <code>{c.executablePath}</code>
                                        </div>
                                        <p className="thoth-ext-desc">{c.version}</p>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                )}
            </div>
        );
    }

    private renderExtensionCard(rec: ThothExtensionRecord): React.ReactNode {
        const { manifest } = rec;
        const tier = manifest.licensePolicy?.tier ?? 'free';

        return (
            <li key={manifest.id} className="thoth-ext-card">
                <div className="thoth-ext-card-top">
                    <span className="thoth-ext-name">{manifest.name}</span>
                    <div className="thoth-ext-badges">
                        <span className="thoth-ext-badge thoth-ext-badge--tier">{tier}</span>
                        <span className={`thoth-ext-badge thoth-ext-badge--${rec.status}`}>
                            {rec.status}
                        </span>
                    </div>
                </div>
                <div className="thoth-ext-meta">
                    <code>{manifest.id} v{manifest.version}</code>
                    <span>{manifest.kind} &bull; {manifest.source}</span>
                </div>
                <p className="thoth-ext-desc">{manifest.description}</p>
                {rec.loadDurationMs !== undefined && rec.status === 'active' && (
                    <div className="thoth-ext-telemetry">Loaded in {rec.loadDurationMs}ms</div>
                )}
                {rec.blockedReason && (
                    <div className="thoth-ext-error">License Gate: {rec.blockedReason}</div>
                )}
                {rec.error && (
                    <div className="thoth-ext-error">Error: {rec.error}</div>
                )}
                <div className="thoth-ext-actions">
                    <button
                        type="button"
                        className="theia-button secondary"
                        onClick={() => void this.extensionManager.toggleExtension(manifest.id)}
                    >
                        {rec.status === 'active' ? 'Disable' : 'Enable'}
                    </button>
                </div>
            </li>
        );
    }
}
