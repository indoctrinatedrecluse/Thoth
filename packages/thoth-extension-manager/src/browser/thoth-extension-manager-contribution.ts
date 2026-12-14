import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandRegistry,
    MenuModelRegistry
} from '@theia/core/lib/common';
import {
    AbstractViewContribution,
    CommonMenus,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import { ThothExtensionManagerWidget } from './thoth-extension-manager-widget';
import { ThothExtensionModalDialog } from './thoth-extension-modal-dialog';
import { ThothLicenseModalDialog } from './thoth-license-modal';

export const OPEN_THOTH_EXTENSIONS_MODAL: Command = {
    id: 'thoth.extensionManager:openModal',
    category: 'Thoth',
    label: 'Open Extension Sanctuary Modal...'
};

export const OPEN_THOTH_LICENSE_MODAL: Command = {
    id: 'thoth.license:openModal',
    category: 'Thoth',
    label: 'License & Entitlements...'
};

@injectable()
export class ThothExtensionManagerContribution extends AbstractViewContribution<ThothExtensionManagerWidget> {
    @inject(ThothExtensionModalDialog)
    protected readonly modalDialog: ThothExtensionModalDialog;

    @inject(ThothLicenseModalDialog)
    protected readonly licenseModal: ThothLicenseModalDialog;

    constructor() {
        super({
            widgetId: ThothExtensionManagerWidget.ID,
            widgetName: ThothExtensionManagerWidget.LABEL,
            defaultWidgetOptions: {
                area: 'left'
            },
            toggleCommandId: 'thoth.extensionManager:toggle'
        });
    }

    override registerCommands(commands: CommandRegistry): void {
        super.registerCommands(commands);
        commands.registerCommand(OPEN_THOTH_EXTENSIONS_MODAL, {
            execute: () => this.modalDialog.open()
        });
        commands.registerCommand(OPEN_THOTH_LICENSE_MODAL, {
            execute: () => this.licenseModal.open()
        });
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: OPEN_THOTH_EXTENSIONS_MODAL.id,
            label: 'Thoth Extension Sanctuary...'
        });
        menus.registerMenuAction(CommonMenus.MANAGE_SETTINGS, {
            commandId: OPEN_THOTH_EXTENSIONS_MODAL.id,
            label: 'Thoth Extensions...'
        });
        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: OPEN_THOTH_LICENSE_MODAL.id,
            label: 'License...',
            order: '3'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: OPEN_THOTH_EXTENSIONS_MODAL.id,
            keybinding: 'alt+shift+x'
        });
    }
}
