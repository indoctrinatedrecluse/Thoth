import { inject, injectable } from '@theia/core/shared/inversify';
import { CancellationToken } from '@theia/core/lib/common';
import { URI } from '@theia/core/lib/common/uri';
import { Position, SymbolKind } from '@theia/core/shared/vscode-languageserver-protocol';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import {
    TypeHierarchyDirection,
    TypeHierarchyItem,
    TypeHierarchyProvider,
    TypeHierarchyRegistry
} from '@theia/typehierarchy/lib/browser/typehierarchy-provider';
import {
    CallHierarchyService,
    CallHierarchySession
} from '@theia/callhierarchy/lib/browser/callhierarchy-service';
import { CallHierarchyItem, CallHierarchyIncomingCall } from '@theia/callhierarchy/lib/browser/callhierarchy';
import { WorkspaceService } from '@theia/workspace/lib/browser';
import {
    HierarchyNodeSpec,
    ThothTheiaIntegrationsBackend
} from '../common/theia-integrations-protocol';

function toTypeItem(n: HierarchyNodeSpec, parents?: TypeHierarchyItem[], children?: TypeHierarchyItem[]): TypeHierarchyItem {
    const uri = URI.fromFilePath(n.filePath).toString();
    const range = { start: { line: n.line, character: 0 }, end: { line: n.line, character: 80 } };
    return {
        name: n.name,
        detail: n.detail,
        kind: n.kind === 'interface' ? SymbolKind.Interface : SymbolKind.Class,
        uri,
        range,
        selectionRange: range,
        parents,
        children
    };
}

function toCallItem(n: HierarchyNodeSpec): CallHierarchyItem {
    const uri = URI.fromFilePath(n.filePath).toComponents();
    const range = { start: { line: n.line, character: 0 }, end: { line: n.line, character: 80 } };
    return {
        name: n.name,
        detail: n.detail,
        kind: n.kind === 'method' ? SymbolKind.Method : SymbolKind.Function,
        uri,
        range,
        selectionRange: range
    };
}

@injectable()
export class ThothTypeHierarchyContribution implements FrontendApplicationContribution {
    @inject(TypeHierarchyRegistry)
    protected readonly registry: TypeHierarchyRegistry;

    @inject(ThothTheiaIntegrationsBackend)
    protected readonly backend: ThothTheiaIntegrationsBackend;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    onStart(): void {
        for (const languageId of ['java', 'typescript', 'typescriptreact']) {
            const provider: TypeHierarchyProvider = {
                languageId,
                dispose: () => {},
                get: async params => {
                    const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
                    const filePath = new URI(params.textDocument.uri).path.fsPath();
                    const res = await this.backend.resolveTypeHierarchy(ws, filePath, params.position.line);
                    if (!res.root) return undefined;
                    return toTypeItem(
                        res.root,
                        res.parents.map(p => toTypeItem(p)),
                        res.children.map(c => toTypeItem(c))
                    );
                },
                resolve: async params => {
                    const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
                    const filePath = new URI(params.item.uri).path.fsPath();
                    const res = await this.backend.resolveTypeHierarchy(ws, filePath, params.item.range.start.line);
                    if (!res.root) return params.item;
                    return {
                        ...params.item,
                        parents: params.direction !== TypeHierarchyDirection.Children ? res.parents.map(p => toTypeItem(p)) : params.item.parents,
                        children: params.direction !== TypeHierarchyDirection.Parents ? res.children.map(c => toTypeItem(c)) : params.item.children
                    };
                }
            };
            this.registry.register(provider);
        }
    }
}

@injectable()
export class ThothCallHierarchyServiceImpl implements CallHierarchyService {
    readonly selector = ['java', 'typescript', 'typescriptreact', 'javascript', 'javascriptreact'];

    @inject(ThothTheiaIntegrationsBackend)
    protected readonly backend: ThothTheiaIntegrationsBackend;

    @inject(WorkspaceService)
    protected readonly workspaceService: WorkspaceService;

    async getRootDefinition(uriStr: string, position: Position, _token: CancellationToken): Promise<CallHierarchySession | undefined> {
        const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
        const filePath = new URI(uriStr).path.fsPath();
        const res = await this.backend.resolveCallHierarchy(ws, filePath, position.line, position.character);
        if (!res.root) return undefined;
        return {
            items: [toCallItem(res.root)],
            dispose: () => {}
        };
    }

    async getCallers(definition: CallHierarchyItem, _token: CancellationToken): Promise<CallHierarchyIncomingCall[] | undefined> {
        const ws = this.workspaceService.tryGetRoots()[0]?.resource.path.fsPath() ?? '';
        const filePath = URI.fromComponents(definition.uri).path.fsPath();
        const res = await this.backend.resolveCallHierarchy(ws, filePath, definition.range.start.line, definition.range.start.character);
        return res.callers.map(c => ({
            from: toCallItem(c.node),
            fromRanges: [{ start: { line: c.line, character: 0 }, end: { line: c.line, character: 60 } }]
        }));
    }
}
