import { inject, injectable } from '@theia/core/shared/inversify';
import {
    CommandContribution,
    CommandRegistry,
    MessageService,
    QuickPickService
} from '@theia/core/lib/common';
import {
    FrontendApplicationContribution,
    KeybindingContribution,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import { EditorManager } from '@theia/editor/lib/browser';
import { ThothExtensionManagerService } from '@thoth/extension-manager/lib/browser/thoth-extension-manager-service';
import { ThothNotificationsEngine } from '@thoth/notifications/lib/browser/thoth-notifications-engine';
import { STACK_SNIPPETS } from '../common/stack-snippets';
import { registerStackLanguagesAndSnippets } from './stack-monaco-registry';

export namespace ThothStackCommands {
    export const INSERT_SNIPPET = {
        id: 'thoth.stacks.insertSnippet',
        label: 'Thoth: Insert Java / JS Stack Snippet...'
    };
    export const AUDIT_STACKS = {
        id: 'thoth.stacks.auditEngines',
        label: 'Thoth: Refresh Stack Compilers & Conflict Engines'
    };
}

@injectable()
export class ThothLangStacksContribution
    implements FrontendApplicationContribution, CommandContribution, KeybindingContribution {

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(QuickPickService)
    protected readonly quickPick: QuickPickService;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    @inject(ThothNotificationsEngine)
    protected readonly notifications: ThothNotificationsEngine;

    onStart(): void {
        registerStackLanguagesAndSnippets();
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(ThothStackCommands.INSERT_SNIPPET, {
            execute: async () => {
                const active = this.editorManager.currentEditor;
                if (!active) {
                    this.messages.info('Open an editor first to insert a Java/JS stack snippet.');
                    return;
                }
                const picked = await this.quickPick.show(
                    STACK_SNIPPETS.map(s => ({
                        label: `[${s.stack}] ${s.label}`,
                        description: s.prefix,
                        detail: s.description,
                        value: s
                    })),
                    { placeholder: 'Choose a Java or JS Frontend/Backend snippet to insert...' }
                );
                if (!picked) {
                    return;
                }
                const cleanText = picked.value.body.replace(/\$\{\d+:([^}]+)\}/g, '$1').replace(/\$\{\d+\}/g, '');
                const pos = active.editor.cursor;
                await active.editor.replaceText({
                    source: 'thoth-stack-snippet',
                    replaceOperations: [{
                        range: { start: pos, end: pos },
                        text: cleanText
                    }]
                });
            }
        });

        registry.registerCommand(ThothStackCommands.AUDIT_STACKS, {
            execute: async () => {
                await this.extensionManager.refreshCompilers();
                await this.notifications.reevaluateEnvironment();
                const compilers = this.extensionManager.getDetectedCompilers().length;
                const conflicts = this.extensionManager.getConflicts().length;
                this.messages.info(`Stack Engines Refreshed: ${compilers} toolchain(s) detected, ${conflicts} parser overlap(s) tracked.`);
            }
        });
    }

    registerKeybindings(keybindings: KeybindingRegistry): void {
        keybindings.registerKeybinding({
            command: ThothStackCommands.INSERT_SNIPPET.id,
            keybinding: 'ctrlcmd+alt+s'
        });
    }
}
