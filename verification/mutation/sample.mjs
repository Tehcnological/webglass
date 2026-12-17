// Deterministic mutant sample over every module in the main mutation scope, then a Stryker run of just that sample.
//   node verification/mutation/sample.mjs [--seed S] [--size N] [--min-per-file K] [--plan-only] [-- extra stryker args]
// Seed defaults to the ISO year and week (date +%G%V), as in the reference. Every mutant StrykerJS would create is
// enumerated with its instrumenter, each file gets at least K (default 5) or all of its mutants, the rest of N is
// spread in proportion to file size, and the picks come from a seeded PRNG, so a seed always selects the same mutants
// at the same source. Stryker selects by range, so nested mutants inside a picked one also run; score.mjs --sample
// scores only the picked ones. Outputs go to verification/reports/ (gitignored).
import { execFileSync } from "node:child_process";
import { globSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { Instrumenter } from "@stryker-mutator/instrumenter";

const args = process.argv.slice(2);
const dash = args.indexOf("--");
const strykerArgs = dash >= 0 ? args.splice(dash).slice(1) : [];
const opt = (name, dflt) => {
  const i = args.indexOf(name);
  return i < 0 ? dflt : args[i + 1];
};
const isoWeekSeed = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7)); // Thursday decides the ISO year
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
  return `${t.getUTCFullYear()}${String(week).padStart(2, "0")}`;
};
const seed = String(opt("--seed", isoWeekSeed()));
const size = Number(opt("--size", 1500));
const minPerFile = Number(opt("--min-per-file", 5));
const planOnly = args.includes("--plan-only");

// mulberry32 over an FNV-1a hash of the seed text.
let h = 2166136261;
for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
const rand = () => {
  h = (h + 0x6d2b79f5) >>> 0;
  let t = h;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (list, n) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
};

const MAIN_SCOPE = JSON.parse(readFileSync("verification/mutation/scope.json", "utf8")).mutate.main;
const files = MAIN_SCOPE.flatMap((g) => globSync(g)).map((f) => f.replaceAll("\\", "/")).sort();
const log = { debug() {}, info() {}, trace() {}, warn: console.warn, error: console.error, isDebugEnabled: () => false, isTraceEnabled: () => false, isInfoEnabled: () => false };
const instrumenter = new Instrumenter(log);
const byFile = {};
for (const f of files) {
  const { mutants } = await instrumenter.instrument([{ name: f, mutate: true, content: readFileSync(f, "utf8") }], { plugins: null, excludedMutations: [], ignorers: [] });
  byFile[f] = mutants;
}
const total = Object.values(byFile).reduce((s, m) => s + m.length, 0);
const quota = Object.fromEntries(files.map((f) => [f, Math.min(byFile[f].length, minPerFile)]));
let left = size - Object.values(quota).reduce((s, n) => s + n, 0);
const room = files.reduce((s, f) => s + byFile[f].length - quota[f], 0);
for (const f of files) quota[f] += Math.min(byFile[f].length - quota[f], Math.floor((Math.max(left, 0) * (byFile[f].length - quota[f])) / (room || 1)));

const keys = [];
const mutate = [];
for (const f of files) {
  for (const m of pick(byFile[f], quota[f])) {
    const { start, end } = m.location; // 0-based lines and columns
    keys.push(`${f}|${start.line + 1}:${start.column + 1}-${end.line + 1}:${end.column + 1}|${m.mutatorName}|${m.replacement ?? ""}`);
    mutate.push(`${f}:${start.line + 1}:${start.column}-${end.line + 1}:${end.column}`); // Stryker: 1-based lines, 0-based columns
  }
}
mkdirSync("verification/reports", { recursive: true });
const base = `verification/reports/mutation-sample-${seed}`;
writeFileSync(`${base}.json`, JSON.stringify({ seed, size, minPerFile, total, sampled: keys.length, quota, keys }, null, 1) + "\n");
writeFileSync(`${base}.mutate.json`, JSON.stringify(mutate) + "\n");
console.log(`seed ${seed}: ${keys.length} of ${total} mutants over ${files.length} files -> ${base}.json`);
if (planOnly) process.exit(0);

const env = { ...process.env, MUTATION_MUTATE_FILE: `${base}.mutate.json`, MUTATION_REPORT: `${base}.report.json` };
const run = (file, argv) => execFileSync(process.execPath, [file, ...argv], { stdio: "inherit", env });
run("node_modules/@stryker-mutator/core/bin/stryker.js", ["run", ...strykerArgs]);
run("verification/mutation/score.mjs", [`${base}.report.json`, "--sample", `${base}.json`, "--json", `${base}.score.json`]);
