import { injectable } from '@theia/core/shared/inversify';
import {
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry
} from '@theia/core/lib/common';
import { AbstractViewContribution, CommonMenus } from '@theia/core/lib/browser';
import { ThothApiStudioWidget } from './thoth-api-studio-widget';

export namespace ThothApiStudioCommands {
    export const OPEN = { id: 'thoth.apiStudio.open', label: 'Thoth: Open API Studio (Postman / Insomnia)' };
}

@injectable()
export class ThothApiStudioContribution
    extends AbstractViewContribution<ThothApiStudioWidget>
    implements CommandContribution, MenuContribution {

    constructor() {
        super({
            widgetId: ThothApiStudioWidget.ID,
            widgetName: ThothApiStudioWidget.LABEL,
            defaultWidgetOptions: { area: 'main' }
        });
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);
        registry.registerCommand(ThothApiStudioCommands.OPEN, {
            execute: () => void this.openView({ activate: true })
        });
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: ThothApiStudioCommands.OPEN.id,
            label: 'Thoth API Studio (Postman / Insomnia)'
        });
    }
}
