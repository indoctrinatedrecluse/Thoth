import * as monaco from '@theia/monaco-editor-core';
import { injectable } from '@theia/core/shared/inversify';
import {
    ThothCompilerProbe,
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

interface SimpleLangSpec {
    readonly extId: string;
    readonly name: string;
    readonly description: string;
    readonly languageId: string;
    readonly extensions: string[];
    readonly aliases: string[];
    readonly keywords: string[];
    readonly lineComment: string;
    readonly blockComment?: [string, string];
    readonly snippets: Array<{ label: string; detail: string; insertText: string }>;
    readonly compilerProbes?: ThothCompilerProbe[];
}

abstract class BaseMonarchLanguageExtension implements ThothExtensionContribution {
    private readonly disposables: monaco.IDisposable[] = [];
    private registered = false;

    protected abstract getSpec(): SimpleLangSpec;

    getManifest(): ThothExtensionManifest {
        const spec = this.getSpec();
        return {
            id: spec.extId,
            name: spec.name,
            description: spec.description,
            kind: 'language',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' },
            parserRules: [
                {
                    ruleId: `${spec.extId}-monarch`,
                    languageId: spec.languageId,
                    fileExtensions: spec.extensions,
                    parserMode: 'monarch',
                    priority: 100
                }
            ],
            compilerProbes: spec.compilerProbes
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();
        const spec = this.getSpec();

        if (!this.registered) {
            const exists = monaco.languages.getLanguages().some(l => l.id === spec.languageId);
            if (!exists) {
                monaco.languages.register({
                    id: spec.languageId,
                    extensions: spec.extensions,
                    aliases: spec.aliases
                });
            }
            this.registered = true;
        }

        this.disposables.push(
            monaco.languages.setLanguageConfiguration(spec.languageId, {
                comments: {
                    lineComment: spec.lineComment,
                    blockComment: spec.blockComment
                },
                brackets: [['{', '}'], ['[', ']'], ['(', ')']],
                autoClosingPairs: [
                    { open: '{', close: '}' },
                    { open: '[', close: ']' },
                    { open: '(', close: ')' },
                    { open: '"', close: '"' },
                    { open: '\'', close: '\'' }
                ]
            })
        );

        const escapedComment = spec.lineComment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        this.disposables.push(
            monaco.languages.setMonarchTokensProvider(spec.languageId, {
                defaultToken: '',
                tokenPostfix: `.${spec.languageId}`,
                keywords: spec.keywords,
                tokenizer: {
                    root: [
                        [new RegExp(`${escapedComment}.*$`), 'comment'],
                        [/@[a-zA-Z_]\w*/, 'annotation'],
                        [/[a-zA-Z_][\w-]*/, {
                            cases: {
                                '@keywords': 'keyword',
                                '@default': 'identifier'
                            }
                        }],
                        [/[{}()[\]]/, '@brackets'],
                        [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
                        [/0[xX][0-9a-fA-F_]+/, 'number.hex'],
                        [/\d+/, 'number'],
                        [/"([^"\\]|\\.)*"/, 'string'],
                        [/'([^'\\]|\\.)*'/, 'string']
                    ]
                }
            })
        );

        this.disposables.push(
            monaco.languages.registerCompletionItemProvider(spec.languageId, {
                provideCompletionItems: (model, position) => {
                    const word = model.getWordUntilPosition(position);
                    const range: monaco.IRange = {
                        startLineNumber: position.lineNumber,
                        endLineNumber: position.lineNumber,
                        startColumn: word.startColumn,
                        endColumn: word.endColumn
                    };
                    return {
                        suggestions: [
                            ...spec.snippets.map(s => ({
                                label: s.label,
                                kind: monaco.languages.CompletionItemKind.Snippet,
                                detail: s.detail,
                                insertText: s.insertText,
                                insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                                range
                            })),
                            ...spec.keywords.map(kw => ({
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

@injectable()
export class KotlinLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-kotlin',
            name: 'Thoth Kotlin Language Support',
            description: 'Kotlin syntax highlighting, snippets, and kotlinc probe.',
            languageId: 'kotlin',
            extensions: ['.kt', '.kts'],
            aliases: ['Kotlin', 'kotlin', 'kt'],
            lineComment: '//',
            blockComment: ['/*', '*/'],
            keywords: ['fun', 'val', 'var', 'class', 'data', 'sealed', 'object', 'interface', 'when', 'if', 'else', 'for', 'while', 'return', 'import', 'package', 'suspend', 'override', 'private', 'public', 'internal', 'null', 'true', 'false'],
            snippets: [
                { label: 'main', detail: 'fun main()', insertText: 'fun main(args: Array<String>) {\n\t$0\n}' },
                { label: 'dataclass', detail: 'data class', insertText: 'data class ${1:Name}(val ${2:id}: ${3:String})' },
                { label: 'fun', detail: 'Kotlin function', insertText: 'fun ${1:name}(${2:params}): ${3:Unit} {\n\t$0\n}' }
            ],
            compilerProbes: [
                { id: 'kotlinc', name: 'Kotlin Compiler (kotlinc)', executables: ['kotlinc'], envVars: ['KOTLIN_HOME'], versionArgs: ['-version'] }
            ]
        };
    }
}

@injectable()
export class ScalaLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-scala',
            name: 'Thoth Scala Language Support',
            description: 'Scala syntax highlighting, snippets, and scalac/sbt probes.',
            languageId: 'scala',
            extensions: ['.scala', '.sc'],
            aliases: ['Scala', 'scala'],
            lineComment: '//',
            blockComment: ['/*', '*/'],
            keywords: ['def', 'val', 'var', 'class', 'case', 'object', 'trait', 'extends', 'with', 'match', 'if', 'else', 'for', 'yield', 'return', 'import', 'package', 'sealed', 'implicit', 'given', 'using', 'true', 'false', 'null'],
            snippets: [
                { label: 'main', detail: '@main def', insertText: '@main def ${1:run}(): Unit =\n\tprintln("${2:Hello Thoth}")' },
                { label: 'caseclass', detail: 'case class', insertText: 'case class ${1:Name}(${2:field}: ${3:String})' }
            ],
            compilerProbes: [
                { id: 'scalac', name: 'Scala Compiler (scalac)', executables: ['scalac'], envVars: ['SCALA_HOME'], versionArgs: ['-version'] }
            ]
        };
    }
}

@injectable()
export class ZigLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-zig',
            name: 'Thoth Zig Language Support',
            description: 'Zig syntax highlighting, snippets, and zig toolchain probe.',
            languageId: 'zig',
            extensions: ['.zig'],
            aliases: ['Zig', 'zig'],
            lineComment: '//',
            keywords: ['const', 'var', 'fn', 'pub', 'struct', 'enum', 'union', 'if', 'else', 'while', 'for', 'switch', 'return', 'try', 'catch', 'defer', 'errdefer', 'comptime', 'inline', 'test', 'true', 'false', 'null', 'undefined'],
            snippets: [
                { label: 'main', detail: 'pub fn main()', insertText: 'const std = @import("std");\n\npub fn main() !void {\n\t$0\n}' },
                { label: 'test', detail: 'Zig test block', insertText: 'test "${1:behavior}" {\n\t$0\n}' }
            ],
            compilerProbes: [
                { id: 'zig', name: 'Zig Compiler (zig)', executables: ['zig'], versionArgs: ['version'] }
            ]
        };
    }
}

@injectable()
export class SqlLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-sql',
            name: 'Thoth SQL Language Support',
            description: 'SQL syntax highlighting and query snippets.',
            languageId: 'sql',
            extensions: ['.sql'],
            aliases: ['SQL', 'sql'],
            lineComment: '--',
            blockComment: ['/*', '*/'],
            keywords: ['SELECT', 'FROM', 'WHERE', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'ON', 'GROUP', 'BY', 'ORDER', 'HAVING', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'INDEX', 'PRIMARY', 'KEY', 'NOT', 'NULL', 'AND', 'OR', 'AS', 'LIMIT'],
            snippets: [
                { label: 'select', detail: 'SELECT ... FROM ... WHERE', insertText: 'SELECT ${1:*}\nFROM ${2:table_name}\nWHERE ${3:1 = 1};' },
                { label: 'createtable', detail: 'CREATE TABLE', insertText: 'CREATE TABLE ${1:table_name} (\n\tid BIGINT PRIMARY KEY,\n\t${2:name} VARCHAR(255) NOT NULL\n);' }
            ]
        };
    }
}

@injectable()
export class ConfigLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-config',
            name: 'Thoth YAML & TOML Support',
            description: 'YAML and TOML syntax highlighting and config snippets.',
            languageId: 'yaml',
            extensions: ['.yml', '.yaml', '.toml'],
            aliases: ['YAML', 'yaml', 'TOML', 'toml'],
            lineComment: '#',
            keywords: ['true', 'false', 'null', 'yes', 'no', 'on', 'off'],
            snippets: [
                { label: 'ghworkflow', detail: 'GitHub Actions workflow skeleton', insertText: 'name: ${1:CI}\non:\n  push:\n    branches: [main]\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4' }
            ]
        };
    }
}

@injectable()
export class ShellLanguageExtension extends BaseMonarchLanguageExtension {
    protected getSpec(): SimpleLangSpec {
        return {
            extId: '@thoth/lang-shell',
            name: 'Thoth Shell & PowerShell Support',
            description: 'Bash, Shell, and PowerShell syntax highlighting, snippets, and shell probes.',
            languageId: 'shell',
            extensions: ['.sh', '.bash', '.zsh', '.ps1', '.psm1'],
            aliases: ['Shell', 'Bash', 'PowerShell', 'sh', 'ps1'],
            lineComment: '#',
            keywords: ['if', 'then', 'else', 'elif', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'param', 'return', 'exit', 'export', 'local', 'true', 'false'],
            snippets: [
                { label: 'shebang', detail: '#!/usr/bin/env bash', insertText: '#!/usr/bin/env bash\nset -euo pipefail\n\n$0' },
                { label: 'psparam', detail: 'PowerShell param block', insertText: '[CmdletBinding()]\nparam(\n\t[string]$${1:Name}\n)' }
            ],
            compilerProbes: [
                { id: 'pwsh', name: 'PowerShell', executables: ['pwsh', 'powershell'], versionArgs: ['-NoProfile', '-Command', '$PSVersionTable.PSVersion.ToString()'] }
            ]
        };
    }
}
