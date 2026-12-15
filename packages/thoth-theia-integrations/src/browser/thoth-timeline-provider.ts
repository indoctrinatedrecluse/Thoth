import { inject, injectable } from '@theia/core/shared/inversify';
import { Emitter } from '@theia/core/lib/common';
import { URI } from '@theia/core/shared/vscode-uri';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { TimelineService } from '@theia/timeline/lib/browser/timeline-service';
import { Timeline, TimelineChangeEvent, TimelineOptions } from '@theia/timeline/lib/common/timeline-model';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothTheiaIntegrationsBackend } from '../common/theia-integrations-protocol';

@injectable()
export class ThothTimelineContribution implements FrontendApplicationContribution {
    @inject(TimelineService)
    protected readonly timelineService: TimelineService;

    @inject(ThothTheiaIntegrationsBackend)
    protected readonly backend: ThothTheiaIntegrationsBackend;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    private readonly onDidChangeEmitter = new Emitter<TimelineChangeEvent>();

    onStart(): void {
        this.timelineService.registerTimelineProvider({
            id: 'thoth-git-timeline',
            label: 'Thoth Git History',
            scheme: ['file'],
            dispose: () => {},
            onDidChange: this.onDidChangeEmitter.event,
            provideTimeline: async (uri: URI, _options: TimelineOptions): Promise<Timeline> => {
                const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
                const entries = await this.backend.getFileGitTimeline(uri.fsPath, ws);
                return {
                    source: 'thoth-git-timeline',
                    items: entries.map(e => ({
                        source: 'thoth-git-timeline',
                        uri: uri.toString(),
                        handle: e.hash,
                        id: e.hash,
                        timestamp: e.timestampMs,
                        label: e.subject,
                        description: `${e.author} · ${e.hash.slice(0, 7)}`,
                        tooltip: `${e.subject}\nAuthor: ${e.author}\nCommit: ${e.hash}`
                    }))
                };
            }
        });
    }
}
