import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable } from '@theia/core/shared/inversify';
import { Emitter } from '@theia/core/lib/common';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';
import {
    AiProviderId,
    ConnectionTestResult,
    DEFAULT_AI_PROVIDERS,
    StoredProviderSecret,
    ThothAiCoreBackendService
} from '../common/ai-types';

interface ProviderRowState {
    apiKey: string;
    customEndpoint: string;
    revealed: boolean;
    testing: boolean;
    testResult?: ConnectionTestResult;
    queriedModels: string[];
}

@injectable()
export class ThothApiKeysModalDialog extends AbstractDialog<void> {
    @inject(ThothAiCoreBackendService)
    protected readonly backend: ThothAiCoreBackendService;

    readonly onDidUpdateSecrets = new Emitter<void>();

    private reactRoot: ReactDOMClient.Root | undefined;
    private rows = new Map<AiProviderId, ProviderRowState>();

    constructor() {
        super({
            title: 'Thoth AI API Keys & Endpoints (Encrypted Registry)'
        } as DialogProps);
        this.appendCloseButton('Close');
        for (const p of DEFAULT_AI_PROVIDERS) {
            this.rows.set(p.id, {
                apiKey: '',
                customEndpoint: p.defaultEndpoint,
                revealed: false,
                testing: false,
                queriedModels: []
            });
        }
    }

    get value(): void {
        return undefined;
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        void this.loadSecrets();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private async loadSecrets(): Promise<void> {
        const stored: StoredProviderSecret[] = await this.backend.getProviderSecrets();
        for (const s of stored) {
            const current = this.rows.get(s.providerId);
            if (current) {
                current.apiKey = s.apiKey;
                current.customEndpoint = s.customEndpoint || current.customEndpoint;
                current.queriedModels = s.queriedModels ?? [];
            }
        }
        this.renderContent();
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }

        this.reactRoot.render(
            <div className="thoth-apikeys-modal">
                <p className="thoth-apikeys-note">
                    Keys are AES-256-GCM encrypted and persisted in Windows Registry (<code>HKCU\Software\ThothIDE\Secrets</code>) so they survive uninstalls and updates.
                </p>
                <div className="thoth-apikeys-list">
                    {DEFAULT_AI_PROVIDERS.map(provider => {
                        const st = this.rows.get(provider.id)!;
                        return (
                            <section key={provider.id} className="thoth-apikey-card">
                                <div className="thoth-apikey-head">
                                    <strong>{provider.name}</strong>
                                    {st.queriedModels.length > 0 && (
                                        <span className="thoth-apikey-badge">
                                            {st.queriedModels.length} Queried Models
                                        </span>
                                    )}
                                </div>

                                <div className="thoth-apikey-row">
                                    <input
                                        type={st.revealed ? 'text' : 'password'}
                                        className="theia-input thoth-apikey-input"
                                        placeholder={provider.requiresKey ? 'Enter API key...' : 'Optional API key (local)'}
                                        value={st.apiKey}
                                        onChange={e => {
                                            st.apiKey = e.target.value;
                                            this.renderContent();
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        onClick={() => {
                                            st.revealed = !st.revealed;
                                            this.renderContent();
                                        }}
                                    >
                                        {st.revealed ? 'Hide' : 'Reveal'}
                                    </button>
                                </div>

                                <div className="thoth-apikey-row">
                                    <input
                                        type="text"
                                        className="theia-input thoth-apikey-input"
                                        placeholder="Custom Endpoint URL"
                                        value={st.customEndpoint}
                                        onChange={e => {
                                            st.customEndpoint = e.target.value;
                                            this.renderContent();
                                        }}
                                    />
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        onClick={() => {
                                            st.customEndpoint = provider.defaultEndpoint;
                                            this.renderContent();
                                        }}
                                    >
                                        Default
                                    </button>
                                </div>

                                <div className="thoth-apikey-actions">
                                    <button
                                        type="button"
                                        className="theia-button"
                                        onClick={async () => {
                                            await this.backend.saveProviderSecret(
                                                provider.id,
                                                st.apiKey,
                                                st.customEndpoint,
                                                st.queriedModels
                                            );
                                            st.testResult = {
                                                ok: true,
                                                message: 'Encrypted & saved to Registry.',
                                                latencyMs: 0,
                                                models: st.queriedModels
                                            };
                                            this.onDidUpdateSecrets.fire();
                                            this.renderContent();
                                        }}
                                    >
                                        Save
                                    </button>
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        disabled={st.testing}
                                        onClick={async () => {
                                            st.testing = true;
                                            this.renderContent();
                                            const res = await this.backend.testProviderConnection(
                                                provider.id,
                                                st.apiKey,
                                                st.customEndpoint
                                            );
                                            st.testing = false;
                                            st.testResult = res;
                                            if (res.ok && res.models.length > 0) {
                                                st.queriedModels = res.models;
                                                this.onDidUpdateSecrets.fire();
                                            }
                                            this.renderContent();
                                        }}
                                    >
                                        {st.testing ? 'Testing...' : 'Test Connection'}
                                    </button>
                                    <button
                                        type="button"
                                        className="theia-button secondary"
                                        onClick={async () => {
                                            await this.backend.deleteProviderSecret(provider.id);
                                            st.apiKey = '';
                                            st.queriedModels = [];
                                            st.testResult = undefined;
                                            this.onDidUpdateSecrets.fire();
                                            this.renderContent();
                                        }}
                                    >
                                        Clear
                                    </button>
                                </div>

                                {st.testResult && (
                                    <div className={`thoth-apikey-status ${st.testResult.ok ? 'is-ok' : 'is-err'}`}>
                                        {st.testResult.message}
                                        {st.testResult.latencyMs > 0 ? ` (${st.testResult.latencyMs}ms)` : ''}
                                    </div>
                                )}
                            </section>
                        );
                    })}
                </div>
            </div>
        );
    }
}
