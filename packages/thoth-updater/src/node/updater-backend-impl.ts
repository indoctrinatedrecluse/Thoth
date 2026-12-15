import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawn } from 'child_process';
import { injectable } from '@theia/core/shared/inversify';
import { compareSemver } from '../common/semver';
import {
    CURRENT_APP_VERSION,
    ThothUpdaterBackendService,
    ThothUpdaterFrontendClient,
    UpdateCheckResult,
    UpdateInstallResult
} from '../common/updater-protocol';

const GITHUB_LATEST_URL = 'https://api.github.com/repos/indoctrinatedrecluse/Thoth/releases/latest';
const UPDATE_TEMP_DIR = path.join(os.tmpdir(), 'ThothUpdate');

@injectable()
export class ThothUpdaterBackendServiceImpl implements ThothUpdaterBackendService {
    private client: ThothUpdaterFrontendClient | undefined;

    setClient(client: ThothUpdaterFrontendClient): void {
        this.client = client;
    }

    async cleanupTempUpdates(): Promise<void> {
        try {
            if (fs.existsSync(UPDATE_TEMP_DIR)) {
                fs.rmSync(UPDATE_TEMP_DIR, { recursive: true, force: true });
            }
        } catch {
            // Non-fatal if installer still holds a lock
        }
    }

    async checkForUpdates(): Promise<UpdateCheckResult> {
        try {
            const resp = await fetch(GITHUB_LATEST_URL, {
                headers: {
                    Accept: 'application/vnd.github+json',
                    'User-Agent': 'Thoth-IDE-Updater'
                }
            });

            if (resp.status === 404) {
                return {
                    updateAvailable: false,
                    currentVersion: CURRENT_APP_VERSION,
                    latestVersion: CURRENT_APP_VERSION,
                    releaseNotesMarkdown: 'No published GitHub releases found yet.'
                };
            }

            if (!resp.ok) {
                return {
                    updateAvailable: false,
                    currentVersion: CURRENT_APP_VERSION,
                    latestVersion: CURRENT_APP_VERSION,
                    releaseNotesMarkdown: '',
                    error: `GitHub API HTTP ${resp.status}`
                };
            }

            const data = (await resp.json()) as {
                tag_name?: string;
                body?: string;
                assets?: Array<{ name: string; browser_download_url: string }>;
            };

            const latestVersion = (data.tag_name ?? CURRENT_APP_VERSION).replace(/^v/i, '');
            const updateAvailable = compareSemver(latestVersion, CURRENT_APP_VERSION) > 0;
            const assets = data.assets ?? [];
            const winInstaller =
                assets.find(a => /setup.*\.exe$/i.test(a.name)) ??
                assets.find(a => /\.exe$/i.test(a.name));

            return {
                updateAvailable,
                currentVersion: CURRENT_APP_VERSION,
                latestVersion,
                releaseNotesMarkdown: data.body || 'No release notes provided.',
                downloadUrl: winInstaller?.browser_download_url,
                assetName: winInstaller?.name
            };
        } catch (err) {
            return {
                updateAvailable: false,
                currentVersion: CURRENT_APP_VERSION,
                latestVersion: CURRENT_APP_VERSION,
                releaseNotesMarkdown: '',
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }

    async downloadAndInstallUpdate(downloadUrl: string, assetName: string): Promise<UpdateInstallResult> {
        try {
            fs.mkdirSync(UPDATE_TEMP_DIR, { recursive: true });
            const destPath = path.join(UPDATE_TEMP_DIR, assetName || 'Thoth-IDE-Setup.exe');

            const resp = await fetch(downloadUrl, {
                headers: { 'User-Agent': 'Thoth-IDE-Updater' }
            });
            if (!resp.ok || !resp.body) {
                return { success: false, message: `Download failed (HTTP ${resp.status}).` };
            }

            const totalBytes = Number(resp.headers.get('content-length') ?? 0);
            const reader = resp.body.getReader();
            const chunks: Buffer[] = [];
            let downloaded = 0;

            while (true) {
                const { done, value } = await reader.read();
                if (done) {
                    break;
                }
                const buf = Buffer.from(value);
                chunks.push(buf);
                downloaded += buf.length;
                const percent = totalBytes > 0 ? Math.min(100, Math.round((downloaded / totalBytes) * 100)) : 50;
                this.client?.onDownloadProgress(percent, downloaded, totalBytes);
            }

            fs.writeFileSync(destPath, Buffer.concat(chunks));
            this.client?.onDownloadProgress(100, downloaded, totalBytes || downloaded);

            // Launch installer detached via PowerShell (never use `timeout`, which fails with stdio: 'ignore')
            if (process.platform === 'win32') {
                const escaped = destPath.replace(/'/g, "''");
                const child = spawn(
                    'powershell.exe',
                    [
                        '-NoProfile',
                        '-WindowStyle', 'Hidden',
                        '-Command',
                        `Start-Sleep -Seconds 2; Start-Process -FilePath '${escaped}' -ArgumentList '/update'`
                    ],
                    { detached: true, stdio: 'ignore', windowsHide: true }
                );
                child.unref();
            } else {
                const child = spawn(destPath, [], {
                    detached: true,
                    stdio: 'ignore',
                    windowsHide: true
                });
                child.unref();
            }

            // Close IDE shortly after returning response so the installer can replace binaries cleanly
            setTimeout(() => process.exit(0), 750);

            return {
                success: true,
                message: `Downloaded to ${destPath}. Closing Thoth IDE and launching installer...`
            };
        } catch (err) {
            return {
                success: false,
                message: err instanceof Error ? err.message : String(err)
            };
        }
    }
}
