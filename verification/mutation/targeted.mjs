// Targeted mutation run, for measuring one oracle workstream without rerunning the whole campaign: the mutants a
// baseline campaign left undetected in some files, run in the browser against some test modules only.
//   node verification/mutation/targeted.mjs --baseline <merged.json> --files <glob,...> --modules <test/browser/x.mjs,...>
//        [--out DIR] [--workers N] [--status Survived,NoCoverage]
// Prints, per file, how many of those mutants the modules now detect. The result is a marginal measurement against
// that baseline; the full qualification campaign (campaign.mjs) remains the score of record.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, freemem } from "node:os";
import { join } from "node:path";

const args = process.argv.slice(2);
const opt = (name, dflt) => { const i = args.indexOf("--" + name); return i < 0 ? dflt : args[i + 1]; };
const baseline = opt("baseline");
const globs = opt("files", "").split(",").filter(Boolean);
const modules = opt("modules", "test/browser/semantic-nrst.mjs,test/browser/semantic-wpt.mjs,test/browser/semantic-aux.mjs,test/browser/semantic-pfd.mjs,test/browser/semantic-fpl.mjs,test/browser/semantic-radios.mjs,test/browser/semantic-eis.mjs,test/browser/semantic-map.mjs,test/browser/semantic-afcs.mjs");
const statuses = new Set(opt("status", "Survived,NoCoverage").split(","));
const out = opt("out", "verification/mutation/reports/targeted");
if (!baseline || !globs.length) throw new Error("--baseline and --files are required");
const norm = f => f.replaceAll("\\", "/");
const re = g => new RegExp("^" + g.split("*").map(s => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*") + "$");
const match = f => globs.some(g => re(g).test(norm(f)));

const base = JSON.parse(readFileSync(baseline, "utf8"));
const ranges = [];
const byFile = {};
for (const [file, f] of Object.entries(base.files)) {
  if (!match(file)) continue;
  for (const m of f.mutants) {
    if (!statuses.has(m.status)) continue;
    const { start, end } = m.location; // report 1-based; Stryker mutate ranges use 0-based columns
    ranges.push(`${norm(file)}:${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`);
    (byFile[norm(file)] ??= { undetected: 0 }).undetected++;
  }
}
const unique = [...new Set(ranges)].sort();
mkdirSync(out, { recursive: true });
const mutateFile = join(out, "mutate.json"), report = join(out, "report.json");
writeFileSync(mutateFile, JSON.stringify(unique));
const n = Number(opt("workers", Math.max(1, Math.min(availableParallelism() - 1, Math.floor((freemem() / 2 ** 20 - 1024) / 700)))));
console.log(`[targeted] ${unique.length} undetected mutants in ${Object.keys(byFile).length} files, modules ${modules}, ${n} workers`);
rmSync(report, { force: true });
const t0 = Date.now();
const r = spawnSync(process.execPath, ["node_modules/@stryker-mutator/core/bin/stryker.js", "run", "stryker.browser.config.mjs", "--concurrency", String(n),
  "--maxTestRunnerReuse", "100", "--reporters", "json,progress-append-only"], {
  stdio: ["ignore", "inherit", "inherit"],
  env: { ...process.env, MUTATION_MUTATE_FILE: mutateFile, MUTATION_REPORT: report, WEBGLASS_BROWSER_MODULES: modules, NODE_OPTIONS: "--max-old-space-size=1536" },
});
if (r.status !== 0 || !existsSync(report)) throw new Error(`Stryker exited ${r.status ?? r.signal}`);
const res = JSON.parse(readFileSync(report, "utf8"));
const rows = [];
let tot = 0, det = 0;
for (const [file, f] of Object.entries(res.files)) {
  const k = f.mutants.filter(m => m.status === "Killed" || m.status === "Timeout").length;
  const ran = f.mutants.filter(m => m.status !== "NoCoverage").length;
  rows.push({ file: norm(file), undetected: f.mutants.length, nowCovered: ran, nowDetected: k });
  tot += f.mutants.length; det += k;
}
rows.sort((a, b) => b.nowDetected - a.nowDetected);
const summary = { baseline, modules, files: globs, seconds: Math.round((Date.now() - t0) / 1000), undetected: tot, nowDetected: det, rows };
writeFileSync(join(out, "summary.json"), JSON.stringify(summary, null, 1) + "\n");
console.log(`[targeted] ${det}/${tot} baseline-undetected mutants now detected in ${summary.seconds} s`);
for (const r of rows) console.log(`  ${r.file.padEnd(36)} ${String(r.nowDetected).padStart(5)} / ${String(r.undetected).padStart(5)} detected, ${r.nowCovered} executed`);
