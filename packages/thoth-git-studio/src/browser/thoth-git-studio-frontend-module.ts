import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    GIT_STUDIO_SERVICE_PATH,
    GitStudioBackendService
} from '../common/git-studio-protocol';
import { ThothGitStudioWidget } from './thoth-git-studio-widget';
import { ThothGitStudioContribution } from './thoth-git-studio-contribution';
import '../../src/browser/style/git-studio.css';

export default new ContainerModule(bind => {
    bind(GitStudioBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<GitStudioBackendService>(
            ctx.container,
            GIT_STUDIO_SERVICE_PATH
        )
    ).inSingletonScope();

    bindViewContribution(bind, ThothGitStudioContribution);
    bind(ThothExtensionContribution).toService(ThothGitStudioContribution);
    bind(ThothGitStudioWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothGitStudioWidget.ID,
        createWidget: () => ctx.container.get(ThothGitStudioWidget)
    })).inSingletonScope();
});
