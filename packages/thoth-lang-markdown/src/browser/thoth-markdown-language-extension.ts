import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

@injectable()
export class ThothMarkdownLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguage = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-markdown',
            name: 'Thoth Markdown & Live Preview',
            description: 'Markdown syntax highlighting (Monarch), snippets, and real-time split Live Preview.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-markdown-monarch',
                    languageId: 'markdown',
                    fileExtensions: ['.md', '.markdown', '.mdx'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguage) {
            const exists = monaco.languages.getLanguages().some(l => l.id === 'markdown');
            if (!exists) {
                monaco.languages.register({
                    id: 'markdown',
                    extensions: ['.md', '.markdown', '.mdx'],
                    aliases: ['Markdown', 'markdown', 'md']
                });
            }
            this.registeredLanguage = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration('markdown', {
                brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                autoClosingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '`', close: '`' },
                    { open: '*', close: '*' },
                    { open: '_', close: '_' }
                ]
            })
        );

        this.disposables.push(
            monaco.languages.setMonarchTokensProvider('markdown', {
                defaultToken: '',
                tokenPostfix: '.md',
                tokenizer: {
                    root: [
                        [/^\s{0,3}#{1,6}\s.*$/, 'keyword'],
                        [/^\s*```.*$/, 'string', '@codeblock'],
                        [/^\s*>\s.*$/, 'comment'],
                        [/^\s*[-*+]\s/, 'keyword'],
                        [/^\s*\d+\.\s/, 'keyword'],
                        [/`[^`]+`/, 'string'],
                        [/\*\*[^*]+\*\*/, 'strong'],
                        [/\*[^*]+\*/, 'emphasis'],
                        [/\[[^\]]+\]\([^)]+\)/, 'tag']
                    ],
                    codeblock: [
                        [/^\s*```\s*$/, 'string', '@pop'],
                        [/.*$/, 'string']
                    ]
                }
            })
        );

        this.disposables.push(
            monaco.languages.registerCompletionItemProvider('markdown', {
                provideCompletionItems: (model, position) => {
                    const word = model.getWordUntilPosition(position);
                    const range: monaco.IRange = {
                        startLineNumber: position.lineNumber,
                        endLineNumber: position.lineNumber,
                        startColumn: word.startColumn,
                        endColumn: word.endColumn
                    };

                    const snippets: Array<{ label: string; detail: string; insertText: string }> = [
                        { label: 'h1', detail: 'Heading 1', insertText: '# ${1:Heading}' },
                        { label: 'h2', detail: 'Heading 2', insertText: '## ${1:Section}' },
                        { label: 'code', detail: 'Fenced code block', insertText: '```${1:java}\n${2:}\n```' },
                        { label: 'link', detail: 'Markdown link', insertText: '[${1:text}](${2:https://})' },
                        { label: 'task', detail: 'Task list item', insertText: '- [ ] ${1:Task}' },
                        {
                            label: 'table',
                            detail: 'Markdown table',
                            insertText: '| ${1:Col 1} | ${2:Col 2} |\n| :--- | :--- |\n| ${3:Val 1} | ${4:Val 2} |'
                        }
                    ];

                    return {
                        suggestions: snippets.map(s => ({
                            label: s.label,
                            kind: monaco.languages.CompletionItemKind.Snippet,
                            detail: s.detail,
                            insertText: s.insertText,
                            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                            range
                        }))
                    };
                }
            })
        );
    }

    deactivate(): void {
        while (this.disposables.length > 0) {
            this.disposables.pop()?.dispose();
        }
    }
}
