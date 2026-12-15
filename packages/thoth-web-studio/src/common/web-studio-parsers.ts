import {
    DiscoveredEndpoint,
    TestCaseResult
} from './web-studio-protocol';

/**
 * Scans Java (Spring Boot / JAX-RS) and JS/TS (Express / Fastify / Next.js App Router)
 * source text for HTTP endpoints.
 */
export function scanSourceForEndpoints(filePath: string, content: string): DiscoveredEndpoint[] {
    const endpoints: DiscoveredEndpoint[] = [];
    const lines = content.split(/\r?\n/);
    const lower = filePath.toLowerCase();

    if (lower.endsWith('.java')) {
        let basePrefix = '';
        const classReqMatch = content.match(/@RequestMapping\s*\(\s*(?:value\s*=\s*)?["']([^"']+)["']/);
        if (classReqMatch) {
            basePrefix = classReqMatch[1].replace(/\/+$/, '');
        }

        const springMap: Array<{ regex: RegExp; method: DiscoveredEndpoint['method'] }> = [
            { regex: /@GetMapping\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']*)["']|\(\s*\))?/, method: 'GET' },
            { regex: /@PostMapping\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']*)["']|\(\s*\))?/, method: 'POST' },
            { regex: /@PutMapping\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']*)["']|\(\s*\))?/, method: 'PUT' },
            { regex: /@DeleteMapping\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']*)["']|\(\s*\))?/, method: 'DELETE' },
            { regex: /@PatchMapping\s*(?:\(\s*(?:value\s*=\s*|path\s*=\s*)?["']([^"']*)["']|\(\s*\))?/, method: 'PATCH' }
        ];

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            for (const { regex, method } of springMap) {
                const m = line.match(regex);
                if (m && line.includes('@')) {
                    const sub = m[1] ?? '';
                    const fullPath = normalizeRoutePath(basePrefix, sub);
                    const nextLine = (lines[i + 1] ?? '') + ' ' + (lines[i + 2] ?? '');
                    const fnMatch = nextLine.match(/\b([A-Za-z_][A-Za-z0-9_]*)\s*\(/);
                    endpoints.push({
                        method,
                        path: fullPath,
                        sourceFile: filePath,
                        line: i + 1,
                        framework: 'spring',
                        handlerName: fnMatch?.[1] ?? 'handler'
                    });
                }
            }
        }
        return endpoints;
    }

    // JS / TS Express / Fastify / Next.js Route Handlers
    for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const expressMatch = line.match(/\b(?:app|router|fastify)\.(get|post|put|delete|patch|all)\s*\(\s*['"`]([^'"`]+)['"`]/i);
        if (expressMatch) {
            endpoints.push({
                method: expressMatch[1].toUpperCase() as DiscoveredEndpoint['method'],
                path: expressMatch[2],
                sourceFile: filePath,
                line: i + 1,
                framework: 'express',
                handlerName: `${expressMatch[1].toLowerCase()}(${expressMatch[2]})`
            });
            continue;
        }

        const nextMatch = line.match(/export\s+(?:async\s+)?function\s+(GET|POST|PUT|DELETE|PATCH)\b/);
        if (nextMatch) {
            const normalized = filePath.replace(/\\/g, '/');
            const appIdx = normalized.indexOf('/app/api/');
            const routePath = appIdx >= 0
                ? normalized.slice(appIdx + 4).replace(/\/route\.(ts|tsx|js|jsx)$/i, '')
                : '/api/route';
            endpoints.push({
                method: nextMatch[1] as DiscoveredEndpoint['method'],
                path: routePath || '/api',
                sourceFile: filePath,
                line: i + 1,
                framework: 'nextjs',
                handlerName: nextMatch[1]
            });
        }
    }

    return endpoints;
}

function normalizeRoutePath(prefix: string, sub: string): string {
    const cleanSub = sub.startsWith('/') ? sub : (sub ? `/${sub}` : '');
    const combined = `${prefix}${cleanSub}`;
    return combined || '/';
}

/**
 * Converts a Java class or record DTO into a TypeScript interface + typed fetch() helper.
 */
export function convertJavaDtoToTypeScript(javaSource: string, baseUrl = 'http://localhost:8080/api'): string {
    const classMatch = javaSource.match(/\b(?:class|record)\s+([A-Za-z_][A-Za-z0-9_]*)(?:\s*\(([^)]*)\))?/);
    const typeName = classMatch?.[1] ?? 'JavaDto';
    const fields: Array<{ name: string; tsType: string }> = [];

    if (classMatch?.[2]) {
        // Java record components: record UserDto(Long id, String name, boolean active)
        for (const raw of classMatch[2].split(',')) {
            const parts = raw.trim().split(/\s+/);
            if (parts.length >= 2) {
                fields.push({
                    name: parts[parts.length - 1],
                    tsType: mapJavaTypeToTs(parts.slice(0, -1).join(' '))
                });
            }
        }
    } else {
        const fieldRegex = /(?:private|public|protected)?\s*(?:final\s+)?([A-Za-z0-9_<>,\s\[\]\.?]+?)\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*(?:=|;)/g;
        let m: RegExpExecArray | null;
        while ((m = fieldRegex.exec(javaSource)) !== null) {
            const javaType = m[1].trim();
            const fieldName = m[2].trim();
            if (!['class', 'record', 'return', 'new', 'package', 'import'].includes(javaType)) {
                fields.push({ name: fieldName, tsType: mapJavaTypeToTs(javaType) });
            }
        }
    }

    const interfaceBody = fields.length > 0
        ? fields.map(f => `    ${f.name}: ${f.tsType};`).join('\n')
        : '    [key: string]: unknown;';

    const cleanBase = baseUrl.replace(/\/+$/, '');
    return [
        `export interface ${typeName} {`,
        interfaceBody,
        `}`,
        '',
        `export async function fetch${typeName}(path: string, init?: RequestInit): Promise<${typeName}> {`,
        `    const res = await fetch(\`${cleanBase}\${path}\`, {`,
        `        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },`,
        `        ...init`,
        `    });`,
        `    if (!res.ok) throw new Error(\`HTTP \${res.status}: \${res.statusText}\`);`,
        `    return res.json() as Promise<${typeName}>;`,
        `}`
    ].join('\n');
}

function mapJavaTypeToTs(javaType: string): string {
    const t = javaType.trim();
    if (/^(String|UUID|LocalDate|LocalDateTime|Instant|BigDecimal|char|Character)$/i.test(t)) {
        return 'string';
    }
    if (/^(int|Integer|long|Long|double|Double|float|Float|short|Short|byte|Byte|Number)$/.test(t)) {
        return 'number';
    }
    if (/^(boolean|Boolean)$/.test(t)) {
        return 'boolean';
    }
    const listMatch = t.match(/^(?:List|Set|Collection|Iterable)<(.+)>$/);
    if (listMatch) {
        return `${mapJavaTypeToTs(listMatch[1])}[]`;
    }
    if (t.endsWith('[]')) {
        return `${mapJavaTypeToTs(t.slice(0, -2))}[]`;
    }
    const mapMatch = t.match(/^Map<[^,]+,\s*(.+)>$/);
    if (mapMatch) {
        return `Record<string, ${mapJavaTypeToTs(mapMatch[1])}>`;
    }
    const optMatch = t.match(/^Optional<(.+)>$/);
    if (optMatch) {
        return `${mapJavaTypeToTs(optMatch[1])} | null`;
    }
    return 'unknown';
}

/**
 * Parses JUnit / Maven Surefire XML report into TestCaseResult[].
 */
export function parseSurefireXml(xml: string, fallbackSuite = 'JavaSuite'): TestCaseResult[] {
    const results: TestCaseResult[] = [];
    const tcRegex = /<testcase\s+([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g;
    let m: RegExpExecArray | null;
    while ((m = tcRegex.exec(xml)) !== null) {
        const attrs = m[1];
        const body = m[2] ?? '';
        const name = attrValue(attrs, 'name') ?? 'unknownTest';
        const classname = attrValue(attrs, 'classname') ?? fallbackSuite;
        const timeSec = parseFloat(attrValue(attrs, 'time') ?? '0');

        let status: TestCaseResult['status'] = 'passed';
        let errorMessage: string | undefined;
        if (/<skipped\b/.test(body)) {
            status = 'skipped';
        } else {
            const failMatch = body.match(/<(?:failure|error)\b([^>]*)>([\s\S]*?)<\/(?:failure|error)>/);
            if (failMatch) {
                status = 'failed';
                const msgAttr = attrValue(failMatch[1], 'message');
                errorMessage = (msgAttr || failMatch[2] || 'Test failed').trim().slice(0, 400);
            }
        }
        results.push({
            name,
            suite: classname,
            status,
            durationMs: Math.round((isNaN(timeSec) ? 0 : timeSec) * 1000),
            errorMessage
        });
    }
    return results;
}

function attrValue(attrs: string, name: string): string | undefined {
    const m = attrs.match(new RegExp(`${name}="([^"]*)"`));
    return m?.[1];
}

/**
 * Parses `node --test` TAP output into TestCaseResult[].
 */
export function parseNodeTapOutput(output: string): TestCaseResult[] {
    const results: TestCaseResult[] = [];
    for (const line of output.split(/\r?\n/)) {
        const m = line.match(/^\s*(ok|not ok)\s+\d+\s+-\s+(.+?)(?:\s+#\s+(SKIP|TODO).*)?$/);
        if (m) {
            const isOk = m[1] === 'ok';
            const isSkipped = Boolean(m[3]);
            results.push({
                name: m[2].trim(),
                suite: 'node:test',
                status: isSkipped ? 'skipped' : (isOk ? 'passed' : 'failed')
            } as TestCaseResult);
        }
    }
    return results;
}
