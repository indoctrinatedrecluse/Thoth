export const LICENSE_SERVICE_PATH = '/services/thoth-license';
export const ThothLicenseBackendService = Symbol('ThothLicenseBackendService');

export type ActiveLicenseTier = 'trial' | 'user' | 'dev' | 'admin' | 'expired';

export interface LicenseStatusInfo {
    readonly tier: ActiveLicenseTier;
    readonly valid: boolean;
    readonly isPaid: boolean;
    readonly licenseKey?: string;
    readonly username?: string;
    readonly hwid: string;
    readonly expiresAt?: string | null;
    readonly trialDaysLeft: number;
    readonly message: string;
}

export interface LicenseActionResult {
    readonly success: boolean;
    readonly status: LicenseStatusInfo;
    readonly message: string;
}

export interface ThothLicenseBackendService {
    getLicenseStatus(): Promise<LicenseStatusInfo>;
    activateLicense(licenseKey: string, username: string, password: string): Promise<LicenseActionResult>;
    removeLicense(): Promise<LicenseActionResult>;
    getLicenseText(): Promise<string>;
}
