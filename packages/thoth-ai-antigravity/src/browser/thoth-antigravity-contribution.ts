import { injectable } from '@theia/core/shared/inversify';
import { MenuModelRegistry } from '@theia/core/lib/common';
import {
    AbstractViewContribution,
    CommonMenus,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';
import { ThothAntigravityWidget } from './thoth-antigravity-widget';

@injectable()
export class ThothAntigravityContribution
    extends AbstractViewContribution<ThothAntigravityWidget>
    implements ThothExtensionContribution {

    constructor() {
        super({
            widgetId: ThothAntigravityWidget.ID,
            widgetName: ThothAntigravityWidget.LABEL,
            defaultWidgetOptions: {
                area: 'right'
            },
            toggleCommandId: 'thoth.antigravity:toggle'
        });
    }

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ai-antigravity',
            name: 'Antigravity ACP Client (agy acp)',
            description: 'Connects to local agy acp with auto-install/PATH detection, Google auth guide, Turbo mode, and workspace history.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: 'thoth.antigravity:toggle',
            label: 'Antigravity (agy acp)'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: 'thoth.antigravity:toggle',
            keybinding: 'ctrlcmd+shift+y'
        });
    }
}
