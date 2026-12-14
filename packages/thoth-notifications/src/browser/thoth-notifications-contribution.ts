import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry
} from '@theia/core/lib/common';
import {
    CommonMenus,
    FrontendApplicationContribution
} from '@theia/core/lib/browser';
import { ThothNotificationsEngine } from './thoth-notifications-engine';
import { ThothNotificationsModalDialog } from './thoth-notifications-modal';

export const OPEN_NOTIFICATIONS_CENTER_CMD: Command = {
    id: 'thoth.notifications:openCenter',
    category: 'Thoth',
    label: 'Open Notification Center...'
};

@injectable()
export class ThothNotificationsContribution
    implements FrontendApplicationContribution, CommandContribution, MenuContribution {

    @inject(ThothNotificationsEngine)
    protected readonly engine: ThothNotificationsEngine;

    @inject(ThothNotificationsModalDialog)
    protected readonly modal: ThothNotificationsModalDialog;

    onStart(): void {
        this.engine.initialize();
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(OPEN_NOTIFICATIONS_CENTER_CMD, {
            execute: () => this.modal.open()
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: OPEN_NOTIFICATIONS_CENTER_CMD.id,
            label: 'Notification Center...'
        });
    }
}
