import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const CPP_KEYWORDS = [
    'alignas', 'alignof', 'and', 'and_eq', 'asm', 'auto', 'bitand', 'bitor',
    'bool', 'break', 'case', 'catch', 'char', 'char8_t', 'char16_t', 'char32_t',
    'class', 'compl', 'concept', 'const', 'consteval', 'constexpr', 'constinit',
    'const_cast', 'continue', 'co_await', 'co_return', 'co_yield', 'decltype',
    'default', 'delete', 'do', 'double', 'dynamic_cast', 'else', 'enum',
    'explicit', 'export', 'extern', 'false', 'float', 'for', 'friend', 'goto',
    'if', 'inline', 'int', 'long', 'mutable', 'namespace', 'new', 'noexcept',
    'not', 'not_eq', 'nullptr', 'operator', 'or', 'or_eq', 'private', 'protected',
    'public', 'register', 'reinterpret_cast', 'requires', 'return', 'short',
    'signed', 'sizeof', 'static', 'static_assert', 'static_cast', 'struct',
    'switch', 'template', 'this', 'thread_local', 'throw', 'true', 'try',
    'typedef', 'typeid', 'typename', 'union', 'unsigned', 'using', 'virtual',
    'void', 'volatile', 'wchar_t', 'while', 'xor', 'xor_eq'
];

@injectable()
export class ThothCppLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguages = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-cpp',
            name: 'Thoth C / C++ Language Support',
            description: 'C & C++ syntax highlighting (Monarch), snippets, and GCC/Clang/CMake compiler probes.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-c-monarch',
                    languageId: 'c',
                    fileExtensions: ['.c', '.h'],
                    parserMode: 'monarch',
                    priority: 100
                },
                {
                    ruleId: 'thoth-cpp-monarch',
                    languageId: 'cpp',
                    fileExtensions: ['.cpp', '.hpp', '.cc', '.cxx', '.hh', '.hxx'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                { id: 'gcc', name: 'GCC (gcc)', executables: ['gcc'], versionArgs: ['--version'] },
                { id: 'gpp', name: 'G++ (g++)', executables: ['g++'], versionArgs: ['--version'] },
                { id: 'clang', name: 'Clang (clang)', executables: ['clang'], versionArgs: ['--version'] },
                { id: 'cmake', name: 'CMake', executables: ['cmake'], versionArgs: ['--version'] }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguages) {
            const existing = new Set(monaco.languages.getLanguages().map(l => l.id));
            if (!existing.has('c')) {
                monaco.languages.register({
                    id: 'c',
                    extensions: ['.c', '.h'],
                    aliases: ['C', 'c']
                });
            }
            if (!existing.has('cpp')) {
                monaco.languages.register({
                    id: 'cpp',
                    extensions: ['.cpp', '.hpp', '.cc', '.cxx', '.hh', '.hxx'],
                    aliases: ['C++', 'cpp']
                });
            }
            this.registeredLanguages = true;
        }

        for (const langId of ['c', 'cpp'] as const) {
            this.disposables.push(
                monaco.languages.setLanguageConfiguration(langId, {
                    comments: { lineComment: '//', blockComment: ['/*', '*/'] },
                    brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                    autoClosingPairs: [
                        { open: '{', close: '}' },
                        { open: '[', close: ']' },
                        { open: '(', close: ')' },
                        { open: '"', close: '"' },
                        { open: '\'', close: '\'' }
                    ],
                    surroundingPairs: [
                        { open: '{', close: '}' },
                        { open: '[', close: ']' },
                        { open: '(', close: ')' },
                        { open: '"', close: '"' },
                        { open: '\'', close: '\'' }
                    ]
                })
            );

            this.disposables.push(
                monaco.languages.setMonarchTokensProvider(langId, {
                    defaultToken: '',
                    tokenPostfix: `.${langId}`,
                    keywords: CPP_KEYWORDS,
                    operators: [
                        '=', '>', '<', '!', '~', '?', ':', '==', '<=', '>=', '!=',
                        '&&', '||', '++', '--', '+', '-', '*', '/', '&', '|', '^',
                        '%', '<<', '>>', '+=', '-=', '*=', '/=', '->', '::', '.*'
                    ],
                    symbols: /[=><!~?:&|+\-*/^%]+/,
                    escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4})/,
                    tokenizer: {
                        root: [
                            [/^\s*#\s*\w+/, 'keyword.directive'],
                            [/[a-zA-Z_]\w*/, {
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
                            [/\d*\.\d+([eE][-+]?\d+)?[fFlL]?/, 'number.float'],
                            [/0[xX][0-9a-fA-F']+[uUlL]*/, 'number.hex'],
                            [/\d+('[0-9]+)*[uUlL]*/, 'number'],
                            [/[;,.]/, 'delimiter'],
                            [/"([^"\\]|\\.)*$/, 'string.invalid'],
                            [/"/, 'string', '@string'],
                            [/'[^\\']'/, 'string'],
                            [/(')(@escapes)(')/, ['string', 'string.escape', 'string']]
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
                            [/@escapes/, 'string.escape'],
                            [/"/, 'string', '@pop']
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
                            { label: 'include', detail: '#include <...>', insertText: '#include <${1:iostream}>' },
                            { label: 'main', detail: 'int main(int argc, char** argv)', insertText: 'int main(int argc, char** argv) {\n\t$0\n\treturn 0;\n}' },
                            { label: 'fori', detail: 'Indexed for loop', insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:n}; ++${1:i}) {\n\t$0\n}' },
                            { label: 'struct', detail: 'struct definition', insertText: 'struct ${1:Name} {\n\t$0\n};' },
                            { label: 'ifdef', detail: '#ifndef / #define / #endif header guard', insertText: '#ifndef ${1:HEADER_H}\n#define ${1:HEADER_H}\n\n$0\n\n#endif' },
                            ...(langId === 'cpp'
                                ? [
                                      { label: 'class', detail: 'C++ class', insertText: 'class ${1:ClassName} {\npublic:\n\t${1:ClassName}() = default;\n\t$0\n};' },
                                      { label: 'cout', detail: 'std::cout << ...', insertText: 'std::cout << ${1:} << std::endl;' }
                                  ]
                                : [{ label: 'printf', detail: 'printf(...)', insertText: 'printf("${1:%s}\\n", ${2:});' }])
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
                                ...CPP_KEYWORDS.map(kw => ({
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
    }

    deactivate(): void {
        while (this.disposables.length > 0) {
            this.disposables.pop()?.dispose();
        }
    }
}
