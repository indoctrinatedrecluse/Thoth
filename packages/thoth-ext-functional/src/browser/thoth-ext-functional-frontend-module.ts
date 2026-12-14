import { ContainerModule } from '@theia/core/shared/inversify';
import { bindViewContribution, WidgetFactory } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    FUNCTIONAL_SERVICE_PATH,
    ThothFunctionalBackendService
} from '../common/functional-protocol';
import {
    BookmarksExtension,
    CodeFormatterExtension,
    EnvInspectorExtension,
    HexInspectorExtension,
    HttpClientExtension,
    ScratchpadExtension,
    SnippetsManagerExtension,
    TaskRunnerExtension,
    TestExplorerExtension,
    TodoExplorerExtension
} from './functional-extensions';
import { ThothToolsHubWidget } from './thoth-tools-hub-widget';
import { ThothExtFunctionalContribution } from './thoth-ext-functional-contribution';
import '../../src/browser/style/functional-tools.css';

export default new ContainerModule(bind => {
    bind(ThothFunctionalBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<ThothFunctionalBackendService>(
            ctx.container,
            FUNCTIONAL_SERVICE_PATH
        )
    ).inSingletonScope();

    const extensions = [
        TaskRunnerExtension,
        CodeFormatterExtension,
        BookmarksExtension,
        TodoExplorerExtension,
        HttpClientExtension,
        EnvInspectorExtension,
        SnippetsManagerExtension,
        ScratchpadExtension,
        HexInspectorExtension,
        TestExplorerExtension
    ];

    for (const ExtClass of extensions) {
        bind(ExtClass).toSelf().inSingletonScope();
        bind(ThothExtensionContribution).toService(ExtClass);
    }

    bindViewContribution(bind, ThothExtFunctionalContribution);
    bind(ThothToolsHubWidget).toSelf();
    bind(WidgetFactory).toDynamicValue(ctx => ({
        id: ThothToolsHubWidget.ID,
        createWidget: () => ctx.container.get(ThothToolsHubWidget)
    })).inSingletonScope();
});
