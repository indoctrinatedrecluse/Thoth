import { ContainerModule } from '@theia/core/shared/inversify';
import { FrontendApplicationContribution, WebSocketConnectionProvider } from '@theia/core/lib/browser';
import { TaskContribution } from '@theia/task/lib/browser/task-contribution';
import { TestContribution } from '@theia/test/lib/browser/test-service';
import { CallHierarchyService } from '@theia/callhierarchy/lib/browser/callhierarchy-service';
import {
    THEIA_INTEGRATIONS_PATH,
    ThothTheiaIntegrationsBackend
} from '../common/theia-integrations-protocol';
import { ThothTaskContribution } from './thoth-task-provider';
import { ThothTestControllerContribution } from './thoth-test-controller';
import { ThothTimelineContribution } from './thoth-timeline-provider';
import {
    ThothCallHierarchyServiceImpl,
    ThothTypeHierarchyContribution
} from './thoth-hierarchy-providers';

export default new ContainerModule(bind => {
    bind(ThothTheiaIntegrationsBackend).toDynamicValue(ctx => {
        const provider = ctx.container.get(WebSocketConnectionProvider);
        return provider.createProxy<ThothTheiaIntegrationsBackend>(THEIA_INTEGRATIONS_PATH);
    }).inSingletonScope();

    bind(ThothTaskContribution).toSelf().inSingletonScope();
    bind(TaskContribution).toService(ThothTaskContribution);

    bind(ThothTestControllerContribution).toSelf().inSingletonScope();
    bind(TestContribution).toService(ThothTestControllerContribution);

    bind(ThothTimelineContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothTimelineContribution);

    bind(ThothTypeHierarchyContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothTypeHierarchyContribution);

    bind(ThothCallHierarchyServiceImpl).toSelf().inSingletonScope();
    bind(CallHierarchyService).toService(ThothCallHierarchyServiceImpl);
});
