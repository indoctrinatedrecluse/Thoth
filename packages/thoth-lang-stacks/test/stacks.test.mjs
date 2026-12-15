import assert from 'node:assert/strict';
import test from 'node:test';
import { STACK_SNIPPETS } from '../lib/common/stack-snippets.js';

test('STACK_SNIPPETS provides coverage for Java and JS frontend/backend stacks', () => {
    const stacks = new Set(STACK_SNIPPETS.map(s => s.stack));
    for (const expected of [
        'Spring Boot',
        'Jakarta EE / JAX-RS',
        'Quarkus / Micronaut',
        'JSP / Thymeleaf',
        'Maven / Gradle',
        'React',
        'Next.js',
        'Vue 3',
        'Angular',
        'Svelte',
        'Express / Fastify',
        'NestJS',
        'Prisma',
        'GraphQL'
    ]) {
        assert.ok(stacks.has(expected), `Missing stack snippets for ${expected}`);
    }
    assert.ok(STACK_SNIPPETS.length >= 18);
});
