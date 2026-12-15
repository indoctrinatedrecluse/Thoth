import { inject, injectable } from '@theia/core/shared/inversify';
import { CommandRegistry, CommandService } from '@theia/core/lib/common';
import {
    AbstractViewContribution,
    FrontendApplication,
    FrontendApplicationContribution
} from '@theia/core/lib/browser';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothBackdropManager } from './thoth-backdrop-manager';
import { ThothCanvasWidget } from './thoth-canvas-widget';

@injectable()
export class ThothCanvasContribution
    extends AbstractViewContribution<ThothCanvasWidget>
    implements FrontendApplicationContribution {

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(ThothBackdropManager)
    protected readonly backdropManager: ThothBackdropManager;

    constructor() {
        super({
            widgetId: ThothCanvasWidget.ID,
            widgetName: ThothCanvasWidget.LABEL,
            defaultWidgetOptions: {
                area: 'main'
            },
            toggleCommandId: 'thoth.canvas:toggle'
        });
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);
        registry.registerCommand(
            {
                id: 'thoth.backdrop:cycle',
                category: 'Thoth',
                label: 'Cycle Background Mode (Particles / Still+Gold / Moving / Off)'
            },
            {
                execute: () => this.backdropManager.cycleMode()
            }
        );
    }

    onStart(_app: FrontendApplication): void {
        this.backdropManager.initialize();
        this.workspaceService.onWorkspaceChanged(roots => {
            if (roots.length > 0) {
                this.shell.expandPanel('left');
                void this.commandService.executeCommand('workbench.files.action.focusFilesExplorer').catch(() => undefined);
            }
        });
    }

    async onDidInitializeLayout(_app: FrontendApplication): Promise<void> {
        if (this.workspaceService.tryGetRoots().length > 0) {
            this.shell.expandPanel('left');
            void this.commandService.executeCommand('fileNavigator:activate').catch(() => undefined);
        }
    }

    /**
     * Open the Thoth Canvas only during initial default layout creation
     * so restored workspaces, Explorer, and editors are never overwritten.
     */
    async initializeLayout(_app: FrontendApplication): Promise<void> {
        await this.openView({ activate: false });
    }
}
