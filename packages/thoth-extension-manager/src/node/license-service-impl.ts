import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { injectable } from '@theia/core/shared/inversify';
import {
    LicenseActionResult,
    LicenseStatusInfo,
    ThothLicenseBackendService
} from '../common/license-protocol';

const execFileAsync = promisify(execFile);
const LICENSOR_BASE_URL = 'https://licensor-h5zdysrkqa-uc.a.run.app';
const PRODUCT_ID = 'thoth-ide';
const REG_LICENSE_PATH = 'HKCU\\Software\\ThothIDE\\License';
const TRIAL_DAYS = 60;

interface StoredPaidLicense {
    licenseKey: string;
    username: string;
    tier: 'user' | 'dev' | 'admin';
    expiresAt: string | null;
    activatedAt: string;
}

@injectable()
export class ThothLicenseBackendServiceImpl implements ThothLicenseBackendService {
    private readonly derivedKey: Buffer;

    constructor() {
        const material = `${os.hostname()}:${os.userInfo().username}:thoth-license-v1`;
        this.derivedKey = crypto.scryptSync(material, 'thoth-licensor-salt', 32);
    }

    computeHwid(): string {
        const cpuModel = os.cpus()[0]?.model ?? 'cpu';
        const raw = `${os.hostname()}-${os.arch()}-${os.platform()}-${cpuModel}`;
        const hex = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16).toUpperCase();
        return `HWID-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
    }

    async getLicenseText(): Promise<string> {
        const appRoot = process.env.THEIA_APP_PROJECT_PATH ?? '';
        const candidates = [
            appRoot ? path.join(appRoot, 'THOTH-LICENSE') : '',
            path.resolve(process.cwd(), 'resources', 'app', 'THOTH-LICENSE'),
            path.resolve(process.cwd(), 'THOTH-LICENSE'),
            path.resolve(process.cwd(), 'LICENSE'),
            path.resolve(process.cwd(), '..', '..', 'LICENSE')
        ].filter(Boolean);
        for (const p of candidates) {
            if (fs.existsSync(p)) {
                const text = fs.readFileSync(p, 'utf8');
                if (!text.includes('Electron contributors')) {
                    return text;
                }
            }
        }
        return [
            'PROPRIETARY LICENSE — THOTH IDE',
            'Copyright (c) 2026 Abhishek Mitra (indoctrinatedrecluse). All Rights Reserved.',
            'This software, the Licensor licensing & entitlement system, and associated documentation files are the exclusive proprietary property of Abhishek Mitra (indoctrinatedrecluse).',
            'Written permission from abmitra1999@gmail.com is required to modify, redistribute, or sell this product.'
        ].join('\n');
    }

    async getLicenseStatus(): Promise<LicenseStatusInfo> {
        const hwid = this.computeHwid();
        const trialStart = await this.ensureTrialStart();
        const trialDaysLeft = this.calcTrialDaysLeft(trialStart);
        const paid = await this.readPaidLicense();

        if (!paid) {
            if (trialDaysLeft <= 0) {
                return {
                    tier: 'expired',
                    valid: false,
                    isPaid: false,
                    hwid,
                    trialDaysLeft: 0,
                    message: '60-day Trial has expired. Activate a USER, DEV, or ADMIN license to unlock gated extensions.'
                };
            }
            return {
                tier: 'trial',
                valid: true,
                isPaid: false,
                hwid,
                trialDaysLeft,
                message: `Trial active (${trialDaysLeft} day(s) remaining). Language support & terminal are unlocked.`
            };
        }

        // Validate paid license against Licensor
        try {
            const resp = await fetch(`${LICENSOR_BASE_URL}/api/v1/license/validate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    license_key: paid.licenseKey,
                    product_id: PRODUCT_ID,
                    hwid,
                    username: paid.username
                })
            });
            if (resp.ok) {
                const data = (await resp.json()) as {
                    valid?: boolean;
                    status?: string;
                    expires_at?: string | null;
                    message?: string;
                };
                if (data.valid) {
                    return {
                        tier: paid.tier,
                        valid: true,
                        isPaid: true,
                        licenseKey: paid.licenseKey,
                        username: paid.username,
                        hwid,
                        expiresAt: data.expires_at ?? paid.expiresAt,
                        trialDaysLeft,
                        message: `Licensed (${paid.tier.toUpperCase()}) — ${data.message ?? 'Active'}`
                    };
                }
                return {
                    tier: 'expired',
                    valid: false,
                    isPaid: true,
                    licenseKey: paid.licenseKey,
                    username: paid.username,
                    hwid,
                    expiresAt: paid.expiresAt,
                    trialDaysLeft,
                    message: `License invalid (${data.status ?? 'inactive'}): ${data.message ?? 'Validation failed'}`
                };
            }
        } catch {
            // Offline grace fallback if local paid license has not passed expiresAt
            const notExpired = !paid.expiresAt || new Date(paid.expiresAt).getTime() > Date.now();
            return {
                tier: notExpired ? paid.tier : 'expired',
                valid: notExpired,
                isPaid: true,
                licenseKey: paid.licenseKey,
                username: paid.username,
                hwid,
                expiresAt: paid.expiresAt,
                trialDaysLeft,
                message: notExpired
                    ? `Licensed (${paid.tier.toUpperCase()}) — Offline cached lease`
                    : 'Paid license term has expired.'
            };
        }

        return {
            tier: paid.tier,
            valid: true,
            isPaid: true,
            licenseKey: paid.licenseKey,
            username: paid.username,
            hwid,
            expiresAt: paid.expiresAt,
            trialDaysLeft,
            message: `Licensed (${paid.tier.toUpperCase()})`
        };
    }

    async activateLicense(licenseKey: string, username: string, password: string): Promise<LicenseActionResult> {
        const key = licenseKey.trim().toUpperCase();
        const user = username.trim();
        const hwid = this.computeHwid();

        const tier = this.parseTierFromKey(key);
        if (!tier) {
            const st = await this.getLicenseStatus();
            return {
                success: false,
                status: st,
                message: 'Invalid license key format. Expected ADM-xxxx-xxxx-xxxx, DEV-xxxx-xxxx-xxxx, or USER-xxxx-xxxx-xxxx.'
            };
        }
        if (!user) {
            const st = await this.getLicenseStatus();
            return { success: false, status: st, message: 'Username is required.' };
        }
        if (tier !== 'admin' && !password) {
            const st = await this.getLicenseStatus();
            return { success: false, status: st, message: 'Password is required for USER and DEV licenses.' };
        }

        try {
            const payload: Record<string, string> = {
                license_key: key,
                product_id: PRODUCT_ID,
                username: user,
                hwid,
                machine_name: os.hostname(),
                platform: `${os.platform()}-${os.arch()}`,
                app_version: '0.1.0'
            };
            if (tier !== 'admin') {
                payload.password = password;
            }

            const resp = await fetch(`${LICENSOR_BASE_URL}/api/v1/license/activate`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const data = (await resp.json()) as {
                success?: boolean;
                expires_at?: string | null;
                message?: string;
                error?: string;
            };

            if (!resp.ok || !data.success) {
                const st = await this.getLicenseStatus();
                return {
                    success: false,
                    status: st,
                    message: data.error || data.message || `Activation failed (HTTP ${resp.status})`
                };
            }

            await this.writePaidLicense({
                licenseKey: key,
                username: user,
                tier,
                expiresAt: data.expires_at ?? null,
                activatedAt: new Date().toISOString()
            });

            const updated = await this.getLicenseStatus();
            return {
                success: true,
                status: updated,
                message: `Activated ${tier.toUpperCase()} license for ${user}.`
            };
        } catch (err) {
            const st = await this.getLicenseStatus();
            return {
                success: false,
                status: st,
                message: `Licensor unreachable: ${err instanceof Error ? err.message : String(err)}`
            };
        }
    }

    async removeLicense(): Promise<LicenseActionResult> {
        const paid = await this.readPaidLicense();
        const hwid = this.computeHwid();
        if (paid) {
            try {
                await fetch(`${LICENSOR_BASE_URL}/api/v1/license/deactivate`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        license_key: paid.licenseKey,
                        product_id: PRODUCT_ID,
                        hwid,
                        username: paid.username
                    })
                });
            } catch {
                // Best-effort remote deactivation
            }
            await this.deleteRegValue('PaidLicense');
        }
        const status = await this.getLicenseStatus();
        return {
            success: true,
            status,
            message: 'Paid license removed. Reverted to Trial status.'
        };
    }

    private parseTierFromKey(key: string): 'admin' | 'dev' | 'user' | undefined {
        if (/^ADM-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) {
            return 'admin';
        }
        if (/^DEV-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) {
            return 'dev';
        }
        if (/^USER-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(key)) {
            return 'user';
        }
        return undefined;
    }

    private async ensureTrialStart(): Promise<string> {
        const existing = await this.readRegValue('TrialStart');
        if (existing) {
            return existing;
        }
        const now = new Date().toISOString();
        await this.writeRegValue('TrialStart', now);
        return now;
    }

    private calcTrialDaysLeft(startIso: string): number {
        const startMs = new Date(startIso).getTime();
        if (Number.isNaN(startMs)) {
            return 0;
        }
        const elapsedDays = Math.floor((Date.now() - startMs) / (1000 * 60 * 60 * 24));
        return Math.max(0, TRIAL_DAYS - elapsedDays);
    }

    private async readPaidLicense(): Promise<StoredPaidLicense | undefined> {
        const raw = await this.readRegValue('PaidLicense');
        if (!raw) {
            return undefined;
        }
        try {
            return JSON.parse(raw) as StoredPaidLicense;
        } catch {
            return undefined;
        }
    }

    private async writePaidLicense(data: StoredPaidLicense): Promise<void> {
        await this.writeRegValue('PaidLicense', JSON.stringify(data));
    }

    private encrypt(plaintext: string): string {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', this.derivedKey, iv);
        const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
        const tag = cipher.getAuthTag();
        return `${iv.toString('base64')}:${tag.toString('base64')}:${enc.toString('base64')}`;
    }

    private decrypt(payload: string): string {
        const [ivB64, tagB64, dataB64] = payload.split(':');
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            this.derivedKey,
            Buffer.from(ivB64, 'base64')
        );
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        return Buffer.concat([
            decipher.update(Buffer.from(dataB64, 'base64')),
            decipher.final()
        ]).toString('utf8');
    }

    private async writeRegValue(name: string, plaintext: string): Promise<void> {
        const encrypted = this.encrypt(plaintext);
        if (process.platform === 'win32') {
            await execFileAsync(
                'reg.exe',
                ['add', REG_LICENSE_PATH, '/v', name, '/t', 'REG_SZ', '/d', encrypted, '/f'],
                { windowsHide: true }
            );
            return;
        }
        const file = this.getPosixFile();
        const data = this.readPosixFile(file);
        data[name] = encrypted;
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
    }

    private async readRegValue(name: string): Promise<string | undefined> {
        if (process.platform === 'win32') {
            try {
                const { stdout } = await execFileAsync(
                    'reg.exe',
                    ['query', REG_LICENSE_PATH, '/v', name],
                    { windowsHide: true }
                );
                const match = stdout.match(/REG_SZ\s+([^\r\n]+)/);
                return match ? this.decrypt(match[1].trim()) : undefined;
            } catch {
                return undefined;
            }
        }
        const data = this.readPosixFile(this.getPosixFile());
        return data[name] ? this.decrypt(data[name]) : undefined;
    }

    private async deleteRegValue(name: string): Promise<void> {
        if (process.platform === 'win32') {
            try {
                await execFileAsync(
                    'reg.exe',
                    ['delete', REG_LICENSE_PATH, '/v', name, '/f'],
                    { windowsHide: true }
                );
            } catch {
                // Ignore if missing
            }
            return;
        }
        const file = this.getPosixFile();
        const data = this.readPosixFile(file);
        delete data[name];
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
    }

    private getPosixFile(): string {
        return path.join(os.homedir(), '.thoth', 'license.enc.json');
    }

    private readPosixFile(file: string): Record<string, string> {
        if (!fs.existsSync(file)) {
            return {};
        }
        try {
            return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string>;
        } catch {
            return {};
        }
    }
}
