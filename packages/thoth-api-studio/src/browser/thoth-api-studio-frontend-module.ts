import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { WebSocketConnectionProvider, WidgetFactory } from '@theia/core/lib/browser';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    API_STUDIO_SERVICE_PATH,
    ThothApiStudioBackendService
} from '../common/api-studio-protocol';
import { ThothApiStudioExtension } from './api-studio-extension';
import { ThothApiStudioWidget } from './thoth-api-studio-widget';
import { ThothApiStudioContribution } from './thoth-api-studio-contribution';
import '../../src/browser/style/api-studio.css';

export default new ContainerModule(bind => {
    bind(ThothApiStudioBackendService).toDynamicValue(ctx => {
        const provider = ctx.container.get(WebSocketConnectionProvider);
        return provider.createProxy<ThothApiStudioBackendService>(API_STUDIO_SERVICE_PATH);
    }).inSingletonScope();

    bind(ThothApiStudioWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothApiStudioWidget.ID,
        createWidget: () => ctx.container.get(ThothApiStudioWidget)
    })).inSingletonScope();

    bind(ThothApiStudioContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(ThothApiStudioContribution);
    bind(MenuContribution).toService(ThothApiStudioContribution);

    bind(ThothApiStudioExtension).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothApiStudioExtension);
});
