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
import { ThothGitStudioWidget } from './thoth-git-studio-widget';

@injectable()
export class ThothGitStudioContribution
    extends AbstractViewContribution<ThothGitStudioWidget>
    implements ThothExtensionContribution {

    constructor() {
        super({
            widgetId: ThothGitStudioWidget.ID,
            widgetName: ThothGitStudioWidget.LABEL,
            defaultWidgetOptions: {
                area: 'left'
            },
            toggleCommandId: 'thoth.gitStudio:toggle'
        });
    }

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/git-studio',
            name: 'Thoth Visual Git Studio',
            description: 'Staging (M/A/D/?), live diffs, SVG commit/branch tree, and GitHub workflow runs.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        // Registered via Theia DI view contribution
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: 'thoth.gitStudio:toggle',
            label: 'Thoth Git Studio'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: 'thoth.gitStudio:toggle',
            keybinding: 'ctrlcmd+shift+g'
        });
    }
}
