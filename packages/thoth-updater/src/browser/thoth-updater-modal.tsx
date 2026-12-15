import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable } from '@theia/core/shared/inversify';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';
import {
    ThothUpdaterBackendService,
    UpdateCheckResult
} from '../common/updater-protocol';

function renderReleaseMarkdown(md: string): string {
    const escaped = md
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const lines = escaped.split(/\r?\n/);
    const out: string[] = [];
    let inList = false;

    const closeList = () => {
        if (inList) {
            out.push('</ul>');
            inList = false;
        }
    };

    const inline = (s: string) =>
        s
            .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');

    for (const line of lines) {
        if (/^###\s+/.test(line)) {
            closeList();
            out.push(`<h4>${inline(line.replace(/^###\s+/, ''))}</h4>`);
        } else if (/^##\s+/.test(line)) {
            closeList();
            out.push(`<h3>${inline(line.replace(/^##\s+/, ''))}</h3>`);
        } else if (/^#\s+/.test(line)) {
            closeList();
            out.push(`<h2>${inline(line.replace(/^#\s+/, ''))}</h2>`);
        } else if (/^\s*[-*]\s+/.test(line)) {
            if (!inList) {
                out.push('<ul>');
                inList = true;
            }
            out.push(`<li>${inline(line.replace(/^\s*[-*]\s+/, ''))}</li>`);
        } else if (!line.trim()) {
            closeList();
        } else {
            closeList();
            out.push(`<p>${inline(line)}</p>`);
        }
    }
    closeList();
    return out.join('\n');
}

@injectable()
export class ThothUpdaterModalDialog extends AbstractDialog<void> {
    @inject(ThothUpdaterBackendService)
    protected readonly updaterBackend: ThothUpdaterBackendService;

    private reactRoot: ReactDOMClient.Root | undefined;
    private checkResult: UpdateCheckResult | undefined;
    private checking = false;
    private downloading = false;
    private progressPercent = 0;
    private downloadedBytes = 0;
    private totalBytes = 0;
    private statusMessage = '';

    constructor() {
        super({
            title: 'Thoth IDE Software Updates'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    get value(): void {
        return undefined;
    }

    handleProgress(percent: number, downloaded: number, total: number): void {
        this.progressPercent = percent;
        this.downloadedBytes = downloaded;
        this.totalBytes = total;
        this.renderContent();
    }

    setInitialResult(res: UpdateCheckResult): void {
        this.checkResult = res;
        this.renderContent();
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        if (!this.checkResult) {
            void this.runCheck();
        } else {
            this.renderContent();
        }
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private async runCheck(): Promise<void> {
        this.checking = true;
        this.statusMessage = '';
        this.renderContent();
        this.checkResult = await this.updaterBackend.checkForUpdates();
        this.checking = false;
        this.renderContent();
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }

        const res = this.checkResult;
        this.reactRoot.render(
            <div className="thoth-updater-modal">
                <div className="thoth-updater-head">
                    <div>
                        <strong>
                            {res
                                ? res.updateAvailable
                                    ? `Update Available: v${res.currentVersion} → v${res.latestVersion}`
                                    : `Thoth IDE is up to date (v${res.currentVersion})`
                                : 'Checking for updates...'}
                        </strong>
                    </div>
                    <button
                        type="button"
                        className="theia-button secondary"
                        disabled={this.checking || this.downloading}
                        onClick={() => void this.runCheck()}
                    >
                        {this.checking ? 'Checking...' : 'Check Again'}
                    </button>
                </div>

                {res?.error && <p className="thoth-updater-err">{res.error}</p>}

                {res?.releaseNotesMarkdown && (
                    <div
                        className="thoth-updater-notes"
                        dangerouslySetInnerHTML={{ __html: renderReleaseMarkdown(res.releaseNotesMarkdown) }}
                    />
                )}

                {this.downloading && (
                    <div className="thoth-updater-progress-wrap">
                        <div className="thoth-updater-progress-bar">
                            <div
                                className="thoth-updater-progress-fill"
                                style={{ width: `${this.progressPercent}%` }}
                            />
                        </div>
                        <span className="thoth-updater-progress-label">
                            {this.progressPercent}% ({Math.round(this.downloadedBytes / 1024)} KB
                            {this.totalBytes > 0 ? ` / ${Math.round(this.totalBytes / 1024)} KB` : ''})
                        </span>
                    </div>
                )}

                {res?.updateAvailable && res.downloadUrl && (
                    <button
                        type="button"
                        className="theia-button"
                        disabled={this.downloading}
                        onClick={async () => {
                            this.downloading = true;
                            this.progressPercent = 0;
                            this.renderContent();
                            const installRes = await this.updaterBackend.downloadAndInstallUpdate(
                                res.downloadUrl!,
                                res.assetName || `Thoth-IDE-Setup-${res.latestVersion}.exe`
                            );
                            this.downloading = false;
                            this.statusMessage = installRes.message;
                            this.renderContent();
                            if (installRes.success) {
                                window.setTimeout(() => window.close(), 1200);
                            }
                        }}
                    >
                        {this.downloading ? 'Downloading Update...' : `Download & Install v${res.latestVersion}`}
                    </button>
                )}

                {this.statusMessage && <p className="thoth-updater-msg">{this.statusMessage}</p>}
            </div>
        );
    }
}
