import { inject, injectable } from '@theia/core/shared/inversify';
import {
    CommandContribution,
    CommandRegistry,
    CommandService,
    MenuContribution,
    MenuModelRegistry,
    MessageService
} from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { Diagnostic, DiagnosticSeverity } from '@theia/core/shared/vscode-languageserver-protocol';
import {
    AbstractViewContribution,
    CommonMenus,
    FrontendApplicationContribution
} from '@theia/core/lib/browser';
import { EditorManager, EditorWidget } from '@theia/editor/lib/browser';
import { ProblemManager } from '@theia/markers/lib/browser/problem/problem-manager';
import { OutputChannelManager } from '@theia/output/lib/browser/output-channel';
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
    implements FrontendApplicationContribution, CommandContribution, MenuContribution {

    @inject(ThothWebStudioBackendService)
    protected readonly backend: ThothWebStudioBackendService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @inject(ProblemManager)
    protected readonly problemManager: ProblemManager;

    @inject(OutputChannelManager)
    protected readonly outputChannels: OutputChannelManager;

    private readonly diagTimers = new Map<string, number>();

    constructor() {
        super({
            widgetId: ThothWebStudioWidget.ID,
            widgetName: ThothWebStudioWidget.LABEL,
            defaultWidgetOptions: { area: 'main' }
        });
    }

    onStart(): void {
        this.editorManager.onCreated(widget => {
            this.attachDiagnosticsWatcher(widget);
        });
        for (const existing of this.editorManager.all) {
            this.attachDiagnosticsWatcher(existing);
        }
    }

    private attachDiagnosticsWatcher(widget: EditorWidget): void {
        const uriStr = widget.editor.uri.toString();
        if (!/\.(ts|tsx|js|jsx|mjs)$/i.test(uriStr)) {
            return;
        }
        const schedule = () => {
            const prev = this.diagTimers.get(uriStr);
            if (prev !== undefined) {
                window.clearTimeout(prev);
            }
            this.diagTimers.set(uriStr, window.setTimeout(() => {
                void this.publishDiagnostics(uriStr, widget.editor.document.getText());
            }, 500));
        };
        schedule();
        widget.editor.onDocumentContentChanged(() => schedule());
    }

    private async publishDiagnostics(uriStr: string, content: string): Promise<Diagnostic[]> {
        const raw = await this.backend.checkTypeScriptDiagnostics(uriStr, content);
        const mapped: Diagnostic[] = raw.map(d => ({
            range: {
                start: { line: Math.max(0, d.line - 1), character: Math.max(0, d.column - 1) },
                end: { line: Math.max(0, d.line - 1), character: Math.max(0, d.column) }
            },
            severity: d.severity === 'error' ? DiagnosticSeverity.Error : DiagnosticSeverity.Warning,
            code: d.code,
            source: 'thoth-ts',
            message: d.message
        }));
        this.problemManager.setMarkers(new URI(uriStr), 'thoth-ts', mapped);
        return mapped;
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
            execute: async () => {
                const activated = await this.shell.activateWidget('test-view-container');
                if (!activated) {
                    await this.commandService.executeCommand('testing.showTestOutput').catch(() => undefined);
                }
            }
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
                const ch = this.outputChannels.getChannel('Thoth Live Reload');
                ch.appendLine(next.running
                    ? `[${new Date().toLocaleTimeString()}] Live Reload started on port ${next.port} (${next.projectKind})`
                    : `[${new Date().toLocaleTimeString()}] Live Reload stopped`);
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
                const diags = await this.publishDiagnostics(doc.uri, doc.getText());
                const ch = this.outputChannels.getChannel('Thoth TypeScript');
                ch.appendLine(`[${new Date().toLocaleTimeString()}] Checked ${doc.uri}: ${diags.length} diagnostic(s).`);
                if (diags.length === 0) {
                    this.messages.info('TypeScript diagnostics: 0 issues (Problems panel updated).');
                } else {
                    this.messages.warn(`Found ${diags.length} diagnostic(s) in Problems panel.`);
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
