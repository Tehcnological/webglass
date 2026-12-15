// Verification integrity inventory. Adapted from Sentry Bridge's verification/integrity/inventory.py (commit a9cf080),
// hardened after the PR #49 adversarial review (verification/reviews/pr49-ci-review-round1.md).
//
// snapshot: measure one tree as data (tests, their bodies, the code around them, protected files, thresholds). Nothing in
//           the measured tree is executed or imported.
// check:    compare a candidate snapshot with a base snapshot and list everything that weakens evidence.
//
// CI (.github/workflows/integrity.yml) runs the BASE revision's copy of this file, with the BASE revision's policy and the
// BASE revision's installed typescript, against the candidate's files, so a pull request cannot change the yardstick.
//
//   node <base>/verification/integrity/inventory.mjs snapshot --root <tree> --policy <base>/verification/policy.json --out x.json
//   node <base>/verification/integrity/inventory.mjs check --base base.json --cand cand.json [--report r.json]
// check exits 0 clean, 3 on violations, anything else on an error (which must never be approved).
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const VIOLATIONS_EXIT = 3;
// Skipped only at the tree's root: a folder named dist elsewhere is still measured.
const SKIP_ROOT = new Set([".git", "node_modules", "dist", "bench/results", ".claude", "verification/reports"]);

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
    if (SKIP_ROOT.has(rel)) continue;
    if (e.isDirectory()) walk(root, full, out);
    else if (e.isFile()) out.push(rel);
  }
  return out;
}

const sha256 = buf => createHash("sha256").update(buf).digest("hex");
// Text is hashed with normalized line endings so a Windows checkout and a Linux runner agree; binary files byte for byte.
function fileHash(path) {
  const buf = readFileSync(path);
  return buf.includes(0) ? sha256(buf) : sha256(buf.toString("utf8").replace(/\r\n/g, "\n"));
}

// The parser comes from the same installation as this file (base's node_modules in CI), never from the measured tree.
function loadTs() {
  const here = dirname(fileURLToPath(import.meta.url));
  return createRequire(join(here, "..", "..", "package.json"))("typescript");
}

const ASSERT_CALL = /^(assert(\.\w+)?|check|t\.assert\.\w+|expect)$/;
const TEST_CALL = /^(test|it|describe|suite)(?:\.(skip|todo|only))?$/;
// requires(feature, present) in the browser checks reports UNSUPPORTED where a feature is missing: a conditional skip.
const SKIP_CALL = /^(test|it|describe|suite)\.(skip|todo)$|^t\.(skip|todo)$|^requires$/;

// Every test in a node:test file (`test(name, [options], fn)`, also inside `describe`), or in a browser cases object
// (`const cases = { "name"() {} }`). Each test gets a hash of its whole call; the file's other top-level code (imports,
// helpers, data tables, describe wrappers, loops) is kept as `support`: one hash per statement, with the tests cut out,
// so adding a test changes nothing there while editing a helper, an import or a loop's data does.
export function extractTests(ts, file, text) {
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const tests = {}, testRanges = [];
  const norm = node => node.getText(sf).replace(/\s+/g, " ").trim();
  const nameOf = (node, ids = false) => {
    if (ts.isStringLiteralLike(node) || (ids && ts.isIdentifier(node))) return { name: node.text, dynamic: false };
    if (ts.isTemplateExpression(node)) return { name: "`" + norm(node).slice(1, -1) + "`", dynamic: true };
    return { name: "[expr " + norm(node) + "]", dynamic: true };
  };
  const add = (name, dynamic, node, flags) => {
    let id = file + "::" + name, k = 2;
    while (tests[id]) id = file + "::" + name + " #" + k++; // duplicate names stay distinct, in source order
    const assertions = [];
    let skips = flags.skips;
    const visit = n => {
      if (ts.isCallExpression(n)) {
        const callee = norm(n.expression);
        if (ASSERT_CALL.test(callee)) assertions.push(norm(n));
        if (SKIP_CALL.test(callee)) skips++;
      }
      ts.forEachChild(n, visit);
    };
    visit(node);
    tests[id] = { hash: sha256(norm(node)), asserts: assertions.length, assertions: assertions.sort(), skips, only: flags.only, dynamic };
    testRanges.push([node.getStart(sf), node.getEnd()]);
  };
  // Options: an object literal is read; anything else (a variable) could hold skip, so it counts as one.
  const flagsOf = (call, kind, inherited) => {
    let skips = inherited.skips + (kind === "skip" || kind === "todo" ? 1 : 0), only = inherited.only + (kind === "only" ? 1 : 0);
    if (call.arguments.length >= 3) {
      const opts = call.arguments[1];
      if (ts.isObjectLiteralExpression(opts)) {
        for (const p of opts.properties) {
          const key = ts.isSpreadAssignment(p) ? "..." : p.name && norm(p.name);
          if (key === "skip" || key === "todo" || key === "...") skips++;
          if (key === "only") only++;
        }
      } else skips++;
    }
    return { skips, only };
  };
  const visit = (n, inherited) => {
    if (ts.isCallExpression(n) && n.arguments.length >= 2) {
      const m = TEST_CALL.exec(norm(n.expression));
      if (m) {
        const flags = flagsOf(n, m[2], inherited);
        if (m[1] === "describe" || m[1] === "suite") { ts.forEachChild(n.arguments.at(-1), c => visit(c, flags)); return; }
        const { name, dynamic } = nameOf(n.arguments[0]);
        add(name, dynamic, n, flags);
        return;
      }
    }
    if (ts.isVariableDeclaration(n) && norm(n.name) === "cases" && n.initializer && ts.isObjectLiteralExpression(n.initializer)) {
      for (const p of n.initializer.properties) {
        if (!p.name) continue;
        const { name, dynamic } = nameOf(p.name, true);
        add(name, dynamic, p, inherited);
      }
      return;
    }
    ts.forEachChild(n, c => visit(c, inherited));
  };
  visit(sf, { skips: 0, only: 0 });
  const support = [];
  for (const st of sf.statements) {
    const start = st.getStart(sf), end = st.getEnd();
    let body = "", at = start;
    for (const [a, b] of testRanges.filter(([a, b]) => a >= start && b <= end).sort((x, y) => x[0] - y[0])) {
      if (a < at) continue; // nested inside a range already cut
      body += text.slice(at, a);
      at = b;
    }
    body += text.slice(at, end);
    const kept = body.replace(/\s+/g, " ").trim();
    if (kept && kept !== ";") support.push({ hash: sha256(kept), text: kept.slice(0, 120), pure: pure(ts, st) });
  }
  return { tests, support };
}

// A statement that cannot change anything when the file loads: an import, a function declaration, or declarations whose
// initializers make no call, construction, assignment or deletion outside nested function bodies. Only such statements
// may be added to an existing test file without approval; anything else could rewire assert or the tests around it.
function pure(ts, st) {
  if (ts.isImportDeclaration(st) || ts.isFunctionDeclaration(st)) return true;
  if (!ts.isVariableStatement(st)) return false;
  let ok = true;
  const visit = n => {
    if (ts.isFunctionLike(n)) return;
    if (ts.isCallExpression(n) || ts.isNewExpression(n) || ts.isDeleteExpression(n) || ts.isTaggedTemplateExpression(n) || ts.isAwaitExpression(n)
      || (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment)
      || ts.isPrefixUnaryExpression(n) && (n.operator === ts.SyntaxKind.PlusPlusToken || n.operator === ts.SyntaxKind.MinusMinusToken)
      || ts.isPostfixUnaryExpression(n)) ok = false;
    else ts.forEachChild(n, visit);
  };
  for (const d of st.declarationList.declarations) if (d.initializer) visit(d.initializer);
  return ok;
}

// package.json's lifecycle and npm scripts decide what CI executes, so they are measured even though the file is not
// protected as a whole (dependency bumps stay routine).
function packageScripts(root) {
  try { return sha256(JSON.stringify(JSON.parse(readFileSync(join(root, "package.json"), "utf8")).scripts ?? {})); } catch { return null; }
}

export function snapshot(root, policy) {
  const ts = loadTs();
  const files = walk(root).sort();
  const testRes = policy.test_files.map(globToRegExp), protRes = policy.protected_paths.map(globToRegExp);
  const tests = {}, support = {}, protectedFiles = {};
  for (const f of files) {
    if (testRes.some(r => r.test(f))) {
      const x = extractTests(ts, f, readFileSync(join(root, f), "utf8"));
      Object.assign(tests, x.tests);
      support[f] = x.support;
    }
    if (protRes.some(r => r.test(f))) protectedFiles[f] = fileHash(join(root, f));
  }
  protectedFiles["package.json#scripts"] = packageScripts(root);
  let candidateThresholds = null;
  try { candidateThresholds = JSON.parse(readFileSync(join(root, "verification/policy.json"), "utf8")).thresholds; } catch {}
  return { tests, support, protected: protectedFiles, thresholds: policy.thresholds, candidateThresholds };
}

// A threshold under a "min" key may only rise; under a "max" key it may only fall. Removal is weakening either way.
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

function multisetMissing(base, cand, key = x => x) {
  const counts = new Map();
  for (const a of cand) counts.set(key(a), (counts.get(key(a)) ?? 0) + 1);
  const missing = [];
  for (const a of base) {
    const n = counts.get(key(a)) ?? 0;
    if (n) counts.set(key(a), n - 1); else missing.push(a);
  }
  return missing;
}

export function check(base, cand) {
  const v = [], warnings = [];
  for (const [id, b] of Object.entries(base.tests)) {
    const c = cand.tests[id];
    if (!c) { v.push({ kind: "removed-test", item: id }); continue; }
    if (c.hash !== b.hash) {
      const lost = multisetMissing(b.assertions, c.assertions);
      v.push({ kind: "test-modified", item: id + (lost.length ? ` (assertions no longer present: ${lost.join(" | ").slice(0, 300)})` : "") });
    }
    if (c.skips > b.skips) v.push({ kind: "skip-added", item: id });
    if (c.only > b.only) v.push({ kind: "only-added", item: id });
  }
  for (const [id, c] of Object.entries(cand.tests)) {
    if (base.tests[id]) continue;
    if (c.skips) v.push({ kind: "new-test-skipped", item: id });
    if (c.only) v.push({ kind: "only-added", item: id });
    if (!c.asserts) warnings.push({ kind: "new-test-without-direct-assertions", item: id });
  }
  for (const [file, sup] of Object.entries(base.support ?? {})) {
    const now = cand.support?.[file] ?? [];
    for (const s of multisetMissing(sup, now, x => x.hash)) v.push({ kind: "support-changed", item: `${file}: ${s.text}` });
    if (file in (cand.support ?? {})) for (const s of multisetMissing(now, sup, x => x.hash)) if (!s.pure) v.push({ kind: "support-added", item: `${file}: ${s.text}` });
  }
  for (const [f, h] of Object.entries(base.protected)) {
    if (!(f in cand.protected)) v.push({ kind: "protected-removed", item: f });
    else if (cand.protected[f] !== h) v.push({ kind: "protected-changed", item: f });
  }
  for (const f of Object.keys(cand.protected)) if (!(f in base.protected)) v.push({ kind: "protected-added", item: f });
  // Base's thresholds against the candidate's own policy file (which is also protected).
  thresholdViolations(base.thresholds, cand.candidateThresholds ?? cand.thresholds, "", null, v);
  const total = s => Object.values(s.tests).reduce((a, t) => a + t.asserts, 0);
  return {
    violations: v, warnings,
    growth: { tests: Object.keys(cand.tests).filter(id => !base.tests[id]).length, assertions: total(cand) - total(base) },
    baseTests: Object.keys(base.tests).length, candTests: Object.keys(cand.tests).length,
  };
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
    writeFileSync(arg("out"), JSON.stringify(snap, null, 1) + "\n");
    console.log(`${Object.keys(snap.tests).length} tests, ${Object.keys(snap.protected).length} protected items`);
  } else if (cmd === "check") {
    const base = JSON.parse(readFileSync(arg("base"), "utf8")), cand = JSON.parse(readFileSync(arg("cand"), "utf8"));
    const r = check(base, cand);
    if (arg("report")) writeFileSync(arg("report"), JSON.stringify(r, null, 1) + "\n");
    console.log(`tests ${r.baseTests} -> ${r.candTests} (+${r.growth.tests} new), assertions ${r.growth.assertions >= 0 ? "+" : ""}${r.growth.assertions}`);
    for (const x of r.warnings) console.log(`warning:${x.kind}: ${x.item}`);
    for (const x of r.violations) console.log(`integrity:${x.kind}: ${x.item}`);
    process.exitCode = r.violations.length ? VIOLATIONS_EXIT : 0;
  } else {
    console.error("usage: inventory.mjs snapshot|check ...");
    process.exitCode = 2;
  }
}
