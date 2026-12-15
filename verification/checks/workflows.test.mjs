// Static checks on the CI workflows: the aggregate job covers every job, nothing installs with lifecycle scripts, actions
// are pinned to commits, and the integrity workflow never runs npm in the candidate's tree.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = f => readFileSync(".github/workflows/" + f, "utf8").replace(/\r\n/g, "\n");
const workflows = readdirSync(".github/workflows").filter(f => f.endsWith(".yml"));
const jobsOf = text => [...text.slice(text.indexOf("\njobs:\n")).matchAll(/^ {2}([A-Za-z0-9_-]+):$/gm)].map(m => m[1]);

test("the aggregate ci job needs every other job in ci.yml, and at least one", () => {
  const ci = read("ci.yml"), jobs = jobsOf(ci);
  const needs = /^ {2}ci:\n(?:.*\n)*? {4}needs: \[([^\]]*)\]/m.exec(ci)?.[1].split(",").map(s => s.trim()).filter(Boolean) ?? [];
  assert.ok(needs.length > 0, "ci needs nothing");
  assert.deepEqual(needs.sort(), jobs.filter(j => j !== "ci").sort());
  assert.match(ci, /^ {2}ci:\n(?:.*\n)*? {4}if: always\(\)$/m);
});

test("a manual run cannot report the required ci check", () => {
  assert.match(read("ci.yml"), /name: \$\{\{ github\.event_name == 'workflow_dispatch' && 'ci \(manual run\)' \|\| 'ci' \}\}/);
});

test("every npm install skips lifecycle scripts", () => {
  for (const f of workflows) for (const line of read(f).split("\n").filter(l => /\bnpm (ci|install|i)\b/.test(l) && !/npm install --no-audit --no-fund "git\+file/.test(l)))
    assert.match(line, /--ignore-scripts/, f + ": " + line.trim());
});

test("every action is pinned to a full commit SHA", () => {
  for (const f of workflows) for (const m of read(f).matchAll(/^\s*(?:- )?uses: ([^\s#]+)/gm)) assert.match(m[1], /@[0-9a-f]{40}$/, f + ": " + m[1]);
});

test("integrity.yml reads the candidate as data: npm runs only in the base checkout", () => {
  const text = read("integrity.yml");
  assert.match(text, /pull_request_target:/);
  for (const line of text.split("\n").filter(l => /\bnpm\b/.test(l) && !/^\s*#/.test(l))) assert.match(line, /cd base && npm ci --ignore-scripts/, line.trim());
  assert.doesNotMatch(text, /node (?:cand|\.\/cand|"\$\{?cand)/);
  assert.match(text, /TOOL=base\/verification\/integrity\/inventory\.mjs POLICY=base\/verification\/policy\.json/);
});

test("PR CI runs the base revision's unchanged tests on the candidate build", () => {
  assert.match(read("ci.yml"), /node verification\/run\.mjs --base \.\.\/base/);
});
