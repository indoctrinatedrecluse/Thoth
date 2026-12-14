import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const RUST_KEYWORDS = [
    'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else',
    'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop',
    'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self',
    'static', 'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use',
    'where', 'while'
];

@injectable()
export class ThothRustLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguage = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-rust',
            name: 'Thoth Rust Language Support',
            description: 'Rust syntax highlighting (Monarch), snippets, and rustc/cargo toolchain probes.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-rust-monarch',
                    languageId: 'rust',
                    fileExtensions: ['.rs'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                { id: 'rustc', name: 'Rust Compiler (rustc)', executables: ['rustc'], versionArgs: ['--version'] },
                { id: 'cargo', name: 'Cargo', executables: ['cargo'], versionArgs: ['--version'] }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguage) {
            const exists = monaco.languages.getLanguages().some(l => l.id === 'rust');
            if (!exists) {
                monaco.languages.register({
                    id: 'rust',
                    extensions: ['.rs'],
                    aliases: ['Rust', 'rust', 'rs']
                });
            }
            this.registeredLanguage = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration('rust', {
                comments: { lineComment: '//', blockComment: ['/*', '*/'] },
                brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                autoClosingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '"', close: '"' }
                ]
            })
        );

        this.disposables.push(
            monaco.languages.setMonarchTokensProvider('rust', {
                defaultToken: '',
                tokenPostfix: '.rust',
                keywords: RUST_KEYWORDS,
                tokenizer: {
                    root: [
                        [/#!\[.*?\]/, 'annotation'],
                        [/#\[.*?\]/, 'annotation'],
                        [/[a-zA-Z_]\w*!/, 'keyword.macro'],
                        [/'[a-zA-Z_]\w*/, 'type.lifetime'],
                        [/[a-zA-Z_]\w*/, {
                            cases: {
                                '@keywords': 'keyword',
                                '@default': 'identifier'
                            }
                        }],
                        { include: '@whitespace' },
                        [/[{}()[\]]/, '@brackets'],
                        [/\d*\.\d+([eE][-+]?\d+)?(f32|f64)?/, 'number.float'],
                        [/0[xX][0-9a-fA-F_]+/, 'number.hex'],
                        [/\d+(_+\d+)*(u8|u16|u32|u64|u128|usize|i8|i16|i32|i64|i128|isize)?/, 'number'],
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
            monaco.languages.registerCompletionItemProvider('rust', {
                provideCompletionItems: (model, position) => {
                    const word = model.getWordUntilPosition(position);
                    const range: monaco.IRange = {
                        startLineNumber: position.lineNumber,
                        endLineNumber: position.lineNumber,
                        startColumn: word.startColumn,
                        endColumn: word.endColumn
                    };

                    const snippets: Array<{ label: string; detail: string; insertText: string }> = [
                        { label: 'fn', detail: 'Rust function', insertText: 'fn ${1:name}(${2:args}) -> ${3:()} {\n\t$0\n}' },
                        { label: 'main', detail: 'fn main()', insertText: 'fn main() {\n\t$0\n}' },
                        { label: 'struct', detail: 'struct definition', insertText: '#[derive(Debug)]\nstruct ${1:Name} {\n\t${2:field}: ${3:String},\n}' },
                        { label: 'enum', detail: 'enum definition', insertText: '#[derive(Debug)]\nenum ${1:Name} {\n\t${2:Variant},\n}' },
                        { label: 'impl', detail: 'impl block', insertText: 'impl ${1:Type} {\n\t$0\n}' },
                        { label: 'match', detail: 'match expression', insertText: 'match ${1:expr} {\n\t${2:pat} => ${3:expr},\n\t_ => ${4:todo!()},\n}' },
                        { label: 'println', detail: 'println!(...)', insertText: 'println!("${1:{:?}}", ${2:});' },
                        { label: 'test', detail: '#[test] function', insertText: '#[test]\nfn ${1:test_name}() {\n\t$0\n}' }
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
                            ...RUST_KEYWORDS.map(kw => ({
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
