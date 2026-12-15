import { inject, injectable } from '@theia/core/shared/inversify';
import { CommandService, Emitter, MessageService } from '@theia/core/lib/common';
import { StatusBar, StatusBarAlignment } from '@theia/core/lib/browser/status-bar';
import { ThothExtensionManagerService } from '@thoth/extension-manager/lib/browser/thoth-extension-manager-service';
import { ThothLicenseBackendService } from '@thoth/extension-manager/lib/common/license-protocol';

export type NotificationSeverity = 'critical' | 'warning' | 'info';

export interface ThothNotificationItem {
    readonly id: string;
    readonly title: string;
    readonly detail: string;
    readonly severity: NotificationSeverity;
    readonly source: string;
    readonly timestamp: string;
    readonly stickyKey?: string;
    readonly actionLabel?: string;
    readonly actionCommandId?: string;
}

@injectable()
export class ThothNotificationsEngine {
    private static readonly BELL_STATUS_ID = 'thoth.notifications.bell';

    @inject(MessageService)
    protected readonly messages: MessageService;

    @inject(StatusBar)
    protected readonly statusBar: StatusBar;

    @inject(CommandService)
    protected readonly commandService: CommandService;

    @inject(ThothExtensionManagerService)
    protected readonly extensionManager: ThothExtensionManagerService;

    @inject(ThothLicenseBackendService)
    protected readonly licenseBackend: ThothLicenseBackendService;

    readonly onDidChange = new Emitter<void>();

    private items: ThothNotificationItem[] = [];
    private debounceTimer: number | undefined;
    private initialized = false;

    initialize(): void {
        if (this.initialized) {
            return;
        }
        this.initialized = true;

        window.addEventListener('error', event => {
            this.notify(
                {
                    title: 'Unhandled Runtime Error',
                    detail: event.message || 'Unknown script error',
                    severity: 'critical',
                    source: 'Runtime Guard'
                },
                { popup: true }
            );
        });

        window.addEventListener('unhandledrejection', event => {
            const reason = event.reason instanceof Error
                ? event.reason.message
                : String(event.reason ?? 'Unhandled promise rejection');
            this.notify(
                {
                    title: 'Unhandled Async Error',
                    detail: reason,
                    severity: 'critical',
                    source: 'Runtime Guard'
                },
                { popup: true }
            );
        });

        this.extensionManager.onDidChange(() => {
            this.scheduleReevaluate();
        });

        void this.updateBellBadge();
        this.scheduleReevaluate();
    }

    getNotifications(): ThothNotificationItem[] {
        return [...this.items];
    }

    notify(
        input: Omit<ThothNotificationItem, 'id' | 'timestamp'>,
        options?: { popup?: boolean }
    ): void {
        if (input.stickyKey) {
            this.items = this.items.filter(i => i.stickyKey !== input.stickyKey);
        }

        const item: ThothNotificationItem = {
            ...input,
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            timestamp: new Date().toISOString()
        };

        this.items.unshift(item);
        if (this.items.length > 80) {
            this.items = this.items.slice(0, 80);
        }

        if (options?.popup || input.severity === 'critical') {
            if (input.severity === 'critical') {
                void this.messages.error(`${input.title}: ${input.detail}`);
            } else if (input.severity === 'warning') {
                void this.messages.warn(`${input.title}: ${input.detail}`);
            } else {
                void this.messages.info(`${input.title}: ${input.detail}`);
            }
        }

        void this.updateBellBadge();
        this.onDidChange.fire();
    }

    dismiss(id: string): void {
        this.items = this.items.filter(i => i.id !== id);
        void this.updateBellBadge();
        this.onDidChange.fire();
    }

    clearAll(): void {
        this.items = [];
        void this.updateBellBadge();
        this.onDidChange.fire();
    }

    async runAction(item: ThothNotificationItem): Promise<void> {
        if (!item.actionCommandId) {
            return;
        }
        try {
            await this.commandService.executeCommand(item.actionCommandId);
        } catch {
            void this.messages.warn(`Action "${item.actionLabel ?? item.actionCommandId}" is currently unavailable.`);
        }
    }

    private scheduleReevaluate(): void {
        if (this.debounceTimer !== undefined) {
            window.clearTimeout(this.debounceTimer);
        }
        this.debounceTimer = window.setTimeout(() => {
            void this.reevaluateEnvironment();
        }, 450);
    }

    async reevaluateEnvironment(): Promise<void> {
        // Clear previous sticky advisories before re-computing live state
        this.items = this.items.filter(i => !i.stickyKey);

        try {
            const extensions = this.extensionManager.getAllExtensions();
            const errored = extensions.filter(e => e.status === 'error');
            const blocked = extensions.filter(e => e.status === 'blocked');

            for (const errExt of errored) {
                this.items.push({
                    id: `sticky-err-${errExt.manifest.id}`,
                    stickyKey: `ext-err:${errExt.manifest.id}`,
                    title: `Extension Error: ${errExt.manifest.name}`,
                    detail: errExt.error ?? 'Failed to activate cleanly.',
                    severity: 'critical',
                    source: 'Extension Manager',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Open Sanctuary',
                    actionCommandId: 'thoth.extensionManager:openModal'
                });
            }

            if (blocked.length > 0) {
                this.items.push({
                    id: 'sticky-blocked-exts',
                    stickyKey: 'ext-blocked',
                    title: `${blocked.length} Studio / UI Extension(s) Gated`,
                    detail: 'Paid-tier UI/Studio extensions are locked in Trial/Expired mode. Language support & terminal remain active.',
                    severity: 'info',
                    source: 'License Gate',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Manage License',
                    actionCommandId: 'thoth.license:openModal'
                });
            }

            const conflicts = this.extensionManager.getConflicts();
            for (const conflict of conflicts) {
                this.items.push({
                    id: `sticky-conflict-${conflict.target}`,
                    stickyKey: `conflict:${conflict.target}`,
                    title: `Parser Conflict on ${conflict.target}`,
                    detail: `Active winner: ${conflict.winnerExtensionId} (${conflict.strategy}).`,
                    severity: 'warning',
                    source: 'Conflict Engine',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Resolve Conflict',
                    actionCommandId: 'thoth.extensionManager:openModal'
                });
            }

            const detected = this.extensionManager.getDetectedCompilers();
            const detectedIds = new Set(detected.map(d => d.probeId));
            const recommended = ['javac', 'java', 'node'];
            const missing = recommended.filter(id => !detectedIds.has(id));
            if (missing.length > 0) {
                this.items.push({
                    id: 'sticky-missing-compilers',
                    stickyKey: 'missing-compilers',
                    title: 'Missing Recommended Compilers on PATH',
                    detail: `Not detected: ${missing.join(', ')}. Install or add to PATH to enable full build/run support.`,
                    severity: 'info',
                    source: 'Compiler Engine',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Inspect Compilers',
                    actionCommandId: 'thoth.extensionManager:openModal'
                });
            }

            const lic = await this.licenseBackend.getLicenseStatus();
            if (lic.tier === 'expired') {
                this.items.push({
                    id: 'sticky-license-expired',
                    stickyKey: 'license-expired',
                    title: 'License / Trial Expired',
                    detail: lic.message,
                    severity: 'critical',
                    source: 'Licensor',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Activate License',
                    actionCommandId: 'thoth.license:openModal'
                });
            } else if (lic.tier === 'trial' && lic.trialDaysLeft <= 7) {
                this.items.push({
                    id: 'sticky-trial-ending',
                    stickyKey: 'trial-ending',
                    title: `Trial Expiring Soon (${lic.trialDaysLeft} day(s) left)`,
                    detail: 'Activate a USER, DEV, or ADMIN license in Help -> License to avoid interruption.',
                    severity: 'warning',
                    source: 'Licensor',
                    timestamp: new Date().toISOString(),
                    actionLabel: 'Activate License',
                    actionCommandId: 'thoth.license:openModal'
                });
            }
        } catch {
            // Never crash startup on advisory scan
        }

        await this.updateBellBadge();
        this.onDidChange.fire();
    }

    private async updateBellBadge(): Promise<void> {
        const count = this.items.length;
        await this.statusBar.setElement(ThothNotificationsEngine.BELL_STATUS_ID, {
            text: count > 0 ? `$(bell-dot) ${count}` : '$(bell) 0',
            tooltip: `Thoth Notification Center (${count} item${count === 1 ? '' : 's'})`,
            alignment: StatusBarAlignment.RIGHT,
            priority: 100,
            command: 'thoth.notifications:openCenter'
        });
    }
}
