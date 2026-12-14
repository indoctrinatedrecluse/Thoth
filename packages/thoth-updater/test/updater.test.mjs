import test from 'node:test';
import assert from 'node:assert/strict';
import { compareSemver } from '../lib/common/semver.js';

test('compareSemver detects newer releases and handles v-prefixes', () => {
    assert.equal(compareSemver('0.2.0', '0.1.0') > 0, true);
    assert.equal(compareSemver('v0.1.1', '0.1.0') > 0, true);
    assert.equal(compareSemver('1.0.0', '0.9.9') > 0, true);
    assert.equal(compareSemver('0.1.0', '0.1.0'), 0);
    assert.equal(compareSemver('0.1.0', '0.2.0') < 0, true);
});
