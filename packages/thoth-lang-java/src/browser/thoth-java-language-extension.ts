import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

const JAVA_KEYWORDS = [
    'abstract', 'assert', 'boolean', 'break', 'byte', 'case', 'catch', 'char',
    'class', 'const', 'continue', 'default', 'do', 'double', 'else', 'enum',
    'extends', 'final', 'finally', 'float', 'for', 'goto', 'if', 'implements',
    'import', 'instanceof', 'int', 'interface', 'long', 'native', 'new', 'non-sealed',
    'package', 'permits', 'private', 'protected', 'public', 'record', 'return',
    'sealed', 'short', 'static', 'strictfp', 'super', 'switch', 'synchronized',
    'this', 'throw', 'throws', 'transient', 'try', 'var', 'void', 'volatile',
    'while', 'yield', 'true', 'false', 'null'
];

@injectable()
export class ThothJavaLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registeredLanguage = false;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/lang-java',
            name: 'Thoth Java Language Support',
            description: 'Java syntax highlighting (Monarch), bracket/indent rules, snippets, and JDK/Maven/Gradle compiler probes.',
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: 'thoth-java-monarch',
                    languageId: 'java',
                    fileExtensions: ['.java'],
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: [
                {
                    id: 'javac',
                    name: 'Java Compiler (javac)',
                    executables: ['javac'],
                    envVars: ['JAVA_HOME', 'JDK_HOME'],
                    versionArgs: ['-version']
                },
                {
                    id: 'java',
                    name: 'Java Runtime (java)',
                    executables: ['java'],
                    envVars: ['JAVA_HOME', 'JDK_HOME'],
                    versionArgs: ['-version']
                },
                {
                    id: 'maven',
                    name: 'Apache Maven (mvn)',
                    executables: ['mvn'],
                    envVars: ['MAVEN_HOME', 'M2_HOME'],
                    versionArgs: ['-version']
                },
                {
                    id: 'gradle',
                    name: 'Gradle',
                    executables: ['gradle'],
                    envVars: ['GRADLE_HOME'],
                    versionArgs: ['--version']
                }
            ]
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();

        if (!this.registeredLanguage) {
            const exists = monaco.languages.getLanguages().some(l => l.id === 'java');
            if (!exists) {
                monaco.languages.register({
                    id: 'java',
                    extensions: ['.java'],
                    aliases: ['Java', 'java']
                });
            }
            this.registeredLanguage = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration('java', {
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
                    { open: '\'', close: '\'' }
                ],
                surroundingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '"', close: '"' },
                    { open: '\'', close: '\'' },
                    { open: '<', close: '>' }
                ],
                indentationRules: {
                    increaseIndentPattern: /^.*\{[^}"']*$|^\s*(if|else|for|while|switch|try|catch|finally)\b.*$/,
                    decreaseIndentPattern: /^\s*\}|\s*(catch|finally|else)\b/
                }
            })
        );

        this.disposables.push(
            monaco.languages.setMonarchTokensProvider('java', {
                defaultToken: '',
                tokenPostfix: '.java',
                keywords: JAVA_KEYWORDS,
                operators: [
                    '=', '>', '<', '!', '~', '?', ':', '==', '<=', '>=', '!=',
                    '&&', '||', '++', '--', '+', '-', '*', '/', '&', '|', '^',
                    '%', '<<', '>>', '>>>', '+=', '-=', '*=', '/=', '&=', '|=',
                    '^=', '%=', '<<=', '>>=', '>>>=', '->', '::'
                ],
                symbols: /[=><!~?:&|+\-*/^%]+/,
                escapes: /\\(?:[abfnrtv\\"']|x[0-9A-Fa-f]{1,4}|u[0-9A-Fa-f]{4}|U[0-9A-Fa-f]{8})/,
                tokenizer: {
                    root: [
                        [/@[a-zA-Z_$][\w$]*/, 'annotation'],
                        [/[a-zA-Z_$][\w$]*/, {
                            cases: {
                                '@keywords': 'keyword',
                                '@default': 'identifier'
                            }
                        }],
                        { include: '@whitespace' },
                        [/[{}()[\]]/, '@brackets'],
                        [/[<>](?!@symbols)/, '@brackets'],
                        [/@symbols/, {
                            cases: {
                                '@operators': 'operator',
                                '@default': ''
                            }
                        }],
                        [/\d*\.\d+([eE][-+]?\d+)?[fFdD]?/, 'number.float'],
                        [/0[xX][0-9a-fA-F_]+[lL]?/, 'number.hex'],
                        [/0[bB][01_]+[lL]?/, 'number.binary'],
                        [/\d+(_+\d+)*[lL]?/, 'number'],
                        [/[;,.]/, 'delimiter'],
                        [/"([^"\\]|\\.)*$/, 'string.invalid'],
                        [/"""/, 'string', '@textblock'],
                        [/"/, 'string', '@string'],
                        [/'[^\\']'/, 'string'],
                        [/(')(@escapes)(')/, ['string', 'string.escape', 'string']],
                        [/'/, 'string.invalid']
                    ],
                    whitespace: [
                        [/[ \t\r\n]+/, ''],
                        [/\/\*\*(?!\/)/, 'comment.doc', '@javadoc'],
                        [/\/\*/, 'comment', '@comment'],
                        [/\/\/.*$/, 'comment']
                    ],
                    comment: [
                        [/[^/*]+/, 'comment'],
                        [/\*\//, 'comment', '@pop'],
                        [/[/*]/, 'comment']
                    ],
                    javadoc: [
                        [/[^/*]+/, 'comment.doc'],
                        [/\*\//, 'comment.doc', '@pop'],
                        [/[/*]/, 'comment.doc']
                    ],
                    string: [
                        [/[^\\"]+/, 'string'],
                        [/@escapes/, 'string.escape'],
                        [/\\./, 'string.escape.invalid'],
                        [/"/, 'string', '@pop']
                    ],
                    textblock: [
                        [/[^\\"]+/, 'string'],
                        [/"""/, 'string', '@pop'],
                        [/./, 'string']
                    ]
                }
            })
        );

        this.disposables.push(
            monaco.languages.registerCompletionItemProvider('java', {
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
                            label: 'class',
                            detail: 'Public Java class',
                            insertText: 'public class ${1:ClassName} {\n\t$0\n}'
                        },
                        {
                            label: 'interface',
                            detail: 'Public Java interface',
                            insertText: 'public interface ${1:InterfaceName} {\n\t$0\n}'
                        },
                        {
                            label: 'record',
                            detail: 'Java record',
                            insertText: 'public record ${1:RecordName}(${2:String field}) {\n\t$0\n}'
                        },
                        {
                            label: 'enum',
                            detail: 'Public Java enum',
                            insertText: 'public enum ${1:EnumName} {\n\t${2:VALUE}\n}'
                        },
                        {
                            label: 'psvm',
                            detail: 'public static void main(String[] args)',
                            insertText: 'public static void main(String[] args) {\n\t$0\n}'
                        },
                        {
                            label: 'main',
                            detail: 'public static void main(String[] args)',
                            insertText: 'public static void main(String[] args) {\n\t$0\n}'
                        },
                        {
                            label: 'sout',
                            detail: 'System.out.println()',
                            insertText: 'System.out.println(${1:});'
                        },
                        {
                            label: 'serr',
                            detail: 'System.err.println()',
                            insertText: 'System.err.println(${1:});'
                        },
                        {
                            label: 'fori',
                            detail: 'Indexed for loop',
                            insertText: 'for (int ${1:i} = 0; ${1:i} < ${2:length}; ${1:i}++) {\n\t$0\n}'
                        },
                        {
                            label: 'foreach',
                            detail: 'Enhanced for-each loop',
                            insertText: 'for (${1:var} ${2:item} : ${3:collection}) {\n\t$0\n}'
                        },
                        {
                            label: 'trycatch',
                            detail: 'Try-catch block',
                            insertText: 'try {\n\t${1:}\n} catch (${2:Exception} ${3:e}) {\n\t${4:e.printStackTrace();}\n}'
                        },
                        {
                            label: 'javadoc',
                            detail: 'Javadoc comment block',
                            insertText: '/**\n * ${1:Description}\n * @param ${2:param}\n * @return ${3:return}\n */'
                        }
                    ];

                    const snippetItems: monaco.languages.CompletionItem[] = snippets.map(s => ({
                        label: s.label,
                        kind: monaco.languages.CompletionItemKind.Snippet,
                        detail: s.detail,
                        insertText: s.insertText,
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        range
                    }));

                    const keywordItems: monaco.languages.CompletionItem[] = JAVA_KEYWORDS.map(kw => ({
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

    deactivate(): void {
        while (this.disposables.length > 0) {
            this.disposables.pop()?.dispose();
        }
    }
}
