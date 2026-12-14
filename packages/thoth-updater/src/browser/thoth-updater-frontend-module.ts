import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import {
    ThothUpdaterBackendService,
    ThothUpdaterFrontendClient,
    UPDATER_SERVICE_PATH
} from '../common/updater-protocol';
import { ThothUpdaterModalDialog } from './thoth-updater-modal';
import { ThothUpdaterContribution } from './thoth-updater-contribution';
import '../../src/browser/style/updater.css';

export default new ContainerModule(bind => {
    bind(ThothUpdaterModalDialog).toSelf().inSingletonScope();

    bind(ThothUpdaterBackendService).toDynamicValue(ctx => {
        const client: ThothUpdaterFrontendClient = {
            onDownloadProgress: (percent, downloaded, total) =>
                ctx.container.get(ThothUpdaterModalDialog).handleProgress(percent, downloaded, total)
        };
        return WebSocketConnectionProvider.createProxy<ThothUpdaterBackendService>(
            ctx.container,
            UPDATER_SERVICE_PATH,
            client
        );
    }).inSingletonScope();

    bind(ThothUpdaterContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothUpdaterContribution);
    bind(CommandContribution).toService(ThothUpdaterContribution);
    bind(MenuContribution).toService(ThothUpdaterContribution);
});
