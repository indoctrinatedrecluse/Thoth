import {
    ApiEnvironment,
    ApiRequestSpec,
    ParsedCookie
} from './api-studio-protocol';

export function interpolateVariables(input: string, env?: ApiEnvironment): string {
    if (!input || !env) {
        return input;
    }
    const map = new Map<string, string>();
    for (const row of env.variables) {
        if (row.enabled && row.key.trim()) {
            map.set(row.key.trim(), row.value);
        }
    }
    return input.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (_m, varName: string) => {
        return map.has(varName) ? map.get(varName)! : `{{${varName}}}`;
    });
}

export function buildResolvedRequest(
    request: ApiRequestSpec,
    env?: ApiEnvironment
): {
    url: string;
    headers: Record<string, string>;
    body: string | undefined;
} {
    let rawUrl = interpolateVariables(request.url.trim(), env);
    if (rawUrl && !/^https?:\/\//i.test(rawUrl)) {
        rawUrl = `http://${rawUrl}`;
    }

    const parsedUrl = new URL(rawUrl || 'http://localhost');
    for (const p of request.params) {
        if (p.enabled && p.key.trim()) {
            parsedUrl.searchParams.set(
                interpolateVariables(p.key.trim(), env),
                interpolateVariables(p.value, env)
            );
        }
    }

    const headers: Record<string, string> = {};
    for (const h of request.headers) {
        if (h.enabled && h.key.trim()) {
            headers[interpolateVariables(h.key.trim(), env)] = interpolateVariables(h.value, env);
        }
    }

    // Auth injection
    const auth = request.auth;
    if (auth.mode === 'bearer' && auth.bearerToken) {
        headers['Authorization'] = `Bearer ${interpolateVariables(auth.bearerToken, env)}`;
    } else if (auth.mode === 'basic') {
        const user = interpolateVariables(auth.basicUser ?? '', env);
        const pass = interpolateVariables(auth.basicPass ?? '', env);
        const encoded = Buffer.from(`${user}:${pass}`, 'utf8').toString('base64');
        headers['Authorization'] = `Basic ${encoded}`;
    } else if (auth.mode === 'apikey' && auth.apiKeyName && auth.apiKeyValue) {
        const k = interpolateVariables(auth.apiKeyName, env);
        const v = interpolateVariables(auth.apiKeyValue, env);
        if (auth.apiKeyIn === 'query') {
            parsedUrl.searchParams.set(k, v);
        } else {
            headers[k] = v;
        }
    }

    let body: string | undefined;
    if (!['GET', 'HEAD'].includes(request.method)) {
        if (request.bodyMode === 'json') {
            body = interpolateVariables(request.bodyText, env);
            if (!Object.keys(headers).some(k => k.toLowerCase() === 'content-type')) {
                headers['Content-Type'] = 'application/json';
            }
        } else if (request.bodyMode === 'raw') {
            body = interpolateVariables(request.bodyText, env);
        } else if (request.bodyMode === 'urlencoded') {
            const sp = new URLSearchParams();
            for (const r of request.formRows) {
                if (r.enabled && r.key.trim()) {
                    sp.append(interpolateVariables(r.key.trim(), env), interpolateVariables(r.value, env));
                }
            }
            body = sp.toString();
            if (!Object.keys(headers).some(k => k.toLowerCase() === 'content-type')) {
                headers['Content-Type'] = 'application/x-www-form-urlencoded';
            }
        }
    }

    return { url: parsedUrl.toString(), headers, body };
}

export function buildCurlCommand(
    method: string,
    url: string,
    headers: Record<string, string>,
    body?: string
): string {
    const parts = [`curl -X ${method} "${url.replace(/"/g, '\\"')}"`];
    for (const [k, v] of Object.entries(headers)) {
        parts.push(`  -H "${k.replace(/"/g, '\\"')}: ${v.replace(/"/g, '\\"')}"`);
    }
    if (body !== undefined && body.length > 0) {
        parts.push(`  -d '${body.replace(/'/g, "'\\''")}'`);
    }
    return parts.join(' \\\n');
}

export function parseSetCookieHeaders(rawCookies: string[]): ParsedCookie[] {
    return rawCookies.map(line => {
        const parts = line.split(';').map(p => p.trim());
        const first = parts[0] ?? '';
        const eqIdx = first.indexOf('=');
        const name = eqIdx >= 0 ? first.slice(0, eqIdx) : first;
        const value = eqIdx >= 0 ? first.slice(eqIdx + 1) : '';
        return {
            name,
            value,
            attributes: parts.slice(1).join('; ')
        };
    });
}
