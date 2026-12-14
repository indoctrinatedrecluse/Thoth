import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { KeybindingContribution } from '@theia/core/lib/browser';
import { TabBarToolbarContribution } from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import { ThothExtensionContribution } from '@thoth/extension-manager/lib/common/extension-types';
import {
    JAVA_IDE_SERVICE_PATH,
    JavaIdeBackendService
} from '../common/java-ide-protocol';
import { ThothJavaIdeContribution } from './thoth-java-ide-contribution';

export default new ContainerModule(bind => {
    bind(JavaIdeBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<JavaIdeBackendService>(
            ctx.container,
            JAVA_IDE_SERVICE_PATH
        )
    ).inSingletonScope();

    bind(ThothJavaIdeContribution).toSelf().inSingletonScope();
    bind(ThothExtensionContribution).toService(ThothJavaIdeContribution);
    bind(CommandContribution).toService(ThothJavaIdeContribution);
    bind(MenuContribution).toService(ThothJavaIdeContribution);
    bind(KeybindingContribution).toService(ThothJavaIdeContribution);
    bind(TabBarToolbarContribution).toService(ThothJavaIdeContribution);
});
