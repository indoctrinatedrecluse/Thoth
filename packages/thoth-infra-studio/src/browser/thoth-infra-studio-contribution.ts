import { injectable } from '@theia/core/shared/inversify';
import {
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry
} from '@theia/core/lib/common';
import { AbstractViewContribution, CommonMenus } from '@theia/core/lib/browser';
import { ThothInfraStudioWidget } from './thoth-infra-studio-widget';

export namespace ThothInfraStudioCommands {
    export const OPEN_DB = { id: 'thoth.infraStudio.openDb', label: 'Thoth: Open Database & SQL Studio' };
    export const OPEN_DOCKER = { id: 'thoth.infraStudio.openDocker', label: 'Thoth: Open Docker & Compose Studio' };
}

@injectable()
export class ThothInfraStudioContribution
    extends AbstractViewContribution<ThothInfraStudioWidget>
    implements CommandContribution, MenuContribution {

    constructor() {
        super({
            widgetId: ThothInfraStudioWidget.ID,
            widgetName: ThothInfraStudioWidget.LABEL,
            defaultWidgetOptions: { area: 'main' }
        });
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);
        registry.registerCommand(ThothInfraStudioCommands.OPEN_DB, {
            execute: async () => {
                const w = await this.openView({ activate: true });
                w.setTab('db');
            }
        });
        registry.registerCommand(ThothInfraStudioCommands.OPEN_DOCKER, {
            execute: async () => {
                const w = await this.openView({ activate: true });
                w.setTab('docker');
            }
        });
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: ThothInfraStudioCommands.OPEN_DB.id,
            label: 'Database & Docker Studio'
        });
    }
}
