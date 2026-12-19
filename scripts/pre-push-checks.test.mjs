// The checks this repo's .pre-push-checks.json runs at the Merge command's hand-over, as ci-workflows' moment function gives
// them. It comes from $CI_WORKFLOWS, which the Merge queue gives, else from the ci-workflows clone
// beside the umbrella; with neither, as in the Vercel build, the tests skip.
//   node --test scripts/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const REPO = fileURLToPath(new URL("../", import.meta.url));
const MANIFEST = JSON.parse(readFileSync(join(REPO, ".pre-push-checks.json"), "utf8"));
const MOMENTS = join(process.env.CI_WORKFLOWS ?? join(REPO, "../ci-workflows"), "check-moments/check-moments.mjs");
const noMoments = !existsSync(MOMENTS) && `no ci-workflows at ${MOMENTS}`;

const at = async (moment, paths) => (await import(pathToFileURL(MOMENTS).href)).checksAt(MANIFEST, moment, paths).map(({ name }) => name);

test("a page's change is handed over after the TypeScript check, the script tests and the size cap", { skip: noMoments }, async () => {
  assert.deepEqual(await at("hand-over", ["src/app/(home)/page.tsx"]), ["types", "script tests", "size cap"]);
  assert.deepEqual(await at("hand-over", ["content/docs/attributes.mdx"]), ["types", "script tests", "size cap"]);
});

test("a script's change, which builds no page, is handed over after the script tests and the size cap", { skip: noMoments }, async () => {
  assert.deepEqual(await at("hand-over", ["scripts/published-urls.mjs"]), ["script tests", "size cap"]);
});

test("the TypeScript check runs at the hand-over alone", { skip: noMoments }, async () => {
  for (const moment of ["factory-commit", "commit", "push"]) assert.ok(!(await at(moment, ["src/app/(home)/page.tsx"])).includes("types"), moment);
});
