import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';
import {
    ActiveLicenseTier,
    LicenseStatusInfo,
    ThothLicenseBackendService
} from '../common/license-protocol';
import { ThothExtensionManagerService } from './thoth-extension-manager-service';

export function formatLicenseBadgeLabel(tier: ActiveLicenseTier, trialDaysLeft: number): string {
    switch (tier) {
        case 'admin':
            return 'ADMIN';
        case 'dev':
            return 'DEV';
        case 'user':
            return 'USER';
        case 'trial':
            return `TRIAL (${trialDaysLeft}d)`;
        case 'expired':
            return 'EXPIRED';
    }
}

@injectable()
export class ThothLicenseModalDialog extends AbstractDialog<void> {
    @inject(ThothLicenseBackendService)
    protected readonly licenseBackend: ThothLicenseBackendService;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    private reactRoot: ReactDOMClient.Root | undefined;
    private status: LicenseStatusInfo | undefined;
    private licenseText = '';
    private keyRevealed = false;

    private inputKey = '';
    private inputUsername = '';
    private inputPassword = '';
    private actionMessage = '';
    private actionOk = true;
    private busy = false;

    constructor() {
        super({
            title: 'Thoth IDE License & Entitlements'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    @postConstruct()
    protected init(): void {
        this.toDispose.push(
            this.extensionManager.onDidChange(() => void this.refresh())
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
        void this.refresh();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private async refresh(): Promise<void> {
        const [st, text] = await Promise.all([
            this.licenseBackend.getLicenseStatus(),
            this.licenseText ? Promise.resolve(this.licenseText) : this.licenseBackend.getLicenseText()
        ]);
        this.status = st;
        this.licenseText = text;
        this.renderContent();
    }

    private maskKey(key?: string): string {
        if (!key) {
            return '—';
        }
        if (this.keyRevealed) {
            return key;
        }
        const parts = key.split('-');
        if (parts.length === 4) {
            return `${parts[0]}-****-****-${parts[3]}`;
        }
        return '****-****-****';
    }

    private renderContent(): void {
        if (!this.reactRoot || !this.status) {
            return;
        }
        const st = this.status;
        const isAdminKey = this.inputKey.trim().toUpperCase().startsWith('ADM-');

        this.reactRoot.render(
            <div className="thoth-license-modal">
                <div className="thoth-license-summary">
                    <div className="thoth-license-head">
                        <span className={`thoth-lic-badge thoth-lic-badge--${st.tier}`}>
                            {formatLicenseBadgeLabel(st.tier, st.trialDaysLeft)}
                        </span>
                        <span className="thoth-license-msg">{st.message}</span>
                    </div>

                    <div className="thoth-license-meta">
                        <div>
                            <strong>License ID:</strong>{' '}
                            <code>{this.maskKey(st.licenseKey)}</code>{' '}
                            {st.licenseKey && (
                                <button
                                    type="button"
                                    className="theia-button secondary thoth-lic-mini-btn"
                                    onClick={() => {
                                        this.keyRevealed = !this.keyRevealed;
                                        this.renderContent();
                                    }}
                                >
                                    {this.keyRevealed ? 'Hide' : 'Reveal'}
                                </button>
                            )}
                        </div>
                        <div><strong>Assigned User:</strong> {st.username ?? 'Trial User'}</div>
                        <div><strong>Machine HWID:</strong> <code>{st.hwid}</code></div>
                        <div>
                            <strong>Term:</strong>{' '}
                            {st.isPaid
                                ? (st.expiresAt ? `Expires ${new Date(st.expiresAt).toLocaleDateString()}` : 'Perpetual')
                                : `${st.trialDaysLeft} day(s) remaining in 60-day Trial`}
                        </div>
                    </div>

                    {st.isPaid && (
                        <div className="thoth-license-remove-row">
                            <button
                                type="button"
                                className="theia-button secondary"
                                disabled={this.busy}
                                onClick={async () => {
                                    this.busy = true;
                                    this.renderContent();
                                    const res = await this.licenseBackend.removeLicense();
                                    this.status = res.status;
                                    this.actionMessage = res.message;
                                    this.actionOk = res.success;
                                    await this.extensionManager.refreshLicenseAndSyncExtensions();
                                    this.busy = false;
                                    this.renderContent();
                                }}
                            >
                                Remove Paid License (Revert to Trial)
                            </button>
                        </div>
                    )}
                </div>

                <div className="thoth-license-form">
                    <h4>Activate License</h4>
                    <input
                        type="text"
                        className="theia-input"
                        placeholder="License Key (ADM-xxxx-xxxx-xxxx, DEV-xxxx-xxxx-xxxx, USER-xxxx-xxxx-xxxx)"
                        value={this.inputKey}
                        onChange={e => {
                            this.inputKey = e.target.value;
                            this.renderContent();
                        }}
                    />
                    <div className="thoth-license-creds">
                        <input
                            type="text"
                            className="theia-input"
                            placeholder="Assigned Username"
                            value={this.inputUsername}
                            onChange={e => {
                                this.inputUsername = e.target.value;
                                this.renderContent();
                            }}
                        />
                        <input
                            type="password"
                            className="theia-input"
                            placeholder={isAdminKey ? 'Password not required for ADM-' : 'Password (required for USER/DEV)'}
                            disabled={isAdminKey}
                            value={this.inputPassword}
                            onChange={e => {
                                this.inputPassword = e.target.value;
                                this.renderContent();
                            }}
                        />
                    </div>
                    <button
                        type="button"
                        className="theia-button"
                        disabled={this.busy}
                        onClick={async () => {
                            this.busy = true;
                            this.renderContent();
                            const res = await this.licenseBackend.activateLicense(
                                this.inputKey,
                                this.inputUsername,
                                this.inputPassword
                            );
                            this.status = res.status;
                            this.actionMessage = res.message;
                            this.actionOk = res.success;
                            if (res.success) {
                                this.inputPassword = '';
                                await this.extensionManager.refreshLicenseAndSyncExtensions();
                            }
                            this.busy = false;
                            this.renderContent();
                        }}
                    >
                        {this.busy ? 'Validating with Licensor...' : 'Activate License'}
                    </button>
                    {this.actionMessage && (
                        <div className={`thoth-license-feedback ${this.actionOk ? 'is-ok' : 'is-err'}`}>
                            {this.actionMessage}
                        </div>
                    )}
                </div>

                <div className="thoth-license-legal">
                    <h4>Software License Agreement</h4>
                    <pre className="thoth-license-text">{this.licenseText}</pre>
                </div>
            </div>
        );
    }
}
