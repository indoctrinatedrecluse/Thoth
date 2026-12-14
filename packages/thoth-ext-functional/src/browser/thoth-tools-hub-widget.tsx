import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { MessageService } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { EditorManager, Position, Range } from '@theia/editor/lib/browser';
import { OutputChannelManager } from '@theia/output/lib/browser/output-channel';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    EnvEntry,
    FileHashInfo,
    HttpResponsePayload,
    TaskItem,
    TestSuiteItem,
    ThothFunctionalBackendService,
    TodoItem
} from '../common/functional-protocol';
import {
    BookmarksExtension,
    SnippetsManagerExtension
} from './functional-extensions';

export type ToolsTab =
    | 'tasks'
    | 'todos'
    | 'http'
    | 'env'
    | 'bookmarks'
    | 'snippets'
    | 'scratchpad'
    | 'hex'
    | 'tests';

const SCRATCHPAD_STORAGE_KEY = 'thoth.scratchpad.v1';

@injectable()
export class ThothToolsHubWidget extends ReactWidget {
    static readonly ID = 'thoth-tools-hub:widget';
    static readonly LABEL = 'Thoth Tools';

    @inject(ThothFunctionalBackendService)
    protected readonly backend: ThothFunctionalBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(OutputChannelManager)
    protected readonly outputManager: OutputChannelManager;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(BookmarksExtension)
    protected readonly bookmarksExt: BookmarksExtension;

    @inject(SnippetsManagerExtension)
    protected readonly snippetsExt: SnippetsManagerExtension;

    private activeTab: ToolsTab = 'tasks';
    private tasks: TaskItem[] = [];
    private todos: TodoItem[] = [];
    private envEntries: EnvEntry[] = [];
    private maskSecrets = true;
    private testSuites: TestSuiteItem[] = [];
    private hashInfo: FileHashInfo | undefined;

    private httpMethod = 'GET';
    private httpUrl = 'https://httpbin.org/get';
    private httpHeaders = '{\n  "Accept": "application/json"\n}';
    private httpBody = '';
    private httpResp: HttpResponsePayload | undefined;
    private httpLoading = false;

    private snipLang = 'java';
    private snipPrefix = '';
    private snipDesc = '';
    private snipBody = '';

    private scratchText = '';

    @postConstruct()
    protected init(): void {
        this.id = ThothToolsHubWidget.ID;
        this.title.label = ThothToolsHubWidget.LABEL;
        this.title.caption = 'Thoth Developer Tools Hub';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-tools';

        try {
            this.scratchText = window.localStorage.getItem(SCRATCHPAD_STORAGE_KEY) ?? '';
        } catch {
            this.scratchText = '';
        }

        this.toDispose.push(this.bookmarksExt.onDidChange.event(() => this.update()));
        this.toDispose.push(this.snippetsExt.onDidChange.event(() => this.update()));
        this.toDispose.push(this.workspaceService.onWorkspaceChanged(() => void this.refreshActiveTab()));
        void this.refreshActiveTab();
    }

    setTab(tab: ToolsTab): void {
        this.activeTab = tab;
        void this.refreshActiveTab();
        this.update();
    }

    private getWorkspacePath(): string | undefined {
        return this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath();
    }

    async refreshActiveTab(): Promise<void> {
        try {
            const ws = this.getWorkspacePath();
            if (this.activeTab === 'tasks' && ws) {
                this.tasks = await this.backend.discoverTasks(ws);
            } else if (this.activeTab === 'todos' && ws) {
                this.todos = await this.backend.scanTodos(ws);
            } else if (this.activeTab === 'env' && ws) {
                this.envEntries = await this.backend.inspectEnv(ws);
            } else if (this.activeTab === 'tests' && ws) {
                this.testSuites = await this.backend.discoverTests(ws);
            } else if (this.activeTab === 'hex') {
                const activePath = this.editorManager.currentEditor?.editor.uri.path.fsPath();
                if (activePath) {
                    this.hashInfo = await this.backend.inspectFileHashes(activePath);
                }
            }
        } catch {
            // Backend may still be initializing on startup
        }
        this.update();
    }

    protected render(): React.ReactNode {
        const tabs: Array<{ id: ToolsTab; label: string }> = [
            { id: 'tasks', label: 'Tasks' },
            { id: 'todos', label: 'TODOs' },
            { id: 'http', label: 'HTTP' },
            { id: 'env', label: '.env' },
            { id: 'bookmarks', label: 'Bookmarks' },
            { id: 'snippets', label: 'Snippets' },
            { id: 'scratchpad', label: 'Scratchpad' },
            { id: 'hex', label: 'Hex/Hash' },
            { id: 'tests', label: 'Tests' }
        ];

        return (
            <div className="thoth-tools-hub">
                <div className="thoth-tools-tabs">
                    {tabs.map(t => (
                        <button
                            key={t.id}
                            type="button"
                            className={`thoth-tools-tab ${this.activeTab === t.id ? 'is-active' : ''}`}
                            onClick={() => this.setTab(t.id)}
                        >
                            {t.label}
                        </button>
                    ))}
                </div>

                <div className="thoth-tools-body">
                    {this.activeTab === 'tasks' && this.renderTasks()}
                    {this.activeTab === 'todos' && this.renderTodos()}
                    {this.activeTab === 'http' && this.renderHttp()}
                    {this.activeTab === 'env' && this.renderEnv()}
                    {this.activeTab === 'bookmarks' && this.renderBookmarks()}
                    {this.activeTab === 'snippets' && this.renderSnippets()}
                    {this.activeTab === 'scratchpad' && this.renderScratchpad()}
                    {this.activeTab === 'hex' && this.renderHex()}
                    {this.activeTab === 'tests' && this.renderTests()}
                </div>
            </div>
        );
    }

    private renderTasks(): React.ReactNode {
        const ws = this.getWorkspacePath();
        return (
            <div>
                <div className="thoth-tools-head">
                    <span>Workspace Tasks ({this.tasks.length})</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refreshActiveTab()}>
                        Scan
                    </button>
                </div>
                {!ws && <p className="thoth-tools-empty">Open a workspace to discover npm/Maven/Gradle tasks.</p>}
                <ul className="thoth-tools-list">
                    {this.tasks.map(t => (
                        <li key={t.id} className="thoth-tools-card thoth-tools-row">
                            <span>{t.label}</span>
                            <button
                                type="button"
                                className="theia-button"
                                onClick={async () => {
                                    if (!ws) {
                                        return;
                                    }
                                    const ch = this.outputManager.getChannel('Thoth Tasks');
                                    ch.show({ preserveFocus: true });
                                    ch.appendLine(`$ ${t.command} ${t.args.join(' ')}`);
                                    const res = await this.backend.runTask(ws, t.command, t.args);
                                    ch.appendLine(res.output);
                                    ch.appendLine(`[Done in ${res.durationMs}ms, exit ${res.exitCode}]`);
                                }}
                            >
                                Run
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderTodos(): React.ReactNode {
        return (
            <div>
                <div className="thoth-tools-head">
                    <span>TODO / FIXME / HACK ({this.todos.length})</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refreshActiveTab()}>
                        Scan
                    </button>
                </div>
                <ul className="thoth-tools-list">
                    {this.todos.map((item, idx) => (
                        <li
                            key={`${item.filePath}:${item.line}:${idx}`}
                            className="thoth-tools-card thoth-tools-clickable"
                            onClick={async () => {
                                const pos = Position.create(item.line - 1, 0);
                                await this.editorManager.open(URI.fromFilePath(item.filePath), {
                                    selection: Range.create(pos, pos)
                                });
                            }}
                        >
                            <div className="thoth-tools-row">
                                <strong className="thoth-tools-tag">{item.tag}</strong>
                                <span>{item.relativePath}:{item.line}</span>
                            </div>
                            <div className="thoth-tools-sub">{item.text}</div>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderHttp(): React.ReactNode {
        return (
            <div className="thoth-tools-col">
                <div className="thoth-tools-row">
                    <select
                        className="theia-select"
                        value={this.httpMethod}
                        onChange={e => {
                            this.httpMethod = e.target.value;
                            this.update();
                        }}
                    >
                        <option value="GET">GET</option>
                        <option value="POST">POST</option>
                        <option value="PUT">PUT</option>
                        <option value="PATCH">PATCH</option>
                        <option value="DELETE">DELETE</option>
                    </select>
                    <input
                        type="text"
                        className="theia-input thoth-tools-flex"
                        value={this.httpUrl}
                        onChange={e => {
                            this.httpUrl = e.target.value;
                            this.update();
                        }}
                    />
                    <button
                        type="button"
                        className="theia-button"
                        disabled={this.httpLoading}
                        onClick={async () => {
                            this.httpLoading = true;
                            this.update();
                            this.httpResp = await this.backend.sendHttpRequest({
                                method: this.httpMethod,
                                url: this.httpUrl,
                                headersJson: this.httpHeaders,
                                body: this.httpBody
                            });
                            this.httpLoading = false;
                            this.update();
                        }}
                    >
                        {this.httpLoading ? 'Sending...' : 'Send'}
                    </button>
                </div>
                <textarea
                    className="theia-input"
                    rows={3}
                    placeholder="Headers JSON"
                    value={this.httpHeaders}
                    onChange={e => {
                        this.httpHeaders = e.target.value;
                        this.update();
                    }}
                />
                {!['GET', 'HEAD'].includes(this.httpMethod) && (
                    <textarea
                        className="theia-input"
                        rows={4}
                        placeholder="Request body..."
                        value={this.httpBody}
                        onChange={e => {
                            this.httpBody = e.target.value;
                            this.update();
                        }}
                    />
                )}
                {this.httpResp && (
                    <div className="thoth-tools-card">
                        <div className="thoth-tools-row">
                            <strong>{this.httpResp.status} {this.httpResp.statusText}</strong>
                            <span>{this.httpResp.durationMs}ms</span>
                        </div>
                        <pre className="thoth-tools-pre">
                            {this.httpResp.error ?? this.httpResp.body}
                        </pre>
                    </div>
                )}
            </div>
        );
    }

    private renderEnv(): React.ReactNode {
        return (
            <div>
                <div className="thoth-tools-head">
                    <span>.env Inspector ({this.envEntries.length})</span>
                    <div className="thoth-tools-row">
                        <button
                            type="button"
                            className="theia-button secondary"
                            onClick={() => {
                                this.maskSecrets = !this.maskSecrets;
                                this.update();
                            }}
                        >
                            {this.maskSecrets ? 'Reveal' : 'Mask'}
                        </button>
                        <button type="button" className="theia-button secondary" onClick={() => void this.refreshActiveTab()}>
                            Scan
                        </button>
                    </div>
                </div>
                <ul className="thoth-tools-list">
                    {this.envEntries.map((e, i) => (
                        <li key={`${e.file}:${e.key}:${i}`} className="thoth-tools-card">
                            <div className="thoth-tools-row">
                                <code>{e.key}</code>
                                <span>{e.file}{e.missingFromEnv ? ' (MISSING in .env)' : ''}</span>
                            </div>
                            <div className="thoth-tools-sub">
                                {this.maskSecrets ? '••••••••' : e.value}
                            </div>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderBookmarks(): React.ReactNode {
        const items = this.bookmarksExt.getBookmarks();
        return (
            <div>
                <div className="thoth-tools-head">
                    <span>Bookmarks ({items.length})</span>
                    <button
                        type="button"
                        className="theia-button secondary"
                        onClick={() => this.bookmarksExt.toggleCurrentLine()}
                    >
                        Toggle Line
                    </button>
                </div>
                <ul className="thoth-tools-list">
                    {items.map(b => (
                        <li key={`${b.uri}:${b.line}`} className="thoth-tools-card thoth-tools-row">
                            <button
                                type="button"
                                className="thoth-tools-link"
                                onClick={() => void this.bookmarksExt.openBookmark(b)}
                            >
                                {b.fileName}:{b.line} — {b.preview || '(empty line)'}
                            </button>
                            <button
                                type="button"
                                className="theia-button secondary"
                                onClick={() => this.bookmarksExt.removeBookmark(b)}
                            >
                                &times;
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderSnippets(): React.ReactNode {
        const list = this.snippetsExt.getSnippets();
        return (
            <div className="thoth-tools-col">
                <div className="thoth-tools-card thoth-tools-col">
                    <div className="thoth-tools-row">
                        <input
                            type="text"
                            className="theia-input"
                            placeholder="Language (java, typescript, python...)"
                            value={this.snipLang}
                            onChange={e => {
                                this.snipLang = e.target.value;
                                this.update();
                            }}
                        />
                        <input
                            type="text"
                            className="theia-input"
                            placeholder="Trigger prefix"
                            value={this.snipPrefix}
                            onChange={e => {
                                this.snipPrefix = e.target.value;
                                this.update();
                            }}
                        />
                    </div>
                    <input
                        type="text"
                        className="theia-input"
                        placeholder="Description"
                        value={this.snipDesc}
                        onChange={e => {
                            this.snipDesc = e.target.value;
                            this.update();
                        }}
                    />
                    <textarea
                        className="theia-input"
                        rows={3}
                        placeholder="Snippet body ($1, $0 placeholders supported)"
                        value={this.snipBody}
                        onChange={e => {
                            this.snipBody = e.target.value;
                            this.update();
                        }}
                    />
                    <button
                        type="button"
                        className="theia-button"
                        onClick={() => {
                            if (!this.snipPrefix.trim() || !this.snipBody.trim()) {
                                this.messages.warn('Prefix and body are required.');
                                return;
                            }
                            this.snippetsExt.addSnippet({
                                languageId: this.snipLang.trim() || 'plaintext',
                                prefix: this.snipPrefix.trim(),
                                description: this.snipDesc.trim() || 'Custom snippet',
                                body: this.snipBody
                            });
                            this.snipPrefix = '';
                            this.snipDesc = '';
                            this.snipBody = '';
                        }}
                    >
                        Save Snippet
                    </button>
                </div>

                <ul className="thoth-tools-list">
                    {list.map(s => (
                        <li key={s.id} className="thoth-tools-card thoth-tools-row">
                            <span><code>[{s.languageId}] {s.prefix}</code> — {s.description}</span>
                            <button
                                type="button"
                                className="theia-button secondary"
                                onClick={() => this.snippetsExt.deleteSnippet(s.id)}
                            >
                                Delete
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }

    private renderScratchpad(): React.ReactNode {
        const lines = this.scratchText ? this.scratchText.split(/\r?\n/).length : 0;
        const words = this.scratchText.trim() ? this.scratchText.trim().split(/\s+/).length : 0;
        const chars = this.scratchText.length;

        return (
            <div className="thoth-tools-col thoth-tools-full">
                <div className="thoth-tools-head">
                    <span>Scratchpad ({lines} ln, {words} words, {chars} chars)</span>
                    <button
                        type="button"
                        className="theia-button secondary"
                        onClick={() => {
                            this.scratchText = '';
                            window.localStorage.removeItem(SCRATCHPAD_STORAGE_KEY);
                            this.update();
                        }}
                    >
                        Clear
                    </button>
                </div>
                <textarea
                    className="theia-input thoth-tools-scratch"
                    placeholder="Jot down notes, snippets, or temporary JSON/SQL..."
                    value={this.scratchText}
                    onChange={e => {
                        this.scratchText = e.target.value;
                        try {
                            window.localStorage.setItem(SCRATCHPAD_STORAGE_KEY, this.scratchText);
                        } catch {
                            // Ignore
                        }
                        this.update();
                    }}
                />
            </div>
        );
    }

    private renderHex(): React.ReactNode {
        return (
            <div className="thoth-tools-col">
                <div className="thoth-tools-head">
                    <span>File Checksums &amp; Hex Preview</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refreshActiveTab()}>
                        Inspect Active File
                    </button>
                </div>
                {!this.hashInfo ? (
                    <p className="thoth-tools-empty">Open a file in the editor and click Inspect Active File.</p>
                ) : this.hashInfo.error ? (
                    <p className="thoth-tools-empty">{this.hashInfo.error}</p>
                ) : (
                    <div className="thoth-tools-card thoth-tools-col">
                        <div><strong>File:</strong> <code>{this.hashInfo.filePath}</code></div>
                        <div><strong>Size:</strong> {this.hashInfo.sizeBytes} bytes</div>
                        <div><strong>MD5:</strong> <code>{this.hashInfo.md5}</code></div>
                        <div><strong>SHA-1:</strong> <code>{this.hashInfo.sha1}</code></div>
                        <div><strong>SHA-256:</strong> <code>{this.hashInfo.sha256}</code></div>
                        <pre className="thoth-tools-pre">{this.hashInfo.hexPreview}</pre>
                    </div>
                )}
            </div>
        );
    }

    private renderTests(): React.ReactNode {
        const ws = this.getWorkspacePath();
        return (
            <div>
                <div className="thoth-tools-head">
                    <span>Test Suites ({this.testSuites.length})</span>
                    <button type="button" className="theia-button secondary" onClick={() => void this.refreshActiveTab()}>
                        Discover
                    </button>
                </div>
                <ul className="thoth-tools-list">
                    {this.testSuites.map(suite => (
                        <li key={suite.filePath} className="thoth-tools-card thoth-tools-row">
                            <span>[{suite.runner}] {suite.relativePath}</span>
                            <button
                                type="button"
                                className="theia-button"
                                onClick={async () => {
                                    if (!ws) {
                                        return;
                                    }
                                    const ch = this.outputManager.getChannel('Thoth Tests');
                                    ch.show({ preserveFocus: true });
                                    const isWin = process.platform === 'win32';
                                    const cmd = suite.runner === 'maven'
                                        ? (isWin ? 'mvn.cmd' : 'mvn')
                                        : suite.runner === 'gradle'
                                            ? (isWin ? 'gradle.bat' : 'gradle')
                                            : suite.runner === 'python'
                                                ? 'pytest'
                                                : (isWin ? 'npm.cmd' : 'npm');
                                    const args = suite.runner === 'npm' ? ['test'] : suite.runner === 'python' ? [suite.relativePath] : ['test'];
                                    const res = await this.backend.runTask(ws, cmd, args);
                                    ch.appendLine(res.output);
                                    ch.appendLine(`[Tests finished in ${res.durationMs}ms, exit ${res.exitCode}]`);
                                }}
                            >
                                Run
                            </button>
                        </li>
                    ))}
                </ul>
            </div>
        );
    }
}
