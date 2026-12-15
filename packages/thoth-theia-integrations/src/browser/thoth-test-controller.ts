import { inject, injectable } from '@theia/core/shared/inversify';
import { CancellationToken, Emitter } from '@theia/core/lib/common';
import {
    TestController,
    TestContribution,
    TestExecutionState,
    TestItem,
    TestOutputItem,
    TestRun,
    TestRunProfile,
    TestRunProfileKind,
    TestService,
    TestState,
    TestStateChangedEvent
} from '@theia/test/lib/browser/test-service';
import { CollectionDelta, DeltaKind, TreeDelta } from '@theia/test/lib/common/tree-delta';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import { ThothWebStudioBackendService } from '@thoth/web-studio/lib/common/web-studio-protocol';

class ThothTestItem implements TestItem {
    readonly tests: TestItem[] = [];
    readonly canResolveChildren = false;
    readonly tags: string[] = [];
    readonly busy = false;
    constructor(
        readonly id: string,
        readonly label: string,
        readonly parent: TestItem | undefined,
        readonly controller: TestController,
        readonly description?: string
    ) {}
    get path(): string[] {
        return this.parent ? [...this.parent.path, this.id] : [this.id];
    }
    resolveChildren(): void {}
}

class ThothTestRun implements TestRun {
    private readonly onDidChangePropEmitter = new Emitter<{ name?: string; isRunning?: boolean }>();
    readonly onDidChangeProperty = this.onDidChangePropEmitter.event;
    private readonly onDidChangeStateEmitter = new Emitter<TestStateChangedEvent[]>();
    readonly onDidChangeTestState = this.onDidChangeStateEmitter.event;
    private readonly onDidChangeOutputEmitter = new Emitter<[TestItem | undefined, TestOutputItem][]>();
    readonly onDidChangeTestOutput = this.onDidChangeOutputEmitter.event;

    private readonly states = new Map<string, TestState>();
    private running = true;

    constructor(
        readonly id: string,
        readonly name: string,
        readonly controller: TestController,
        readonly items: readonly TestItem[],
        readonly profile: TestRunProfile
    ) {}

    get isRunning(): boolean { return this.running; }
    getOutput(): readonly TestOutputItem[] { return []; }
    getTestState(item: TestItem): TestState | undefined {
        return this.states.get(item.id);
    }
    setItemState(item: TestItem, state: TestExecutionState, message?: string): void {
        const oldState = this.states.get(item.id);
        const newState: TestState = message
            ? { state, messages: [{ message }] } as TestState
            : { state };
        this.states.set(item.id, newState);
        this.onDidChangeStateEmitter.fire([{ test: item, oldState, newState }]);
    }
    finish(): void {
        this.running = false;
        this.onDidChangePropEmitter.fire({ isRunning: false });
    }
    cancel(): void {
        this.finish();
    }
}

@injectable()
export class ThothTestControllerContribution implements TestContribution {
    @inject(ThothWebStudioBackendService)
    protected readonly webStudioBackend: ThothWebStudioBackendService;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    registerTestControllers(service: TestService): void {
        const itemsChanged = new Emitter<TreeDelta<string, TestItem>[]>();
        const runsChanged = new Emitter<CollectionDelta<TestRun, TestRun>>();
        const profilesChanged = new Emitter<CollectionDelta<TestRunProfile, TestRunProfile>>();
        const items: TestItem[] = [];
        const runs: TestRun[] = [];

        const runProfile: TestRunProfile = {
            kind: TestRunProfileKind.Run,
            label: 'Thoth Java & JS Runner',
            isDefault: true,
            canConfigure: false,
            tag: 'thoth-run',
            configure: () => {},
            run: (name, _included, _excluded, _preserveFocus) => {
                void executeRun(name);
            }
        };

        const controller: TestController = {
            id: 'thoth-unified-tests',
            label: 'Thoth Java & JS Tests',
            tests: items,
            testRunProfiles: [runProfile],
            testRuns: runs,
            canResolveChildren: false,
            onItemsChanged: itemsChanged.event,
            onRunsChanged: runsChanged.event,
            onProfilesChanged: profilesChanged.event,
            refreshTests: async (_token: CancellationToken) => {
                await executeRun('Workspace Discovery & Run');
            },
            resolveChildren: () => {},
            clearRuns: () => {
                const removed = [...runs];
                runs.length = 0;
                runsChanged.fire({ removed });
            }
        };

        const executeRun = async (runName: string) => {
            const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
            if (!ws) return;
            const summary = await this.webStudioBackend.runWorkspaceTests(ws);
            items.length = 0;
            const deltas: TreeDelta<string, TestItem>[] = [];
            for (let i = 0; i < summary.cases.length; i++) {
                const c = summary.cases[i];
                const item = new ThothTestItem(`tc-${i}`, `${c.suite} › ${c.name}`, undefined, controller, `${c.durationMs}ms`);
                items.push(item);
                deltas.push({ type: DeltaKind.ADDED, path: [item.id], value: item });
            }
            if (deltas.length > 0) {
                itemsChanged.fire(deltas);
            }

            const run = new ThothTestRun(`run-${Date.now()}`, runName, controller, items, runProfile);
            runs.push(run);
            runsChanged.fire({ added: [run] });

            for (let i = 0; i < summary.cases.length; i++) {
                const c = summary.cases[i];
                const state = c.status === 'passed'
                    ? TestExecutionState.Passed
                    : c.status === 'skipped'
                        ? TestExecutionState.Skipped
                        : TestExecutionState.Failed;
                run.setItemState(items[i], state, c.errorMessage);
            }
            run.finish();
        };

        service.registerTestController(controller);
    }
}
