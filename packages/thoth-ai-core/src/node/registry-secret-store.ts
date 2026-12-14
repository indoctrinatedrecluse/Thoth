import * as crypto from 'crypto';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);
const REG_KEY_PATH = 'HKCU\\Software\\ThothIDE\\Secrets';

export class RegistrySecretStore {
    private readonly derivedKey: Buffer;

    constructor() {
        const material = `${os.hostname()}:${os.userInfo().username}:thoth-ide-secret-v1`;
        this.derivedKey = crypto.scryptSync(material, 'thoth-obsidian-salt', 32);
    }

    encrypt(plaintext: string): string {
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', this.derivedKey, iv);
        const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
        const tag = cipher.getAuthTag();
        return `${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
    }

    decrypt(payload: string): string {
        const parts = payload.split(':');
        if (parts.length !== 3) {
            throw new Error('Malformed encrypted payload');
        }
        const iv = Buffer.from(parts[0], 'base64');
        const tag = Buffer.from(parts[1], 'base64');
        const data = Buffer.from(parts[2], 'base64');
        const decipher = crypto.createDecipheriv('aes-256-gcm', this.derivedKey, iv);
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    }

    async setSecret(name: string, plaintext: string): Promise<void> {
        const encrypted = this.encrypt(plaintext);
        if (process.platform === 'win32') {
            await execFileAsync(
                'reg.exe',
                ['add', REG_KEY_PATH, '/v', name, '/t', 'REG_SZ', '/d', encrypted, '/f'],
                { windowsHide: true }
            );
            return;
        }
        const store = this.readPosixStore();
        store[name] = encrypted;
        this.writePosixStore(store);
    }

    async getSecret(name: string): Promise<string | undefined> {
        if (process.platform === 'win32') {
            try {
                const { stdout } = await execFileAsync(
                    'reg.exe',
                    ['query', REG_KEY_PATH, '/v', name],
                    { windowsHide: true }
                );
                const match = stdout.match(/REG_SZ\s+([^\r\n]+)/);
                if (!match) {
                    return undefined;
                }
                return this.decrypt(match[1].trim());
            } catch {
                return undefined;
            }
        }
        const store = this.readPosixStore();
        return store[name] ? this.decrypt(store[name]) : undefined;
    }

    async deleteSecret(name: string): Promise<void> {
        if (process.platform === 'win32') {
            try {
                await execFileAsync(
                    'reg.exe',
                    ['delete', REG_KEY_PATH, '/v', name, '/f'],
                    { windowsHide: true }
                );
            } catch {
                // Key may not exist
            }
            return;
        }
        const store = this.readPosixStore();
        delete store[name];
        this.writePosixStore(store);
    }

    private getPosixStorePath(): string {
        return path.join(os.homedir(), '.thoth', 'secrets.enc.json');
    }

    private readPosixStore(): Record<string, string> {
        const file = this.getPosixStorePath();
        if (!fs.existsSync(file)) {
            return {};
        }
        try {
            return JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, string>;
        } catch {
            return {};
        }
    }

    private writePosixStore(data: Record<string, string>): void {
        const file = this.getPosixStorePath();
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 });
    }
}
