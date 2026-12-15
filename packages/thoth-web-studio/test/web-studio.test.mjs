import assert from 'node:assert/strict';
import test from 'node:test';
import {
    convertJavaDtoToTypeScript,
    parseNodeTapOutput,
    parseSurefireXml,
    scanSourceForEndpoints
} from '../lib/common/web-studio-parsers.js';

test('scanSourceForEndpoints extracts Spring Boot and Express routes', () => {
    const javaSrc = `
@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    @GetMapping("/{id}")
    public UserDto getUser() { return null; }

    @PostMapping
    public UserDto createUser() { return null; }
}`;
    const javaEndpoints = scanSourceForEndpoints('UserController.java', javaSrc);
    assert.equal(javaEndpoints.length, 2);
    assert.equal(javaEndpoints[0].method, 'GET');
    assert.equal(javaEndpoints[0].path, '/api/v1/users/{id}');
    assert.equal(javaEndpoints[1].method, 'POST');
    assert.equal(javaEndpoints[1].path, '/api/v1/users');

    const jsSrc = `app.get('/health', (req, res) => res.json({ ok: true }));`;
    const jsEndpoints = scanSourceForEndpoints('server.ts', jsSrc);
    assert.equal(jsEndpoints.length, 1);
    assert.equal(jsEndpoints[0].method, 'GET');
    assert.equal(jsEndpoints[0].path, '/health');
});

test('convertJavaDtoToTypeScript generates TS interface and fetch helper', () => {
    const tsCode = convertJavaDtoToTypeScript('public record OrderDto(Long id, String customer, boolean paid, List<String> items) {}');
    assert.match(tsCode, /export interface OrderDto/);
    assert.match(tsCode, /id: number;/);
    assert.match(tsCode, /customer: string;/);
    assert.match(tsCode, /paid: boolean;/);
    assert.match(tsCode, /items: string\[\];/);
    assert.match(tsCode, /export async function fetchOrderDto/);
});

test('parseSurefireXml and parseNodeTapOutput parse pass/fail/skip results', () => {
    const xml = `<testsuite><testcase classname="AppTest" name="loads" time="0.12"/><testcase classname="AppTest" name="fails" time="0.05"><failure message="boom">trace</failure></testcase></testsuite>`;
    const javaCases = parseSurefireXml(xml);
    assert.equal(javaCases.length, 2);
    assert.equal(javaCases[0].status, 'passed');
    assert.equal(javaCases[1].status, 'failed');
    assert.equal(javaCases[1].errorMessage, 'boom');

    const tapCases = parseNodeTapOutput('ok 1 - passes\nnot ok 2 - breaks\n');
    assert.equal(tapCases.length, 2);
    assert.equal(tapCases[0].status, 'passed');
    assert.equal(tapCases[1].status, 'failed');
});
