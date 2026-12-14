import { injectable } from '@theia/core/shared/inversify';
import { ThothExtensionManifest, ThothLicensePolicy } from './extension-types';
import { ActiveLicenseTier } from './license-protocol';

export interface LicenseCheckResult {
    readonly allowed: boolean;
    readonly reason?: string;
}

const EXCLUDED_FROM_GATING = new Set<string>([
    '@thoth/ui-terminal-presets',
    '@thoth/java-ide',
    '@thoth/ext-task-runner',
    '@thoth/ext-code-formatter',
    '@thoth/ext-bookmarks',
    '@thoth/ext-todo-explorer',
    '@thoth/ext-http-client',
    '@thoth/ext-env-inspector',
    '@thoth/ext-snippets-manager',
    '@thoth/ext-scratchpad',
    '@thoth/ext-hex-inspector',
    '@thoth/ext-test-explorer'
]);

/**
 * Enforces license-tier gating across Thoth extensions:
 * - Language support, terminal presets, and core dev tools are always free/unlocked.
 * - UI extensions, themes, FX, and Studios require a PAID license (USER, DEV, or ADMIN).
 */
@injectable()
export class ThothLicenseGateService {
    private activeTier: ActiveLicenseTier = 'trial';
    private readonly activeEntitlements = new Set<string>();

    setActiveLicenseTier(tier: ActiveLicenseTier): void {
        this.activeTier = tier;
    }

    getActiveLicenseTier(): ActiveLicenseTier {
        return this.activeTier;
    }

    grantEntitlement(featureKey: string): void {
        this.activeEntitlements.add(featureKey);
    }

    revokeEntitlement(featureKey: string): void {
        this.activeEntitlements.delete(featureKey);
    }

    isPaidActive(): boolean {
        return this.activeTier === 'user' || this.activeTier === 'dev' || this.activeTier === 'admin';
    }

    checkManifestEntitlement(manifest: ThothExtensionManifest): LicenseCheckResult {
        if (
            manifest.kind === 'language' ||
            manifest.kind === 'build' ||
            manifest.kind === 'debug' ||
            EXCLUDED_FROM_GATING.has(manifest.id)
        ) {
            return { allowed: true };
        }

        const requiresPaid =
            manifest.kind === 'ui' ||
            manifest.kind === 'theme' ||
            manifest.kind === 'fx' ||
            manifest.id === '@thoth/git-studio' ||
            (manifest.licensePolicy && manifest.licensePolicy.tier !== 'free');

        if (!requiresPaid) {
            return { allowed: true };
        }

        if (this.isPaidActive()) {
            return { allowed: true };
        }

        return {
            allowed: false,
            reason: this.activeTier === 'expired'
                ? 'Trial/License expired. Activate a USER, DEV, or ADMIN license in Help -> License.'
                : 'Requires a PAID license (USER, DEV, or ADMIN). Not available in Trial mode.'
        };
    }

    checkEntitlement(policy?: ThothLicensePolicy): LicenseCheckResult {
        if (!policy || policy.tier === 'free') {
            return { allowed: true };
        }
        const key = policy.featureKey ?? `tier:${policy.tier}`;
        if (this.activeEntitlements.has(key) || this.isPaidActive()) {
            return { allowed: true };
        }
        return {
            allowed: false,
            reason: `Requires ${policy.tier.toUpperCase()} license entitlement (${key}).`
        };
    }
}
