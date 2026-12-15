import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { OpenerService } from '@theia/core/lib/browser';
import { EditorManager } from '@theia/editor/lib/browser';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { FileDialogService } from '@theia/filesystem/lib/browser';
import { TerminalService } from '@theia/terminal/lib/browser/base/terminal-service';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    ChatMessage,
    ChatSessionRecord,
    ChatSessionSummary,
    ChatToolEvent,
    ThothAiCoreBackendService,
    WorkspaceFileEntry
} from '@thoth/ai-core/lib/common/ai-types';
import { buildContextHistoryWindow } from '@thoth/ai-core/lib/common/chat-history-limits';
import {
    ThothChatShell,
    PendingCommandPrompt
} from '@thoth/ai-core/lib/browser/thoth-chat-shell';
import { ThothDiffService } from '@thoth/ai-core/lib/browser/thoth-diff-service';
import { ThothNotificationsEngine } from '@thoth/notifications/lib/browser/thoth-notifications-engine';
import {
    AgyStatusResult,
    AntigravityBackendService
} from '../common/antigravity-protocol';

@injectable()
export class ThothAntigravityWidget extends ReactWidget {
    static readonly ID = 'thoth-ai-antigravity:widget';
    static readonly LABEL = 'Antigravity';

    @inject(AntigravityBackendService)
    protected readonly agyBackend: AntigravityBackendService;

    @inject(ThothAiCoreBackendService)
    protected readonly aiCore: ThothAiCoreBackendService;

    @inject(FileDialogService)
    protected readonly fileDialogService: FileDialogService;

    @inject(TerminalService)
    protected readonly terminalService: TerminalService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(OpenerService)
    protected readonly openerService: OpenerService;

    @inject(ThothDiffService)
    protected readonly diffService: ThothDiffService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(ThothNotificationsEngine)
    protected readonly notifications: ThothNotificationsEngine;

    private status: AgyStatusResult = { state: 'not-installed', message: 'Checking agy acp...' };
    private installing = false;
    private installLog = '';
    private guideMinimized = false;

    private mode: 'default' | 'auto' = 'default';
    private selectedModel = 'agy-acp:default';
    private activeChat: ChatSessionRecord = this.createEmptySession();
    private historyItems: ChatSessionSummary[] = [];
    private historyOpen = false;

    private streaming = false;
    private activeRunId = '';
    private streamingText = '';
    private streamingReasoning = '';
    private streamingTools: ChatToolEvent[] = [];
    private pendingCommand: PendingCommandPrompt | undefined;

    @postConstruct()
    protected init(): void {
        this.id = ThothAntigravityWidget.ID;
        this.title.label = ThothAntigravityWidget.LABEL;
        this.title.caption = 'Antigravity (agy acp)';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-rocket';

        this.toDispose.push(
            this.workspaceService.onWorkspaceChanged(() => void this.onWorkspaceChanged())
        );

        void this.refreshStatus();
        void this.onWorkspaceChanged();
    }

    handleStreamDelta(runId: string, delta: string): void {
        if (runId !== this.activeRunId) {
            return;
        }
        this.streamingText += delta;
        this.update();
    }

    handleReasoningDelta(runId: string, delta: string): void {
        if (runId !== this.activeRunId) {
            return;
        }
        this.streamingReasoning += delta;
        this.update();
    }

    handleToolEvent(runId: string, ev: ChatToolEvent): void {
        if (runId !== this.activeRunId) {
            return;
        }
        const idx = this.streamingTools.findIndex(t => t.id === ev.id);
        if (idx >= 0) {
            this.streamingTools[idx] = ev;
        } else {
            this.streamingTools.push(ev);
        }
        if (ev.kind === 'write' && ev.status === 'success' && ev.filePath) {
            void this.syncSavedEditorFile(ev.filePath);
        }
        this.update();
    }

    private async syncSavedEditorFile(filePath: string): Promise<void> {
        const targetUri = URI.fromFilePath(filePath).toString();
        const openWidget = this.editorManager.all.find(w => w.editor.uri.toString() === targetUri);
        if (openWidget) {
            try {
                await openWidget.saveable.save();
            } catch {
                // Non-fatal if file is read-only or dirty-locked
            }
        }
    }

    handleCommandApprovalRequest(runId: string, approvalId: string, command: string): void {
        if (runId !== this.activeRunId) {
            return;
        }
        this.pendingCommand = { id: approvalId, command };
        this.update();
    }

    private getWorkspacePath(): string {
        return this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
    }

    private createEmptySession(): ChatSessionRecord {
        const now = new Date().toISOString();
        return {
            id: `agy-${Date.now()}`,
            namespace: 'antigravity',
            workspaceKey: this.getWorkspacePath() || 'global',
            title: 'New Antigravity Chat',
            createdAt: now,
            updatedAt: now,
            archived: false,
            truncatedCount: 0,
            messages: []
        };
    }

    async refreshStatus(): Promise<void> {
        this.status = await this.agyBackend.checkStatus();
        if (this.status.rememberedPathMissing && this.status.missingRememberedPath) {
            this.notifications.notify({
                title: 'Antigravity Executable Not Found',
                detail: this.status.executablePath
                    ? `agy acp exe was not found at remembered location (${this.status.missingRememberedPath}). Auto-detected and remembered ${this.status.executablePath} instead.`
                    : `agy acp exe was not found at remembered location (${this.status.missingRememberedPath}). Reverted to auto-checks; select the executable manually or auto-install.`,
                severity: 'warning',
                source: 'Antigravity ACP',
                stickyKey: 'antigravity-missing-remembered-exe'
            });
        }
        this.update();
    }

    private async onWorkspaceChanged(): Promise<void> {
        const ws = this.getWorkspacePath();
        this.historyItems = await this.aiCore.listChats('antigravity', ws);
        if (this.historyItems.length > 0) {
            const latest = await this.aiCore.loadChat('antigravity', ws, this.historyItems[0].id);
            if (latest) {
                this.activeChat = latest;
                this.update();
                return;
            }
        }
        this.activeChat = this.createEmptySession();
        this.update();
    }

    private async startNewChat(): Promise<void> {
        const ws = this.getWorkspacePath();
        if (this.activeChat.messages.length > 0) {
            await this.aiCore.archiveChat('antigravity', ws, this.activeChat.id);
        }
        this.activeChat = this.createEmptySession();
        this.historyItems = await this.aiCore.listChats('antigravity', ws);
        this.update();
    }

    private async sendPrompt(text: string, mentionedFiles: WorkspaceFileEntry[]): Promise<void> {
        const ws = this.getWorkspacePath();
        const userMsg: ChatMessage = {
            id: `u-${Date.now()}`,
            role: 'user',
            content: text,
            timestamp: new Date().toISOString()
        };

        const title = this.activeChat.messages.length === 0
            ? text.slice(0, 42)
            : this.activeChat.title;

        this.activeChat = await this.aiCore.saveChat(
            {
                ...this.activeChat,
                title,
                updatedAt: new Date().toISOString(),
                messages: [...this.activeChat.messages, userMsg]
            },
            ws
        );

        const mentionedContents = await Promise.all(
            mentionedFiles.map(async f => ({
                relativePath: f.relativePath,
                content: await this.aiCore.readWorkspaceFile(f.fullPath)
            }))
        );

        this.streaming = true;
        this.activeRunId = `agy-run-${Date.now()}`;
        this.streamingText = '';
        this.streamingReasoning = '';
        this.streamingTools = [];
        this.pendingCommand = undefined;
        this.update();

        const historyWindow = buildContextHistoryWindow(this.activeChat.messages.slice(0, -1));
        const res = await this.agyBackend.runAcpPrompt({
            runId: this.activeRunId,
            mode: this.mode,
            workspacePath: ws,
            prompt: text,
            history: historyWindow,
            mentionedFiles: mentionedContents
        });

        const assistantContent = res.error
            ? `${res.content ? res.content + '\n\n' : ''}[ACP Error] ${res.error}`
            : res.content || '(Empty ACP response)';

        const assistantMsg: ChatMessage = {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: assistantContent,
            reasoning: res.reasoning || undefined,
            toolEvents: res.toolEvents.length > 0 ? res.toolEvents : undefined,
            timestamp: new Date().toISOString()
        };

        this.streaming = false;
        this.pendingCommand = undefined;
        this.activeChat = await this.aiCore.saveChat(
            {
                ...this.activeChat,
                updatedAt: new Date().toISOString(),
                messages: [...this.activeChat.messages, assistantMsg]
            },
            ws
        );
        this.historyItems = await this.aiCore.listChats('antigravity', ws);
        this.update();
    }

    private async openWriteDiff(ev: ChatToolEvent): Promise<void> {
        await this.diffService.openWriteDiff(ev);
    }

    protected render(): React.ReactNode {
        // Dynamic transition: once ready, zero setup UI remnants remain
        if (this.status.state === 'ready') {
            const ws = this.getWorkspacePath();
            return (
                <ThothChatShell
                    title="Antigravity (agy acp)"
                    modeLabelA="Default"
                    modeLabelB="Turbo"
                    mode={this.mode}
                    onModeChange={m => {
                        this.mode = m;
                        this.update();
                    }}
                    models={[{ id: 'agy-acp:default', label: `Antigravity ACP (${this.status.version ?? 'active'})`, queried: false }]}
                    selectedModel={this.selectedModel}
                    onModelChange={m => {
                        this.selectedModel = m;
                        this.update();
                    }}
                    messages={this.activeChat.messages}
                    streaming={this.streaming}
                    streamingText={this.streamingText}
                    streamingReasoning={this.streamingReasoning}
                    streamingTools={this.streamingTools}
                    historyOpen={this.historyOpen}
                    historyItems={this.historyItems}
                    activeChatId={this.activeChat.id}
                    truncatedCount={this.activeChat.truncatedCount}
                    pendingCommand={this.pendingCommand}
                    onApproveCommand={approved => {
                        if (this.pendingCommand) {
                            const id = this.pendingCommand.id;
                            this.pendingCommand = undefined;
                            void this.agyBackend.resolvePermission(id, approved);
                            this.update();
                        }
                    }}
                    onNewChat={() => void this.startNewChat()}
                    onToggleHistory={() => {
                        this.historyOpen = !this.historyOpen;
                        this.update();
                    }}
                    onOpenArchivedChat={async id => {
                        const loaded = await this.aiCore.loadChat('antigravity', ws, id);
                        if (loaded) {
                            this.activeChat = loaded;
                            this.historyOpen = false;
                            this.update();
                        }
                    }}
                    onDeleteArchivedChat={async id => {
                        await this.aiCore.deleteChat('antigravity', ws, id);
                        this.historyItems = await this.aiCore.listChats('antigravity', ws);
                        if (this.activeChat.id === id) {
                            this.activeChat = this.createEmptySession();
                        }
                        this.update();
                    }}
                    onOpenDiff={ev => void this.openWriteDiff(ev)}
                    onReviewAllDiffs={events => void this.diffService.openMultiDiffReview(events)}
                    onQueryWorkspaceFiles={q => this.aiCore.listWorkspaceFiles(ws, q)}
                    onSend={(txt, files) => void this.sendPrompt(txt, files)}
                    onStop={() => void this.agyBackend.abortRun(this.activeRunId)}
                />
            );
        }

        return (
            <div className="thoth-agy-setup">
                <div className="thoth-agy-card">
                    <h3>Antigravity ACP Setup</h3>
                    <p className="thoth-agy-msg">{this.status.message}</p>

                    {this.status.state === 'not-installed' && (
                        <div className="thoth-agy-actions">
                            <button
                                type="button"
                                className="theia-button"
                                disabled={this.installing}
                                onClick={async () => {
                                    this.installing = true;
                                    this.installLog = 'Installing Antigravity CLI and adding to PATH...';
                                    this.update();
                                    const res = await this.agyBackend.autoInstallAndAddToPath();
                                    this.installing = false;
                                    this.installLog = res.message;
                                    await this.refreshStatus();
                                }}
                            >
                                {this.installing ? 'Installing...' : 'Auto-Install & Add to PATH'}
                            </button>

                            <button
                                type="button"
                                className="theia-button secondary"
                                onClick={async () => {
                                    const selected = await this.fileDialogService.showOpenDialog({
                                        title: 'Select agy Executable',
                                        canSelectFiles: true,
                                        canSelectFolders: false,
                                        canSelectMany: false
                                    });
                                    if (!selected) {
                                        return;
                                    }
                                    const res = await this.agyBackend.validateAndSetExecutable(selected.path.fsPath());
                                    this.status = res;
                                    if (res.state === 'not-installed') {
                                        this.messages.error(res.message);
                                    }
                                    this.update();
                                }}
                            >
                                Select agy Executable Manually...
                            </button>
                        </div>
                    )}

                    {this.status.state === 'not-logged-in' && (
                        <div className="thoth-agy-guide">
                            <button
                                type="button"
                                className="thoth-agy-guide-toggle"
                                onClick={() => {
                                    this.guideMinimized = !this.guideMinimized;
                                    this.update();
                                }}
                            >
                                <span>{this.guideMinimized ? '▶' : '▼'} Manual CLI Login Guide (Personal / Business Google Account)</span>
                            </button>
                            {!this.guideMinimized && (
                                <div className="thoth-agy-guide-body">
                                    <p>
                                        Detected <code>{this.status.executablePath}</code>. Authentication cannot be automated — sign in manually via the CLI using your <strong>personal or business Google account</strong> that holds your Antigravity subscription (Google AI Pro / Ultra / Enterprise):
                                    </p>
                                    <ol>
                                        <li>Click <strong>Launch Login in Terminal</strong> below (or run <code>agy auth login</code> in any terminal).</li>
                                        <li>Complete the browser OAuth flow with your subscribed personal or business Google account.</li>
                                        <li>Return here and click <strong>Refresh Status</strong> to unlock the Antigravity chat interface.</li>
                                    </ol>
                                </div>
                            )}
                            <div className="thoth-agy-actions">
                                <button
                                    type="button"
                                    className="theia-button"
                                    onClick={async () => {
                                        const term = await this.terminalService.newTerminal({
                                            title: 'Antigravity Login'
                                        });
                                        await term.start();
                                        this.terminalService.open(term);
                                        term.sendText(`"${this.status.executablePath}" auth login\r\n`);
                                    }}
                                >
                                    Launch Login in Terminal
                                </button>
                                <button
                                    type="button"
                                    className="theia-button secondary"
                                    onClick={async () => {
                                        const selected = await this.fileDialogService.showOpenDialog({
                                            title: 'Select agy Executable',
                                            canSelectFiles: true,
                                            canSelectFolders: false,
                                            canSelectMany: false
                                        });
                                        if (!selected) {
                                            return;
                                        }
                                        const res = await this.agyBackend.validateAndSetExecutable(selected.path.fsPath());
                                        this.status = res;
                                        if (res.state === 'not-installed') {
                                            this.messages.error(res.message);
                                        }
                                        this.update();
                                    }}
                                >
                                    Change agy Executable...
                                </button>
                            </div>
                        </div>
                    )}

                    {this.installLog && <p className="thoth-agy-log">{this.installLog}</p>}

                    <div className="thoth-agy-footer">
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => void this.refreshStatus()}
                        >
                            Refresh Status
                        </button>
                    </div>
                </div>
            </div>
        );
    }
}
