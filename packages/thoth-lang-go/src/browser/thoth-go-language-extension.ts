import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const GO_KEYWORDS = [
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
    'fallthrough', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
    'map', 'package', 'range', 'return', 'select', 'struct', 'switch', 'type',
    'var', 'true', 'false', 'iota', 'nil'
];

@injectable()
export class ThothGoLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguage = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-go',
            name: 'Thoth Go Language Support',
            description: 'Go syntax highlighting (Monarch), snippets, and Go toolchain probe.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-go-monarch',
                    languageId: 'go',
                    fileExtensions: ['.go'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                { id: 'go', name: 'Go Toolchain (go)', executables: ['go'], envVars: ['GOROOT'], versionArgs: ['version'] }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguage) {
            const exists = monaco.languages.getLanguages().some(l => l.id === 'go');
            if (!exists) {
                monaco.languages.register({
                    id: 'go',
                    extensions: ['.go'],
                    aliases: ['Go', 'go', 'golang']
                });
            }
            this.registeredLanguage = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration('go', {
                comments: { lineComment: '//', blockComment: ['/*', '*/'] },
                brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                autoClosingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '"', close: '"' },
                    { open: '`', close: '`' }
                ]
            })
        );

        this.disposables.push(
            monaco.languages.setMonarchTokensProvider('go', {
                defaultToken: '',
                tokenPostfix: '.go',
                keywords: GO_KEYWORDS,
                tokenizer: {
                    root: [
                        [/[a-zA-Z_]\w*/, {
                            cases: {
                                '@keywords': 'keyword',
                                '@default': 'identifier'
                            }
                        }],
                        { include: '@whitespace' },
                        [/[{}()[\]]/, '@brackets'],
                        [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
                        [/0[xX][0-9a-fA-F_]+/, 'number.hex'],
                        [/\d+/, 'number'],
                        [/`[^`]*`/, 'string'],
                        [/"/, 'string', '@string']
                    ],
                    whitespace: [
                        [/[ \t\r\n]+/, ''],
                        [/\/\*/, 'comment', '@comment'],
                        [/\/\/.*$/, 'comment']
                    ],
                    comment: [
                        [/[^/*]+/, 'comment'],
                        [/\*\//, 'comment', '@pop'],
                        [/[/*]/, 'comment']
                    ],
                    string: [
                        [/[^\\"]+/, 'string'],
                        [/\\./, 'string.escape'],
                        [/"/, 'string', '@pop']
                    ]
                }
            })
        );

        this.disposables.push(
            monaco.languages.registerCompletionItemProvider('go', {
                provideCompletionItems: (model, position) => {
                    const word = model.getWordUntilPosition(position);
                    const range: monaco.IRange = {
                        startLineNumber: position.lineNumber,
                        endLineNumber: position.lineNumber,
                        startColumn: word.startColumn,
                        endColumn: word.endColumn
                    };

                    const snippets: Array<{ label: string; detail: string; insertText: string }> = [
                        { label: 'pkgm', detail: 'package main + func main()', insertText: 'package main\n\nimport "fmt"\n\nfunc main() {\n\t$0\n}' },
                        { label: 'func', detail: 'Function declaration', insertText: 'func ${1:name}(${2:params}) ${3:error} {\n\t$0\n}' },
                        { label: 'iferr', detail: 'if err != nil', insertText: 'if err != nil {\n\treturn ${1:err}\n}' },
                        { label: 'struct', detail: 'type ... struct', insertText: 'type ${1:Name} struct {\n\t${2:Field} ${3:string}\n}' },
                        { label: 'forr', detail: 'for range loop', insertText: 'for ${1:i}, ${2:v} := range ${3:items} {\n\t$0\n}' },
                        { label: 'fmtp', detail: 'fmt.Println(...)', insertText: 'fmt.Println(${1:})' }
                    ];

                    return {
                        suggestions: [
                            ...snippets.map(s => ({
                                label: s.label,
                                kind: monaco.languages.CompletionItemKind.Snippet,
                                detail: s.detail,
                                insertText: s.insertText,
                                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                                range
                            })),
                            ...GO_KEYWORDS.map(kw => ({
                                label: kw,
                                kind: monaco.languages.CompletionItemKind.Keyword,
                                insertText: kw,
                                range
                            }))
                        ]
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
