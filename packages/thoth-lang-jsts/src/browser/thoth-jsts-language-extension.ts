import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const JSTS_KEYWORDS = [
    'abstract', 'any', 'as', 'async', 'await', 'boolean', 'break', 'case', 'catch',
    'class', 'const', 'constructor', 'continue', 'debugger', 'declare', 'default',
    'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'for',
    'from', 'function', 'get', 'if', 'implements', 'import', 'in', 'infer',
    'instanceof', 'interface', 'is', 'keyof', 'let', 'module', 'namespace', 'never',
    'new', 'null', 'number', 'object', 'of', 'override', 'package', 'private',
    'protected', 'public', 'readonly', 'return', 'satisfies', 'set', 'static',
    'string', 'super', 'switch', 'symbol', 'this', 'throw', 'true', 'try', 'type',
    'typeof', 'undefined', 'unique', 'unknown', 'var', 'void', 'while', 'with', 'yield'
];

@injectable()
export class ThothJsTsLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguages = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-jsts',
            name: 'Thoth JS / TS Language Support',
            description: 'JavaScript & TypeScript syntax highlighting (Monarch), snippets, and Node/tsc compiler probes.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-js-monarch',
                    languageId: 'javascript',
                    fileExtensions: ['.js', '.jsx', '.mjs', '.cjs'],
                    parserMode: 'monarch',
                    priority: 100
                },
                {
                    ruleId: 'thoth-ts-monarch',
                    languageId: 'typescript',
                    fileExtensions: ['.ts', '.tsx', '.mts', '.cts'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                {
                    id: 'node',
                    name: 'Node.js Runtime',
                    executables: ['node'],
                    envVars: ['NODE_HOME'],
                    versionArgs: ['--version']
                },
                {
                    id: 'tsc',
                    name: 'TypeScript Compiler (tsc)',
                    executables: ['tsc'],
                    versionArgs: ['--version']
                }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguages) {
            const existing = new Set(monaco.languages.getLanguages().map(l => l.id));
            if (!existing.has('javascript')) {
                monaco.languages.register({
                    id: 'javascript',
                    extensions: ['.js', '.jsx', '.mjs', '.cjs'],
                    aliases: ['JavaScript', 'javascript', 'js']
                });
            }
            if (!existing.has('typescript')) {
                monaco.languages.register({
                    id: 'typescript',
                    extensions: ['.ts', '.tsx', '.mts', '.cts'],
                    aliases: ['TypeScript', 'typescript', 'ts']
                });
            }
            this.registeredLanguages = true;
        }

        for (const langId of ['javascript', 'typescript'] as const) {
            this.disposables.push(
                monaco.languages.setLanguageConfiguration(langId, {
                    comments: {
                        lineComment: '//',
                        blockComment: ['/*', '*/']
                    },
                    brackets: [
                        ['{', '}'],
                        ['[', ']'],
                        ['(', ')']
                    ],
                    autoClosingPairs: [
                        { open: '{', close: '}' },
                        { open: '[', close: ']' },
                        { open: '(', close: ')' },
                        { open: '"', close: '"' },
                        { open: '\'', close: '\'' },
                        { open: '`', close: '`' }
                    ],
                    surroundingPairs: [
                        { open: '{', close: '}' },
                        { open: '[', close: ']' },
                        { open: '(', close: ')' },
                        { open: '"', close: '"' },
                        { open: '\'', close: '\'' },
                        { open: '`', close: '`' }
                    ]
                })
            );

            this.disposables.push(
                monaco.languages.setMonarchTokensProvider(langId, {
                    defaultToken: '',
                    tokenPostfix: langId === 'typescript' ? '.ts' : '.js',
                    keywords: JSTS_KEYWORDS,
                    operators: [
                        '<=', '>=', '==', '!=', '===', '!==', '=>', '+', '-', '**',
                        '*', '/', '%', '++', '--', '<<', '>>', '>>>', '&', '|', '^',
                        '!', '~', '&&', '||', '??', '?', ':', '=', '+=', '-=', '*=',
                        '**=', '/=', '%=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '??='
                    ],
                    symbols: /[=><!~?:&|+\-*/^%]+/,
                    escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|u\{[0-9A-Fa-f]+\})/,
                    tokenizer: {
                        root: [
                            [/[a-zA-Z_$][\w$]*/, {
                                cases: {
                                    '@keywords': 'keyword',
                                    '@default': 'identifier'
                                }
                            }],
                            { include: '@whitespace' },
                            [/[{}()[\]]/, '@brackets'],
                            [/@symbols/, {
                                cases: {
                                    '@operators': 'operator',
                                    '@default': ''
                                }
                            }],
                            [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
                            [/0[xX][0-9a-fA-F_]+n?/, 'number.hex'],
                            [/\d+n?/, 'number'],
                            [/[;,.]/, 'delimiter'],
                            [/"([^"\\]|\\.)*$/, 'string.invalid'],
                            [/'([^'\\]|\\.)*$/, 'string.invalid'],
                            [/"/, 'string', '@string_double'],
                            [/'/, 'string', '@string_single'],
                            [/`/, 'string', '@string_backtick']
                        ],
                        whitespace: [
                            [/[ \t\r\n]+/, ''],
                            [/\/\*\*(?!\/)/, 'comment.doc', '@jsdoc'],
                            [/\/\*/, 'comment', '@comment'],
                            [/\/\/.*$/, 'comment']
                        ],
                        comment: [
                            [/[^/*]+/, 'comment'],
                            [/\*\//, 'comment', '@pop'],
                            [/[/*]/, 'comment']
                        ],
                        jsdoc: [
                            [/[^/*]+/, 'comment.doc'],
                            [/\*\//, 'comment.doc', '@pop'],
                            [/[/*]/, 'comment.doc']
                        ],
                        string_double: [
                            [/[^\\"]+/, 'string'],
                            [/@escapes/, 'string.escape'],
                            [/"/, 'string', '@pop']
                        ],
                        string_single: [
                            [/[^\\']+/, 'string'],
                            [/@escapes/, 'string.escape'],
                            [/'/, 'string', '@pop']
                        ],
                        string_backtick: [
                            [/\$\{/, { token: 'delimiter.bracket', next: '@bracketCounting' }],
                            [/[^\\`$]+/, 'string'],
                            [/@escapes/, 'string.escape'],
                            [/`/, 'string', '@pop']
                        ],
                        bracketCounting: [
                            [/\{/, 'delimiter.bracket', '@bracketCounting'],
                            [/\}/, 'delimiter.bracket', '@pop'],
                            { include: 'root' }
                        ]
                    }
                })
            );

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

                        const snippets: Array<{ label: string; detail: string; insertText: string }> = [
                            {
                                label: 'clg',
                                detail: 'console.log()',
                                insertText: 'console.log(${1:});'
                            },
                            {
                                label: 'arrow',
                                detail: 'Arrow function',
                                insertText: 'const ${1:fn} = (${2:args}) => {\n\t$0\n};'
                            },
                            {
                                label: 'asyncfn',
                                detail: 'Async function',
                                insertText: 'async function ${1:name}(${2:args}) {\n\t$0\n}'
                            },
                            {
                                label: 'trycatch',
                                detail: 'Try-catch block',
                                insertText: 'try {\n\t${1:}\n} catch (${2:error}) {\n\t${3:console.error(error);}\n}'
                            },
                            {
                                label: 'forof',
                                detail: 'For-of loop',
                                insertText: 'for (const ${1:item} of ${2:items}) {\n\t$0\n}'
                            },
                            {
                                label: 'import',
                                detail: 'ES module import',
                                insertText: 'import { ${2:name} } from \'${1:module}\';'
                            },
                            ...(langId === 'typescript'
                                ? [
                                      {
                                          label: 'interface',
                                          detail: 'TypeScript interface',
                                          insertText: 'export interface ${1:Name} {\n\t${2:prop}: ${3:string};\n}'
                                      },
                                      {
                                          label: 'type',
                                          detail: 'TypeScript type alias',
                                          insertText: 'export type ${1:Name} = ${2:unknown};'
                                      }
                                  ]
                                : [])
                        ];

                        const snippetItems: monaco.languages.CompletionItem[] = snippets.map(s => ({
                            label: s.label,
                            kind: monaco.languages.CompletionItemKind.Snippet,
                            detail: s.detail,
                            insertText: s.insertText,
                            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                            range
                        }));

                        const keywordItems: monaco.languages.CompletionItem[] = JSTS_KEYWORDS.map(kw => ({
                            label: kw,
                            kind: monaco.languages.CompletionItemKind.Keyword,
                            insertText: kw,
                            range
                        }));

                        return { suggestions: [...snippetItems, ...keywordItems] };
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
}
