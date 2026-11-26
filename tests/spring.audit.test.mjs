import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validateAuditResults } from './spring.runtime.mjs';
test('OSV errors or malformed results never masquerade as a clean graph', () => {
  for (const item of [null, [], 'bad', { error: 'query failed' }, { vulns: {} }, { vulns: [null] }, { next_page_token: 'more' }]) assert.throws(() => validateAuditResults({ results: [item] }, ['package']));
  assert.throws(() => validateAuditResults({ error: 'failed' }, ['package']));
  assert.throws(() => validateAuditResults({ results: [] }, ['package']));
  validateAuditResults({ results: [{}] }, ['package']);
  validateAuditResults({ results: [{ vulns: [] }] }, ['package']);
});
