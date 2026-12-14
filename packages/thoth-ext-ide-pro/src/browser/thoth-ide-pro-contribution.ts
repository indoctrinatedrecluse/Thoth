import { injectable } from '@theia/core/shared/inversify';
import { Command, CommandRegistry, MenuModelRegistry } from '@theia/core/lib/common';
import { AbstractViewContribution, CommonMenus } from '@theia/core/lib/browser';
import { IdeProTab, ThothIdeProWidget } from './thoth-ide-pro-widget';

export namespace ThothIdeProCommands {
    export const OPEN_DEPS: Command = {
        id: 'thoth.idePro.openDeps',
        category: 'Thoth',
        label: 'Inspect Project Dependencies (npm / Maven / Gradle)'
    };
    export const OPEN_PROCS: Command = {
        id: 'thoth.idePro.openProcs',
        category: 'Thoth',
        label: 'Open JVM & Node Process Monitor'
    };
    export const OPEN_CONSTELLATION: Command = {
        id: 'thoth.idePro.openConstellation',
        category: 'Thoth',
        label: 'Open Java & JS Call/Import Constellation'
    };
    export const OPEN_SPARKLINES: Command = {
        id: 'thoth.idePro.openSparklines',
        category: 'Thoth',
        label: 'Open Live JVM & Node Memory Sparklines'
    };
}

@injectable()
export class ThothIdeProContribution extends AbstractViewContribution<ThothIdeProWidget> {
    constructor() {
        super({
            widgetId: ThothIdeProWidget.ID,
            widgetName: ThothIdeProWidget.LABEL,
            defaultWidgetOptions: {
                area: 'bottom'
            },
            toggleCommandId: 'thoth.idePro:toggle'
        });
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);
        const tabs: Array<[Command, IdeProTab]> = [
            [ThothIdeProCommands.OPEN_DEPS, 'deps'],
            [ThothIdeProCommands.OPEN_PROCS, 'procs'],
            [ThothIdeProCommands.OPEN_CONSTELLATION, 'constellation'],
            [ThothIdeProCommands.OPEN_SPARKLINES, 'sparklines']
        ];
        for (const [cmd, tab] of tabs) {
            registry.registerCommand(cmd, {
                execute: async () => {
                    const widget = await this.openView({ activate: true });
                    widget.setTab(tab);
                }
            });
        }
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: 'thoth.idePro:toggle',
            label: 'Java & JS Pro Inspector'
        });
    }
}
