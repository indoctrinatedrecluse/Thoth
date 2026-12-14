import { inject, injectable, multiInject, optional, postConstruct } from '@theia/core/shared/inversify';
import { Emitter, Event } from '@theia/core/lib/common';
import { FrontendApplicationContribution } from '@theia/core/lib/browser';
import { StatusBar, StatusBarAlignment } from '@theia/core/lib/browser/status-bar';
import {
    ThothExtensionContext,
    ThothExtensionContribution,
    ThothExtensionKind,
    ThothExtensionLifecycle,
    ThothExtensionManifest,
    ThothExtensionRecord
} from '../common/extension-types';
import {
    CompilerDetectionService,
    DetectedCompiler
} from '../common/compiler-detection-protocol';
import {
    ConflictResolutionEngine,
    ExtensionConflict
} from '../common/conflict-resolution-engine';
import { ThothLicenseGateService } from '../common/license-gate';
import {
    LicenseStatusInfo,
    ThothLicenseBackendService
} from '../common/license-protocol';

interface RegisteredEntry {
    record: ThothExtensionRecord;
    lifecycle?: ThothExtensionLifecycle;
}

/**
 * Dynamic Extension Manager responsible for registering, validating, license-checking,
 * activating, deactivating, and monitoring all Thoth extensions and subordinate engines.
 */
@injectable()
export class ThothExtensionManagerService implements FrontendApplicationContribution {
    @inject(ConflictResolutionEngine)
    protected readonly conflictEngine: ConflictResolutionEngine;

    @inject(CompilerDetectionService)
    protected readonly compilerDetection: CompilerDetectionService;

    @inject(ThothLicenseGateService)
    protected readonly licenseGate: ThothLicenseGateService;

    @inject(ThothLicenseBackendService)
    protected readonly licenseBackend: ThothLicenseBackendService;

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @optional()
    @multiInject(ThothExtensionContribution)
    protected readonly contributions: ThothExtensionContribution[] = [];

    private readonly entries = new Map<string, RegisteredEntry>();
    private readonly detectedCompilers = new Map<string, DetectedCompiler>();
    private conflicts: ExtensionConflict[] = [];

    private readonly onDidChangeEmitter = new Emitter<void>();
    readonly onDidChange: Event<void> = this.onDidChangeEmitter.event;

    @postConstruct()
    protected init(): void {
        for (const contribution of this.contributions) {
            const manifest = contribution.getManifest();
            this.registerExtension(manifest, {
                activate: ctx => contribution.activate(ctx),
                deactivate: contribution.deactivate ? () => contribution.deactivate!() : undefined
            });
        }
    }

    onStart(): void {
        void this.bootAsync();
    }

    private async bootAsync(): Promise<void> {
        try {
            await this.activateAllEligible();
            await Promise.all([
                this.refreshLicenseAndSyncExtensions(),
                this.refreshCompilers()
            ]);
        } catch {
            // Non-fatal startup background sync
        }
    }

    async refreshLicenseAndSyncExtensions(): Promise<LicenseStatusInfo> {
        const status = await this.licenseBackend.getLicenseStatus();
        this.licenseGate.setActiveLicenseTier(status.tier);
        await this.updateStatusBarBadge(status);

        for (const [id, entry] of this.entries.entries()) {
            const check = this.licenseGate.checkManifestEntitlement(entry.record.manifest);
            if (!check.allowed && entry.record.status === 'active') {
                await this.deactivateExtension(id);
                entry.record.status = 'blocked';
                entry.record.blockedReason = check.reason;
            } else if (check.allowed && entry.record.status === 'blocked') {
                entry.record.status = 'registered';
                entry.record.blockedReason = undefined;
                await this.activateExtension(id);
            }
        }

        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
        return status;
    }

    private async updateStatusBarBadge(status: LicenseStatusInfo): Promise<void> {
        const badgeText = status.tier === 'admin'
            ? '$(shield) ADMIN'
            : status.tier === 'dev'
                ? '$(code) DEV'
                : status.tier === 'user'
                    ? '$(verified) USER'
                    : status.tier === 'expired'
                        ? '$(warning) EXPIRED'
                        : `$(clock) TRIAL (${status.trialDaysLeft}d)`;

        await this.statusBar.setElement('thoth.license.badge', {
            text: badgeText,
            tooltip: `${status.message} (Click to manage license)`,
            alignment: StatusBarAlignment.LEFT,
            priority: 100,
            command: 'thoth.license:openModal'
        });
    }

    registerExtension(manifest: ThothExtensionManifest, lifecycle?: ThothExtensionLifecycle): void {
        if (this.entries.has(manifest.id)) {
            const existing = this.entries.get(manifest.id)!;
            existing.record.status = 'error';
            existing.record.error = `Duplicate extension ID registration attempted for "${manifest.id}".`;
            this.recomputeConflicts();
            this.onDidChangeEmitter.fire();
            return;
        }

        this.entries.set(manifest.id, {
            record: {
                manifest,
                status: 'registered'
            },
            lifecycle
        });

        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
    }

    async activateAllEligible(): Promise<void> {
        for (const id of this.entries.keys()) {
            const entry = this.entries.get(id)!;
            if (entry.record.status === 'registered') {
                await this.activateExtension(id);
            }
        }
    }

    async activateExtension(id: string, visited = new Set<string>()): Promise<void> {
        const entry = this.entries.get(id);
        if (!entry || visited.has(id)) {
            return;
        }
        visited.add(id);
        const { record, lifecycle } = entry;

        // 1. License gate check
        const licenseCheck = this.licenseGate.checkManifestEntitlement(record.manifest);
        if (!licenseCheck.allowed) {
            record.status = 'blocked';
            record.blockedReason = licenseCheck.reason;
            record.error = undefined;
            this.recomputeConflicts();
            this.onDidChangeEmitter.fire();
            return;
        }

        // 2. Dependency check (topologically activate registered dependencies first)
        for (const depId of record.manifest.dependencies ?? []) {
            const dep = this.entries.get(depId);
            if (dep && dep.record.status === 'registered') {
                await this.activateExtension(depId, visited);
            }
            if (!dep || dep.record.status !== 'active') {
                record.status = 'error';
                record.error = `Missing or inactive dependency: "${depId}".`;
                this.recomputeConflicts();
                this.onDidChangeEmitter.fire();
                return;
            }
        }

        // 3. Register extension compiler probes if declared
        const probes = record.manifest.compilerProbes ?? [];
        if (probes.length > 0) {
            try {
                const updated = await this.compilerDetection.scanCompilers(probes);
                this.updateCompilerCache(updated);
            } catch (err) {
                record.status = 'error';
                record.error = `Compiler probe scan failed: ${err instanceof Error ? err.message : String(err)}`;
                this.recomputeConflicts();
                this.onDidChangeEmitter.fire();
                return;
            }
        }

        // 4. Activate lifecycle safely
        record.status = 'loading';
        record.error = undefined;
        record.blockedReason = undefined;
        this.onDidChangeEmitter.fire();

        const start = performance.now();
        try {
            if (lifecycle) {
                const context: ThothExtensionContext = {
                    extensionId: record.manifest.id,
                    getCompilerPath: probeId => this.detectedCompilers.get(probeId)?.executablePath
                };
                await lifecycle.activate(context);
            }
            record.status = 'active';
            record.loadDurationMs = Math.round(performance.now() - start);
            record.activatedAt = new Date().toISOString();
        } catch (err) {
            record.status = 'error';
            record.error = err instanceof Error ? err.message : String(err);

            // Smooth fallback: if this extension was winning a parser conflict, fall back to another contender
            for (const conflict of this.conflicts) {
                if (conflict.winnerExtensionId === id) {
                    const fallback = conflict.contenders.find(c => c.extensionId !== id);
                    if (fallback) {
                        this.conflictEngine.setPreferredExtension(conflict.target, fallback.extensionId);
                    }
                }
            }
        }

        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
    }

    async deactivateExtension(id: string): Promise<void> {
        const entry = this.entries.get(id);
        if (!entry || entry.record.status !== 'active') {
            return;
        }
        try {
            if (entry.lifecycle?.deactivate) {
                await entry.lifecycle.deactivate();
            }
            entry.record.status = 'disabled';
            entry.record.error = undefined;
        } catch (err) {
            entry.record.status = 'error';
            entry.record.error = `Deactivation error: ${err instanceof Error ? err.message : String(err)}`;
        }
        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
    }

    async toggleExtension(id: string): Promise<void> {
        const entry = this.entries.get(id);
        if (!entry) {
            return;
        }
        if (entry.record.status === 'active') {
            await this.deactivateExtension(id);
        } else {
            await this.activateExtension(id);
        }
    }

    async refreshCompilers(): Promise<DetectedCompiler[]> {
        try {
            const allProbes = this.getAllExtensions()
                .flatMap(r => r.manifest.compilerProbes ?? []);
            const detected = await this.compilerDetection.scanCompilers(allProbes);
            this.updateCompilerCache(detected);
            this.onDidChangeEmitter.fire();
            return detected;
        } catch {
            return this.getDetectedCompilers();
        }
    }

    getDetectedCompilers(): DetectedCompiler[] {
        return Array.from(this.detectedCompilers.values());
    }

    getConflicts(): ExtensionConflict[] {
        return this.conflicts;
    }

    setPreferredExtensionForTarget(target: string, extensionId: string): void {
        this.conflictEngine.setPreferredExtension(target, extensionId);
        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
    }

    clearPreferredExtensionForTarget(target: string): void {
        this.conflictEngine.clearPreferredExtension(target);
        this.recomputeConflicts();
        this.onDidChangeEmitter.fire();
    }

    getAllExtensions(): ThothExtensionRecord[] {
        return Array.from(this.entries.values()).map(e => e.record);
    }

    getExtensionsByKind(...kinds: ThothExtensionKind[]): ThothExtensionRecord[] {
        const kindSet = new Set(kinds);
        return this.getAllExtensions().filter(r => kindSet.has(r.manifest.kind));
    }

    private updateCompilerCache(items: DetectedCompiler[]): void {
        this.detectedCompilers.clear();
        for (const item of items) {
            this.detectedCompilers.set(item.probeId, item);
        }
    }

    private recomputeConflicts(): void {
        try {
            this.conflicts = this.conflictEngine.analyze(this.getAllExtensions());
        } catch {
            // Smooth fallback: keep IDE functional even if a malformed rule fails analysis
            this.conflicts = [];
        }
    }
}
