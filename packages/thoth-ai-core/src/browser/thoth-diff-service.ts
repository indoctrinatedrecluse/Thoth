import { inject, injectable } from '@theia/core/shared/inversify';
import { Resource, ResourceResolver } from '@theia/core/lib/common/resource';
import { URI } from '@theia/core/lib/common/uri';
import { ApplicationShell, DiffUris, OpenerService, WidgetManager } from '@theia/core/lib/browser';
import { ChatToolEvent } from '../common/ai-types';
import { ThothMultiDiffReviewWidget } from './thoth-multi-diff-review-widget';

export const THOTH_DIFF_SNAP_SCHEME = 'thoth-diff-snap';

@injectable()
export class ThothSnapshotResourceResolver implements ResourceResolver {
    private readonly snapshots = new Map<string, string>();

    registerSnapshot(key: string, content: string): URI {
        this.snapshots.set(key, content);
        return new URI(`${THOTH_DIFF_SNAP_SCHEME}:///${key}`);
    }

    async resolve(uri: URI): Promise<Resource> {
        if (uri.scheme !== THOTH_DIFF_SNAP_SCHEME) {
            throw new Error(`Unsupported scheme: ${uri.scheme}`);
        }
        const key = uri.path.toString().replace(/^\/+/, '');
        const content = this.snapshots.get(key) ?? '';
        return {
            uri,
            dispose: () => {},
            readContents: async () => content
        };
    }
}

@injectable()
export class ThothDiffService {
    @inject(ThothSnapshotResourceResolver)
    protected readonly snapshots: ThothSnapshotResourceResolver;

    @inject(OpenerService)
    protected readonly openerService: OpenerService;

    @inject(WidgetManager)
    protected readonly widgetManager: WidgetManager;

    @inject(ApplicationShell)
    protected readonly shell: ApplicationShell;

    async openWriteDiff(ev: ChatToolEvent): Promise<void> {
        if (!ev.filePath) {
            return;
        }
        const fileName = ev.filePath.split(/[/\\]/).pop() ?? 'file';
        const leftUri = this.snapshots.registerSnapshot(
            `${ev.id}-before/${fileName}`,
            ev.beforeContent ?? ''
        );
        const rightUri = ev.afterContent !== undefined
            ? URI.fromFilePath(ev.filePath)
            : this.snapshots.registerSnapshot(`${ev.id}-after/${fileName}`, ev.detail ?? '');

        const diffUri = DiffUris.encode(leftUri, rightUri, `${fileName} (Thoth Diff)`);
        try {
            const opener = await this.openerService.getOpener(diffUri);
            await opener.open(diffUri);
        } catch {
            const fallbackRight = this.snapshots.registerSnapshot(
                `${ev.id}-after-fallback/${fileName}`,
                ev.afterContent ?? ev.detail ?? ''
            );
            const fallbackDiff = DiffUris.encode(leftUri, fallbackRight, `${fileName} (Snapshot Diff)`);
            const opener = await this.openerService.getOpener(fallbackDiff);
            await opener.open(fallbackDiff);
        }
    }

    async openMultiDiffReview(writeEvents: ChatToolEvent[]): Promise<void> {
        const widget = await this.widgetManager.getOrCreateWidget<ThothMultiDiffReviewWidget>(
            ThothMultiDiffReviewWidget.ID
        );
        widget.setWriteEvents(writeEvents, ev => this.openWriteDiff(ev));
        if (!widget.isAttached) {
            await this.shell.addWidget(widget, { area: 'main' });
        }
        await this.shell.activateWidget(widget.id);
    }
}
