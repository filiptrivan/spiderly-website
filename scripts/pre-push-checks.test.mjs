// The TypeScript check of .pre-push-checks.json. No other check type-checks the site before it
// lands, so a row with no push `command` lets a type error reach develop.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const manifest = JSON.parse(readFileSync(new URL('../.pre-push-checks.json', import.meta.url), 'utf8'));

test('a fast row runs tsc --noEmit by its push command', () => {
  const types = manifest.checks.find(({ command }) => /\btsc --noEmit\b/.test(command ?? ''));
  assert.ok(types, 'no row runs tsc --noEmit by its command');
  assert.equal(types.fast, true);
});

test('the manifest installs the packages before its checks', () => {
  assert.equal(manifest.installs, 'npm ci');
});
