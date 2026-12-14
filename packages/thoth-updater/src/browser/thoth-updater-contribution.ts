import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry
} from '@theia/core/lib/common';
import {
    CommonMenus,
    FrontendApplicationContribution
} from '@theia/core/lib/browser';
import { ThothUpdaterBackendService } from '../common/updater-protocol';
import { ThothUpdaterModalDialog } from './thoth-updater-modal';

export const CHECK_FOR_UPDATES_CMD: Command = {
    id: 'thoth.updater.checkForUpdates',
    category: 'Thoth',
    label: 'Check for Updates...'
};

@injectable()
export class ThothUpdaterContribution
    implements FrontendApplicationContribution, CommandContribution, MenuContribution {

    @inject(ThothUpdaterBackendService)
    protected readonly updaterBackend: ThothUpdaterBackendService;

    @inject(ThothUpdaterModalDialog)
    protected readonly updaterModal: ThothUpdaterModalDialog;

    onStart(): void {
        void this.checkOnStartup();
    }

    private async checkOnStartup(): Promise<void> {
        try {
            await this.updaterBackend.cleanupTempUpdates();
            const res = await this.updaterBackend.checkForUpdates();
            if (res.updateAvailable) {
                this.updaterModal.setInitialResult(res);
                void this.updaterModal.open();
            }
        } catch {
            // Offline or GitHub API unreachable
        }
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(CHECK_FOR_UPDATES_CMD, {
            execute: () => this.updaterModal.open()
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: CHECK_FOR_UPDATES_CMD.id,
            label: 'Check for Updates...',
            order: '4'
        });
    }
}
