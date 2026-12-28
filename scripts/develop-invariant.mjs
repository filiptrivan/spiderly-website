// The develop invariant: master is an ancestor of the commit that becomes develop's tip. Each
// production deploy fast-forwards master to develop. A commit made on master and never brought into
// develop breaks that fast-forward, and it shows only at the next deploy (this repo's #75). This
// check finds it before the next push to develop.
//
// It reads `origin/master` and HEAD, and fetches nothing. In the Merge queue, HEAD is the merged
// tree, and the queue places origin's master in the tree, since the manifest names it in `refs`.
// A red run prints one Failing item, the line a Merge queue reads: `::failing-item::` and one JSON
// object of `kind`, `name` and `message`.
//
//   node scripts/develop-invariant.mjs

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const CHECK = 'master is an ancestor of develop';

const FIX = 'git fetch origin master && git merge origin/master';

const git = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });

/** A red verdict: `message` for a person, the lines of `detail` under it, then its Failing item. */
const red = (message, detail = []) => ({
  ok: false,
  lines: [
    `develop invariant: ${message}`,
    ...detail,
    `::failing-item::${JSON.stringify({ kind: 'check', name: CHECK, message })}`,
  ],
});

/**
 * The verdict of the repo at `cwd`: `{ ok, lines }`, the lines to print. Red when the clone holds no
 * origin/master, or when origin/master holds a commit that HEAD does not.
 */
export function developInvariant(cwd = '.') {
  if (git(cwd, 'rev-parse', '--verify', '--quiet', 'origin/master^{commit}').status !== 0) {
    return red('this clone holds no origin/master; fetch it: git fetch origin master');
  }
  const ancestor = git(cwd, 'merge-base', '--is-ancestor', 'origin/master', 'HEAD');
  if (ancestor.status === 0) {
    return {
      ok: true,
      lines: [
        'develop invariant: master is an ancestor of HEAD, so the fast-forward of master works',
      ],
    };
  }
  if (ancestor.status !== 1) return red(`git merge-base failed: ${ancestor.stderr.trim()}`);
  const missing = git(cwd, 'log', '--oneline', 'HEAD..origin/master')
    .stdout.trim()
    .split('\n')
    .filter(Boolean);
  return red(
    `master holds ${missing.length} commit(s) that develop does not; the fast-forward of master to develop fails until a change brings them in. On its branch, run: ${FIX}`,
    missing.map((line) => `  ${line}`),
  );
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { ok, lines } = developInvariant();
  for (const line of lines) console.log(line);
  process.exitCode = ok ? 0 : 1;
}
