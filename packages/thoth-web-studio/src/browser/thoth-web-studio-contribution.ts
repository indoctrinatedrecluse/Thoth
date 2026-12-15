import { inject, injectable } from '@theia/core/shared/inversify';
import {
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry,
    MessageService
} from '@theia/core/lib/common';
import { AbstractViewContribution, CommonMenus } from '@theia/core/lib/browser';
import { EditorManager } from '@theia/editor/lib/browser';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothWebStudioBackendService } from '../common/web-studio-protocol';
import { ThothWebStudioWidget, WebStudioTab } from './thoth-web-studio-widget';

export namespace ThothWebStudioCommands {
    export const OPEN_BROWSER = { id: 'thoth.webStudio.openBrowser', label: 'Thoth: Open Internal Chromium Browser' };
    export const TOGGLE_LIVE_RELOAD = { id: 'thoth.webStudio.toggleLiveReload', label: 'Thoth: Toggle Live Reload / Hotwire' };
    export const OPEN_ENDPOINTS = { id: 'thoth.webStudio.openEndpoints', label: 'Thoth: Open Full-Stack Endpoint & DTO Studio' };
    export const OPEN_TESTS = { id: 'thoth.webStudio.openTests', label: 'Thoth: Open Unified Java & JS Test Explorer' };
    export const FORMAT_PRETTIER = { id: 'thoth.webStudio.formatPrettier', label: 'Thoth: Format Active File (Prettier)' };
    export const CHECK_TS_DIAGNOSTICS = { id: 'thoth.webStudio.checkTsDiagnostics', label: 'Thoth: Check JS/TS Compiler Diagnostics' };
}

@injectable()
export class ThothWebStudioContribution
    extends AbstractViewContribution<ThothWebStudioWidget>
    implements CommandContribution, MenuContribution {

    @inject(ThothWebStudioBackendService)
    protected readonly backend: ThothWebStudioBackendService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    constructor() {
        super({
            widgetId: ThothWebStudioWidget.ID,
            widgetName: ThothWebStudioWidget.LABEL,
            defaultWidgetOptions: { area: 'main' }
        });
    }

    private async openTab(tab: WebStudioTab): Promise<void> {
        const w = await this.openView({ activate: true });
        w.setTab(tab);
    }

    override registerCommands(registry: CommandRegistry): void {
        super.registerCommands(registry);
        registry.registerCommand(ThothWebStudioCommands.OPEN_BROWSER, {
            execute: () => void this.openTab('browser')
        });
        registry.registerCommand(ThothWebStudioCommands.OPEN_ENDPOINTS, {
            execute: () => void this.openTab('endpoints')
        });
        registry.registerCommand(ThothWebStudioCommands.OPEN_TESTS, {
            execute: () => void this.openTab('tests')
        });
        registry.registerCommand(ThothWebStudioCommands.TOGGLE_LIVE_RELOAD, {
            execute: async () => {
                const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
                if (!ws) {
                    this.messages.warn('Open a workspace first to toggle Live Reload.');
                    return;
                }
                const current = await this.backend.getLiveReloadStatus();
                const next = current.running
                    ? await this.backend.stopLiveReload()
                    : await this.backend.startLiveReload(ws);
                this.messages.info(next.running ? `Live Reload active on port ${next.port} (${next.projectKind}).` : 'Live Reload stopped.');
                await this.openTab('hotwire');
            }
        });
        registry.registerCommand(ThothWebStudioCommands.FORMAT_PRETTIER, {
            execute: async () => {
                const active = this.editorManager.currentEditor;
                if (!active) {
                    this.messages.info('Open a JS/TS/CSS/HTML/JSON file to format.');
                    return;
                }
                const doc = active.editor.document;
                const res = await this.backend.formatWithPrettier(doc.uri, doc.getText());
                if (res.error) {
                    this.messages.warn(res.error);
                    return;
                }
                if (res.changed) {
                    await active.editor.replaceText({
                        source: 'thoth-prettier',
                        replaceOperations: [{
                            range: {
                                start: { line: 0, character: 0 },
                                end: { line: doc.lineCount, character: 0 }
                            },
                            text: res.formatted
                        }]
                    });
                    this.messages.info(`Formatted with Prettier (${res.parser}).`);
                } else {
                    this.messages.info('Already formatted.');
                }
            }
        });
        registry.registerCommand(ThothWebStudioCommands.CHECK_TS_DIAGNOSTICS, {
            execute: async () => {
                const active = this.editorManager.currentEditor;
                if (!active) {
                    this.messages.info('Open a JS/TS file to check diagnostics.');
                    return;
                }
                const doc = active.editor.document;
                const diags = await this.backend.checkTypeScriptDiagnostics(doc.uri, doc.getText());
                if (diags.length === 0) {
                    this.messages.info('TypeScript diagnostics: 0 issues.');
                } else {
                    this.messages.warn(`Found ${diags.length} diagnostic(s). First: L${diags[0].line}:${diags[0].column} ${diags[0].message}`);
                }
            }
        });
    }

    override registerMenus(menus: MenuModelRegistry): void {
        super.registerMenus(menus);
        menus.registerMenuAction(CommonMenus.VIEW_VIEWS, {
            commandId: ThothWebStudioCommands.OPEN_BROWSER.id,
            label: 'Web & Full-Stack Studio (Browser / Hotwire / Endpoints / Tests)'
        });
    }
}
