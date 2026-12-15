import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { WebSocketConnectionProvider, WidgetFactory } from '@theia/core/lib/browser';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    INFRA_STUDIO_SERVICE_PATH,
    ThothInfraStudioBackendService
} from '../common/infra-studio-protocol';
import { DbStudioExtension, DockerStudioExtension } from './infra-studio-extensions';
import { ThothInfraStudioWidget } from './thoth-infra-studio-widget';
import { ThothInfraStudioContribution } from './thoth-infra-studio-contribution';
import '../../src/browser/style/infra-studio.css';

export default new ContainerModule(bind => {
    bind(ThothInfraStudioBackendService).toDynamicValue(ctx => {
        const provider = ctx.container.get(WebSocketConnectionProvider);
        return provider.createProxy<ThothInfraStudioBackendService>(INFRA_STUDIO_SERVICE_PATH);
    }).inSingletonScope();

    bind(ThothInfraStudioWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothInfraStudioWidget.ID,
        createWidget: () => ctx.container.get(ThothInfraStudioWidget)
    })).inSingletonScope();

    bind(ThothInfraStudioContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(ThothInfraStudioContribution);
    bind(MenuContribution).toService(ThothInfraStudioContribution);

    bind(DbStudioExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(DbStudioExtension);
    bind(DockerStudioExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(DockerStudioExtension);
});
