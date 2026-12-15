// Verification integrity inventory. Adapted from Sentry Bridge's verification/integrity/inventory.py (commit a9cf080).
//
// snapshot: measure one tree (tests, assertions, skips, protected file hashes, thresholds) under a given policy.
// check:    compare a candidate snapshot with a base snapshot and list everything that weakens evidence.
//
// CI runs the BASE revision's copy of this file, with the BASE revision's policy, against both trees, so a pull request
// cannot change the yardstick it is measured with. Unlike the reference, the policy is read from base too.
//
//   node <base>/verification/integrity/inventory.mjs snapshot --root <tree> --policy <base>/verification/policy.json --out x.json
//   node <base>/verification/integrity/inventory.mjs check --base base.json --cand cand.json [--report r.json]
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

const SKIP_DIRS = new Set([".git", "node_modules", "dist", "bench/results", ".claude", "verification/reports"]);

export function globToRegExp(glob) {
  let re = "";
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === "*" && glob[i + 1] === "*") {
      i++;
      if (glob[i + 1] === "/") { i++; re += "(?:.*/)?"; } else re += ".*";
    } else if (c === "*") re += "[^/]*";
    else if (c === "?") re += "[^/]";
    else re += c.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp("^" + re + "$");
}

function walk(root, dir = root, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, e.name), rel = relative(root, full).split(sep).join("/");
    if (SKIP_DIRS.has(rel) || SKIP_DIRS.has(e.name)) continue;
    if (e.isDirectory()) walk(root, full, out);
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

const sha256 = buf => createHash("sha256").update(buf).digest("hex");
// Hash text with normalized line endings so a Windows checkout and a Linux runner agree.
const fileHash = path => sha256(readFileSync(path, "utf8").replace(/\r\n/g, "\n"));

function loadTs() {
  // The parser is the typescript installed in the working directory (the candidate in CI); the measuring code is base's.
  return createRequire(resolve("package.json"))("typescript");
}

const ASSERT_CALL = /^(assert(\.\w+)?|check|t\.assert\.\w+|expect)$/;
const SKIP_CALL = /^(test|it|describe)\.(skip|todo)$|^t\.(skip|todo)$/;

// Every test in a node:test file (`test("name", fn)`), or in a browser cases object (`const cases = { "name"() {} }`).
export function extractTests(ts, file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const tests = {};
  const norm = node => node.getText(sf).replace(/\s+/g, " ").trim();
  const nameOf = (node, ids = false) => ts.isStringLiteralLike(node) || (ids && ts.isIdentifier(node)) ? node.text : ts.isTemplateExpression(node) ? "`" + norm(node).slice(1, -1) + "`" : null;
  const measure = body => {
    const assertions = [];
    let skips = 0;
    const visit = n => {
      if (ts.isCallExpression(n)) {
        const callee = norm(n.expression);
        if (ASSERT_CALL.test(callee)) assertions.push(norm(n));
        if (SKIP_CALL.test(callee)) skips++;
      }
      ts.forEachChild(n, visit);
    };
    visit(body);
    return { assertions, skips };
  };
  const add = (name, body, extra = {}) => {
    let id = file + "::" + name, k = 2;
    while (tests[id]) id = file + "::" + name + " #" + k++; // duplicate names stay distinct, in source order
    const m = measure(body);
    tests[id] = { asserts: m.assertions.length, assertions: m.assertions.sort(), skips: m.skips + (extra.skips ?? 0), only: extra.only ?? 0, dynamic: name.startsWith("`") };
  };
  const visit = n => {
    if (ts.isCallExpression(n) && n.arguments.length >= 2) {
      const callee = norm(n.expression), name = nameOf(n.arguments[0]);
      const m = /^(test|it)(?:\.(skip|todo|only))?$/.exec(callee);
      if (m && name !== null) {
        let skips = m[2] === "skip" || m[2] === "todo" ? 1 : 0, only = m[2] === "only" ? 1 : 0;
        const opts = n.arguments.length >= 3 && ts.isObjectLiteralExpression(n.arguments[1]) ? n.arguments[1] : null;
        for (const p of opts?.properties ?? []) {
          const key = p.name && norm(p.name);
          if (key === "skip" || key === "todo") skips++;
          if (key === "only") only++;
        }
        add(name, n.arguments.at(-1), { skips, only });
        return;
      }
    }
    if (ts.isVariableDeclaration(n) && norm(n.name) === "cases" && n.initializer && ts.isObjectLiteralExpression(n.initializer)) {
      for (const p of n.initializer.properties) {
        const name = p.name ? nameOf(p.name, true) : null;
        if (name !== null) add(name, p);
      }
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  // describe.skip / describe.only around tests: count against every test in the file, conservatively.
  const fileSkips = (text.match(/\bdescribe\.(skip|todo)\(/g) ?? []).length, fileOnly = (text.match(/\bdescribe\.only\(/g) ?? []).length;
  if (fileSkips || fileOnly) for (const t of Object.values(tests)) { t.skips += fileSkips; t.only = Math.max(t.only, fileOnly ? 1 : 0); }
  return tests;
}

export function snapshot(root, policy) {
  const ts = loadTs();
  const files = walk(root).sort();
  const testRes = policy.test_files.map(globToRegExp), protRes = policy.protected_paths.map(globToRegExp);
  const tests = {}, protectedFiles = {};
  for (const f of files) {
    if (testRes.some(r => r.test(f))) Object.assign(tests, extractTests(ts, f, readFileSync(join(root, f), "utf8")));
    if (protRes.some(r => r.test(f))) protectedFiles[f] = fileHash(join(root, f));
  }
  return { tests, protected: protectedFiles, thresholds: policy.thresholds };
}

// A threshold under a "min" key may only rise; under a "max" key it may only fall. Removal is lowering either way.
function thresholdViolations(base, cand, path = "", dir = null, out = []) {
  for (const [k, v] of Object.entries(base ?? {})) {
    const d = k === "min" ? "min" : k === "max" ? "max" : dir, p = path ? path + "." + k : k;
    const c = cand?.[k];
    if (v !== null && typeof v === "object") thresholdViolations(v, c, p, d, out);
    else if (typeof v === "number") {
      if (typeof c !== "number") out.push({ kind: "threshold-removed", item: p });
      else if ((d === "max" && c > v) || (d !== "max" && c < v)) out.push({ kind: "threshold-weakened", item: `${p}: ${v} -> ${c}` });
    }
  }
  return out;
}

function multisetMissing(base, cand) {
  const counts = new Map();
  for (const a of cand) counts.set(a, (counts.get(a) ?? 0) + 1);
  const missing = [];
  for (const a of base) {
    const n = counts.get(a) ?? 0;
    if (n) counts.set(a, n - 1); else missing.push(a);
  }
  return missing;
}

export function check(base, cand) {
  const v = [];
  for (const [id, b] of Object.entries(base.tests)) {
    const c = cand.tests[id];
    if (!c) { v.push({ kind: "removed-test", item: id }); continue; }
    if (c.asserts < b.asserts) v.push({ kind: "fewer-assertions", item: `${id}: ${b.asserts} -> ${c.asserts}` });
    for (const a of multisetMissing(b.assertions, c.assertions)) v.push({ kind: "assertion-changed", item: `${id}: ${a}` });
    if (c.skips > b.skips) v.push({ kind: "skip-added", item: id });
    if (c.only > b.only) v.push({ kind: "only-added", item: id });
  }
  for (const [id, c] of Object.entries(cand.tests)) {
    if (base.tests[id]) continue;
    if (c.skips) v.push({ kind: "new-test-skipped", item: id });
    if (c.only) v.push({ kind: "only-added", item: id });
    if (!c.asserts) v.push({ kind: "new-test-without-assertions", item: id });
  }
  for (const [f, h] of Object.entries(base.protected)) {
    if (!(f in cand.protected)) v.push({ kind: "protected-removed", item: f });
    else if (cand.protected[f] !== h) v.push({ kind: "protected-changed", item: f });
  }
  for (const f of Object.keys(cand.protected)) if (!(f in base.protected)) v.push({ kind: "protected-added", item: f });
  // Both snapshots carry base's thresholds (CI passes base's policy for both); the candidate's own policy file is
  // protected, so a weakened candidate policy shows as protected-changed. This compares the candidate file's values too.
  thresholdViolations(base.thresholds, cand.candidateThresholds ?? cand.thresholds, "", null, v);
  const growth = {
    tests: Object.keys(cand.tests).filter(id => !base.tests[id]).length,
    assertions: Object.values(cand.tests).reduce((a, t) => a + t.asserts, 0) - Object.values(base.tests).reduce((a, t) => a + t.asserts, 0),
  };
  return { violations: v, growth, baseTests: Object.keys(base.tests).length, candTests: Object.keys(cand.tests).length };
}

function arg(name) {
  const i = process.argv.indexOf("--" + name);
  return i > 0 ? process.argv[i + 1] : undefined;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const cmd = process.argv[2];
  if (cmd === "snapshot") {
    const root = arg("root") ?? ".", policy = JSON.parse(readFileSync(arg("policy") ?? join(root, "verification/policy.json"), "utf8"));
    const snap = snapshot(root, policy);
    try { snap.candidateThresholds = JSON.parse(readFileSync(join(root, "verification/policy.json"), "utf8")).thresholds; } catch { snap.candidateThresholds = null; }
    writeFileSync(arg("out"), JSON.stringify(snap, null, 1) + "\n");
    console.log(`${Object.keys(snap.tests).length} tests, ${Object.keys(snap.protected).length} protected files`);
  } else if (cmd === "check") {
    const base = JSON.parse(readFileSync(arg("base"), "utf8")), cand = JSON.parse(readFileSync(arg("cand"), "utf8"));
    const r = check(base, cand);
    if (arg("report")) writeFileSync(arg("report"), JSON.stringify(r, null, 1) + "\n");
    console.log(`tests ${r.baseTests} -> ${r.candTests} (+${r.growth.tests} new), assertions ${r.growth.assertions >= 0 ? "+" : ""}${r.growth.assertions}`);
    for (const x of r.violations) console.log(`integrity:${x.kind}: ${x.item}`);
    process.exitCode = r.violations.length ? 1 : 0;
  } else {
    console.error("usage: inventory.mjs snapshot|check ...");
    process.exitCode = 2;
  }
}
