import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { CommandService, MessageService } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { OpenerService } from '@theia/core/lib/browser';
import { EditorManager } from '@theia/editor/lib/browser';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    AiProviderId,
    ChatMessage,
    ChatSessionRecord,
    ChatSessionSummary,
    ChatToolEvent,
    DEFAULT_AI_PROVIDERS,
    ThothAiCoreBackendService,
    WorkspaceFileEntry
} from '@thoth/ai-core/lib/common/ai-types';
import { buildContextHistoryWindow } from '@thoth/ai-core/lib/common/chat-history-limits';
import { ThothApiKeysModalDialog } from '@thoth/ai-core/lib/browser/thoth-api-keys-modal';
import { ThothChatShell, ModelOption, PendingCommandPrompt } from '@thoth/ai-core/lib/browser/thoth-chat-shell';
import { ThothDiffService } from '@thoth/ai-core/lib/browser/thoth-diff-service';
import { AiChatBackendService } from '../common/ai-chat-protocol';

@injectable()
export class ThothAiChatWidget extends ReactWidget {
    static readonly ID = 'thoth-ai-chat:widget';
    static readonly LABEL = 'Thoth AI Chat';

    @inject(AiChatBackendService)
    protected readonly chatBackend: AiChatBackendService;

    @inject(ThothAiCoreBackendService)
    protected readonly aiCore: ThothAiCoreBackendService;

    @inject(ThothApiKeysModalDialog)
    protected readonly apiKeysModal: ThothApiKeysModalDialog;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(OpenerService)
    protected readonly openerService: OpenerService;

    @inject(ThothDiffService)
    protected readonly diffService: ThothDiffService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private models: ModelOption[] = [];
    private selectedModel = 'gemini:gemini-2.5-flash';
    private mode: 'default' | 'auto' = 'default';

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
        this.id = ThothAiChatWidget.ID;
        this.title.label = ThothAiChatWidget.LABEL;
        this.title.caption = 'Thoth BYOK AI Chat';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-comment-discussion';

        this.toDispose.push(
            this.apiKeysModal.onDidUpdateSecrets.event(() => void this.refreshModels())
        );
        this.toDispose.push(
            this.workspaceService.onWorkspaceChanged(() => void this.onWorkspaceChanged())
        );

        void this.refreshModels();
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
            id: `chat-${Date.now()}`,
            namespace: 'aichat',
            workspaceKey: this.getWorkspacePath() || 'global',
            title: 'New Chat',
            createdAt: now,
            updatedAt: now,
            archived: false,
            truncatedCount: 0,
            messages: []
        };
    }

    private async refreshModels(): Promise<void> {
        const secrets = await this.aiCore.getProviderSecrets();
        const options: ModelOption[] = [];

        for (const provider of DEFAULT_AI_PROVIDERS) {
            const stored = secrets.find(s => s.providerId === provider.id);
            const queried = new Set(stored?.queriedModels ?? []);
            for (const qm of queried) {
                options.push({
                    id: `${provider.id}:${qm}`,
                    label: `${provider.name} — ${qm}`,
                    queried: true
                });
            }
            for (const dm of provider.defaultModels) {
                if (!queried.has(dm)) {
                    options.push({
                        id: `${provider.id}:${dm}`,
                        label: `${provider.name} — ${dm}`,
                        queried: false
                    });
                }
            }
        }

        this.models = options;
        if (!this.models.some(m => m.id === this.selectedModel) && this.models.length > 0) {
            this.selectedModel = this.models[0].id;
        }
        this.update();
    }

    private async onWorkspaceChanged(): Promise<void> {
        const ws = this.getWorkspacePath();
        this.historyItems = await this.aiCore.listChats('aichat', ws);
        if (this.historyItems.length > 0) {
            const latest = await this.aiCore.loadChat('aichat', ws, this.historyItems[0].id);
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
            await this.aiCore.archiveChat('aichat', ws, this.activeChat.id);
        }
        this.activeChat = this.createEmptySession();
        this.historyItems = await this.aiCore.listChats('aichat', ws);
        this.update();
    }

    private async sendQuery(text: string, mentionedFiles: WorkspaceFileEntry[]): Promise<void> {
        const ws = this.getWorkspacePath();
        const [providerRaw, ...modelParts] = this.selectedModel.split(':');
        const providerId = providerRaw as AiProviderId;
        const model = modelParts.join(':');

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
        this.activeRunId = `run-${Date.now()}`;
        this.streamingText = '';
        this.streamingReasoning = '';
        this.streamingTools = [];
        this.pendingCommand = undefined;
        this.update();

        const historyWindow = buildContextHistoryWindow(this.activeChat.messages.slice(0, -1));
        const res = await this.chatBackend.runChat({
            runId: this.activeRunId,
            providerId,
            model,
            mode: this.mode,
            workspacePath: ws,
            history: historyWindow,
            prompt: text,
            mentionedFiles: mentionedContents
        });

        const assistantContent = res.error
            ? `${res.content ? res.content + '\n\n' : ''}[Error] ${res.error}`
            : res.content || '(Empty response)';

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
        this.historyItems = await this.aiCore.listChats('aichat', ws);
        this.update();
    }

    private async openWriteDiff(ev: ChatToolEvent): Promise<void> {
        await this.diffService.openWriteDiff(ev);
    }

    protected render(): React.ReactNode {
        const ws = this.getWorkspacePath();
        return (
            <ThothChatShell
                title="Thoth AI Chat"
                modeLabelA="Default"
                modeLabelB="YOLO"
                mode={this.mode}
                onModeChange={m => {
                    this.mode = m;
                    this.update();
                }}
                models={this.models}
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
                        void this.chatBackend.resolveCommandApproval(id, approved);
                        this.update();
                    }
                }}
                onNewChat={() => void this.startNewChat()}
                onToggleHistory={() => {
                    this.historyOpen = !this.historyOpen;
                    this.update();
                }}
                onOpenArchivedChat={async id => {
                    const loaded = await this.aiCore.loadChat('aichat', ws, id);
                    if (loaded) {
                        this.activeChat = loaded;
                        this.historyOpen = false;
                        this.update();
                    }
                }}
                onDeleteArchivedChat={async id => {
                    await this.aiCore.deleteChat('aichat', ws, id);
                    this.historyItems = await this.aiCore.listChats('aichat', ws);
                    if (this.activeChat.id === id) {
                        this.activeChat = this.createEmptySession();
                    }
                    this.update();
                }}
                onOpenApiKeys={() => this.apiKeysModal.open()}
                onOpenDiff={ev => void this.openWriteDiff(ev)}
                onReviewAllDiffs={events => void this.diffService.openMultiDiffReview(events)}
                onQueryWorkspaceFiles={q => this.aiCore.listWorkspaceFiles(ws, q)}
                onSend={(txt, files) => void this.sendQuery(txt, files)}
                onStop={() => void this.chatBackend.abortRun(this.activeRunId)}
            />
        );
    }
}
