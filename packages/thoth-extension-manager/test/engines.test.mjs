import test from 'node:test';
import assert from 'node:assert/strict';
import { ConflictResolutionEngine } from '../lib/common/conflict-resolution-engine.js';
import { ThothLicenseGateService } from '../lib/common/license-gate.js';

test('ConflictResolutionEngine detects overlapping parser rules and respects manual overrides', () => {
    const engine = new ConflictResolutionEngine();
    const records = [
        {
            manifest: {
                id: '@thoth/lang-java',
                name: 'Thoth Java',
                description: 'Monarch',
                kind: 'language',
                source: 'thoth-builtin',
                version: '0.1.0',
                parserRules: [
                    { ruleId: 'r1', languageId: 'java', fileExtensions: ['.java'], parserMode: 'monarch', priority: 100 }
                ]
            },
            status: 'active'
        },
        {
            manifest: {
                id: 'redhat.java',
                name: 'Red Hat Java',
                description: 'LSP',
                kind: 'language',
                source: 'open-vsx',
                version: '1.0.0',
                parserRules: [
                    { ruleId: 'r2', languageId: 'java', fileExtensions: ['.java'], parserMode: 'lsp', priority: 200 }
                ]
            },
            status: 'active'
        }
    ];

    const initial = engine.analyze(records);
    assert.equal(initial.length, 1);
    assert.equal(initial[0].winnerExtensionId, 'redhat.java');
    assert.equal(initial[0].strategy, 'priority');
    assert.equal(initial[0].hasDifferentParserModes, true);

    engine.setPreferredExtension('.java', '@thoth/lang-java');
    const overridden = engine.analyze(records);
    assert.equal(overridden[0].winnerExtensionId, '@thoth/lang-java');
    assert.equal(overridden[0].strategy, 'manual-override');

    engine.clearPreferredExtension('.java');
    const cleared = engine.analyze(records);
    assert.equal(cleared[0].winnerExtensionId, 'redhat.java');
});

test('ThothLicenseGateService blocks pro extensions until entitlement is granted', () => {
    const gate = new ThothLicenseGateService();
    assert.equal(gate.checkEntitlement({ tier: 'free' }).allowed, true);

    const blocked = gate.checkEntitlement({ tier: 'pro', featureKey: 'thoth.profiler' });
    assert.equal(blocked.allowed, false);

    gate.grantEntitlement('thoth.profiler');
    assert.equal(gate.checkEntitlement({ tier: 'pro', featureKey: 'thoth.profiler' }).allowed, true);

    gate.revokeEntitlement('thoth.profiler');
    assert.equal(gate.checkEntitlement({ tier: 'pro', featureKey: 'thoth.profiler' }).allowed, false);
});
