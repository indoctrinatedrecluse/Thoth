import { injectable } from '@theia/core/shared/inversify';
import { ThothExtensionRecord, ThothParserRule } from './extension-types';

export interface ConflictContender {
    readonly extensionId: string;
    readonly extensionName: string;
    readonly rule: ThothParserRule;
}

export type ConflictResolutionStrategy = 'manual-override' | 'priority' | 'first-registered';

export interface ExtensionConflict {
    readonly target: string;
    readonly contenders: ConflictContender[];
    readonly winnerExtensionId: string;
    readonly strategy: ConflictResolutionStrategy;
    readonly hasDifferentParserModes: boolean;
}

/**
 * Subordinate engine that detects overlapping parser rules / file-extension targets
 * across registered extensions and resolves the active winner deterministically.
 */
@injectable()
export class ConflictResolutionEngine {
    private readonly manualOverrides = new Map<string, string>();

    setPreferredExtension(target: string, extensionId: string): void {
        this.manualOverrides.set(target.toLowerCase(), extensionId);
    }

    clearPreferredExtension(target: string): void {
        this.manualOverrides.delete(target.toLowerCase());
    }

    analyze(records: ThothExtensionRecord[]): ExtensionConflict[] {
        const targetMap = new Map<string, ConflictContender[]>();

        for (const record of records) {
            if (record.status === 'disabled' || record.status === 'blocked' || record.status === 'error') {
                continue;
            }
            const rules = record.manifest.parserRules ?? [];
            for (const rule of rules) {
                for (const ext of rule.fileExtensions) {
                    const key = ext.toLowerCase();
                    const list = targetMap.get(key) ?? [];
                    list.push({
                        extensionId: record.manifest.id,
                        extensionName: record.manifest.name,
                        rule
                    });
                    targetMap.set(key, list);
                }
            }
        }

        const conflicts: ExtensionConflict[] = [];
        for (const [target, contenders] of targetMap.entries()) {
            if (contenders.length < 2) {
                continue;
            }

            const parserModes = new Set(contenders.map(c => c.rule.parserMode));
            const overrideId = this.manualOverrides.get(target);
            const overrideMatch = overrideId
                ? contenders.find(c => c.extensionId === overrideId)
                : undefined;

            let winner = contenders[0];
            let strategy: ConflictResolutionStrategy = 'first-registered';

            if (overrideMatch) {
                winner = overrideMatch;
                strategy = 'manual-override';
            } else {
                const sorted = [...contenders].sort((a, b) => b.rule.priority - a.rule.priority);
                winner = sorted[0];
                if (sorted[0].rule.priority !== sorted[1].rule.priority) {
                    strategy = 'priority';
                }
            }

            conflicts.push({
                target,
                contenders,
                winnerExtensionId: winner.extensionId,
                strategy,
                hasDifferentParserModes: parserModes.size > 1
            });
        }

        return conflicts;
    }
}
