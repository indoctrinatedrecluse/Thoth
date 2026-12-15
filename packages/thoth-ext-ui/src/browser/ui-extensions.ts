import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    CommandService,
    DisposableCollection,
    MessageService
} from '@theia/core/lib/common';
import {
    StatusBar,
    StatusBarAlignment
} from '@theia/core/lib/browser/status-bar';
import { EditorManager } from '@theia/editor/lib/browser';
import { ProblemManager } from '@theia/markers/lib/browser/problem/problem-manager';
import { TerminalService } from '@theia/terminal/lib/browser/base/terminal-service';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';

// 1. Scales of Ma'at Status Bar
@injectable()
export class ScalesStatusBarExtension implements ThothExtensionContribution {
    private static readonly ITEM_ID = 'thoth.ui.scalesOfMaat';

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @inject(ProblemManager)
    protected readonly problemManager: ProblemManager;

    private readonly disposables = new DisposableCollection();

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-scales-status',
            name: 'Scales of Ma\'at Diagnostics Status',
            description: 'Live error/warning indicator in the status bar reflecting workspace diagnostic balance.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();
        this.disposables.push(
            this.problemManager.onDidChangeMarkers(() => void this.refresh())
        );
        void this.refresh();
    }

    deactivate(): void {
        this.disposables.dispose();
        void this.statusBar.removeElement(ScalesStatusBarExtension.ITEM_ID);
    }

    private async refresh(): Promise<void> {
        const stats = this.problemManager.getProblemStat();
        const balanced = stats.errors === 0;
        await this.statusBar.setElement(ScalesStatusBarExtension.ITEM_ID, {
            text: `$(law) Ma'at: ${balanced ? 'Balanced' : 'Tipped'} (${stats.errors}E / ${stats.warnings}W)`,
            tooltip: 'Toggle Problems View',
            alignment: StatusBarAlignment.LEFT,
            priority: 95,
            command: 'problemsView:toggle'
        });
    }
}

// 2. File Meta & Cursor Status Enhancer
@injectable()
export class FileMetaStatusExtension implements ThothExtensionContribution {
    private static readonly ITEM_ID = 'thoth.ui.fileMeta';

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    private readonly disposables = new DisposableCollection();
    private readonly editorDisposables = new DisposableCollection();

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-breadcrumb-bar',
            name: 'Thoth File & Cursor Meta Bar',
            description: 'Displays active language ID, line count, and cursor position in the status bar.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        this.deactivate();
        this.disposables.push(
            this.editorManager.onCurrentEditorChanged(() => this.bindActiveEditor())
        );
        this.bindActiveEditor();
    }

    deactivate(): void {
        this.editorDisposables.dispose();
        this.disposables.dispose();
        void this.statusBar.removeElement(FileMetaStatusExtension.ITEM_ID);
    }

    private bindActiveEditor(): void {
        this.editorDisposables.dispose();
        const widget = this.editorManager.currentEditor;
        if (!widget) {
            void this.statusBar.removeElement(FileMetaStatusExtension.ITEM_ID);
            return;
        }
        const update = () => {
            const ed = widget.editor;
            const pos = ed.cursor;
            void this.statusBar.setElement(FileMetaStatusExtension.ITEM_ID, {
                text: `Ln ${pos.line + 1}, Col ${pos.character + 1} | ${ed.document.languageId} (${ed.document.lineCount}L)`,
                alignment: StatusBarAlignment.RIGHT,
                priority: 90
            });
        };
        this.editorDisposables.push(widget.editor.onCursorPositionChanged(update));
        this.editorDisposables.push(widget.editor.onDocumentContentChanged(update));
        update();
    }
}

// 3. Ambient Canvas Aura
@injectable()
export class AmbientShaderAuraExtension implements ThothExtensionContribution {
    private canvas: HTMLCanvasElement | undefined;
    private rafId: number | undefined;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-ambient-shaders',
            name: 'Thoth Ambient Aura FX',
            description: 'Subtle GPU-composited gold dust ambient overlay across the IDE.',
            kind: 'fx',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        if (this.canvas) {
            return;
        }
        const canvas = document.createElement('canvas');
        canvas.className = 'thoth-ambient-aura-canvas';
        document.body.appendChild(canvas);
        this.canvas = canvas;

        const specks = Array.from({ length: 48 }, () => ({
            x: Math.random(),
            y: Math.random(),
            vy: 0.00018 + Math.random() * 0.0003,
            r: 1.1 + Math.random() * 1.6
        }));

        const tick = () => {
            if (!this.canvas) {
                return;
            }
            const w = window.innerWidth;
            const h = window.innerHeight;
            if (this.canvas.width !== w || this.canvas.height !== h) {
                this.canvas.width = w;
                this.canvas.height = h;
            }
            const ctx = this.canvas.getContext('2d');
            if (ctx) {
                ctx.clearRect(0, 0, w, h);
                ctx.fillStyle = 'rgba(255, 59, 48, 0.55)';
                for (const s of specks) {
                    s.y = (s.y - s.vy + 1) % 1;
                    ctx.beginPath();
                    ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
    }

    deactivate(): void {
        if (this.rafId !== undefined) {
            cancelAnimationFrame(this.rafId);
            this.rafId = undefined;
        }
        this.canvas?.remove();
        this.canvas = undefined;
    }
}

// 4. Mythological Theme Switcher
@injectable()
export class MythosThemeSwitcherExtension implements ThothExtensionContribution, CommandContribution {
    private static readonly ITEM_ID = 'thoth.ui.themeVariant';
    private static readonly CMD_CYCLE: Command = {
        id: 'thoth.ui.cycleMythosTheme',
        category: 'Thoth',
        label: 'Cycle Mythos Theme Variant (Obsidian / Lapis / Papyrus)'
    };

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    private readonly variants = ['obsidian-gold', 'lapis-turquoise', 'papyrus-warm'] as const;
    private idx = 0;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-theme-switcher',
            name: 'Mythos Theme Variant Switcher',
            description: 'Switch live between Obsidian & Gold, Lapis & Turquoise, and Papyrus Warm themes.',
            kind: 'theme',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(MythosThemeSwitcherExtension.CMD_CYCLE, {
            execute: () => {
                this.idx = (this.idx + 1) % this.variants.length;
                this.applyVariant();
            }
        });
    }

    activate(_context: ThothExtensionContext): void {
        this.applyVariant();
    }

    deactivate(): void {
        document.body.removeAttribute('data-thoth-variant');
        void this.statusBar.removeElement(MythosThemeSwitcherExtension.ITEM_ID);
    }

    private applyVariant(): void {
        const variant = this.variants[this.idx];
        document.body.setAttribute('data-thoth-variant', variant);
        void this.statusBar.setElement(MythosThemeSwitcherExtension.ITEM_ID, {
            text: `$(color-mode) ${variant}`,
            tooltip: 'Cycle Thoth Mythos Theme Variant',
            alignment: StatusBarAlignment.RIGHT,
            priority: 85,
            command: MythosThemeSwitcherExtension.CMD_CYCLE.id
        });
    }
}

// 5. Minimap Lens
@injectable()
export class MinimapLensExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-minimap-lens',
            name: 'Thoth Minimap Gold Lens',
            description: 'Applies gold-tinted minimap slider and overview ruler highlights.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        document.body.classList.add('thoth-minimap-lens');
    }

    deactivate(): void {
        document.body.classList.remove('thoth-minimap-lens');
    }
}

// 6. Tab & Dirty-State Badges
@injectable()
export class TabBadgesExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-tab-badges',
            name: 'Thoth Tab & Dirty Badges',
            description: 'Enhances editor tabs with gold active underlines and glowing unsaved-file indicators.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        document.body.classList.add('thoth-tab-badges');
    }

    deactivate(): void {
        document.body.classList.remove('thoth-tab-badges');
    }
}

// 7. Mythos Notification & Progress Styler
@injectable()
export class NotificationToastStylerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-notification-toasts',
            name: 'Mythos Toast & Progress Styler',
            description: 'Styles notification toasts and progress bars with obsidian glass and gold borders.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        document.body.classList.add('thoth-toast-styler');
    }

    deactivate(): void {
        document.body.classList.remove('thoth-toast-styler');
    }
}

// 8. Terminal Shell Presets
@injectable()
export class TerminalPresetsExtension implements ThothExtensionContribution, CommandContribution {
    @inject(TerminalService)
    protected readonly terminalService: TerminalService;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-terminal-presets',
            name: 'Thoth Terminal Shell Presets',
            description: 'Adds Command Palette presets to launch PowerShell, CMD, or Node.js REPL.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    registerCommands(registry: CommandRegistry): void {
        const presets: Array<{ id: string; label: string; shell: string; args?: string[] }> = [
            { id: 'thoth.terminal.powershell', label: 'New PowerShell Terminal', shell: 'powershell.exe' },
            { id: 'thoth.terminal.cmd', label: 'New Command Prompt (CMD)', shell: 'cmd.exe' },
            { id: 'thoth.terminal.nodeRepl', label: 'New Node.js REPL Terminal', shell: 'node.exe' }
        ];

        for (const p of presets) {
            registry.registerCommand(
                { id: p.id, category: 'Thoth Terminal', label: p.label },
                {
                    execute: async () => {
                        const term = await this.terminalService.newTerminal({
                            title: p.label,
                            shellPath: p.shell,
                            shellArgs: p.args
                        });
                        await term.start();
                        this.terminalService.open(term);
                    }
                }
            );
        }
    }

    activate(_context: ThothExtensionContext): void {}
}

// 9. Scribe Session Pomodoro Timer
@injectable()
export class ScribeFocusTimerExtension implements ThothExtensionContribution, CommandContribution {
    private static readonly ITEM_ID = 'thoth.ui.focusTimer';
    private static readonly CMD_TOGGLE: Command = {
        id: 'thoth.ui.toggleFocusTimer',
        category: 'Thoth',
        label: 'Start / Pause Scribe Focus Timer (25m)'
    };
    private static readonly CMD_RESET: Command = {
        id: 'thoth.ui.resetFocusTimer',
        category: 'Thoth',
        label: 'Reset Scribe Focus Timer'
    };

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @inject(MessageService)
    protected readonly messages: MessageService;

    private secondsLeft = 25 * 60;
    private running = false;
    private intervalId: number | undefined;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-clock-focus',
            name: 'Scribe Focus Pomodoro Timer',
            description: 'Interactive 25-minute focus timer in the status bar with start, pause, and reset.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(ScribeFocusTimerExtension.CMD_TOGGLE, {
            execute: () => this.toggle()
        });
        registry.registerCommand(ScribeFocusTimerExtension.CMD_RESET, {
            execute: () => this.reset()
        });
    }

    activate(_context: ThothExtensionContext): void {
        this.renderStatus();
    }

    deactivate(): void {
        if (this.intervalId !== undefined) {
            window.clearInterval(this.intervalId);
            this.intervalId = undefined;
        }
        this.running = false;
        void this.statusBar.removeElement(ScribeFocusTimerExtension.ITEM_ID);
    }

    private toggle(): void {
        if (this.running) {
            if (this.intervalId !== undefined) {
                window.clearInterval(this.intervalId);
                this.intervalId = undefined;
            }
            this.running = false;
        } else {
            this.running = true;
            this.intervalId = window.setInterval(() => {
                this.secondsLeft -= 1;
                if (this.secondsLeft <= 0) {
                    this.reset();
                    this.messages.info('Scribe Focus Session Complete! Time for a short break.');
                    return;
                }
                this.renderStatus();
            }, 1000);
        }
        this.renderStatus();
    }

    private reset(): void {
        if (this.intervalId !== undefined) {
            window.clearInterval(this.intervalId);
            this.intervalId = undefined;
        }
        this.running = false;
        this.secondsLeft = 25 * 60;
        this.renderStatus();
    }

    private renderStatus(): void {
        const mins = Math.floor(this.secondsLeft / 60).toString().padStart(2, '0');
        const secs = (this.secondsLeft % 60).toString().padStart(2, '0');
        void this.statusBar.setElement(ScribeFocusTimerExtension.ITEM_ID, {
            text: `$(watch) ${mins}:${secs}${this.running ? ' (Focus)' : ''}`,
            tooltip: 'Click to Start/Pause 25m Scribe Focus Timer',
            alignment: StatusBarAlignment.RIGHT,
            priority: 80,
            command: ScribeFocusTimerExtension.CMD_TOGGLE.id
        });
    }
}

// 10. Quick Action Command Dock
@injectable()
export class QuickCommandDockExtension implements ThothExtensionContribution {
    private static readonly IDS = [
        'thoth.dock.palette',
        'thoth.dock.git',
        'thoth.dock.extensions',
        'thoth.dock.terminal'
    ];

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-command-dock',
            name: 'Thoth Quick Command Dock',
            description: 'One-click status bar dock for Command Palette, Git Studio, Extensions, and Terminal.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        void this.commandService;
        void this.statusBar.setElement('thoth.dock.palette', {
            text: '$(search) Palette',
            tooltip: 'Open Command Palette (F1)',
            alignment: StatusBarAlignment.LEFT,
            priority: 85,
            command: 'workbench.action.showCommands'
        });
        void this.statusBar.setElement('thoth.dock.git', {
            text: '$(source-control) Git Studio',
            tooltip: 'Open Thoth Git Studio (Ctrl+Shift+G)',
            alignment: StatusBarAlignment.LEFT,
            priority: 84,
            command: 'thoth.gitStudio:toggle'
        });
        void this.statusBar.setElement('thoth.dock.extensions', {
            text: '$(extensions) Sanctuary',
            tooltip: 'Open Extension Sanctuary Modal (Alt+Shift+X)',
            alignment: StatusBarAlignment.LEFT,
            priority: 83,
            command: 'thoth.extensionManager:openModal'
        });
        void this.statusBar.setElement('thoth.dock.terminal', {
            text: '$(terminal) Terminal',
            tooltip: 'New Terminal',
            alignment: StatusBarAlignment.LEFT,
            priority: 82,
            command: 'terminal:new'
        });
    }

    deactivate(): void {
        for (const id of QuickCommandDockExtension.IDS) {
            void this.statusBar.removeElement(id);
        }
    }
}

// 11. Zen Inactive Pane Dimmer
@injectable()
export class ZenPaneDimmerExtension implements ThothExtensionContribution {
    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/ui-zen-dimmer',
            name: 'Thoth Inactive Pane Dimmer',
            description: 'Subtly dims unfocused editor split panes so the active file stands out.',
            kind: 'ui',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            licensePolicy: { tier: 'pro' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        document.body.classList.add('thoth-zen-dimmer');
    }

    deactivate(): void {
        document.body.classList.remove('thoth-zen-dimmer');
    }
}
