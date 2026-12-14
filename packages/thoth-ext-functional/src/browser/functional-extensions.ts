import * as monaco from '@theia/monaco-editor-core';
import { inject, injectable } from '@theia/core/shared/inversify';
import { Emitter, MessageService } from '@theia/core/lib/common';
import { EditorManager, Position, Range } from '@theia/editor/lib/browser';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

export interface BookmarkEntry {
    readonly uri: string;
    readonly fileName: string;
    readonly line: number;
    readonly preview: string;
}

export interface CustomSnippetEntry {
    readonly id: string;
    readonly languageId: string;
    readonly prefix: string;
    readonly body: string;
    readonly description: string;
}

@injectable()
export class TaskRunnerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-task-runner',
            name: 'Thoth Task & Script Runner',
            description: 'Discovers and executes npm, Maven, and Gradle tasks from the active workspace.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        // Driven by ThothFunctionalBackendService & ThothToolsHubWidget
    }
}

@injectable()
export class CodeFormatterExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-code-formatter',
            name: 'Thoth Code Formatter',
            description: 'Registers document formatting providers (indentation, trailing whitespace, final newline) for 10+ languages.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();
        const langs = ['json', 'java', 'javascript', 'typescript', 'c', 'cpp', 'python', 'rust', 'go', 'markdown'];

        for (const lang of langs) {
            this.disposables.push(
                monaco.languages.registerDocumentFormattingEditProvider(lang, {
                    provideDocumentFormattingEdits: (model, options) => {
                        const raw = model.getValue();
                        let formatted = raw;
                        if (lang === 'json') {
                            try {
                                formatted = JSON.stringify(JSON.parse(raw), null, options.tabSize || 2) + '\n';
                            } catch {
                                formatted = this.normalizeText(raw, options.insertSpaces, options.tabSize);
                            }
                        } else {
                            formatted = this.normalizeText(raw, options.insertSpaces, options.tabSize);
                        }
                        if (formatted === raw) {
                            return [];
                        }
                        return [{
                            range: model.getFullModelRange(),
                            text: formatted
                        }];
                    }
                })
            );
        }
    }

    deactivate(): void {
        while (this.disposables.length > 0) {
            this.disposables.pop()?.dispose();
        }
    }

    private normalizeText(raw: string, insertSpaces: boolean, tabSize: number): string {
        const indentUnit = insertSpaces ? ' '.repeat(tabSize || 4) : '\t';
        const lines = raw.split(/\r?\n/).map(line => {
            const trimmedEnd = line.replace(/[ \t]+$/g, '');
            if (!insertSpaces) {
                return trimmedEnd;
            }
            return trimmedEnd.replace(/^\t+/, tabs => indentUnit.repeat(tabs.length));
        });
        while (lines.length > 1 && lines[lines.length - 1] === '' && lines[lines.length - 2] === '') {
            lines.pop();
        }
        return lines.join('\n').replace(/\n?$/, '\n');
    }
}

@injectable()
export class BookmarksExtension implements ThothExtensionContribution {
    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private readonly bookmarks: BookmarkEntry[] = [];
    private cursor = 0;
    readonly onDidChange = new Emitter<void>();

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-bookmarks',
            name: 'Thoth Line Bookmarks',
            description: 'Toggle and jump between line bookmarks across workspace files (Ctrl+Alt+K / Ctrl+Alt+J).',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        // Ready for bookmark commands
    }

    getBookmarks(): BookmarkEntry[] {
        return [...this.bookmarks];
    }

    toggleCurrentLine(): void {
        const widget = this.editorManager.currentEditor;
        if (!widget) {
            return;
        }
        const uri = widget.editor.uri.toString();
        const fileName = widget.editor.uri.path.base;
        const line = widget.editor.cursor.line + 1;
        const idx = this.bookmarks.findIndex(b => b.uri === uri && b.line === line);
        if (idx >= 0) {
            this.bookmarks.splice(idx, 1);
            this.messages.info(`Removed bookmark at ${fileName}:${line}`);
        } else {
            const preview = widget.editor.document.getLineContent(line - 1).trim();
            this.bookmarks.push({ uri, fileName, line, preview });
            this.messages.info(`Bookmarked ${fileName}:${line}`);
        }
        this.onDidChange.fire();
    }

    async jumpNext(): Promise<void> {
        if (this.bookmarks.length === 0) {
            this.messages.info('No bookmarks set.');
            return;
        }
        this.cursor = (this.cursor + 1) % this.bookmarks.length;
        await this.openBookmark(this.bookmarks[this.cursor]);
    }

    async openBookmark(entry: BookmarkEntry): Promise<void> {
        const { URI } = await import('@theia/core/lib/common/uri');
        const pos = Position.create(entry.line - 1, 0);
        await this.editorManager.open(new URI(entry.uri), {
            selection: Range.create(pos, pos)
        });
    }

    removeBookmark(entry: BookmarkEntry): void {
        const idx = this.bookmarks.findIndex(b => b.uri === entry.uri && b.line === entry.line);
        if (idx >= 0) {
            this.bookmarks.splice(idx, 1);
            this.onDidChange.fire();
        }
    }
}

@injectable()
export class TodoExplorerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-todo-explorer',
            name: 'Thoth TODO / FIXME Explorer',
            description: 'Scans workspace source files for TODO, FIXME, HACK, and NOTE annotations with jump-to-line.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class HttpClientExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-http-client',
            name: 'Thoth REST / HTTP Client',
            description: 'Built-in HTTP client for testing REST APIs with custom methods, headers, and JSON payloads.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class EnvInspectorExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-env-inspector',
            name: 'Thoth .env & Secrets Inspector',
            description: 'Inspects workspace .env files, masks secret values, and flags keys missing from .env.example.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class SnippetsManagerExtension implements ThothExtensionContribution {
    private static readonly STORAGE_KEY = 'thoth.customSnippets.v1';
    private snippets: CustomSnippetEntry[] = [];
    private readonly disposables: monaco.IDisposable[] = [];
    readonly onDidChange = new Emitter<void>();

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-snippets-manager',
            name: 'Thoth Custom Snippets Manager',
            description: 'Create and persist custom Monaco code snippets across any supported language.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.loadFromStorage();
        this.registerProviders();
    }

    deactivate(): void {
        while (this.disposables.length > 0) {
            this.disposables.pop()?.dispose();
        }
    }

    getSnippets(): CustomSnippetEntry[] {
        return [...this.snippets];
    }

    addSnippet(entry: Omit<CustomSnippetEntry, 'id'>): void {
        this.snippets.push({ ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
        this.saveToStorage();
        this.registerProviders();
        this.onDidChange.fire();
    }

    deleteSnippet(id: string): void {
        this.snippets = this.snippets.filter(s => s.id !== id);
        this.saveToStorage();
        this.registerProviders();
        this.onDidChange.fire();
    }

    private loadFromStorage(): void {
        try {
            const raw = window.localStorage.getItem(SnippetsManagerExtension.STORAGE_KEY);
            this.snippets = raw ? (JSON.parse(raw) as CustomSnippetEntry[]) : [];
        } catch {
            this.snippets = [];
        }
    }

    private saveToStorage(): void {
        try {
            window.localStorage.setItem(SnippetsManagerExtension.STORAGE_KEY, JSON.stringify(this.snippets));
        } catch {
            // Ignore storage quota errors
        }
    }

    private registerProviders(): void {
        this.deactivate();
        const byLang = new Map<string, CustomSnippetEntry[]>();
        for (const s of this.snippets) {
            const list = byLang.get(s.languageId) ?? [];
            list.push(s);
            byLang.set(s.languageId, list);
        }

        for (const [langId, items] of byLang.entries()) {
            this.disposables.push(
                monaco.languages.registerCompletionItemProvider(langId, {
                    provideCompletionItems: (model, position) => {
                        const word = model.getWordUntilPosition(position);
                        const range: monaco.IRange = {
                            startLineNumber: position.lineNumber,
                            endLineNumber: position.lineNumber,
                            startColumn: word.startColumn,
                            endColumn: word.endColumn
                        };
                        return {
                            suggestions: items.map(s => ({
                                label: s.prefix,
                                kind: monaco.languages.CompletionItemKind.Snippet,
                                detail: `[Custom] ${s.description}`,
                                insertText: s.body,
                                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                                range
                            }))
                        };
                    }
                })
            );
        }
    }
}

@injectable()
export class ScratchpadExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-scratchpad',
            name: 'Thoth Persistent Scratchpad',
            description: 'Quick-access scratchpad persisted across sessions with live word, line, and character counts.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class HexInspectorExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-hex-inspector',
            name: 'Thoth Checksum & Hex Inspector',
            description: 'Computes MD5, SHA-1, SHA-256 checksums and hex dumps for active workspace files.',
            kind: 'tooling',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}

@injectable()
export class TestExplorerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ext-test-explorer',
            name: 'Thoth Test Suite Explorer',
            description: 'Discovers Java (*Test.java), JS/TS (*.test.*), and Python (test_*.py) suites and runs test runners.',
            kind: 'debug',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {}
}
