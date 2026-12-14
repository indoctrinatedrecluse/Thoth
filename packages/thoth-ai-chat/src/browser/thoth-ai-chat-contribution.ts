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
import { ThothAiChatWidget } from './thoth-ai-chat-widget';

@injectable()
export class ThothAiChatContribution
    extends AbstractViewContribution<ThothAiChatWidget>
    implements ThothExtensionContribution {

    constructor() {
        super({
            widgetId: ThothAiChatWidget.ID,
            widgetName: ThothAiChatWidget.LABEL,
            defaultWidgetOptions: {
                area: 'right'
            },
            toggleCommandId: 'thoth.aiChat:toggle'
        });
    }

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ai-chat',
            name: 'Thoth BYOK AI Chat',
            description: 'Multi-provider BYOK AI Chat (Gemini, OpenAI, Claude, DeepSeek, OpenRouter, Ollama) with streaming reasoning and YOLO mode.',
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
            commandId: 'thoth.aiChat:toggle',
            label: 'Thoth AI Chat'
        });
    }

    override registerKeybindings(keybindings: KeybindingRegistry): void {
        super.registerKeybindings(keybindings);
        keybindings.registerKeybinding({
            command: 'thoth.aiChat:toggle',
            keybinding: 'ctrlcmd+shift+a'
        });
    }
}
