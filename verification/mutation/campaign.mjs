// Full mutation qualification in resumable, memory-bounded shards: the node:test run, then the real-browser run on what
// the node run left undetected, merged into one StrykerJS report that score.mjs scores. Notes: BROWSER.md.
//   node verification/mutation/campaign.mjs [--out DIR] [--phase node|browser|merge|all] [--shard-mutants N]
//        [--browser-shard N] [--reserve-mb MB] [--node-worker-mb MB] [--browser-worker-mb MB] [--max-workers N]
//
// Inventory: every mutant the instrumenter makes over scope.json's main patterns, keyed file|range|mutator|replacement
// (the key score.mjs uses), with a hash of everything that can change a result (sources, tests, configs, lockfile).
// Shards: whole files, in path order, up to --shard-mutants mutants each. A shard's report is written under a temporary
// name and renamed when Stryker exits cleanly, so a crash loses only the shard in flight; a rerun with the same inputs
// skips every shard whose report is there. A different input hash starts a new campaign directory.
// Memory: before each shard, workers = floor((free memory - reserve) / per-worker budget), at least 1, at most
// --max-workers (default: logical CPUs - 1). Every Node process gets a bounded heap (NODE_OPTIONS), and Stryker
// recycles each worker after 100 runs. A shard that fails is retried once at half the workers.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, globSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import { join } from "node:path";
import { Instrumenter } from "@stryker-mutator/instrumenter";

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf("--" + name); return i < 0 ? dflt : args[i + 1]; };
const phase = opt("phase", "all");
const shardMutants = Number(opt("shard-mutants", 2500));
const browserShard = Number(opt("browser-shard", 1200));
const reserveMb = Number(opt("reserve-mb", 3072));
const budget = { node: Number(opt("node-worker-mb", 450)), browser: Number(opt("browser-worker-mb", 900)) };
const maxWorkers = Number(opt("max-workers", Math.max(1, availableParallelism() - 1)));
const heapMb = 1536;

const sha = (s) => createHash("sha256").update(s).digest("hex");
const norm = (f) => f.replaceAll("\\", "/");
const keyOf = (file, m) => `${file}|${m.location.start.line}:${m.location.start.column}-${m.location.end.line}:${m.location.end.column}|${m.mutatorName}|${m.replacement ?? ""}`;
const log = (...a) => console.log(`[campaign ${new Date().toISOString().slice(11, 19)}]`, ...a);

// ---- inventory ----
const scope = JSON.parse(readFileSync("verification/mutation/scope.json", "utf8"));
const files = scope.mutate.main.flatMap((g) => globSync(g)).map(norm).sort();
const inputs = [...files, ...globSync("test/**/*.mjs").map(norm).sort(), ...globSync("test/browser/*.html").map(norm).sort(),
  "package-lock.json", "tsconfig.json", "stryker.config.mjs", "stryker.browser.config.mjs", "verification/mutation/browser-runner.mjs",
  "verification/mutation/sandbox-build.mjs", "verification/harden.mjs", "scripts/serve.mjs"].filter(existsSync);
const inputHash = sha(inputs.map((f) => f + "\0" + sha(readFileSync(f))).join("\n")).slice(0, 16);
const out = opt("out", `verification/mutation/reports/campaign-${inputHash}`); // ignored by Stryker and git
mkdirSync(out, { recursive: true });

const invPath = join(out, "inventory.json");
let inventory;
if (existsSync(invPath)) inventory = JSON.parse(readFileSync(invPath, "utf8"));
else {
  const quiet = { debug() {}, info() {}, trace() {}, warn: console.warn, error: console.error, isDebugEnabled: () => false, isTraceEnabled: () => false, isInfoEnabled: () => false };
  const instrumenter = new Instrumenter(quiet);
  const byFile = {};
  for (const f of files) {
    const { mutants } = await instrumenter.instrument([{ name: f, mutate: true, content: readFileSync(f, "utf8") }], { plugins: null, excludedMutations: [], ignorers: [] });
    // Instrumenter locations are 0-based lines and columns; reports are 1-based for both (as sample.mjs converts).
    byFile[f] = mutants.map((m) => `${f}|${m.location.start.line + 1}:${m.location.start.column + 1}-${m.location.end.line + 1}:${m.location.end.column + 1}|${m.mutatorName}|${m.replacement ?? ""}`).sort();
  }
  inventory = { inputHash, inputs: inputs.length, total: Object.values(byFile).reduce((s, k) => s + k.length, 0), keysHash: sha(Object.values(byFile).flat().join("\n")), byFile };
  writeFileSync(invPath, JSON.stringify(inventory) + "\n");
}
log(`inputs ${inputHash}: ${inventory.total} mutants in ${files.length} files -> ${out}`);

// ---- running Stryker within a memory budget ----
function workers(kind) {
  const free = freemem() / 2 ** 20;
  return Math.max(1, Math.min(maxWorkers, Math.floor((free - reserveMb) / budget[kind])));
}
function stryker(config, mutate, report, kind) {
  const mutateFile = report + ".mutate.json";
  writeFileSync(mutateFile, JSON.stringify(mutate));
  let n = workers(kind);
  for (let attempt = 0; attempt < 2; attempt++, n = Math.max(1, n >> 1)) {
    const tmp = report + ".partial";
    rmSync(tmp, { force: true });
    log(`  ${kind}: ${mutate.length} mutate entries, ${n} workers, ${Math.round(freemem() / 2 ** 20)} MB free`);
    const t0 = Date.now();
    const r = spawnSync(process.execPath, ["node_modules/@stryker-mutator/core/bin/stryker.js", "run", config, "--concurrency", String(n),
      "--maxTestRunnerReuse", "100", "--reporters", "json,progress-append-only"], {
      stdio: ["ignore", "inherit", "inherit"],
      env: { ...process.env, MUTATION_MUTATE_FILE: mutateFile, MUTATION_REPORT: tmp, NODE_OPTIONS: `--max-old-space-size=${heapMb}` },
    });
    if (r.status === 0 && existsSync(tmp)) {
      renameSync(tmp, report);
      log(`  done in ${Math.round((Date.now() - t0) / 1000)} s`);
      return true;
    }
    log(`  Stryker exited ${r.status ?? r.signal}; ${attempt ? "giving up on this shard" : "retrying at half the workers"}`);
  }
  return false;
}

// ---- node phase ----
const shards = [];
for (const f of files) {
  const n = inventory.byFile[f].length;
  if (!n) continue;
  const last = shards.at(-1);
  if (last && last.n + n <= shardMutants) { last.files.push(f); last.n += n; } else shards.push({ files: [f], n });
}
const nodeReport = (i) => join(out, `node-${String(i).padStart(3, "0")}.json`);
let failed = 0;
if (phase === "node" || phase === "all") {
  for (const [i, s] of shards.entries()) {
    if (existsSync(nodeReport(i))) { log(`node shard ${i + 1}/${shards.length}: reused`); continue; }
    log(`node shard ${i + 1}/${shards.length}: ${s.n} mutants, ${s.files.length} files`);
    if (!stryker("stryker.config.mjs", s.files, nodeReport(i), "node")) failed++;
  }
}

// ---- browser phase: what node left undetected ----
// Tier A: the mutants no node test reaches (no coverage), mostly the DOM modules only a browser can run. Tier B: the ones
// node tests reach but do not detect (survived). Tier A runs first (--phase browser); tier B is --phase browser-survived
// (or all). Until tier B has run, a survived mutant's browser result is unknown and it stays survived: a lower bound.
const reports = (prefix) => globSync(join(out, `${prefix}-*.json`).replaceAll("\\", "/")).filter((p) => /-\d{3}\.json$/.test(p)).sort();
function browserTier(statuses, prefix) {
  const ranges = [];
  for (const p of reports("node")) {
    const r = JSON.parse(readFileSync(p, "utf8"));
    for (const [file, f] of Object.entries(r.files)) for (const m of f.mutants) {
      if (!statuses.has(m.status)) continue;
      const { start, end } = m.location; // report: 1-based lines and columns; Stryker mutate ranges: 0-based columns
      ranges.push(`${norm(file)}:${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`);
    }
  }
  const unique = [...new Set(ranges)].sort();
  writeFileSync(join(out, `${prefix}-targets.json`), JSON.stringify(unique) + "\n");
  const count = Math.ceil(unique.length / browserShard);
  for (let i = 0; i < count; i++) {
    const report = join(out, `${prefix}-${String(i).padStart(3, "0")}.json`);
    if (existsSync(report)) { log(`${prefix} shard ${i + 1}/${count}: reused`); continue; }
    log(`${prefix} shard ${i + 1}/${count}`);
    if (!stryker("stryker.browser.config.mjs", unique.slice(i * browserShard, (i + 1) * browserShard), report, "browser")) failed++;
  }
}
if (phase === "browser" || phase === "all") browserTier(new Set(["NoCoverage"]), "browser");
if (phase === "browser-survived" || phase === "all") browserTier(new Set(["Survived"]), "browsers");

// ---- merge ----
if (phase === "merge" || phase === "all") {
  const RANK = { Killed: 5, Timeout: 4, Survived: 2, NoCoverage: 1 };
  const merged = { schemaVersion: "1", thresholds: { high: 95, low: 90 }, files: {} };
  const byKey = new Map();
  for (const p of reports("node")) {
    const r = JSON.parse(readFileSync(p, "utf8"));
    for (const [file, f] of Object.entries(r.files)) {
      const name = norm(file);
      const entry = (merged.files[name] ??= { language: f.language, source: f.source, mutants: [] });
      for (const m of f.mutants) {
        const copy = { id: m.id, mutatorName: m.mutatorName, replacement: m.replacement, location: m.location, status: m.status, detectedBy: RANK[m.status] >= 4 ? "node" : undefined };
        entry.mutants.push(copy);
        byKey.set(keyOf(name, m), copy);
      }
    }
  }
  let upgraded = 0, browserSeen = 0, browserUnknown = 0;
  for (const p of [...reports("browser"), ...reports("browsers")]) {
    const r = JSON.parse(readFileSync(p, "utf8"));
    for (const [file, f] of Object.entries(r.files)) for (const m of f.mutants) {
      const target = byKey.get(keyOf(norm(file), m));
      if (!target) { browserUnknown++; continue; }
      browserSeen++;
      target.browserStatus = m.status;
      // A better status wins: detected over survived, and survived (reached, not detected) over no coverage.
      if ((RANK[m.status] ?? 0) > (RANK[target.status] ?? 0)) {
        target.status = m.status;
        if (RANK[m.status] >= 4) { target.detectedBy = "browser"; upgraded++; }
      }
    }
  }
  const inv = new Set(Object.values(inventory.byFile).flat());
  const missing = [...inv].filter((k) => !byKey.has(k));
  writeFileSync(join(out, "merged.json"), JSON.stringify(merged) + "\n");
  const summary = { inputHash, inventory: inventory.total, inNodeReports: byKey.size, missingFromNodeReports: missing.length, browserSeen, browserUnknown, upgradedByBrowser: upgraded, failedShards: failed };
  writeFileSync(join(out, "merge-summary.json"), JSON.stringify({ ...summary, missing: missing.slice(0, 200) }, null, 1) + "\n");
  log("merge:", JSON.stringify(summary));
  spawnSync(process.execPath, ["verification/mutation/score.mjs", join(out, "merged.json"), "--json", join(out, "score.json")], { stdio: "inherit" });
}
process.exitCode = failed ? 1 : 0;
