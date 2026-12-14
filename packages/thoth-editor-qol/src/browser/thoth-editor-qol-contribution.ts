import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry,
    MessageService
} from '@theia/core/lib/common';
import {
    ApplicationShell,
    CommonMenus,
    KeybindingContribution,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import {
    PreferenceScope,
    PreferenceService
} from '@theia/core/lib/common/preferences';
import {
    EditorManager,
    Position,
    Range,
    TextEditor
} from '@theia/editor/lib/browser';

import {
    ThothDocumentationModalDialog,
    ThothKeybindingsModalDialog
} from './thoth-help-modals';

export namespace ThothEditorQolCommands {
    export const TOGGLE_WORD_WRAP: Command = {
        id: 'thoth.editor.toggleWordWrap',
        category: 'Thoth',
        label: 'Toggle Word Wrap'
    };
    export const TOGGLE_MINIMAP: Command = {
        id: 'thoth.editor.toggleMinimap',
        category: 'Thoth',
        label: 'Toggle Minimap'
    };
    export const CYCLE_WHITESPACE: Command = {
        id: 'thoth.editor.cycleWhitespace',
        category: 'Thoth',
        label: 'Cycle Render Whitespace'
    };
    export const CYCLE_LINE_NUMBERS: Command = {
        id: 'thoth.editor.cycleLineNumbers',
        category: 'Thoth',
        label: 'Cycle Line Numbers (On / Relative / Off)'
    };
    export const TOGGLE_AUTO_SAVE: Command = {
        id: 'thoth.editor.toggleAutoSave',
        category: 'Thoth',
        label: 'Toggle Auto Save'
    };
    export const FONT_SIZE_INCREASE: Command = {
        id: 'thoth.editor.fontSizeIncrease',
        category: 'Thoth',
        label: 'Increase Editor Font Size'
    };
    export const FONT_SIZE_DECREASE: Command = {
        id: 'thoth.editor.fontSizeDecrease',
        category: 'Thoth',
        label: 'Decrease Editor Font Size'
    };
    export const FONT_SIZE_RESET: Command = {
        id: 'thoth.editor.fontSizeReset',
        category: 'Thoth',
        label: 'Reset Editor Font Size'
    };
    export const SORT_LINES_ASC: Command = {
        id: 'thoth.editor.sortLinesAsc',
        category: 'Thoth',
        label: 'Sort Lines Ascending'
    };
    export const SORT_LINES_DESC: Command = {
        id: 'thoth.editor.sortLinesDesc',
        category: 'Thoth',
        label: 'Sort Lines Descending'
    };
    export const DEDUPLICATE_LINES: Command = {
        id: 'thoth.editor.deduplicateLines',
        category: 'Thoth',
        label: 'Remove Duplicate Lines'
    };
    export const TRIM_TRAILING_WHITESPACE: Command = {
        id: 'thoth.editor.trimTrailingWhitespace',
        category: 'Thoth',
        label: 'Trim Trailing Whitespace'
    };
    export const TRANSFORM_UPPERCASE: Command = {
        id: 'thoth.editor.transformUppercase',
        category: 'Thoth',
        label: 'Transform Selection to UPPERCASE'
    };
    export const TRANSFORM_LOWERCASE: Command = {
        id: 'thoth.editor.transformLowercase',
        category: 'Thoth',
        label: 'Transform Selection to lowercase'
    };
    export const TRANSFORM_TITLE_CASE: Command = {
        id: 'thoth.editor.transformTitleCase',
        category: 'Thoth',
        label: 'Transform Selection to Title Case'
    };
    export const JOIN_LINES: Command = {
        id: 'thoth.editor.joinLines',
        category: 'Thoth',
        label: 'Join Selected Lines'
    };
    export const ORGANIZE_IMPORTS: Command = {
        id: 'thoth.editor.organizeImports',
        category: 'Thoth',
        label: 'Organize & Sort Imports (Java / JS / TS)'
    };
    export const TOGGLE_SCRIBE_MODE: Command = {
        id: 'thoth.layout.toggleScribeMode',
        category: 'Thoth',
        label: 'Toggle Focused Scribe Mode (Zen)'
    };
    export const OPEN_DOCUMENTATION: Command = {
        id: 'thoth.help.documentation',
        category: 'Thoth',
        label: 'Thoth Documentation...'
    };
    export const OPEN_KEYBINDINGS: Command = {
        id: 'thoth.help.keyboardShortcuts',
        category: 'Thoth',
        label: 'Keyboard Shortcuts Reference...'
    };
}

@injectable()
export class ThothEditorQolContribution
    implements CommandContribution, MenuContribution, KeybindingContribution {

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(PreferenceService)
    protected readonly preferences: PreferenceService;

    @inject(ApplicationShell)
    protected readonly shell: ApplicationShell;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(ThothDocumentationModalDialog)
    protected readonly docsModal: ThothDocumentationModalDialog;

    @inject(ThothKeybindingsModalDialog)
    protected readonly keybindingsModal: ThothKeybindingsModalDialog;

    private scribeModeActive = false;
    private prevPanelState = { left: true, right: false, bottom: false };

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(ThothEditorQolCommands.TOGGLE_WORD_WRAP, {
            execute: async () => {
                const current = this.preferences.get<string>('editor.wordWrap', 'off');
                const next = current === 'off' ? 'on' : 'off';
                await this.preferences.set('editor.wordWrap', next, PreferenceScope.User);
                this.messages.info(`Word Wrap: ${next}`);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.TOGGLE_MINIMAP, {
            execute: async () => {
                const current = this.preferences.get<boolean>('editor.minimap.enabled', true);
                const next = !current;
                await this.preferences.set('editor.minimap.enabled', next, PreferenceScope.User);
                this.messages.info(`Minimap: ${next ? 'enabled' : 'disabled'}`);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.CYCLE_WHITESPACE, {
            execute: async () => {
                const order = ['none', 'boundary', 'all'] as const;
                const current = this.preferences.get<string>('editor.renderWhitespace', 'selection');
                const idx = order.indexOf(current as typeof order[number]);
                const next = order[(idx + 1) % order.length];
                await this.preferences.set('editor.renderWhitespace', next, PreferenceScope.User);
                this.messages.info(`Render Whitespace: ${next}`);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.CYCLE_LINE_NUMBERS, {
            execute: async () => {
                const order = ['on', 'relative', 'off'] as const;
                const current = this.preferences.get<string>('editor.lineNumbers', 'on');
                const idx = order.indexOf(current as typeof order[number]);
                const next = order[(idx + 1) % order.length];
                await this.preferences.set('editor.lineNumbers', next, PreferenceScope.User);
                this.messages.info(`Line Numbers: ${next}`);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.TOGGLE_AUTO_SAVE, {
            execute: async () => {
                const current = this.preferences.get<string>('files.autoSave', 'off');
                const next = current === 'off' ? 'afterDelay' : 'off';
                await this.preferences.set('files.autoSave', next, PreferenceScope.User);
                this.messages.info(`Auto Save: ${next}`);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.FONT_SIZE_INCREASE, {
            execute: async () => {
                const current = this.preferences.get<number>('editor.fontSize', 14);
                await this.preferences.set('editor.fontSize', Math.min(36, current + 1), PreferenceScope.User);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.FONT_SIZE_DECREASE, {
            execute: async () => {
                const current = this.preferences.get<number>('editor.fontSize', 14);
                await this.preferences.set('editor.fontSize', Math.max(8, current - 1), PreferenceScope.User);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.FONT_SIZE_RESET, {
            execute: async () => {
                await this.preferences.set('editor.fontSize', 14, PreferenceScope.User);
            }
        });

        registry.registerCommand(ThothEditorQolCommands.SORT_LINES_ASC, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformTargetLines(lines => [...lines].sort((a, b) => a.localeCompare(b)))
        });

        registry.registerCommand(ThothEditorQolCommands.SORT_LINES_DESC, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformTargetLines(lines => [...lines].sort((a, b) => b.localeCompare(a)))
        });

        registry.registerCommand(ThothEditorQolCommands.DEDUPLICATE_LINES, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformTargetLines(lines => Array.from(new Set(lines)))
        });

        registry.registerCommand(ThothEditorQolCommands.TRIM_TRAILING_WHITESPACE, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformTargetLines(lines => lines.map(l => l.replace(/[ \t]+$/g, '')))
        });

        registry.registerCommand(ThothEditorQolCommands.TRANSFORM_UPPERCASE, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformSelectionText(text => text.toUpperCase())
        });

        registry.registerCommand(ThothEditorQolCommands.TRANSFORM_LOWERCASE, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformSelectionText(text => text.toLowerCase())
        });

        registry.registerCommand(ThothEditorQolCommands.TRANSFORM_TITLE_CASE, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformSelectionText(text =>
                text.replace(/\b([a-zA-Z])(\w*)/g, (_, first: string, rest: string) =>
                    first.toUpperCase() + rest.toLowerCase()
                )
            )
        });

        registry.registerCommand(ThothEditorQolCommands.JOIN_LINES, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.transformTargetLines(lines => [lines.map(l => l.trim()).join(' ')])
        });

        registry.registerCommand(ThothEditorQolCommands.ORGANIZE_IMPORTS, {
            isEnabled: () => this.hasActiveEditor(),
            execute: () => this.organizeImportsInActiveEditor()
        });

        registry.registerCommand(ThothEditorQolCommands.TOGGLE_SCRIBE_MODE, {
            execute: () => this.toggleScribeMode()
        });

        registry.registerCommand(ThothEditorQolCommands.OPEN_DOCUMENTATION, {
            execute: () => this.docsModal.open()
        });

        registry.registerCommand(ThothEditorQolCommands.OPEN_KEYBINDINGS, {
            execute: () => this.keybindingsModal.open()
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        const viewMenuPath = CommonMenus.VIEW_APPEARANCE;
        menus.registerMenuAction(viewMenuPath, {
            commandId: ThothEditorQolCommands.TOGGLE_WORD_WRAP.id,
            label: 'Toggle Word Wrap'
        });
        menus.registerMenuAction(viewMenuPath, {
            commandId: ThothEditorQolCommands.TOGGLE_MINIMAP.id,
            label: 'Toggle Minimap'
        });
        menus.registerMenuAction(viewMenuPath, {
            commandId: ThothEditorQolCommands.TOGGLE_SCRIBE_MODE.id,
            label: 'Focused Scribe Mode'
        });

        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: ThothEditorQolCommands.OPEN_DOCUMENTATION.id,
            label: 'Thoth Documentation...',
            order: '1'
        });
        menus.registerMenuAction(CommonMenus.HELP, {
            commandId: ThothEditorQolCommands.OPEN_KEYBINDINGS.id,
            label: 'Keyboard Shortcuts...',
            order: '2'
        });
    }

    registerKeybindings(keybindings: KeybindingRegistry): void {
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.OPEN_DOCUMENTATION.id,
            keybinding: 'ctrlcmd+k ctrlcmd+d'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.OPEN_KEYBINDINGS.id,
            keybinding: 'ctrlcmd+k ctrlcmd+s'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.TOGGLE_WORD_WRAP.id,
            keybinding: 'alt+z'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.TOGGLE_SCRIBE_MODE.id,
            keybinding: 'ctrlcmd+k z'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.FONT_SIZE_INCREASE.id,
            keybinding: 'ctrlcmd+='
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.FONT_SIZE_DECREASE.id,
            keybinding: 'ctrlcmd+-'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.JOIN_LINES.id,
            keybinding: 'ctrlcmd+j',
            when: 'editorTextFocus'
        });
        keybindings.registerKeybinding({
            command: ThothEditorQolCommands.ORGANIZE_IMPORTS.id,
            keybinding: 'shift+alt+o',
            when: 'editorTextFocus'
        });
    }

    private organizeImportsInActiveEditor(): void {
        const editor = this.getActiveEditor();
        if (!editor) {
            return;
        }
        const doc = editor.document;
        const lines: string[] = [];
        for (let i = 0; i < doc.lineCount; i++) {
            lines.push(doc.getLineContent(i));
        }

        const importIndices: number[] = [];
        const importLines: string[] = [];
        for (let i = 0; i < lines.length; i++) {
            const trimmed = lines[i].trim();
            if (/^import\s+/.test(trimmed)) {
                importIndices.push(i);
                importLines.push(lines[i]);
            }
        }
        if (importIndices.length < 2) {
            return;
        }

        const startLine = importIndices[0];
        const endLine = importIndices[importIndices.length - 1];
        const uniqueSorted = Array.from(new Set(importLines.map(l => l.trimEnd())))
            .sort((a, b) => a.localeCompare(b));

        const range = Range.create(
            Position.create(startLine, 0),
            Position.create(endLine, lines[endLine].length)
        );
        editor.executeEdits([{
            range,
            newText: uniqueSorted.join('\n')
        }]);
        this.messages.info(`Organized ${uniqueSorted.length} import statement(s).`);
    }

    private hasActiveEditor(): boolean {
        return Boolean(this.editorManager.currentEditor?.editor);
    }

    private getActiveEditor(): TextEditor | undefined {
        return this.editorManager.currentEditor?.editor;
    }

    private transformSelectionText(transform: (text: string) => string): void {
        const editor = this.getActiveEditor();
        if (!editor) {
            return;
        }
        const selection = editor.selection;
        if (selection.start.line === selection.end.line && selection.start.character === selection.end.character) {
            return;
        }
        const range = Range.create(selection.start, selection.end);
        const text = editor.document.getText(range);
        editor.executeEdits([{
            range,
            newText: transform(text)
        }]);
    }

    private transformTargetLines(transform: (lines: string[]) => string[]): void {
        const editor = this.getActiveEditor();
        if (!editor) {
            return;
        }
        const doc = editor.document;
        const sel = editor.selection;
        const hasSelection = sel.start.line !== sel.end.line || sel.start.character !== sel.end.character;

        const startLine = hasSelection ? sel.start.line : 0;
        const endLine = hasSelection
            ? (sel.end.character === 0 && sel.end.line > sel.start.line ? sel.end.line - 1 : sel.end.line)
            : doc.lineCount - 1;

        const endLineText = doc.getLineContent(endLine);
        const range = Range.create(
            Position.create(startLine, 0),
            Position.create(endLine, endLineText.length)
        );

        const lines: string[] = [];
        for (let line = startLine; line <= endLine; line++) {
            lines.push(doc.getLineContent(line));
        }

        const updated = transform(lines).join('\n');
        editor.executeEdits([{
            range,
            newText: updated
        }]);
    }

    private toggleScribeMode(): void {
        if (!this.scribeModeActive) {
            this.prevPanelState = {
                left: this.shell.isExpanded('left'),
                right: this.shell.isExpanded('right'),
                bottom: this.shell.isExpanded('bottom')
            };
            this.shell.collapsePanel('left');
            this.shell.collapsePanel('right');
            this.shell.collapsePanel('bottom');
            this.scribeModeActive = true;
            this.messages.info('Focused Scribe Mode enabled (Ctrl+K Z to exit)');
        } else {
            if (this.prevPanelState.left) {
                this.shell.expandPanel('left');
            }
            if (this.prevPanelState.right) {
                this.shell.expandPanel('right');
            }
            if (this.prevPanelState.bottom) {
                this.shell.expandPanel('bottom');
            }
            this.scribeModeActive = false;
            this.messages.info('Focused Scribe Mode disabled');
        }
    }
}
