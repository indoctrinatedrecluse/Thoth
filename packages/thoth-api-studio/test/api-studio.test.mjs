import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildCurlCommand,
    buildResolvedRequest,
    interpolateVariables,
    parseSetCookieHeaders
} from '../lib/common/api-studio-helpers.js';

const env = {
    id: 'env-1',
    name: 'Dev',
    variables: [
        { id: '1', key: 'baseUrl', value: 'https://api.thoth.dev', enabled: true },
        { id: '2', key: 'token', value: 'secret-jwt', enabled: true }
    ]
};

test('interpolateVariables and buildResolvedRequest handle env vars, query params, and bearer auth', () => {
    assert.equal(interpolateVariables('{{baseUrl}}/v1/items', env), 'https://api.thoth.dev/v1/items');

    const resolved = buildResolvedRequest(
        {
            id: 'r1',
            name: 'Get Items',
            method: 'POST',
            url: '{{baseUrl}}/v1/items',
            params: [{ id: 'p1', key: 'limit', value: '25', enabled: true }],
            headers: [],
            auth: { mode: 'bearer', bearerToken: '{{token}}' },
            bodyMode: 'json',
            bodyText: '{"ok":true}',
            formRows: []
        },
        env
    );

    assert.equal(resolved.url, 'https://api.thoth.dev/v1/items?limit=25');
    assert.equal(resolved.headers['Authorization'], 'Bearer secret-jwt');
    assert.equal(resolved.headers['Content-Type'], 'application/json');
    assert.equal(resolved.body, '{"ok":true}');

    const curl = buildCurlCommand('POST', resolved.url, resolved.headers, resolved.body);
    assert.match(curl, /curl -X POST/);
    assert.match(curl, /Bearer secret-jwt/);
});

test('parseSetCookieHeaders extracts cookie name, value, and attributes', () => {
    const cookies = parseSetCookieHeaders(['sid=abc123; Path=/; HttpOnly; Secure']);
    assert.equal(cookies.length, 1);
    assert.equal(cookies[0].name, 'sid');
    assert.equal(cookies[0].value, 'abc123');
    assert.equal(cookies[0].attributes, 'Path=/; HttpOnly; Secure');
});
