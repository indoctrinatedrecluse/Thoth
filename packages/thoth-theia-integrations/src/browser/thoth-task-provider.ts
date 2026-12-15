import { inject, injectable } from '@theia/core/shared/inversify';
import { TaskContribution, TaskProviderRegistry } from '@theia/task/lib/browser/task-contribution';
import { TaskConfiguration } from '@theia/task/lib/common/task-protocol';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothTheiaIntegrationsBackend } from '../common/theia-integrations-protocol';

@injectable()
export class ThothTaskContribution implements TaskContribution {
    @inject(ThothTheiaIntegrationsBackend)
    protected readonly backend: ThothTheiaIntegrationsBackend;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    registerProviders(providers: TaskProviderRegistry): void {
        providers.register('thoth', {
            provideTasks: async (): Promise<TaskConfiguration[]> => {
                const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
                if (!ws) {
                    return [];
                }
                const specs = await this.backend.getProjectTasks(ws);
                return specs.map(s => ({
                    type: 'shell',
                    label: s.label,
                    command: s.command,
                    group: { kind: s.group, isDefault: false },
                    _scope: ws,
                    _source: 'Thoth IDE'
                }));
            }
        });
    }
}
