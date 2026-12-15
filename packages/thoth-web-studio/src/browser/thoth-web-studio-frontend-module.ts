import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import {
    FrontendApplicationContribution,
    WebSocketConnectionProvider,
    WidgetFactory
} from '@theia/core/lib/browser';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    ThothWebStudioBackendService,
    WEB_STUDIO_SERVICE_PATH
} from '../common/web-studio-protocol';
import {
    EndpointStudioExtension,
    InternalBrowserExtension,
    JsTsFormatterExtension,
    LiveReloadExtension,
    TestExplorerExtension
} from './web-studio-extensions';
import { ThothWebStudioWidget } from './thoth-web-studio-widget';
import { ThothWebStudioContribution } from './thoth-web-studio-contribution';
import '../../src/browser/style/web-studio.css';

export default new ContainerModule(bind => {
    bind(ThothWebStudioBackendService).toDynamicValue(ctx => {
        const provider = ctx.container.get(WebSocketConnectionProvider);
        return provider.createProxy<ThothWebStudioBackendService>(WEB_STUDIO_SERVICE_PATH);
    }).inSingletonScope();

    bind(ThothWebStudioWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothWebStudioWidget.ID,
        createWidget: () => ctx.container.get(ThothWebStudioWidget)
    })).inSingletonScope();

    bind(ThothWebStudioContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothWebStudioContribution);
    bind(CommandContribution).toService(ThothWebStudioContribution);
    bind(MenuContribution).toService(ThothWebStudioContribution);

    for (const Ext of [
        LiveReloadExtension,
        JsTsFormatterExtension,
        InternalBrowserExtension,
        EndpointStudioExtension,
        TestExplorerExtension
    ]) {
        bind(Ext).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(Ext);
    }
});
