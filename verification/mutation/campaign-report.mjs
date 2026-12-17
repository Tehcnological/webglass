// Final accounting for a finished campaign (campaign.mjs): raw and approved-equivalent-adjusted scores, overall and
// critical, a full denominator reconciliation against the inventory, every surviving or uncovered mutant, the
// startup-failure (RuntimeError) mutants with sensitivity bounds, and the browser-phase timeouts, which a loaded machine
// can inflate and which are therefore listed for a quiet-machine recheck before any of them is trusted as a kill.
//   node verification/mutation/campaign-report.mjs verification/mutation/reports/campaign-<hash> [--rechecked timeouts-recheck.json]
// --rechecked: a StrykerJS report of the timeout ranges rerun at low concurrency; a timeout that does not time out
// again takes its rerun status. Writes report.json, survivors.tsv and REPORT.md into the campaign directory.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [dir] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const opt = (n) => { const i = process.argv.indexOf("--" + n); return i > 0 ? process.argv[i + 1] : undefined; };
const read = (p) => JSON.parse(readFileSync(p, "utf8"));
const inventory = read(join(dir, "inventory.json")), merged = read(join(dir, "merged.json"));
const summary = existsSync(join(dir, "merge-summary.json")) ? read(join(dir, "merge-summary.json")) : {};
const scope = read("verification/mutation/scope.json");
const bucketOf = (f) => (Object.hasOwn(scope.standard, f) ? "standard" : "critical");
const approved = existsSync("verification/mutation/equivalent.json") ? read("verification/mutation/equivalent.json").approved ?? [] : [];
const approvedKeys = new Set(approved.map((e) => e.key));
const keyOf = (file, m) => `${file}|${m.location.start.line}:${m.location.start.column}-${m.location.end.line}:${m.location.end.column}|${m.mutatorName}|${m.replacement ?? ""}`;

// Timeouts rechecked on a quiet machine: the rerun status replaces a timeout that did not recur.
const recheck = new Map();
if (opt("rechecked")) for (const [file, f] of Object.entries(read(opt("rechecked")).files)) for (const m of f.mutants) recheck.set(keyOf(file.replaceAll("\\", "/"), m), m.status);

const all = [];
for (const [file, f] of Object.entries(merged.files)) for (const m of f.mutants) {
  const key = keyOf(file, m);
  let status = m.status;
  if (status === "Timeout" && m.detectedBy === "browser" && recheck.has(key) && recheck.get(key) !== "Timeout") status = recheck.get(key) === "Killed" ? "Killed" : "Survived";
  all.push({ key, file, bucket: bucketOf(file), status, by: m.detectedBy ?? "", line: m.location.start.line, mutator: m.mutatorName, replacement: m.replacement ?? "", equivalent: approvedKeys.has(key) });
}

const tally = (rows) => {
  const c = { Killed: 0, Timeout: 0, Survived: 0, NoCoverage: 0, RuntimeError: 0, CompileError: 0, Ignored: 0, other: 0 };
  for (const r of rows) c[r.status in c ? r.status : "other"]++;
  const det = c.Killed + c.Timeout, den = det + c.Survived + c.NoCoverage;
  const eq = rows.filter((r) => r.equivalent && (r.status === "Survived" || r.status === "NoCoverage")).length;
  const re = c.RuntimeError + c.CompileError;
  const pct = (a, b) => (b ? +(100 * a / b).toFixed(2) : null);
  return { ...c, total: rows.length, detected: det, denominator: den, approvedEquivalents: eq, raw: pct(det, den), adjusted: pct(det, den - eq),
    ifStartupFailuresKilled: pct(det + re, den + re), ifStartupFailuresSurvived: pct(det, den + re) };
};
const buckets = { overall: tally(all), critical: tally(all.filter((r) => r.bucket === "critical")), standard: tally(all.filter((r) => r.bucket === "standard")) };
const o = buckets.overall;
const reconciliation = {
  inventory: inventory.total, inMergedReport: o.total, missingFromNodeReports: summary.missingFromNodeReports ?? null, failedShards: summary.failedShards ?? null,
  sum: `${o.Killed} killed + ${o.Timeout} timeout + ${o.Survived} survived + ${o.NoCoverage} no coverage + ${o.RuntimeError} runtime error + ${o.CompileError} compile error + ${o.Ignored + o.other} other = ${o.total}`,
  balanced: o.total === inventory.total && o.Killed + o.Timeout + o.Survived + o.NoCoverage + o.RuntimeError + o.CompileError + o.Ignored + o.other === o.total,
  denominator: `${o.denominator} = ${o.total} - ${o.RuntimeError} runtime error - ${o.CompileError} compile error - ${o.Ignored + o.other} other`,
};
const timeouts = all.filter((r) => r.status === "Timeout");
// Browser-phase timeouts as Stryker mutate ranges (0-based columns, as campaign.mjs writes them), for the recheck:
//   MUTATION_MUTATE_FILE=<dir>/timeouts-browser.json MUTATION_REPORT=<dir>/timeouts-recheck.json \
//   node node_modules/@stryker-mutator/core/bin/stryker.js run stryker.browser.config.mjs --concurrency 2
const tRanges = [...new Set(all.filter((r) => r.status === "Timeout" && r.by === "browser").map((r) => {
  const m = merged.files[r.file].mutants.find((x) => keyOf(r.file, x) === r.key), { start, end } = m.location;
  return `${r.file}:${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`;
}))].sort();
writeFileSync(join(dir, "timeouts-browser.json"), JSON.stringify(tRanges) + "\n");
const startup = all.filter((r) => r.status === "RuntimeError" || r.status === "CompileError");
const survivors = all.filter((r) => r.status === "Survived" || r.status === "NoCoverage");
writeFileSync(join(dir, "survivors.tsv"), "file\tline\tmutator\treplacement\tstatus\tbucket\tapproved equivalent\n" +
  survivors.map((r) => [r.file, r.line, r.mutator, JSON.stringify(r.replacement), r.status, r.bucket, r.equivalent ? "yes" : ""].join("\t")).join("\n") + "\n");
writeFileSync(join(dir, "report.json"), JSON.stringify({ inputHash: inventory.inputHash, buckets, reconciliation, approvedEquivalents: approved.length,
  timeouts: { node: timeouts.filter((r) => r.by === "node").length, browser: timeouts.filter((r) => r.by === "browser").length, rechecked: recheck.size },
  startupFailures: startup.map((r) => r.key) }, null, 1) + "\n");

const row = (n, b) => `| ${n} | ${b.raw}% | ${b.adjusted}% | ${b.detected} / ${b.denominator} | ${b.Killed} | ${b.Timeout} | ${b.Survived} | ${b.NoCoverage} | ${b.RuntimeError + b.CompileError} | ${b.ifStartupFailuresKilled}% to ${b.ifStartupFailuresSurvived}% |`;
let md = `# Campaign ${inventory.inputHash}: final accounting\n\nGenerated by \`verification/mutation/campaign-report.mjs\`. Raw score = (killed + timeout) / (killed + timeout + survived + no coverage). Adjusted removes approved equivalents (\`equivalent.json\`, ${approved.length} approved) from the denominator; proposed equivalents never count.\n\n`;
md += `| Bucket | Raw | Adjusted | Detected / denominator | Killed | Timeout | Survived | No coverage | Startup failures | Startup failures as killed to as survived |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n`;
md += ["overall", "critical", "standard"].map((n) => row(n, buckets[n])).join("\n") + "\n\n";
md += `## Denominator reconciliation\n\n- Inventory: ${reconciliation.inventory}; merged report: ${reconciliation.inMergedReport}; missing from node reports: ${reconciliation.missingFromNodeReports}; failed shards: ${reconciliation.failedShards}.\n- ${reconciliation.sum}.\n- Denominator: ${reconciliation.denominator}.\n- Balanced: ${reconciliation.balanced ? "yes" : "**NO**"}.\n\n`;
md += `## Timeouts\n\n${timeouts.length} timeouts: ${timeouts.filter((r) => r.by === "node").length} from the node phase, ${timeouts.filter((r) => r.by === "browser").length} from the browser phase. ${recheck.size ? `${recheck.size} browser-phase timeouts were rerun at low concurrency; those that did not time out again take their rerun status above.` : "The browser-phase timeouts have **not** been rechecked on a quiet machine; until they are, treat the scores above as upper bounds by up to that many mutants."}\n\n`;
md += `## Startup failures\n\n${startup.length} mutants (dispositions: \`verification/mutation/STARTUP-FAILURES.md\`): ${startup.map((r) => `\`${r.file}:${r.line} ${r.mutator}\``).join(", ") || "none"}.\n\n`;
md += `## Survivors\n\n${survivors.length} survived or uncovered mutants are listed in \`survivors.tsv\` (${buckets.critical.Survived + buckets.critical.NoCoverage} critical).\n`;
writeFileSync(join(dir, "REPORT.md"), md);
console.log(JSON.stringify({ overall: { raw: o.raw, adjusted: o.adjusted }, critical: { raw: buckets.critical.raw, adjusted: buckets.critical.adjusted }, balanced: reconciliation.balanced }));
