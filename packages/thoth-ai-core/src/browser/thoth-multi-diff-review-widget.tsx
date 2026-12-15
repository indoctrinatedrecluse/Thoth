import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { URI } from '@theia/core/lib/common/uri';
import { DiffUris, OpenerService } from '@theia/core/lib/browser';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { ChatToolEvent } from '../common/ai-types';
import { computeLineDiff, DiffLine } from '../common/line-diff';

@injectable()
export class ThothMultiDiffReviewWidget extends ReactWidget {
    static readonly ID = 'thoth-ai-core:multi-diff-review';
    static readonly LABEL = 'Review All Changes';

    @inject(OpenerService)
    protected readonly openerService: OpenerService;

    private writeEvents: ChatToolEvent[] = [];
    private viewMode: 'split' | 'inline' = 'split';
    private onOpenSingleDiff: ((ev: ChatToolEvent) => Promise<void>) | undefined;

    @postConstruct()
    protected init(): void {
        this.id = ThothMultiDiffReviewWidget.ID;
        this.title.label = ThothMultiDiffReviewWidget.LABEL;
        this.title.caption = 'Total Multi-File Diff Review';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-diff';
    }

    setWriteEvents(events: ChatToolEvent[], openSingle?: (ev: ChatToolEvent) => Promise<void>): void {
        // Deduplicate by filePath keeping latest before->after or merging
        const byFile = new Map<string, ChatToolEvent>();
        for (const ev of events) {
            if (ev.kind === 'write' && ev.filePath) {
                const prev = byFile.get(ev.filePath);
                if (prev) {
                    byFile.set(ev.filePath, {
                        ...ev,
                        beforeContent: prev.beforeContent
                    });
                } else {
                    byFile.set(ev.filePath, ev);
                }
            }
        }
        this.writeEvents = Array.from(byFile.values());
        this.onOpenSingleDiff = openSingle;
        this.title.label = `Review (${this.writeEvents.length} file${this.writeEvents.length === 1 ? '' : 's'})`;
        this.update();
    }

    private async openFileOrMonacoDiff(ev: ChatToolEvent): Promise<void> {
        if (this.onOpenSingleDiff) {
            await this.onOpenSingleDiff(ev);
            return;
        }
        if (!ev.filePath) return;
        const fileUri = URI.fromFilePath(ev.filePath);
        const diffUri = DiffUris.encode(fileUri, fileUri, ev.filePath);
        try {
            const opener = await this.openerService.getOpener(diffUri);
            await opener.open(diffUri);
        } catch {
            const opener = await this.openerService.getOpener(fileUri);
            await opener.open(fileUri);
        }
    }

    private renderSplitRows(lines: DiffLine[]): React.ReactNode {
        return (
            <table className="thoth-review-table thoth-review-split">
                <tbody>
                    {lines.map((l, idx) => (
                        <tr key={idx}>
                            <td className={`thoth-ln ${l.kind === 'removed' ? 'rem' : ''}`}>{l.leftLine ?? ''}</td>
                            <td className={`thoth-code ${l.kind === 'removed' ? 'rem' : ''}`}>
                                {l.kind === 'added' ? '' : l.text}
                            </td>
                            <td className={`thoth-ln ${l.kind === 'added' ? 'add' : ''}`}>{l.rightLine ?? ''}</td>
                            <td className={`thoth-code ${l.kind === 'added' ? 'add' : ''}`}>
                                {l.kind === 'removed' ? '' : l.text}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        );
    }

    private renderInlineRows(lines: DiffLine[]): React.ReactNode {
        return (
            <table className="thoth-review-table thoth-review-inline">
                <tbody>
                    {lines.map((l, idx) => (
                        <tr key={idx} className={`thoth-inline-${l.kind}`}>
                            <td className="thoth-ln">{l.leftLine ?? ''}</td>
                            <td className="thoth-ln">{l.rightLine ?? ''}</td>
                            <td className="thoth-sign">{l.kind === 'added' ? '+' : l.kind === 'removed' ? '-' : ' '}</td>
                            <td className="thoth-code">{l.text}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        );
    }

    protected render(): React.ReactNode {
        const summaries = this.writeEvents.map(ev => ({
            ev,
            diff: computeLineDiff(ev.beforeContent ?? '', ev.afterContent ?? ev.detail ?? '')
        }));
        const totalAdd = summaries.reduce((s, x) => s + x.diff.addedCount, 0);
        const totalRem = summaries.reduce((s, x) => s + x.diff.removedCount, 0);

        return (
            <div className="thoth-review-root">
                <div className="thoth-review-header">
                    <div className="thoth-review-stats">
                        <strong>Total Diff Review</strong>
                        <span>{this.writeEvents.length} file(s) changed</span>
                        <span className="thoth-stat-add">+{totalAdd}</span>
                        <span className="thoth-stat-rem">-{totalRem}</span>
                    </div>
                    <div className="thoth-review-controls">
                        <button
                            type="button"
                            className={`theia-button ${this.viewMode === 'split' ? '' : 'secondary'}`}
                            onClick={() => { this.viewMode = 'split'; this.update(); }}
                        >
                            Split Diff
                        </button>
                        <button
                            type="button"
                            className={`theia-button ${this.viewMode === 'inline' ? '' : 'secondary'}`}
                            onClick={() => { this.viewMode = 'inline'; this.update(); }}
                        >
                            Inline Diff
                        </button>
                    </div>
                </div>

                {summaries.length === 0 ? (
                    <div className="thoth-review-empty">No file writes recorded for this query run.</div>
                ) : (
                    <div className="thoth-review-scroll">
                        {summaries.map(({ ev, diff }) => {
                            const isNew = !ev.beforeContent;
                            return (
                                <section key={ev.id} className="thoth-review-file-card">
                                    <div className="thoth-review-file-head">
                                        <div className="thoth-review-file-meta">
                                            <span className={`thoth-review-badge ${isNew ? 'new' : 'mod'}`}>
                                                {isNew ? 'CREATED' : 'MODIFIED'}
                                            </span>
                                            <code>{ev.filePath}</code>
                                            <span className="thoth-stat-add">+{diff.addedCount}</span>
                                            <span className="thoth-stat-rem">-{diff.removedCount}</span>
                                        </div>
                                        <button
                                            type="button"
                                            className="theia-button secondary"
                                            onClick={() => void this.openFileOrMonacoDiff(ev)}
                                        >
                                            Open in Editor
                                        </button>
                                    </div>
                                    <div className="thoth-review-diff-body">
                                        {this.viewMode === 'split'
                                            ? this.renderSplitRows(diff.lines)
                                            : this.renderInlineRows(diff.lines)}
                                    </div>
                                </section>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    }
}
