import * as monaco from '@theia/monaco-editor-core';
import { STACK_SNIPPETS } from '../common/stack-snippets';

let registered = false;

export function registerStackLanguagesAndSnippets(): void {
    if (registered) {
        return;
    }
    registered = true;

    const customLangs: Array<{
        id: string;
        extensions: string[];
        keywords: string[];
    }> = [
        {
            id: 'vue',
            extensions: ['.vue'],
            keywords: ['template', 'script', 'style', 'setup', 'lang', 'ref', 'computed', 'watch', 'defineProps', 'defineEmits', 'v-if', 'v-for', 'v-model']
        },
        {
            id: 'svelte',
            extensions: ['.svelte'],
            keywords: ['script', 'style', '$state', '$derived', '$effect', '$props', '#if', '#each', '#await', 'onMount', 'export', 'let', 'const']
        },
        {
            id: 'jsp',
            extensions: ['.jsp', '.tag'],
            keywords: ['page', 'include', 'taglib', 'c:forEach', 'c:if', 'th:each', 'th:if', 'th:text', 'request', 'response', 'session']
        },
        {
            id: 'prisma',
            extensions: ['.prisma'],
            keywords: ['datasource', 'generator', 'model', 'enum', 'type', 'Int', 'String', 'Boolean', 'DateTime', 'Float', 'Json', '@id', '@unique', '@default', '@relation', '@map', '@@index']
        },
        {
            id: 'graphql',
            extensions: ['.graphql', '.gql'],
            keywords: ['type', 'input', 'interface', 'union', 'enum', 'scalar', 'schema', 'query', 'mutation', 'subscription', 'fragment', 'on', 'implements', 'ID', 'String', 'Int', 'Float', 'Boolean']
        }
    ];

    for (const lang of customLangs) {
        monaco.languages.register({ id: lang.id, extensions: lang.extensions });
        monaco.languages.setMonarchTokensProvider(lang.id, {
            keywords: lang.keywords,
            tokenizer: {
                root: [
                    [/\/\/.*$/, 'comment'],
                    [/<!--[\s\S]*?-->/, 'comment'],
                    [/\/\*[\s\S]*?\*\//, 'comment'],
                    [/@[A-Za-z_][A-Za-z0-9_]*/, 'annotation'],
                    [/"([^"\\]|\\.)*"/, 'string'],
                    [/'([^'\\]|\\.)*'/, 'string'],
                    [/\d+(\.\d+)?/, 'number'],
                    [/[a-zA-Z_$][\w$-]*/, {
                        cases: {
                            '@keywords': 'keyword',
                            '@default': 'identifier'
                        }
                    }]
                ]
            }
        });
    }

    const byLang = new Map<string, typeof STACK_SNIPPETS>();
    for (const snip of STACK_SNIPPETS) {
        for (const langId of snip.languageIds) {
            const list = byLang.get(langId) ?? [];
            list.push(snip);
            byLang.set(langId, list);
        }
    }

    for (const [langId, snips] of byLang.entries()) {
        monaco.languages.registerCompletionItemProvider(langId, {
            provideCompletionItems: (model, position) => {
                const word = model.getWordUntilPosition(position);
                const range = {
                    startLineNumber: position.lineNumber,
                    endLineNumber: position.lineNumber,
                    startColumn: word.startColumn,
                    endColumn: word.endColumn
                };
                return {
                    suggestions: snips.map(s => ({
                        label: `${s.prefix} (${s.stack})`,
                        kind: monaco.languages.CompletionItemKind.Snippet,
                        insertText: s.body,
                        insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
                        detail: `${s.stack}: ${s.label}`,
                        documentation: s.description,
                        range
                    }))
                };
            }
        });
    }

    // Register Outline & Breadcrumbs DocumentSymbolProviders
    for (const langId of ['java', 'vue', 'svelte', 'prisma', 'graphql']) {
        monaco.languages.registerDocumentSymbolProvider(langId, {
            provideDocumentSymbols: model => extractDocumentSymbols(langId, model.getLinesContent())
        });
    }
}

function extractDocumentSymbols(langId: string, lines: string[]): monaco.languages.DocumentSymbol[] {
    const symbols: monaco.languages.DocumentSymbol[] = [];
    const patterns: Array<{ regex: RegExp; kind: monaco.languages.SymbolKind; detail: string }> =
        langId === 'java'
            ? [
                { regex: /\b(?:class|interface|record|enum)\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Class, detail: 'Java Type' },
                { regex: /(?:public|private|protected)\s+(?:static\s+)?[A-Za-z0-9_<>\[\]]+\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/, kind: monaco.languages.SymbolKind.Method, detail: 'Method' }
            ]
            : langId === 'prisma'
                ? [
                    { regex: /^\s*(?:model|enum|datasource|generator)\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Struct, detail: 'Prisma Block' }
                ]
                : langId === 'graphql'
                    ? [
                        { regex: /^\s*(?:type|input|interface|enum|union|scalar)\s+([A-Za-z_][A-Za-z0-9_]*)/, kind: monaco.languages.SymbolKind.Interface, detail: 'GraphQL Type' }
                    ]
                    : [
                        { regex: /<(template|script|style)\b/, kind: monaco.languages.SymbolKind.Module, detail: 'SFC Section' },
                        { regex: /\b(?:function|const|let)\s+([A-Za-z_$][A-Za-z0-9_$]*)/, kind: monaco.languages.SymbolKind.Function, detail: 'Symbol' }
                    ];

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        for (const p of patterns) {
            const m = line.match(p.regex);
            if (m && m[1]) {
                const range = new monaco.Range(i + 1, 1, i + 1, Math.max(2, line.length + 1));
                symbols.push({
                    name: m[1],
                    detail: p.detail,
                    kind: p.kind,
                    tags: [],
                    range,
                    selectionRange: range
                });
                break;
            }
        }
    }
    return symbols;
}
