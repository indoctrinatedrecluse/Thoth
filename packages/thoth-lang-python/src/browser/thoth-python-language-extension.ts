import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const PYTHON_KEYWORDS = [
    'and', 'as', 'assert', 'async', 'await', 'break', 'case', 'class', 'continue',
    'def', 'del', 'elif', 'else', 'except', 'False', 'finally', 'for', 'from',
    'global', 'if', 'import', 'in', 'is', 'lambda', 'match', 'None', 'nonlocal',
    'not', 'or', 'pass', 'raise', 'return', 'True', 'try', 'while', 'with', 'yield'
];

@injectable()
export class ThothPythonLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguage = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-python',
            name: 'Thoth Python Language Support',
            description: 'Python syntax highlighting (Monarch), indentation rules, snippets, and Python/uv probes.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-python-monarch',
                    languageId: 'python',
                    fileExtensions: ['.py', '.pyw', '.pyi'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                { id: 'python', name: 'Python Interpreter', executables: ['python', 'python3'], versionArgs: ['--version'] },
                { id: 'uv', name: 'uv Python Manager', executables: ['uv'], versionArgs: ['--version'] }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguage) {
            const exists = monaco.languages.getLanguages().some(l => l.id === 'python');
            if (!exists) {
                monaco.languages.register({
                    id: 'python',
                    extensions: ['.py', '.pyw', '.pyi'],
                    aliases: ['Python', 'python', 'py']
                });
            }
            this.registeredLanguage = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration('python', {
                comments: { lineComment: '#' },
                brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                autoClosingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '"', close: '"' },
                    { open: '\'', close: '\'' }
                ],
                indentationRules: {
                    increaseIndentPattern: /^\s*(?:def|class|for|if|elif|else|while|try|with|finally|except|async\s+(?:def|for|with)|match|case)\b.*:\s*(?:#.*)?$/,
                    decreaseIndentPattern: /^\s*(?:elif|else|except|finally)\b.*:/
                }
            })
        );

        this.disposables.push(
            monaco.languages.setMonarchTokensProvider('python', {
                defaultToken: '',
                tokenPostfix: '.python',
                keywords: PYTHON_KEYWORDS,
                tokenizer: {
                    root: [
                        [/\s+/, 'white'],
                        [/@[a-zA-Z_]\w*/, 'annotation'],
                        [/#.*$/, 'comment'],
                        [/"""/, 'string', '@triple_double'],
                        [/'''/, 'string', '@triple_single'],
                        [/[fFrRbBuU]?"([^"\\]|\\.)*"/, 'string'],
                        [/[fFrRbBuU]?'([^'\\]|\\.)*'/, 'string'],
                        [/[a-zA-Z_]\w*/, {
                            cases: {
                                '@keywords': 'keyword',
                                '@default': 'identifier'
                            }
                        }],
                        [/[{}()[\]]/, '@brackets'],
                        [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
                        [/0[xX][0-9a-fA-F_]+/, 'number.hex'],
                        [/\d+(_+\d+)*/, 'number']
                    ],
                    triple_double: [
                        [/"""/, 'string', '@pop'],
                        [/./, 'string']
                    ],
                    triple_single: [
                        [/'''/, 'string', '@pop'],
                        [/./, 'string']
                    ]
                }
            })
        );

        this.disposables.push(
            monaco.languages.registerCompletionItemProvider('python', {
                provideCompletionItems: (model, position) => {
                    const word = model.getWordUntilPosition(position);
                    const range: monaco.IRange = {
                        startLineNumber: position.lineNumber,
                        endLineNumber: position.lineNumber,
                        startColumn: word.startColumn,
                        endColumn: word.endColumn
                    };

                    const snippets: Array<{ label: string; detail: string; insertText: string }> = [
                        { label: 'def', detail: 'Function definition', insertText: 'def ${1:name}(${2:args}) -> ${3:None}:\n\t${4:pass}' },
                        { label: 'adef', detail: 'Async function definition', insertText: 'async def ${1:name}(${2:args}) -> ${3:None}:\n\t${4:pass}' },
                        { label: 'class', detail: 'Python class', insertText: 'class ${1:ClassName}:\n\tdef __init__(self${2:, args}) -> None:\n\t\t${3:pass}' },
                        { label: 'ifmain', detail: 'if __name__ == "__main__":', insertText: 'if __name__ == "__main__":\n\t${1:main()}' },
                        { label: 'try', detail: 'try / except block', insertText: 'try:\n\t${1:pass}\nexcept ${2:Exception} as ${3:exc}:\n\t${4:raise}' },
                        { label: 'with', detail: 'with context manager', insertText: 'with ${1:expr} as ${2:var}:\n\t${3:pass}' },
                        { label: 'dataclass', detail: '@dataclass template', insertText: '@dataclass\nclass ${1:Name}:\n\t${2:field}: ${3:str}' }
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
                            ...PYTHON_KEYWORDS.map(kw => ({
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
