import React from '@theia/core/shared/react';
import ReactDOMClient from '@theia/core/shared/react-dom/client';
import { inject, injectable } from '@theia/core/shared/inversify';
import { CommandRegistry, CommandService } from '@theia/core/lib/common';
import { KeybindingRegistry } from '@theia/core/lib/browser';
import { AbstractDialog, DialogProps } from '@theia/core/lib/browser/dialogs';

interface DocTopic {
    readonly id: string;
    readonly title: string;
    readonly category: string;
    readonly summary: string;
    readonly details: string[];
}

const THOTH_DOCS: DocTopic[] = [
    {
        id: 'command-palette',
        title: 'Unified Command Palette & Quick Open',
        category: 'Core Editor',
        summary: 'Access every Thoth command, language action, Git workflow, and QoL transform from one palette.',
        details: [
            'Open Command Palette: Ctrl+Shift+P or F1',
            'Quick Open File by Name: Ctrl+P',
            'In-File Find & Replace: Ctrl+F / Ctrl+H',
            'Workspace-Wide Search & Replace: Ctrl+Shift+F / Ctrl+Shift+H'
        ]
    },
    {
        id: 'editor-qol',
        title: 'Text Transforms & Focused Scribe Mode',
        category: 'Core Editor',
        summary: 'Built-in undo-safe line operations, import organizer, and distraction-free editing.',
        details: [
            'Toggle Word Wrap: Alt+Z',
            'Focused Scribe Mode (Zen): Ctrl+K Z',
            'Organize & Sort Imports (Java/JS/TS): Shift+Alt+O',
            'Join Selected Lines: Ctrl+J',
            'Font Size Zoom: Ctrl+= / Ctrl+-',
            'Command Palette transforms: Sort Lines, Deduplicate Lines, Trim Trailing Whitespace, UPPER/lower/Title Case'
        ]
    },
    {
        id: 'ui-extensions',
        title: 'UI Extensions & Access Guide (Paid Tier)',
        category: 'UI & Themes',
        summary: 'Visual enhancements, status bar widgets, and Studios unlocked by USER, DEV, or ADMIN licenses.',
        details: [
            'Scales of Ma\'at, Focus Timer (25m), Theme Variant Switcher, File Meta, and Command Dock appear in the bottom Status Bar.',
            'Zen Inactive Pane Dimmer & Minimap Gold Lens activate automatically when licensed.',
            'Git Studio (Ctrl+Shift+G) and Extension Sanctuary (Alt+Shift+X) are accessible via shortcuts, View menu, and Status Bar.',
            'Background Mode Toggle (BG: Particles / Still+Gold / Moving / Off) is always available on the bottom-right Status Bar.'
        ]
    },
    {
        id: 'extension-sanctuary',
        title: 'Thoth Extension Sanctuary & Engines',
        category: 'Extensions',
        summary: 'Dynamic extension orchestrator with Conflict Resolution, PATH Compiler Detection, and License Gating.',
        details: [
            'Open Modal: Alt+Shift+X or View -> Thoth Extension Sanctuary...',
            'Conflict Resolution Engine: Detects overlapping file-extension parser rules and lets you choose the active provider.',
            'Compiler Detection Engine: Scans OS PATH and JAVA_HOME/NODE_HOME/MAVEN_HOME/GRADLE_HOME for toolchains.'
        ]
    },
    {
        id: 'java-ide',
        title: 'Java, Maven & Gradle Build / Run / Debug',
        category: 'Java IDE',
        summary: 'Open Java, Maven, or Gradle projects, build with detected JDK/Maven/Gradle, set breakpoints, and debug.',
        details: [
            'Open Project: File -> Open Java Project... / Open Maven Project... / Open Gradle Project...',
            'Build Project: Ctrl+Shift+B (or Thoth: Build Java Project)',
            'Run Project: Ctrl+F5 (or Thoth: Run Java Project)',
            'Debug Project: F5 (or Thoth: Debug Java Project) with F9 Breakpoints'
        ]
    },
    {
        id: 'ide-pro',
        title: 'Java & JS Pro Inspector (Dependencies, Processes, Constellation & Sparklines)',
        category: 'Java & JS IDE',
        summary: 'Real dependency inspection, JVM/Node process monitor, interactive call/import constellation graph, and live memory sparklines.',
        details: [
            'Open Panel: View -> Java & JS Pro Inspector or Command Palette (Thoth: Open Dependency Inspector / JVM & Node Processes / Call & Import Constellation / Live Memory Sparklines)',
            'Dependencies (Free): Parses package.json, pom.xml, and build.gradle(.kts) and runs npm outdated / mvn dependency:tree.',
            'JVM & Node Processes (Free): Lists active jps -l / Node processes with RSS memory and Terminate control.',
            'Call/Import Constellation & Memory Sparklines (Paid License): Interactive SVG import graph (click nodes to open files) and 2.5s live RSS memory telemetry.'
        ]
    },
    {
        id: 'web-studio',
        title: 'Web & Full-Stack Studio (Browser, Live Reload, Endpoints & Tests)',
        category: 'Web & Full-Stack',
        summary: 'Live Reload/Hotwire for Java & JS, Internal Chromium Browser, Prettier/TS Diagnostics, Endpoint Studio & Test Explorer.',
        details: [
            'Open Studio: View -> Web & Full-Stack Studio (or Command Palette: Thoth: Open Internal Chromium Browser / Toggle Live Reload / Open Endpoint Studio / Open Test Explorer)',
            'Live Reload & Formatting (Free): Chokidar + WebSocket hot-reload with incremental mvn compile / gradle classes on .java edits, plus Thoth: Format Active File (Prettier) and Thoth: Check JS/TS Compiler Diagnostics.',
            'Internal Browser, Endpoint Studio & Test Explorer (Paid License): Embedded Chromium webview with Desktop/Tablet/Mobile viewports, Spring/Express/Next route scanner + REST client + Java DTO -> TS generator, and Maven/Gradle/Vitest/Node test runner.'
        ]
    },
    {
        id: 'api-studio',
        title: 'Thoth API Studio (Postman / Insomnia Client)',
        category: 'Web & Full-Stack',
        summary: 'Feature-packed HTTP client with collections, {{env}} variables, Bearer/Basic/API-Key auth, cookies, and cURL export.',
        details: [
            'Open Studio: View -> Thoth API Studio (Postman / Insomnia) or Command Palette (Thoth: Open API Studio)',
            'Supports GET/POST/PUT/PATCH/DELETE/HEAD/OPTIONS, Params/Headers/JSON/Form-Encoded bodies, {{variable}} environment interpolation, persistent history & collections, parsed Set-Cookie table, and cURL export (Paid License).'
        ]
    },
    {
        id: 'lang-stacks',
        title: 'Java & JS Frontend/Backend Stack Support',
        category: 'Languages',
        summary: '14 built-in stack extensions with Monarch grammars, snippets, compiler probes, and conflict rules.',
        details: [
            'Quick Stack Snippet Picker: Ctrl+Alt+S (or Command Palette: Thoth: Insert Java / JS Stack Snippet...)',
            'Java Stacks: Spring Boot, Jakarta EE / JAX-RS, Quarkus / Micronaut, JSP / Thymeleaf, Maven POM & Gradle DSL.',
            'JS/TS Stacks: React, Next.js App Router, Vue 3 (.vue), Angular, Svelte 5 (.svelte), Tailwind CSS, Express / Fastify, NestJS, Prisma (.prisma), and GraphQL (.graphql/.gql).',
            'Audit Engines: Thoth: Refresh Stack Compilers & Conflict Engines (updates PATH toolchains & Notification Center).'
        ]
    },
    {
        id: 'git-studio',
        title: 'Visual Git Studio',
        category: 'Version Control',
        summary: 'Full visual staging (M/A/D/?), commit diffs, SVG branch/commit tree, and GitHub Workflow Runs.',
        details: [
            'Open Git Studio: Ctrl+Shift+G or View -> Thoth Git Studio',
            'Stage/Unstage individual files, inspect live git diff, commit, pull, and push.',
            'Switch or create branches and inspect the SVG commit graph.'
        ]
    },
    {
        id: 'markdown-preview',
        title: 'Markdown Live Preview',
        category: 'Languages',
        summary: 'Real-time split preview synchronized with your active Markdown editor.',
        details: [
            'Toggle Live Preview: Ctrl+Shift+V or View -> Markdown Live Preview',
            'Supports headings, fenced code blocks, lists, task items, blockquotes, and links.'
        ]
    }
];

@injectable()
export class ThothDocumentationModalDialog extends AbstractDialog<void> {
    private reactRoot: ReactDOMClient.Root | undefined;
    private query = '';

    constructor() {
        super({
            title: 'Thoth IDE Documentation'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    get value(): void {
        return undefined;
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        this.renderContent();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }
        const q = this.query.trim().toLowerCase();
        const filtered = THOTH_DOCS.filter(doc =>
            !q ||
            doc.title.toLowerCase().includes(q) ||
            doc.category.toLowerCase().includes(q) ||
            doc.summary.toLowerCase().includes(q) ||
            doc.details.some(d => d.toLowerCase().includes(q))
        );

        this.reactRoot.render(
            <div className="thoth-help-modal">
                <input
                    type="text"
                    className="theia-input thoth-help-search"
                    placeholder="Search Thoth documentation (e.g. Java, Git, shortcut, breakpoint)..."
                    value={this.query}
                    onChange={e => {
                        this.query = e.target.value;
                        this.renderContent();
                    }}
                />
                <div className="thoth-help-scroll">
                    {filtered.length === 0 ? (
                        <p className="thoth-help-empty">No matching documentation topics found.</p>
                    ) : (
                        filtered.map(doc => (
                            <section key={doc.id} className="thoth-help-card">
                                <div className="thoth-help-card-top">
                                    <h3>{doc.title}</h3>
                                    <span className="thoth-help-badge">{doc.category}</span>
                                </div>
                                <p className="thoth-help-summary">{doc.summary}</p>
                                <ul className="thoth-help-bullets">
                                    {doc.details.map((line, i) => (
                                        <li key={i}>{line}</li>
                                    ))}
                                </ul>
                            </section>
                        ))
                    )}
                </div>
            </div>
        );
    }
}

@injectable()
export class ThothKeybindingsModalDialog extends AbstractDialog<void> {
    @inject(KeybindingRegistry)
    protected readonly keybindings: KeybindingRegistry;

    @inject(CommandRegistry)
    protected readonly commands: CommandRegistry;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    private reactRoot: ReactDOMClient.Root | undefined;
    private query = '';

    constructor() {
        super({
            title: 'Thoth Keyboard Shortcuts'
        } as DialogProps);
        this.appendCloseButton('Close');
    }

    get value(): void {
        return undefined;
    }

    protected override onAfterAttach(msg: Parameters<AbstractDialog<void>['onAfterAttach']>[0]): void {
        super.onAfterAttach(msg);
        if (!this.reactRoot) {
            this.reactRoot = ReactDOMClient.createRoot(this.contentNode);
        }
        this.renderContent();
    }

    protected override onBeforeDetach(msg: Parameters<AbstractDialog<void>['onBeforeDetach']>[0]): void {
        if (this.reactRoot) {
            this.reactRoot.unmount();
            this.reactRoot = undefined;
        }
        super.onBeforeDetach(msg);
    }

    private renderContent(): void {
        if (!this.reactRoot) {
            return;
        }

        const q = this.query.trim().toLowerCase();
        const rows = this.commands.commands
            .filter(cmd => cmd.label)
            .map(cmd => {
                const bindings = this.keybindings.getKeybindingsForCommand(cmd.id);
                const keys = bindings.map(b => this.keybindings.acceleratorFor(b, '+').join(' ')).join(', ');
                const when = bindings.map(b => b.when).filter(Boolean).join(' | ');
                return {
                    id: cmd.id,
                    label: cmd.category ? `${cmd.category}: ${cmd.label}` : (cmd.label ?? cmd.id),
                    keys,
                    when
                };
            })
            .filter(row =>
                !q ||
                row.label.toLowerCase().includes(q) ||
                row.id.toLowerCase().includes(q) ||
                row.keys.toLowerCase().includes(q)
            )
            .sort((a, b) => {
                if (Boolean(a.keys) !== Boolean(b.keys)) {
                    return a.keys ? -1 : 1;
                }
                return a.label.localeCompare(b.label);
            })
            .slice(0, 120);

        this.reactRoot.render(
            <div className="thoth-help-modal">
                <div className="thoth-help-toolbar">
                    <input
                        type="text"
                        className="theia-input thoth-help-search"
                        placeholder="Search commands or keybindings (e.g. ctrl, debug, git, format)..."
                        value={this.query}
                        onChange={e => {
                            this.query = e.target.value;
                            this.renderContent();
                        }}
                    />
                    <button
                        type="button"
                        className="theia-button secondary"
                        onClick={() => {
                            this.close();
                            void this.commandService.executeCommand('keymaps:open');
                        }}
                    >
                        Edit Keymaps
                    </button>
                </div>
                <div className="thoth-help-scroll">
                    <table className="thoth-kb-table">
                        <thead>
                            <tr>
                                <th>Command</th>
                                <th>Keybinding</th>
                                <th>When</th>
                            </tr>
                        </thead>
                        <tbody>
                            {rows.map(row => (
                                <tr key={row.id}>
                                    <td>
                                        <div className="thoth-kb-label">{row.label}</div>
                                        <code className="thoth-kb-id">{row.id}</code>
                                    </td>
                                    <td>
                                        {row.keys ? (
                                            <span className="thoth-kb-pill">{row.keys}</span>
                                        ) : (
                                            <span className="thoth-kb-none">—</span>
                                        )}
                                    </td>
                                    <td className="thoth-kb-when">{row.when || '—'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        );
    }
}
