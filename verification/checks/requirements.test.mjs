// Self-check for the requirements registry (verification/requirements.json, workstream A). Every requirement carries the
// required fields with allowed values; ids are unique; every check id is a test in the current inventory (measured with
// verification/integrity/inventory.mjs over this tree, not taken from the draft JSON); every implementation path exists;
// evidence matches the draft classification of its checks; and every critical requirement with no check is listed in
// `gaps`, so a gap is visible rather than silent.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { snapshot } from "../integrity/inventory.mjs";

const read = p => readFileSync(p, "utf8");
const registry = JSON.parse(read("verification/requirements.json"));
const reqs = registry.requirements;
const policy = JSON.parse(read("verification/policy.json"));
const inventory = snapshot(".", { ...policy, protected_paths: [] }).tests;
const draft = JSON.parse(read("verification/test-inventory.draft.json"));

const AREA = { ATT: "attitude", TAPE: "tapes", VSI: "vsi", HSI: "hsi", CDI: "cdi/gs", BRG: "bearings", UA: "unusual attitude", AHRS: "ahrs", FAIL: "failures", REV: "reversionary", MV: "magvar", EIS: "eis", AFCS: "afcs", ANN: "annunciations", RAD: "radios", "NAV-RCV": "radios", XPDR: "xpdr", TMR: "timers", FPL: "fpl edit", DTO: "direct-to", HOLD: "holds/missed", SEQ: "gps sequencing", PROC: "procedures", MAP: "map", NAVD: "navdata", IN: "input", LBL: "labels", MD: "multi-display", API: "api", VUE: "vue" };
const ENUM = {
  profile: ["classic", "nxi", "both"],
  kind: ["garmin-classic", "garmin-nxi", "faa", "fg1000", "trainer", "owner", "webglass-decision", "approximation", "unsupported"],
  status: ["specified", "fg1000-port", "trainer-observed", "approximation", "webglass-decision", "unsupported", "disputed"],
  evidence: ["independent", "requirement", "consistency", "regression", "robustness", "none"],
  criticality: ["critical", "standard"],
};
const RANK = ENUM.evidence.slice(0, 5);

test("every requirement has the required fields with allowed values", () => {
  assert.ok(Array.isArray(reqs) && reqs.length > 0);
  for (const r of reqs) {
    const at = r.id;
    assert.match(r.id, /^[A-Z]+(-[A-Z]+)*-\d{3}$/, at);
    const prefix = Object.keys(AREA).filter(p => r.id.startsWith(p + "-")).sort((a, b) => b.length - a.length)[0];
    assert.ok(prefix, `${at}: unknown id prefix`);
    assert.equal(r.area, AREA[prefix], `${at}: area does not match its prefix`);
    for (const k of ["profile", "status", "evidence", "criticality"]) assert.ok(ENUM[k].includes(r[k]), `${at}: ${k} ${r[k]}`);
    assert.ok(ENUM.kind.includes(r.source?.kind), `${at}: source.kind ${r.source?.kind}`);
    assert.ok(typeof r.source.ref === "string" && r.source.ref.trim(), `${at}: source.ref`);
    assert.ok(typeof r.description === "string" && r.description.length >= 15, `${at}: description`);
    for (const k of ["checks", "implementation", "exceptions"]) assert.ok(Array.isArray(r[k]), `${at}: ${k} is not an array`);
    for (const e of r.exceptions) assert.ok(typeof e === "string" && e.trim(), `${at}: empty exception`);
    if (r.status === "fg1000-port") assert.equal(r.source.kind, "fg1000", `${at}: an FG1000 port cites FG1000`);
    if (r.status === "trainer-observed") assert.equal(r.source.kind, "trainer", `${at}: trainer-observed cites the trainer`);
    if (r.source.kind === "unsupported") assert.equal(r.status, "unsupported", at);
    if (["approximation", "unsupported", "disputed"].includes(r.status)) assert.ok(r.exceptions.length, `${at}: ${r.status} needs an exception saying why`);
  }
});

test("requirement ids are unique", () => {
  const seen = new Set();
  for (const r of reqs) { assert.ok(!seen.has(r.id), `duplicate ${r.id}`); seen.add(r.id); }
});

test("every check is a test in the current inventory", () => {
  for (const r of reqs) {
    assert.equal(new Set(r.checks).size, r.checks.length, `${r.id}: repeated check`);
    for (const c of r.checks) assert.ok(Object.hasOwn(inventory, c), `${r.id}: ${c} is not in the inventory`);
  }
});

test("every implementation path exists", () => {
  for (const r of reqs) for (const p of r.implementation) {
    assert.ok(!p.startsWith("/") && !p.includes(".."), `${r.id}: ${p} is not repo-relative`);
    assert.ok(existsSync(p), `${r.id}: ${p} does not exist`);
  }
});

test("evidence is the strongest draft class among the checks, and none without checks", () => {
  // Draft ids of template-named tests are shortened; match them to the inventory id by file and normalized prefix.
  const norm = s => s.replace(/^\[expr /, "").replace(/\]$/, "").replace(/^[`"]|[`"]$/g, "");
  const cls = new Map();
  for (const d of draft) {
    if (Object.hasOwn(inventory, d.id)) { cls.set(d.id, d.class); continue; }
    const name = norm(d.id.slice(d.file.length + 2));
    const hits = Object.keys(inventory).filter(i => i.startsWith(d.file + "::") && norm(i.slice(d.file.length + 2)).startsWith(name));
    if (hits.length === 1) cls.set(hits[0], d.class);
  }
  for (const r of reqs) {
    if (!r.checks.length) { assert.equal(r.evidence, "none", r.id); continue; }
    const classes = r.checks.map(c => cls.get(c)).filter(Boolean);
    if (classes.length < r.checks.length) continue; // a check newer than the draft: classify it before trusting evidence
    assert.equal(r.evidence, RANK.find(c => classes.includes(c)), r.id);
  }
});

test("every critical requirement with no check is listed in gaps, and gaps lists nothing else", () => {
  assert.ok(Array.isArray(registry.gaps));
  const want = reqs.filter(r => r.criticality === "critical" && !r.checks.length).map(r => r.id).sort();
  const have = registry.gaps.map(g => g.id).sort();
  assert.deepEqual(have, want);
  for (const g of registry.gaps) assert.ok(typeof g.reason === "string" && g.reason.trim(), `${g.id}: gap without a reason`);
});

test("cited page numbers appear somewhere in the repository's own material, and no em dashes", () => {
  // Guards against invented pages: a page a requirement cites must be cited by README, docs, CHANGELOG, src, vue or test.
  const corpus = [read("README.md"), read("CHANGELOG.md")];
  const walk = d => { for (const e of readdirSync(d)) { const p = d + "/" + e; if (/^src\/(svg|fg1000|fonts)/.test(p)) continue; statSync(p).isDirectory() ? walk(p) : /\.(ts|mjs|vue|md|js)$/.test(p) && corpus.push(read(p)); } };
  for (const d of ["src", "test", "vue", "docs"]) walk(d);
  const PAGE = /\b(?:pp?\.|PDF)\s?(\d+(?:\s?(?:-|,|and)\s?\d+)*)/g;
  const pages = s => [...s.matchAll(PAGE)].flatMap(m => m[1].split(/\s?(?:-|,|and)\s?/).map(Number));
  const known = new Set(corpus.flatMap(pages));
  for (const r of reqs) for (const n of pages(r.source.ref)) assert.ok(known.has(n), `${r.id}: page ${n} is cited nowhere else`);
  assert.ok(!read("verification/requirements.json").includes("\u2014"), "em dash in requirements.json");
});
