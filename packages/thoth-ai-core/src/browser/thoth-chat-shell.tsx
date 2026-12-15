import React from '@theia/core/shared/react';
import {
    ChatMessage,
    ChatSessionSummary,
    ChatToolEvent,
    WorkspaceFileEntry
} from '../common/ai-types';

export interface ModelOption {
    readonly id: string;
    readonly label: string;
    readonly queried: boolean;
}

export interface PendingCommandPrompt {
    readonly id: string;
    readonly command: string;
}

export interface ThothChatShellProps {
    readonly title: string;
    readonly modeLabelA: string;
    readonly modeLabelB: string;
    readonly mode: 'default' | 'auto';
    readonly onModeChange: (mode: 'default' | 'auto') => void;
    readonly models: ModelOption[];
    readonly selectedModel: string;
    readonly onModelChange: (modelId: string) => void;
    readonly messages: ChatMessage[];
    readonly streaming: boolean;
    readonly streamingText: string;
    readonly streamingReasoning: string;
    readonly streamingTools: ChatToolEvent[];
    readonly historyOpen: boolean;
    readonly historyItems: ChatSessionSummary[];
    readonly activeChatId: string;
    readonly truncatedCount: number;
    readonly pendingCommand?: PendingCommandPrompt;
    readonly onApproveCommand?: (approved: boolean) => void;
    readonly onNewChat: () => void;
    readonly onToggleHistory: () => void;
    readonly onOpenArchivedChat: (chatId: string) => void;
    readonly onDeleteArchivedChat: (chatId: string) => void;
    readonly onOpenApiKeys?: () => void;
    readonly onOpenDiff: (event: ChatToolEvent) => void;
    readonly onReviewAllDiffs?: (writeEvents: ChatToolEvent[]) => void;
    readonly onQueryWorkspaceFiles: (query: string) => Promise<WorkspaceFileEntry[]>;
    readonly onSend: (text: string, mentionedFiles: WorkspaceFileEntry[]) => void;
    readonly onStop?: () => void;
}

function buildSimpleLineDiff(before: string, after: string): string {
    const oldLines = before ? before.split(/\r?\n/) : [];
    const newLines = after ? after.split(/\r?\n/) : [];
    const out: string[] = [];
    const maxLen = Math.max(oldLines.length, newLines.length);
    for (let i = 0; i < maxLen; i++) {
        const o = oldLines[i];
        const n = newLines[i];
        if (o === n) {
            if (o !== undefined) {
                out.push(`  ${o}`);
            }
        } else {
            if (o !== undefined) {
                out.push(`- ${o}`);
            }
            if (n !== undefined) {
                out.push(`+ ${n}`);
            }
        }
    }
    return out.join('\n') || '(No changes)';
}

export const ThothChatShell: React.FC<ThothChatShellProps> = props => {
    const [input, setInput] = React.useState('');
    const [mentioned, setMentioned] = React.useState<WorkspaceFileEntry[]>([]);
    const [atSuggestions, setAtSuggestions] = React.useState<WorkspaceFileEntry[]>([]);
    const [expandedReasoning, setExpandedReasoning] = React.useState<Record<string, boolean>>({});
    const [expandedTools, setExpandedTools] = React.useState<Record<string, boolean>>({});
    const [expandedSummary, setExpandedSummary] = React.useState<Record<string, boolean>>({});
    const [activeDiff, setActiveDiff] = React.useState<ChatToolEvent | undefined>(undefined);
    const listEndRef = React.useRef<HTMLDivElement | null>(null);

    React.useEffect(() => {
        listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [props.messages.length, props.streamingText, props.streamingTools.length]);

    const handleInputChange = async (value: string) => {
        setInput(value);
        const match = value.match(/@([^\s@]*)$/);
        if (match) {
            const files = await props.onQueryWorkspaceFiles(match[1]);
            setAtSuggestions(files.slice(0, 8));
        } else {
            setAtSuggestions([]);
        }
    };

    const insertMention = (file: WorkspaceFileEntry) => {
        const replaced = input.replace(/@([^\s@]*)$/, `@${file.relativePath} `);
        setInput(replaced);
        if (!mentioned.some(m => m.fullPath === file.fullPath)) {
            setMentioned([...mentioned, file]);
        }
        setAtSuggestions([]);
    };

    const submit = () => {
        const trimmed = input.trim();
        if (!trimmed || props.streaming) {
            return;
        }
        const activeMentions = mentioned.filter(m => trimmed.includes(`@${m.relativePath}`));
        props.onSend(trimmed, activeMentions);
        setInput('');
        setMentioned([]);
        setAtSuggestions([]);
    };

    const renderToolBubble = (ev: ChatToolEvent) => {
        const isOpen = Boolean(expandedTools[ev.id]);
        const isWrite = ev.kind === 'write' && ev.filePath;
        return (
            <div key={ev.id} className={`thoth-bubble-tool thoth-tool--${ev.status}`}>
                <div className="thoth-bubble-tool-head">
                    <button
                        type="button"
                        className="thoth-bubble-toggle"
                        onClick={() => setExpandedTools(s => ({ ...s, [ev.id]: !s[ev.id] }))}
                    >
                        <span>{isOpen ? '▾' : '▸'}</span>
                        <span>[{ev.kind.toUpperCase()}] {ev.title}</span>
                    </button>
                    <div className="thoth-bubble-tool-right">
                        <span className="thoth-tool-status">{ev.status}</span>
                        {isWrite && (
                            <button
                                type="button"
                                className="thoth-diff-btn"
                                onClick={() => props.onOpenDiff(ev)}
                            >
                                Split Diff
                            </button>
                        )}
                    </div>
                </div>
                {isOpen && (
                    <pre className="thoth-bubble-tool-body">{ev.detail}</pre>
                )}
            </div>
        );
    };

    const renderRunSummary = (msgId: string, tools: ChatToolEvent[]) => {
        const important = tools.filter(t => t.kind === 'write' || t.kind === 'command');
        if (important.length === 0) {
            return null;
        }
        const isOpen = Boolean(expandedSummary[msgId]);
        const writeEvents = important.filter(t => t.kind === 'write' && t.filePath);
        const writes = writeEvents.length;
        const cmds = important.filter(t => t.kind === 'command').length;

        return (
            <div className="thoth-bubble-summary">
                <div className="thoth-summary-bar">
                    <button
                        type="button"
                        className="thoth-bubble-toggle"
                        onClick={() => setExpandedSummary(s => ({ ...s, [msgId]: !s[msgId] }))}
                    >
                        <span>{isOpen ? '▾' : '▸'}</span>
                        <span>Run Summary: {writes} write(s), {cmds} command(s)</span>
                    </button>
                    {writes > 0 && props.onReviewAllDiffs && (
                        <button
                            type="button"
                            className="thoth-review-btn"
                            onClick={() => props.onReviewAllDiffs?.(writeEvents)}
                        >
                            Review ({writes})
                        </button>
                    )}
                </div>
                {isOpen && (
                    <ul className="thoth-summary-list">
                        {important.map(item => (
                            <li key={item.id}>
                                <strong>{item.kind === 'write' ? 'WRITE' : 'CMD'}:</strong>{' '}
                                {item.kind === 'write' && item.filePath ? (
                                    <button
                                        type="button"
                                        className="thoth-summary-link"
                                        onClick={() => props.onOpenDiff(item)}
                                    >
                                        {item.title} (open split diff)
                                    </button>
                                ) : (
                                    <span>{item.title} ({item.status})</span>
                                )}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        );
    };

    const renderReasoning = (id: string, reasoning?: string, defaultExpanded = false) => {
        if (!reasoning || !reasoning.trim()) {
            return null;
        }
        const isOpen = expandedReasoning[id] ?? defaultExpanded;
        return (
            <div className="thoth-bubble-reasoning">
                <button
                    type="button"
                    className="thoth-bubble-toggle"
                    onClick={() => setExpandedReasoning(s => ({ ...s, [id]: !isOpen }))}
                >
                    <span>{isOpen ? '▾' : '▸'}</span>
                    <span>Reasoning</span>
                </button>
                {isOpen && <pre className="thoth-reasoning-body">{reasoning}</pre>}
            </div>
        );
    };

    return (
        <div className="thoth-chat-root">
            <header className="thoth-chat-header">
                <div className="thoth-chat-title-row">
                    <h3>{props.title}</h3>
                    <div className="thoth-chat-header-btns">
                        <button type="button" className="thoth-pill-btn" onClick={props.onNewChat}>
                            + New Chat
                        </button>
                        <button type="button" className="thoth-pill-btn" onClick={props.onToggleHistory}>
                            History ({props.historyItems.length})
                        </button>
                        {props.onOpenApiKeys && (
                            <button type="button" className="thoth-pill-btn" onClick={props.onOpenApiKeys}>
                                API Keys
                            </button>
                        )}
                    </div>
                </div>

                <div className="thoth-chat-controls">
                    <select
                        className="thoth-pill-select"
                        value={props.selectedModel}
                        onChange={e => props.onModelChange(e.target.value)}
                    >
                        {props.models.map(m => (
                            <option key={m.id} value={m.id}>
                                {m.queried ? `✦ [Queried] ${m.label}` : m.label}
                            </option>
                        ))}
                    </select>

                    <div className="thoth-mode-switch">
                        <button
                            type="button"
                            className={`thoth-mode-btn ${props.mode === 'default' ? 'is-active' : ''}`}
                            onClick={() => props.onModeChange('default')}
                        >
                            {props.modeLabelA}
                        </button>
                        <button
                            type="button"
                            className={`thoth-mode-btn thoth-mode-btn--hot ${props.mode === 'auto' ? 'is-active' : ''}`}
                            onClick={() => props.onModeChange('auto')}
                        >
                            {props.modeLabelB}
                        </button>
                    </div>
                </div>
            </header>

            {props.historyOpen && (
                <div className="thoth-history-drawer">
                    <div className="thoth-history-head">
                        <span>Workspace Chat History</span>
                        <button type="button" className="thoth-pill-btn" onClick={props.onToggleHistory}>
                            Close
                        </button>
                    </div>
                    {props.historyItems.length === 0 ? (
                        <p className="thoth-chat-empty">No archived chats for this workspace yet.</p>
                    ) : (
                        <ul className="thoth-history-list">
                            {props.historyItems.map(item => (
                                <li
                                    key={item.id}
                                    className={`thoth-history-item ${item.id === props.activeChatId ? 'is-current' : ''}`}
                                >
                                    <button
                                        type="button"
                                        className="thoth-history-open"
                                        onClick={() => props.onOpenArchivedChat(item.id)}
                                    >
                                        <span>{item.title}</span>
                                        <small>{item.messageCount} msgs</small>
                                    </button>
                                    <button
                                        type="button"
                                        className="thoth-history-del"
                                        title="Delete chat"
                                        onClick={() => props.onDeleteArchivedChat(item.id)}
                                    >
                                        &times;
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}

            <div className="thoth-chat-messages">
                {props.truncatedCount > 0 && (
                    <div className="thoth-chat-notice">
                        Context compacted: {props.truncatedCount} older message(s) archived/trimmed for token efficiency.
                    </div>
                )}

                {props.messages.length === 0 && !props.streaming && (
                    <div className="thoth-chat-welcome">
                        <p>Ask anything, type <code>@</code> to attach workspace files, or switch modes above.</p>
                    </div>
                )}

                {props.messages.map(msg => (
                    <div key={msg.id} className={`thoth-bubble thoth-bubble--${msg.role}`}>
                        {msg.role === 'assistant' && renderReasoning(msg.id, msg.reasoning, false)}
                        {msg.toolEvents && msg.toolEvents.length > 0 && (
                            <div className="thoth-bubble-tools">
                                {msg.toolEvents.map(renderToolBubble)}
                            </div>
                        )}
                        <div className="thoth-bubble-text">{msg.content}</div>
                        {msg.role === 'assistant' && msg.toolEvents && renderRunSummary(msg.id, msg.toolEvents)}
                    </div>
                ))}

                {props.streaming && (
                    <div className="thoth-bubble thoth-bubble--assistant thoth-bubble--streaming">
                        {renderReasoning('streaming', props.streamingReasoning, true)}
                        {props.streamingTools.length > 0 && (
                            <div className="thoth-bubble-tools">
                                {props.streamingTools.map(renderToolBubble)}
                            </div>
                        )}
                        <div className="thoth-bubble-text">
                            {props.streamingText || 'Thinking...'}
                        </div>
                    </div>
                )}

                {props.pendingCommand && props.onApproveCommand && (
                    <div className="thoth-approval-bubble">
                        <div>
                            <strong>Approve Command Execution?</strong>
                            <code className="thoth-approval-cmd">{props.pendingCommand.command}</code>
                        </div>
                        <div className="thoth-approval-btns">
                            <button
                                type="button"
                                className="thoth-pill-btn thoth-pill-btn--primary"
                                onClick={() => props.onApproveCommand!(true)}
                            >
                                Approve
                            </button>
                            <button
                                type="button"
                                className="thoth-pill-btn"
                                onClick={() => props.onApproveCommand!(false)}
                            >
                                Deny
                            </button>
                        </div>
                    </div>
                )}

                <div ref={listEndRef} />
            </div>

            {activeDiff && (
                <div className="thoth-diff-drawer">
                    <div className="thoth-history-head">
                        <span>Diff: {activeDiff.title}</span>
                        <div className="thoth-chat-header-btns">
                            <button
                                type="button"
                                className="thoth-pill-btn"
                                onClick={() => props.onOpenDiff(activeDiff)}
                            >
                                Open File
                            </button>
                            <button
                                type="button"
                                className="thoth-pill-btn"
                                onClick={() => setActiveDiff(undefined)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                    <pre className="thoth-diff-pre">
                        {buildSimpleLineDiff(activeDiff.beforeContent ?? '', activeDiff.afterContent ?? activeDiff.detail)}
                    </pre>
                </div>
            )}

            <footer className="thoth-chat-composer">
                {atSuggestions.length > 0 && (
                    <div className="thoth-at-popup">
                        {atSuggestions.map(file => (
                            <button
                                key={file.fullPath}
                                type="button"
                                className="thoth-at-item"
                                onClick={() => insertMention(file)}
                            >
                                @{file.relativePath}
                            </button>
                        ))}
                    </div>
                )}
                <div className="thoth-composer-box">
                    <textarea
                        className="thoth-composer-input"
                        rows={2}
                        placeholder="Ask Thoth AI... (Enter to send, Shift+Enter for newline, @ for files)"
                        value={input}
                        onChange={e => void handleInputChange(e.target.value)}
                        onKeyDown={e => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                submit();
                            }
                        }}
                    />
                    {props.streaming && props.onStop ? (
                        <button type="button" className="thoth-send-btn thoth-send-btn--stop" onClick={props.onStop}>
                            Stop
                        </button>
                    ) : (
                        <button type="button" className="thoth-send-btn" onClick={submit}>
                            Send
                        </button>
                    )}
                </div>
            </footer>
        </div>
    );
};
