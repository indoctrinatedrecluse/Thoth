import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandRegistry,
    CommandService,
    MenuModelRegistry
} from '@theia/core/lib/common';
import {
    AbstractViewContribution,
    CommonMenus,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import { BookmarksExtension } from './functional-extensions';
import { ThothToolsHubWidget, ToolsTab } from './thoth-tools-hub-widget';

export namespace ThothFunctionalCommands {
    export const FORMAT_DOCUMENT: Command = {
        id: 'thoth.functional.formatDocument',
        category: 'Thoth',
        label: 'Format Document'
    };
    export const TOGGLE_BOOKMARK: Command = {
        id: 'thoth.functional.toggleBookmark',
        category: 'Thoth',
        label: 'Toggle Line Bookmark'
    };
    export const NEXT_BOOKMARK: Command = {
        id: 'thoth.functional.nextBookmark',
        category: 'Thoth',
        label: 'Jump to Next Bookmark'
    };
    export const OPEN_TASKS: Command = {
        id: 'thoth.functional.openTasks',
        category: 'Thoth',
        label: 'Open Task Runner'
    };
    export const OPEN_TODOS: Command = {
        id: 'thoth.functional.openTodos',
        category: 'Thoth',
        label: 'Scan Workspace TODOs'
    };
    export const OPEN_HTTP: Command = {
        id: 'thoth.functional.openHttp',
        category: 'Thoth',
        label: 'Open REST / HTTP Client'
    };
    export const OPEN_SCRATCHPAD: Command = {
        id: 'thoth.functional.openScratchpad',
        category: 'Thoth',
        label: 'Open Persistent Scratchpad'
    };
    export const OPEN_HEX: Command = {
        id: 'thoth.functional.openHex',
        category: 'Thoth',
        label: 'Inspect File Checksums & Hex'
    };
    export const OPEN_TESTS: Command = {
        id: 'thoth.functional.openTests',
        category: 'Thoth',
        label: 'Open Test Explorer'
    };
}

@injectable()
export class ThothExtFunctionalContribution extends AbstractViewContribution<ThothToolsHubWidget> {
    @inject(BookmarksExtension)
    protected readonly bookmarks: BookmarksExtension;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    constructor() {
        super({
            widgetId: ThothToolsHubWidget.ID,
            widgetName: ThothToolsHubWidget.LABEL,
            defaultWidgetOptions: {
                area: 'bottom'
            },
            toggleCommandId: 'thoth.toolsHub:toggle'
        });
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);

        registry.registerCommand(ThothFunctionalCommands.FORMAT_DOCUMENT, {
            execute: () => void this.commandService.executeCommand('editor.action.formatDocument')
        });
        registry.registerCommand(ThothFunctionalCommands.TOGGLE_BOOKMARK, {
            execute: () => this.bookmarks.toggleCurrentLine()
        });
        registry.registerCommand(ThothFunctionalCommands.NEXT_BOOKMARK, {
            execute: () => void this.bookmarks.jumpNext()
        });

        const tabMappings: Array<[Command, ToolsTab]> = [
            [ThothFunctionalCommands.OPEN_TASKS, 'tasks'],
            [ThothFunctionalCommands.OPEN_TODOS, 'todos'],
            [ThothFunctionalCommands.OPEN_HTTP, 'http'],
            [ThothFunctionalCommands.OPEN_SCRATCHPAD, 'scratchpad'],
            [ThothFunctionalCommands.OPEN_HEX, 'hex'],
            [ThothFunctionalCommands.OPEN_TESTS, 'tests']
        ];

        for (const [cmd, tab] of tabMappings) {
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
            commandId: 'thoth.toolsHub:toggle',
            label: 'Thoth Developer Tools'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: ThothFunctionalCommands.TOGGLE_BOOKMARK.id,
            keybinding: 'ctrlcmd+alt+k'
        });
        keybindings.registerKeybinding({
            command: ThothFunctionalCommands.NEXT_BOOKMARK.id,
            keybinding: 'ctrlcmd+alt+j'
        });
        keybindings.registerKeybinding({
            command: ThothFunctionalCommands.OPEN_SCRATCHPAD.id,
            keybinding: 'ctrlcmd+alt+n'
        });
        keybindings.registerKeybinding({
            command: ThothFunctionalCommands.FORMAT_DOCUMENT.id,
            keybinding: 'shift+alt+f',
            when: 'editorTextFocus'
        });
    }
}
