// The develop invariant (develop-invariant.mjs) in real git repos in a temp folder: green when master
// is an ancestor of HEAD, and red with one Failing item when master holds a commit that HEAD does
// not, or when the clone holds no origin/master.

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { CHECK, developInvariant } from './develop-invariant.mjs';

const top = mkdtempSync(join(tmpdir(), 'develop-invariant-'));
after(() => rmSync(top, { recursive: true, force: true }));

const ENV = {
  ...process.env,
  GIT_AUTHOR_NAME: 't',
  GIT_AUTHOR_EMAIL: 't@example.com',
  GIT_COMMITTER_NAME: 't',
  GIT_COMMITTER_EMAIL: 't@example.com',
  GIT_CONFIG_GLOBAL: '/dev/null',
  GIT_CONFIG_NOSYSTEM: '1',
};
const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: ENV, encoding: 'utf8' }).trim();
const commit = (cwd, message) => git(cwd, 'commit', '-q', '--allow-empty', '-m', message);

let made = 0;
/** A clone whose origin has `master` and `develop`, develop one commit ahead of master. */
function clone() {
  made += 1;
  const seed = join(top, `seed-${made}`);
  git(top, 'init', '-q', '-b', 'master', seed);
  commit(seed, 'first');
  git(seed, 'checkout', '-q', '-b', 'develop');
  commit(seed, 'on develop');
  const repo = join(top, `clone-${made}`);
  git(top, 'clone', '-q', '-b', 'develop', seed, repo);
  return { seed, repo };
}

const itemsOf = (lines) =>
  lines
    .filter((line) => line.startsWith('::failing-item::'))
    .map((line) => JSON.parse(line.slice('::failing-item::'.length)));

test('master an ancestor of HEAD is green, and prints no Failing item', () => {
  const { repo } = clone();
  const { ok, lines } = developInvariant(repo);
  assert.equal(ok, true);
  assert.deepEqual(itemsOf(lines), []);
});

test('a commit on master that develop does not hold is red, and names one check item and the commit', () => {
  const { seed, repo } = clone();
  git(seed, 'checkout', '-q', 'master');
  commit(seed, 'a hotfix on master');
  git(repo, 'fetch', '-q', 'origin');

  const { ok, lines } = developInvariant(repo);

  assert.equal(ok, false);
  assert.deepEqual(
    itemsOf(lines).map(({ kind, name }) => ({ kind, name })),
    [{ kind: 'check', name: CHECK }],
  );
  assert.ok(
    lines.some((line) => line.includes('a hotfix on master')),
    lines.join('\n'),
  );
});

test('a clone with no origin/master is red with the same item, and says to fetch it', () => {
  const { repo } = clone();
  git(repo, 'update-ref', '-d', 'refs/remotes/origin/master');

  const { ok, lines } = developInvariant(repo);

  assert.equal(ok, false);
  assert.deepEqual(
    itemsOf(lines).map(({ name }) => name),
    [CHECK],
  );
  assert.match(lines[0], /git fetch origin master/);
});
