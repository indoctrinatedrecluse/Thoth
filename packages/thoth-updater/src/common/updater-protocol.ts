export const UPDATER_SERVICE_PATH = '/services/thoth-updater';
export const ThothUpdaterBackendService = Symbol('ThothUpdaterBackendService');

export const CURRENT_APP_VERSION = '0.2.2';

export interface UpdateCheckResult {
    readonly updateAvailable: boolean;
    readonly currentVersion: string;
    readonly latestVersion: string;
    readonly releaseNotesMarkdown: string;
    readonly downloadUrl?: string;
    readonly assetName?: string;
    readonly error?: string;
}

export interface UpdateInstallResult {
    readonly success: boolean;
    readonly message: string;
}

export interface ThothUpdaterFrontendClient {
    onDownloadProgress(percent: number, downloadedBytes: number, totalBytes: number): void;
}

export interface ThothUpdaterBackendService {
    setClient(client: ThothUpdaterFrontendClient): void;
    cleanupTempUpdates(): Promise<void>;
    checkForUpdates(): Promise<UpdateCheckResult>;
    downloadAndInstallUpdate(downloadUrl: string, assetName: string): Promise<UpdateInstallResult>;
}
