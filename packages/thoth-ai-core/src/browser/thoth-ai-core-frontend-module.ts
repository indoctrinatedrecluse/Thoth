import { inject, injectable } from '@theia/core/shared/inversify';
import { ContainerModule } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry
} from '@theia/core/lib/common';
import { CommonMenus } from '@theia/core/lib/browser';
import { WebSocketConnectionProvider } from '@theia/core/lib/browser/messaging';
import {
    AI_CORE_SERVICE_PATH,
    ThothAiCoreBackendService
} from '../common/ai-types';
import { ThothApiKeysModalDialog } from './thoth-api-keys-modal';
import '../../src/browser/style/thoth-ai-core.css';

export const OPEN_API_KEYS_COMMAND: Command = {
    id: 'thoth.ai.manageApiKeys',
    category: 'Thoth AI',
    label: 'Manage AI API Keys & Endpoints...'
};

@injectable()
export class ThothAiCoreContribution implements CommandContribution, MenuContribution {
    @inject(ThothApiKeysModalDialog)
    protected readonly apiKeysModal: ThothApiKeysModalDialog;

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(OPEN_API_KEYS_COMMAND, {
            execute: () => this.apiKeysModal.open()
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: OPEN_API_KEYS_COMMAND.id,
            label: 'Thoth AI API Keys...'
        });
        menus.registerMenuAction(CommonMenus.MANAGE_SETTINGS, {
            commandId: OPEN_API_KEYS_COMMAND.id,
            label: 'Thoth AI API Keys...'
        });
    }
}

export default new ContainerModule(bind => {
    bind(ThothAiCoreBackendService).toDynamicValue(ctx =>
        WebSocketConnectionProvider.createProxy<ThothAiCoreBackendService>(
            ctx.container,
            AI_CORE_SERVICE_PATH
        )
    ).inSingletonScope();

    bind(ThothApiKeysModalDialog).toSelf().inSingletonScope();
    bind(ThothAiCoreContribution).toSelf().inSingletonScope();
    bind(CommandContribution).toService(ThothAiCoreContribution);
    bind(MenuContribution).toService(ThothAiCoreContribution);
});
