import { inject, injectable } from '@theia/core/shared/inversify';
import {
    Command,
    CommandContribution,
    CommandRegistry,
    MenuContribution,
    MenuModelRegistry,
    MessageService,
    SelectionService,
    UriSelection
} from '@theia/core/lib/common';
import {
    CommonMenus,
    KeybindingContribution,
    KeybindingRegistry
} from '@theia/core/lib/browser';
import {
    TabBarToolbarContribution,
    TabBarToolbarRegistry
} from '@theia/core/lib/browser/shell/tab-bar-toolbar';
import { FileDialogService } from '@theia/filesystem/lib/browser';
import { FileService } from '@theia/filesystem/lib/browser/file-service';
import { NavigatorContextMenu } from '@theia/navigator/lib/browser/navigator-contribution';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { OutputChannelManager } from '@theia/output/lib/browser/output-channel';
import { EDITOR_CONTEXT_MENU, EditorManager, EditorWidget } from '@theia/editor/lib/browser';
import { DebugSessionManager } from '@theia/debug/lib/browser/debug-session-manager';
import { BreakpointManager } from '@theia/debug/lib/browser/breakpoint/breakpoint-manager';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionManifest
} from '@thoth/extension-manager/lib/common/extension-types';
import {
    JavaExecutionResult,
    JavaIdeBackendService
} from '../common/java-ide-protocol';

export namespace ThothJavaCommands {
    export const BUILD_PROJECT: Command = {
        id: 'thoth.java.buildProject',
        category: 'Thoth Java',
        label: 'Build Java / Maven / Gradle Project',
        iconClass: 'codicon codicon-tools'
    };
    export const RUN_PROJECT: Command = {
        id: 'thoth.java.runProject',
        category: 'Thoth Java',
        label: 'Run Java Project',
        iconClass: 'codicon codicon-play'
    };
    export const DEBUG_PROJECT: Command = {
        id: 'thoth.java.debugProject',
        category: 'Thoth Java',
        label: 'Debug Java Project (Breakpoints / JDWP)',
        iconClass: 'codicon codicon-debug-alt'
    };
    export const RUN_SINGLE_FILE: Command = {
        id: 'thoth.java.runSingleFile',
        category: 'Thoth Java',
        label: 'Run This Java File',
        iconClass: 'codicon codicon-play-circle'
    };
    export const OPEN_JAVA_PROJECT: Command = {
        id: 'thoth.project.openJava',
        category: 'File',
        label: 'Open Java Project...'
    };
    export const OPEN_MAVEN_PROJECT: Command = {
        id: 'thoth.project.openMaven',
        category: 'File',
        label: 'Open Maven Project...'
    };
    export const OPEN_GRADLE_PROJECT: Command = {
        id: 'thoth.project.openGradle',
        category: 'File',
        label: 'Open Gradle Project...'
    };
    export const OPEN_JSTS_PROJECT: Command = {
        id: 'thoth.project.openJsTs',
        category: 'File',
        label: 'Open JS / TS Project...'
    };
}

@injectable()
export class ThothJavaIdeContribution
    implements
        ThothExtensionContribution,
        CommandContribution,
        MenuContribution,
        KeybindingContribution,
        TabBarToolbarContribution {

    @inject(JavaIdeBackendService)
    protected readonly backend: JavaIdeBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    @inject(EditorManager)
    protected readonly editorManager: EditorManager;

    @inject(SelectionService)
    protected readonly selectionService: SelectionService;

    @inject(FileDialogService)
    protected readonly fileDialogService: FileDialogService;

    @inject(FileService)
    protected readonly fileService: FileService;

    @inject(OutputChannelManager)
    protected readonly outputManager: OutputChannelManager;

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(DebugSessionManager)
    protected readonly debugSessions: DebugSessionManager;

    @inject(BreakpointManager)
    protected readonly breakpoints: BreakpointManager;

    getManifest(): ThothExtensionManifest {
        return {
            id: '@thoth/java-ide',
            name: 'Thoth Java IDE Core',
            description: 'Build, Run, and Live JDWP/Breakpoint Debugging for Java, Maven, and Gradle projects.',
            kind: 'build',
            source: 'thoth-builtin',
            version: '0.1.0',
            author: 'Abhishek Mitra (indoctrinatedrecluse)',
            dependencies: ['@thoth/lang-java'],
            licensePolicy: { tier: 'free' }
        };
    }

    activate(_context: ThothExtensionContext): void {
        // Commands and toolbar are registered via Theia DI contributions
    }

    registerCommands(registry: CommandRegistry): void {
        registry.registerCommand(ThothJavaCommands.BUILD_PROJECT, {
            execute: () => void this.executeBuild()
        });
        registry.registerCommand(ThothJavaCommands.RUN_PROJECT, {
            execute: () => void this.executeRun()
        });
        registry.registerCommand(ThothJavaCommands.DEBUG_PROJECT, {
            execute: () => void this.executeDebug()
        });
        registry.registerCommand(ThothJavaCommands.RUN_SINGLE_FILE, {
            execute: () => void this.executeRunSingleFile(),
            isVisible: () => Boolean(this.resolveTargetJavaFile()),
            isEnabled: () => Boolean(this.resolveTargetJavaFile())
        });

        registry.registerCommand(ThothJavaCommands.OPEN_JAVA_PROJECT, {
            execute: () => void this.openProjectWithValidation('Java', [])
        });
        registry.registerCommand(ThothJavaCommands.OPEN_MAVEN_PROJECT, {
            execute: () => void this.openProjectWithValidation('Maven', ['pom.xml'])
        });
        registry.registerCommand(ThothJavaCommands.OPEN_GRADLE_PROJECT, {
            execute: () => void this.openProjectWithValidation('Gradle', ['build.gradle', 'build.gradle.kts'])
        });
        registry.registerCommand(ThothJavaCommands.OPEN_JSTS_PROJECT, {
            execute: () => void this.openProjectWithValidation('JS / TS', ['package.json', 'tsconfig.json'])
        });
    }

    registerMenus(menus: MenuModelRegistry): void {
        menus.registerMenuAction(CommonMenus.FILE_OPEN, {
            commandId: ThothJavaCommands.OPEN_JAVA_PROJECT.id,
            label: 'Open Java Project...',
            order: '2_java'
        });
        menus.registerMenuAction(CommonMenus.FILE_OPEN, {
            commandId: ThothJavaCommands.OPEN_MAVEN_PROJECT.id,
            label: 'Open Maven Project...',
            order: '2_maven'
        });
        menus.registerMenuAction(CommonMenus.FILE_OPEN, {
            commandId: ThothJavaCommands.OPEN_GRADLE_PROJECT.id,
            label: 'Open Gradle Project...',
            order: '2_gradle'
        });
        menus.registerMenuAction(CommonMenus.FILE_OPEN, {
            commandId: ThothJavaCommands.OPEN_JSTS_PROJECT.id,
            label: 'Open JS / TS Project...',
            order: '2_jsts'
        });
        menus.registerMenuAction([...EDITOR_CONTEXT_MENU, 'thoth_java'], {
            commandId: ThothJavaCommands.RUN_SINGLE_FILE.id,
            label: 'Run This Java File',
            order: '1_run_java_file'
        });
        menus.registerMenuAction(NavigatorContextMenu.NAVIGATION, {
            commandId: ThothJavaCommands.RUN_SINGLE_FILE.id,
            label: 'Run This Java File',
            order: '1_run_java_file'
        });
    }

    registerKeybindings(keybindings: KeybindingRegistry): void {
        keybindings.registerKeybinding({
            command: ThothJavaCommands.BUILD_PROJECT.id,
            keybinding: 'ctrlcmd+shift+b'
        });
        keybindings.registerKeybinding({
            command: ThothJavaCommands.RUN_PROJECT.id,
            keybinding: 'ctrlcmd+f5'
        });
        keybindings.registerKeybinding({
            command: ThothJavaCommands.DEBUG_PROJECT.id,
            keybinding: 'f5'
        });
    }

    registerToolbarItems(toolbar: TabBarToolbarRegistry): void {
        const isJavaWidget = (widget: unknown): boolean =>
            widget instanceof EditorWidget &&
            widget.editor.uri.path.ext.toLowerCase() === '.java';

        toolbar.registerItem({
            id: ThothJavaCommands.RUN_SINGLE_FILE.id,
            command: ThothJavaCommands.RUN_SINGLE_FILE.id,
            tooltip: 'Run This Java File',
            isVisible: isJavaWidget,
            priority: 9
        });
        toolbar.registerItem({
            id: ThothJavaCommands.BUILD_PROJECT.id,
            command: ThothJavaCommands.BUILD_PROJECT.id,
            tooltip: 'Build Java / Maven / Gradle Project (Ctrl+Shift+B)',
            isVisible: isJavaWidget,
            priority: 10
        });
        toolbar.registerItem({
            id: ThothJavaCommands.RUN_PROJECT.id,
            command: ThothJavaCommands.RUN_PROJECT.id,
            tooltip: 'Run Java Project (Ctrl+F5)',
            isVisible: isJavaWidget,
            priority: 11
        });
        toolbar.registerItem({
            id: ThothJavaCommands.DEBUG_PROJECT.id,
            command: ThothJavaCommands.DEBUG_PROJECT.id,
            tooltip: 'Debug Java Project (F5)',
            isVisible: isJavaWidget,
            priority: 12
        });
    }

    private resolveTargetJavaFile(): string | undefined {
        const selectedUri = UriSelection.getUri(this.selectionService.selection);
        if (selectedUri && selectedUri.path.ext.toLowerCase() === '.java') {
            return selectedUri.path.fsPath();
        }
        const active = this.editorManager.currentEditor;
        if (active && active.editor.uri.path.ext.toLowerCase() === '.java') {
            return active.editor.uri.path.fsPath();
        }
        return undefined;
    }

    private async executeRunSingleFile(): Promise<void> {
        const targetPath = this.resolveTargetJavaFile();
        if (!targetPath) {
            this.messages.warn('Select or open a .java file to run.');
            return;
        }
        const active = this.editorManager.currentEditor;
        if (active && active.editor.uri.path.fsPath() === targetPath && active.saveable.dirty) {
            try {
                await active.saveable.save();
            } catch {
                // Proceed even if save fails
            }
        }
        const channel = this.outputManager.getChannel('Thoth Java');
        channel.show({ preserveFocus: true });
        channel.appendLine(`[Thoth Java] Running individual file: ${targetPath}`);
        const result = await this.backend.runSingleFile(targetPath);
        this.logExecutionResult(channel, 'Run File', result);
    }

    private getWorkspaceFsPath(): string | undefined {
        const root = this.workspaceService.tryGetRoots()[0];
        return root?.resource.path.fsPath();
    }

    private async executeBuild(): Promise<void> {
        const rootPath = this.getWorkspaceFsPath();
        if (!rootPath) {
            this.messages.warn('Open a Java, Maven, or Gradle folder before building.');
            return;
        }
        const channel = this.outputManager.getChannel('Thoth Java');
        channel.show({ preserveFocus: true });
        channel.appendLine(`[Thoth Java] Building project in ${rootPath}...`);

        const result = await this.backend.buildProject(rootPath);
        this.logExecutionResult(channel, 'Build', result);
    }

    private async executeRun(): Promise<void> {
        const rootPath = this.getWorkspaceFsPath();
        if (!rootPath) {
            this.messages.warn('Open a Java, Maven, or Gradle folder before running.');
            return;
        }
        const channel = this.outputManager.getChannel('Thoth Java');
        channel.show({ preserveFocus: true });
        channel.appendLine(`[Thoth Java] Running project in ${rootPath}...`);

        const result = await this.backend.runProject(rootPath);
        this.logExecutionResult(channel, 'Run', result);
    }

    private async executeDebug(): Promise<void> {
        const rootPath = this.getWorkspaceFsPath();
        if (!rootPath) {
            this.messages.warn('Open a Java project folder before debugging.');
            return;
        }
        const channel = this.outputManager.getChannel('Thoth Java');
        channel.show({ preserveFocus: true });

        const activeBreakpoints = this.breakpoints.getBreakpoints();
        channel.appendLine(
            `[Thoth Debug] Active breakpoints: ${activeBreakpoints.length}. Active DAP sessions: ${this.debugSessions.sessions.length}.`
        );

        const info = await this.backend.inspectWorkspace(rootPath);
        if (info.mainClassCandidates.length === 0 && info.kind === 'unknown') {
            this.messages.warn('No Java main class detected in current workspace.');
            return;
        }

        const debugPort = 5005;
        channel.appendLine(
            `[Thoth Debug] Launching JVM with JDWP on port ${debugPort} (suspend=y)...`
        );
        const result = await this.backend.runProject(rootPath, info.mainClassCandidates[0], debugPort);
        this.logExecutionResult(channel, 'Debug', result);
    }

    private logExecutionResult(
        channel: ReturnType<OutputChannelManager['getChannel']>,
        action: string,
        res: JavaExecutionResult
    ): void {
        channel.appendLine(`$ ${res.command}`);
        if (res.stdout.trim()) {
            channel.appendLine(res.stdout.trimEnd());
        }
        if (res.stderr.trim()) {
            channel.appendLine(res.stderr.trimEnd());
        }
        channel.appendLine(
            `[Thoth Java] ${action} ${res.success ? 'succeeded' : 'failed'} (exit ${res.exitCode}, ${res.durationMs}ms).`
        );
        if (!res.success) {
            this.messages.error(`${action} failed (exit ${res.exitCode}). See "Thoth Java" output.`);
        }
    }

    private async openProjectWithValidation(
        projectLabel: string,
        expectedMarkers: string[]
    ): Promise<void> {
        const selected = await this.fileDialogService.showOpenDialog({
            title: `Open ${projectLabel} Project`,
            canSelectFolders: true,
            canSelectFiles: false,
            canSelectMany: false
        });
        if (!selected) {
            return;
        }

        if (expectedMarkers.length > 0) {
            let found = false;
            for (const marker of expectedMarkers) {
                if (await this.fileService.exists(selected.resolve(marker))) {
                    found = true;
                    break;
                }
            }
            if (!found) {
                this.messages.info(
                    `Opening folder as ${projectLabel} project (note: ${expectedMarkers.join(' / ')} not found at root).`
                );
            }
        }

        this.workspaceService.open(selected);
    }
}
