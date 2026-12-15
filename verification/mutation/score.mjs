// Scores StrykerJS JSON reports (mutation-testing-report-schema) by module and by scope bucket from scope.json.
//   node verification/mutation/score.mjs REPORT.json [REPORT2.json ...] [--sample SAMPLE.json] [--json OUT.json]
// Raw score = (killed + timeout) / (killed + timeout + survived + no coverage). Compile and runtime errors are counted
// but not scored, as StrykerJS does. Nothing is ever treated as equivalent here: proposed equivalents live in
// proposed-equivalents.json and do not change this number. With --sample, only the mutants the sample file lists are
// scored (sample.mjs selects by exact range, so Stryker also runs nested mutants; those are reported as "extra").
import { readFileSync, writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  if (i < 0) return undefined;
  const v = args[i + 1];
  args.splice(i, 2);
  return v;
};
const scopePath = opt("--scope") ?? "verification/mutation/scope.json";
const samplePath = opt("--sample");
const jsonOut = opt("--json");
if (!args.length) {
  console.error("usage: score.mjs REPORT.json [...] [--sample SAMPLE.json] [--json OUT.json] [--scope scope.json]");
  process.exit(2);
}

const scope = JSON.parse(readFileSync(scopePath, "utf8"));
const bucketOf = (file) => (Object.hasOwn(scope.standard, file) ? "standard" : "critical");
const keyOf = (file, m) =>
  `${file}|${m.location.start.line}:${m.location.start.column}-${m.location.end.line}:${m.location.end.column}|${m.mutatorName}|${m.replacement ?? ""}`;
const sample = samplePath ? new Set(JSON.parse(readFileSync(samplePath, "utf8")).keys) : null;

const STATUSES = ["Killed", "Timeout", "Survived", "NoCoverage", "RuntimeError", "CompileError", "Ignored", "Pending"];
const empty = () => Object.fromEntries([...STATUSES.map((s) => [s, 0]), ["extra", 0]]);
const perFile = {};
for (const path of args) {
  const report = JSON.parse(readFileSync(path, "utf8"));
  for (const [rawName, f] of Object.entries(report.files)) {
    const file = rawName.replaceAll("\\", "/");
    const row = (perFile[file] ??= empty());
    for (const m of f.mutants) {
      if (sample && !sample.has(keyOf(file, m))) {
        row.extra++;
        continue;
      }
      row[m.status] = (row[m.status] ?? 0) + 1;
    }
  }
}

const score = (r) => {
  const detected = r.Killed + r.Timeout;
  const scored = detected + r.Survived + r.NoCoverage;
  return { detected, scored, score: scored ? detected / scored : null };
};
const add = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + b[k]]));
const buckets = { critical: empty(), standard: empty(), overall: empty() };
for (const [file, r] of Object.entries(perFile)) {
  buckets[bucketOf(file)] = add(buckets[bucketOf(file)], r);
  buckets.overall = add(buckets.overall, r);
}

const pct = (x) => (x === null ? "n/a" : `${(100 * x).toFixed(2)}%`);
const cols = ["Killed", "Timeout", "Survived", "NoCoverage", "RuntimeError", "CompileError"];
const line = (name, r, extra = "") => {
  const s = score(r);
  return `| ${name} |${extra} ${pct(s.score)} | ${s.scored} | ${cols.map((c) => r[c]).join(" | ")} |`;
};
const out = [];
out.push("| Bucket | Raw score | Scored | Killed | Timeout | Survived | No coverage | Runtime error | Compile error |");
out.push("|---|---|---|---|---|---|---|---|---|");
for (const [name, r] of Object.entries(buckets)) out.push(line(name, r));
out.push("");
out.push("| Module | Bucket | Raw score | Scored | Killed | Timeout | Survived | No coverage | Runtime error | Compile error |");
out.push("|---|---|---|---|---|---|---|---|---|---|");
for (const [file, r] of Object.entries(perFile).sort(([a], [b]) => a.localeCompare(b))) out.push(line(file, r, ` ${bucketOf(file)} |`));
const extra = buckets.overall.extra;
if (sample) out.push("", `Sampled keys: ${sample.size}. Nested mutants run but not in the sample (not scored): ${extra}.`);
console.log(out.join("\n"));

if (jsonOut) {
  const summary = (r) => ({ ...r, ...score(r) });
  writeFileSync(
    jsonOut,
    JSON.stringify(
      {
        reports: args,
        sample: samplePath ?? null,
        buckets: Object.fromEntries(Object.entries(buckets).map(([k, r]) => [k, summary(r)])),
        files: Object.fromEntries(Object.entries(perFile).map(([f, r]) => [f, { bucket: bucketOf(f), ...summary(r) }])),
      },
      null,
      2,
    ) + "\n",
  );
}
