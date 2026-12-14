import { ContainerModule } from '@theia/core/shared/inversify';
import { CommandContribution, MenuContribution } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { ThothNotificationsEngine } from './thoth-notifications-engine';
import { ThothNotificationsModalDialog } from './thoth-notifications-modal';
import { ThothNotificationsContribution } from './thoth-notifications-contribution';
import '../../src/browser/style/notifications.css';

export default new ContainerModule(bind => {
    bind(ThothNotificationsEngine).toSelf().inSingletonScope();
    bind(ThothNotificationsModalDialog).toSelf().inSingletonScope();
    bind(ThothNotificationsContribution).toSelf().inSingletonScope();
    bind(FrontendApplicationContribution).toService(ThothNotificationsContribution);
    bind(CommandContribution).toService(ThothNotificationsContribution);
    bind(MenuContribution).toService(ThothNotificationsContribution);
});
