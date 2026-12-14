export type ThothExtensionKind = 'ui' | 'theme' | 'fx' | 'language' | 'build' | 'debug' | 'tooling';

export type ThothExtensionSource = 'internal-theia' | 'thoth-builtin' | 'open-vsx';

export type ThothExtensionStatus =
    | 'registered'
    | 'loading'
    | 'active'
    | 'disabled'
    | 'blocked'
    | 'error';

export type ThothLicenseTier = 'free' | 'pro' | 'enterprise';

export interface ThothLicensePolicy {
    readonly tier: ThothLicenseTier;
    readonly featureKey?: string;
    readonly description?: string;
}

export interface ThothParserRule {
    readonly ruleId: string;
    readonly languageId: string;
    readonly fileExtensions: string[];
    readonly parserMode: 'monarch' | 'lsp' | 'tree-sitter' | 'custom';
    readonly priority: number;
}

export interface ThothCompilerProbe {
    readonly id: string;
    readonly name: string;
    readonly executables: string[];
    readonly envVars?: string[];
    readonly versionArgs?: string[];
}

export interface ThothExtensionManifest {
    readonly id: string;
    readonly name: string;
    readonly description: string;
    readonly kind: ThothExtensionKind;
    readonly source: ThothExtensionSource;
    readonly version: string;
    readonly author?: string;
    readonly licensePolicy?: ThothLicensePolicy;
    readonly parserRules?: ThothParserRule[];
    readonly compilerProbes?: ThothCompilerProbe[];
    readonly dependencies?: string[];
}

export interface ThothExtensionContext {
    readonly extensionId: string;
    getCompilerPath(probeId: string): string | undefined;
}

export interface ThothExtensionLifecycle {
    activate(context: ThothExtensionContext): Promise<void> | void;
    deactivate?(): Promise<void> | void;
}

export const ThothExtensionContribution = Symbol('ThothExtensionContribution');

export interface ThothExtensionContribution {
    getManifest(): ThothExtensionManifest;
    activate(context: ThothExtensionContext): Promise<void> | void;
    deactivate?(): Promise<void> | void;
}

export interface ThothExtensionRecord {
    readonly manifest: ThothExtensionManifest;
    status: ThothExtensionStatus;
    error?: string;
    blockedReason?: string;
    loadDurationMs?: number;
    activatedAt?: string;
}
