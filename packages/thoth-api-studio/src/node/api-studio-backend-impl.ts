import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { injectable } from '@theia/core/shared/inversify';
import {
    ApiEnvironment,
    ApiRequestSpec,
    ApiResponseResult,
    ApiStudioWorkspaceData,
    ThothApiStudioBackendService
} from '../common/api-studio-protocol';
import {
    buildCurlCommand,
    buildResolvedRequest,
    parseSetCookieHeaders
} from '../common/api-studio-helpers';

@injectable()
export class ThothApiStudioBackendImpl implements ThothApiStudioBackendService {
    private getStoragePath(): string {
        const base = process.platform === 'win32'
            ? (process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'))
            : os.homedir();
        const dir = path.join(base, process.platform === 'win32' ? 'Thoth' : '.thoth', '.ApiStudio');
        fs.mkdirSync(dir, { recursive: true });
        return path.join(dir, 'studio-data.json');
    }

    private createDefaultData(): ApiStudioWorkspaceData {
        return {
            activeEnvironmentId: 'env-local',
            environments: [
                {
                    id: 'env-local',
                    name: 'Local Dev',
                    variables: [
                        { id: 'v1', key: 'baseUrl', value: 'http://localhost:8080', enabled: true },
                        { id: 'v2', key: 'token', value: '', enabled: true }
                    ]
                }
            ],
            collections: [
                {
                    id: 'col-starter',
                    name: 'Thoth Starter Collection',
                    requests: [
                        {
                            id: 'req-health',
                            name: 'Spring / Local Health Check',
                            method: 'GET',
                            url: '{{baseUrl}}/actuator/health',
                            params: [],
                            headers: [{ id: 'h1', key: 'Accept', value: 'application/json', enabled: true }],
                            auth: { mode: 'none' },
                            bodyMode: 'none',
                            bodyText: '',
                            formRows: []
                        }
                    ]
                }
            ],
            history: []
        };
    }

    async loadStudioData(): Promise<ApiStudioWorkspaceData> {
        const file = this.getStoragePath();
        if (!fs.existsSync(file)) {
            const initial = this.createDefaultData();
            await this.saveStudioData(initial);
            return initial;
        }
        try {
            return JSON.parse(fs.readFileSync(file, 'utf8')) as ApiStudioWorkspaceData;
        } catch {
            return this.createDefaultData();
        }
    }

    async saveStudioData(data: ApiStudioWorkspaceData): Promise<void> {
        fs.writeFileSync(this.getStoragePath(), JSON.stringify(data, null, 2), 'utf8');
    }

    async buildCurlPreview(request: ApiRequestSpec, environment?: ApiEnvironment): Promise<string> {
        try {
            const resolved = buildResolvedRequest(request, environment);
            return buildCurlCommand(request.method, resolved.url, resolved.headers, resolved.body);
        } catch (err) {
            return `# Invalid URL: ${err instanceof Error ? err.message : String(err)}`;
        }
    }

    async executeRequest(request: ApiRequestSpec, environment?: ApiEnvironment): Promise<ApiResponseResult> {
        let resolved: { url: string; headers: Record<string, string>; body: string | undefined };
        try {
            resolved = buildResolvedRequest(request, environment);
        } catch (err) {
            return {
                status: 0,
                statusText: 'Invalid URL',
                durationMs: 0,
                sizeBytes: 0,
                headers: {},
                cookies: [],
                body: '',
                resolvedUrl: request.url,
                curlCommand: '',
                error: err instanceof Error ? err.message : String(err)
            };
        }

        const curlCommand = buildCurlCommand(request.method, resolved.url, resolved.headers, resolved.body);
        const start = performance.now();

        try {
            const res = await fetch(resolved.url, {
                method: request.method,
                headers: resolved.headers,
                body: resolved.body
            });
            const buf = Buffer.from(await res.arrayBuffer());
            const bodyText = buf.toString('utf8');
            const headers: Record<string, string> = {};
            res.headers.forEach((v, k) => { headers[k] = v; });

            const setCookies = typeof res.headers.getSetCookie === 'function'
                ? res.headers.getSetCookie()
                : (headers['set-cookie'] ? [headers['set-cookie']] : []);

            return {
                status: res.status,
                statusText: res.statusText,
                durationMs: Math.round(performance.now() - start),
                sizeBytes: buf.byteLength,
                headers,
                cookies: parseSetCookieHeaders(setCookies),
                body: bodyText,
                resolvedUrl: resolved.url,
                curlCommand
            };
        } catch (err) {
            return {
                status: 0,
                statusText: 'Network Error',
                durationMs: Math.round(performance.now() - start),
                sizeBytes: 0,
                headers: {},
                cookies: [],
                body: '',
                resolvedUrl: resolved.url,
                curlCommand,
                error: err instanceof Error ? err.message : String(err)
            };
        }
    }
}
