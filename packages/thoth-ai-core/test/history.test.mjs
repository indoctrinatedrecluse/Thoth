import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildContextHistoryWindow,
    enforceChatLengthLimits,
    MAX_CHAT_MESSAGES,
    MAX_CONTEXT_MESSAGES
} from '../lib/common/chat-history-limits.js';

test('enforceChatLengthLimits truncates oldest half when exceeding message limit', () => {
    const messages = Array.from({ length: MAX_CHAT_MESSAGES + 4 }, (_, i) => ({
        id: `m-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `message ${i}`,
        timestamp: new Date().toISOString()
    }));

    const result = enforceChatLengthLimits({
        id: 'chat-1',
        namespace: 'aichat',
        workspaceKey: 'ws',
        title: 'Test',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        archived: false,
        truncatedCount: 0,
        messages
    });

    assert.ok(result.messages.length <= MAX_CHAT_MESSAGES);
    assert.ok(result.truncatedCount > 0);
    assert.equal(result.messages[result.messages.length - 1].id, `m-${MAX_CHAT_MESSAGES + 3}`);
});

test('buildContextHistoryWindow caps context messages for token efficiency', () => {
    const messages = Array.from({ length: 30 }, (_, i) => ({
        id: `m-${i}`,
        role: i % 2 === 0 ? 'user' : 'assistant',
        content: `short msg ${i}`,
        timestamp: new Date().toISOString()
    }));

    const window = buildContextHistoryWindow(messages);
    assert.equal(window.length, MAX_CONTEXT_MESSAGES);
    assert.equal(window[0].content, `short msg ${30 - MAX_CONTEXT_MESSAGES}`);
});

import { computeLineDiff } from '../lib/common/line-diff.js';

test('computeLineDiff calculates added, removed, and context lines', () => {
    const diff = computeLineDiff('a\nb\nc', 'a\nb2\nc\nd');
    assert.equal(diff.addedCount, 2);
    assert.equal(diff.removedCount, 1);
    assert.ok(diff.lines.some(l => l.kind === 'removed' && l.text === 'b'));
    assert.ok(diff.lines.some(l => l.kind === 'added' && l.text === 'b2'));
    assert.ok(diff.lines.some(l => l.kind === 'added' && l.text === 'd'));
});
