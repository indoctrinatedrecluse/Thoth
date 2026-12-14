import { injectable } from '@theia/core/shared/inversify';
import { MenuModelRegistry } from '@theia/core/lib/common';
import { AbstractViewContribution, CommonMenus, KeybindingRegistry } from '@theia/core/lib/browser';
import { ThothMarkdownPreviewWidget } from './thoth-markdown-preview-widget';

@injectable()
export class ThothMarkdownPreviewContribution extends AbstractViewContribution<ThothMarkdownPreviewWidget> {
    constructor() {
        super({
            widgetId: ThothMarkdownPreviewWidget.ID,
            widgetName: ThothMarkdownPreviewWidget.LABEL,
            defaultWidgetOptions: {
                area: 'main',
                mode: 'split-right'
            },
            toggleCommandId: 'thoth.markdown.preview:toggle'
        });
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: 'thoth.markdown.preview:toggle',
            label: 'Markdown Live Preview'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: 'thoth.markdown.preview:toggle',
            keybinding: 'ctrlcmd+shift+v'
        });
    }
}
