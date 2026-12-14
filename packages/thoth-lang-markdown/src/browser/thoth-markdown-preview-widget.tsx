import React from '@theia/core/shared/react';
import { inject, injectable, postConstruct } from '@theia/core/shared/inversify';
import { DisposableCollection } from '@theia/core/lib/common';
import { ReactWidget } from '@theia/core/lib/browser/widgets';
import { EditorManager, EditorWidget } from '@theia/editor/lib/browser';

function escapeHtml(raw: string): string {
    return raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function formatInline(escaped: string): string {
    return escaped
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
        .replace(/\*([^*]+)\*/g, '<em>$1</em>')
        .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
}

function renderMarkdownToHtml(source: string): string {
    const lines = source.split(/\r?\n/);
    const out: string[] = [];
    let inCodeBlock = false;
    let codeLang = '';
    let codeLines: string[] = [];
    let inList = false;

    const closeList = () => {
        if (inList) {
            out.push('</ul>');
            inList = false;
        }
    };

    for (const line of lines) {
        const fence = line.match(/^\s*```(.*)$/);
        if (fence) {
            closeList();
            if (!inCodeBlock) {
                inCodeBlock = true;
                codeLang = escapeHtml(fence[1].trim());
                codeLines = [];
            } else {
                out.push(`<pre><code class="language-${codeLang}">${escapeHtml(codeLines.join('\n'))}</code></pre>`);
                inCodeBlock = false;
            }
            continue;
        }

        if (inCodeBlock) {
            codeLines.push(line);
            continue;
        }

        if (!line.trim()) {
            closeList();
            continue;
        }

        if (/^\s*([-*_])\1{2,}\s*$/.test(line)) {
            closeList();
            out.push('<hr />');
            continue;
        }

        const heading = line.match(/^(#{1,6})\s+(.*)$/);
        if (heading) {
            closeList();
            const level = heading[1].length;
            out.push(`<h${level}>${formatInline(escapeHtml(heading[2]))}</h${level}>`);
            continue;
        }

        const quote = line.match(/^\s*>\s?(.*)$/);
        if (quote) {
            closeList();
            out.push(`<blockquote>${formatInline(escapeHtml(quote[1]))}</blockquote>`);
            continue;
        }

        const listItem = line.match(/^\s*[-*+]\s+(.*)$/);
        if (listItem) {
            if (!inList) {
                out.push('<ul>');
                inList = true;
            }
            const itemText = listItem[1]
                .replace(/^\[ \]\s*/, '&#9744; ')
                .replace(/^\[[xX]\]\s*/, '&#9745; ');
            out.push(`<li>${formatInline(escapeHtml(itemText))}</li>`);
            continue;
        }

        closeList();
        out.push(`<p>${formatInline(escapeHtml(line))}</p>`);
    }

    closeList();
    if (inCodeBlock) {
        out.push(`<pre><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
    }
    return out.join('\n');
}

@injectable()
export class ThothMarkdownPreviewWidget extends ReactWidget {
    static readonly ID = 'thoth-markdown-preview:widget';
    static readonly LABEL = 'Markdown Preview';

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    private readonly docDisposables = new DisposableCollection();
    private markdownContent = '';
    private fileName = 'No Markdown file active';

    @postConstruct()
    protected init(): void {
        this.id = ThothMarkdownPreviewWidget.ID;
        this.title.label = ThothMarkdownPreviewWidget.LABEL;
        this.title.caption = 'Thoth Markdown Live Preview';
        this.title.closable = true;
        this.title.iconClass = 'codicon codicon-open-preview';

        this.toDispose.push(
            this.editorManager.onCurrentEditorChanged(editor => this.bindEditor(editor))
        );
        this.bindEditor(this.editorManager.currentEditor);
    }

    override dispose(): void {
        this.docDisposables.dispose();
        super.dispose();
    }

    private bindEditor(editorWidget: EditorWidget | undefined): void {
        this.docDisposables.dispose();
        if (!editorWidget) {
            this.update();
            return;
        }
        const uri = editorWidget.editor.uri;
        if (!/\.(md|markdown|mdx)$/i.test(uri.path.toString())) {
            this.update();
            return;
        }

        this.fileName = uri.path.base;
        this.markdownContent = editorWidget.editor.document.getText();
        this.docDisposables.push(
            editorWidget.editor.onDocumentContentChanged(() => {
                this.markdownContent = editorWidget.editor.document.getText();
                this.update();
            })
        );
        this.update();
    }

    protected render(): React.ReactNode {
        const html = renderMarkdownToHtml(this.markdownContent);
        return (
            <div className="thoth-md-preview">
                <div className="thoth-md-preview-header">
                    <span>Preview: {this.fileName}</span>
                </div>
                <div
                    className="thoth-md-preview-body"
                    dangerouslySetInnerHTML={{ __html: html }}
                />
            </div>
        );
    }
}
