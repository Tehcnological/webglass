// StrykerJS test runner plugin that runs the real-browser checks (test/browser/*.mjs) against the instrumented dist/.
// Config: stryker.browser.config.mjs. Why and how it was qualified: BROWSER.md.
//
// One Chromium per Stryker worker, launched once and reused. Every dry run and mutant run gets a fresh page, so modules
// are evaluated anew and nothing a mutant does survives into the next run. The page imports each check module and calls
// that module's own verify(root), so its setup (warm-up, mount size) is exactly what scripts/browser-check.mjs runs.
// Where a module exports `cases`, the runner swaps the entries it should not run for no-ops before verify() reads them,
// and records coverage per case (Stryker's currentTestId). verify.mjs exports no `cases`: it always runs whole, and its
// coverage is attributed per case by watching verify() replace the root's child before each case.
// Test ids are "<module>::<case name>". Code a module runs outside its cases (verify.mjs aside) is "<module>::(setup)".
// Module-load code (imports of dist/) is static coverage, which Stryker answers by running every test.
import { commonTokens, declareClassPlugin, PluginKind, tokens } from "@stryker-mutator/api/plugin";
import { determineHitLimitReached, DryRunStatus, MutantRunStatus, TestStatus, toMutantRunResult } from "@stryker-mutator/api/test-runner";
import { chromium } from "@playwright/test";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { readFileSync, writeFileSync } from "node:fs";

// Each check module and the runner page scripts/browser-check.mjs opens for it. The runner serves that page without its
// module script (same styles, same root element), then runs the module itself.
export const MODULES = { "test/browser/verify.mjs": "index.html", "test/browser/gaps.mjs": "gaps.html", "test/browser/oracle-attitude-vsi.mjs": "oracle.html", "test/browser/classic-state.mjs": "classic-state.html", "test/browser/semantic-nrst.mjs": "semantic-nrst.html", "test/browser/semantic-wpt.mjs": "semantic-wpt.html", "test/browser/semantic-aux.mjs": "semantic-aux.html", "test/browser/semantic-pfd.mjs": "semantic-pfd.html", "test/browser/semantic-fpl.mjs": "semantic-fpl.html", "test/browser/semantic-radios.mjs": "semantic-radios.html", "test/browser/semantic-eis.mjs": "semantic-eis.html", "test/browser/semantic-map.mjs": "semantic-map.html", "test/browser/semantic-afcs.mjs": "semantic-afcs.html", "test/browser/semantic-extract.mjs": "semantic-extract.html" };
const HARNESS = "/test/browser/__mutation__";
const SETUP = "(setup)";
const TIMES = ".webglass-browser-times.json"; // in the sandbox (the workers' working directory)

// Runs in the page. plan: [{ module, select: null (all) | [case names], bail }]. Returns { rows, coverage, hitCount }.
async function harness(plan) {
  const ns = globalThis.__stryker__;
  const root = document.querySelector("#units, #root");
  const rows = [], time = {};
  let failed = false;
  for (const { module, select, bail } of plan) {
    ns.currentTestId = module + "::(setup)";
    let m;
    try { m = await import("/" + module); } catch (e) { rows.push({ id: module + "::(load)", error: String(e?.stack ?? e) }); failed = true; break; }
    const names = m.cases ? Object.keys(m.cases) : null;
    const wanted = select && new Set(select);
    if (names) {
      for (const name of names) {
        const fn = m.cases[name];
        m.cases[name] = async mount => {
          if ((wanted && !wanted.has(name)) || (failed && bail)) return;
          ns.currentTestId = module + "::" + name;
          const t0 = performance.now();
          try { await fn(mount); } catch (e) { failed = true; throw e; } finally { time[module + "::" + name] = performance.now() - t0; ns.currentTestId = module + "::(setup)"; }
        };
      }
    } else {
      // No exported cases: attribute coverage by the root's child being replaced, which verify() does before each case.
      let i = 0, last;
      const lap = () => { const now = performance.now(); if (i > 0) time[module + "::#" + (i - 1)] = now - last; last = now; };
      root.replaceChildren = function (...a) { lap(); ns.currentTestId = module + "::#" + i++; return Element.prototype.replaceChildren.apply(this, a); };
      var endLap = lap;
    }
    let results;
    const t0 = performance.now();
    try { results = await m.verify(root); } catch (e) { rows.push({ id: module + "::(setup)", error: String(e?.stack ?? e) }); failed = true; }
    if (!names) endLap();
    delete root.replaceChildren;
    const total = performance.now() - t0;
    ns.currentTestId = undefined;
    if (!results) { if (bail) break; continue; }
    results.forEach((r, i) => {
      if (wanted && names && !wanted.has(r.test)) return;
      const id = module + "::" + r.test;
      if (!names) time[id] = time[module + "::#" + i];
      // Rename the positional coverage ids verify.mjs got to the case names verify() reported.
      if (!names && ns.mutantCoverage?.perTest[module + "::#" + i]) {
        ns.mutantCoverage.perTest[id] = ns.mutantCoverage.perTest[module + "::#" + i];
        delete ns.mutantCoverage.perTest[module + "::#" + i];
      }
      // An Unsupported check (a missing platform feature) is not a pass; in Chromium none is expected.
      rows.push({ id, ms: time[id] ?? 0, error: r.error ?? (r.unsupported ? "unsupported: " + r.unsupported : undefined) });
      if (r.error || r.unsupported) failed = true;
    });
    if (!names) for (const r of results) if (r.error) failed = true;
    const inCases = rows.filter(r => r.id.startsWith(module + "::")).reduce((a, r) => a + r.ms, 0);
    rows.push({ id: module + "::(setup)", ms: Math.max(0, total - inCases) });
    if (failed && bail) break;
  }
  return { rows, coverage: ns.mutantCoverage, hitCount: ns.hitCount };
}

export class BrowserTestRunner {
  static inject = tokens(commonTokens.options, commonTokens.logger);
  constructor(options, log) {
    this.log = log;
    // WEBGLASS_BROWSER_MODULES (comma-separated) restricts a targeted run to some modules (verification/mutation/targeted.mjs).
    const only = process.env.WEBGLASS_BROWSER_MODULES?.split(",").filter(Boolean);
    this.modules = Object.keys(MODULES).filter(m => !only || only.includes(m));
    this.timeoutMs = options.webglassBrowser?.dryRunTimeoutMs ?? 30 * 60000;
  }
  capabilities() { return { reloadEnvironment: true }; }

  async init() {
    const { serve } = await import(pathToFileURL(resolve("scripts/serve.mjs")).href);
    this.server = await serve(process.cwd());
    await this.launch();
  }
  async launch() {
    this.browser = await chromium.launch();
    this.context = await this.browser.newContext({ viewport: { width: 1700, height: 1000 } });
    const { readFile } = await import("node:fs/promises");
    for (const page of Object.values(MODULES)) {
      const html = (await readFile(resolve("test/browser", page), "utf8")).replace(/<script type="module">[\s\S]*?<\/script>/, "");
      await this.context.route("**" + HARNESS + page, route => route.fulfill({ contentType: "text/html", body: html }));
    }
  }
  async dispose() {
    await this.browser?.close().catch(() => {});
    this.server?.close();
  }

  // Runs each module of the plan in its own fresh page, stopping after a failure when bailing. Returns
  // { rows, coverage, hitCount, pageErrors? } or { timeout: true } / { error }.
  async run(plan, ns, timeoutMs) {
    const deadline = Date.now() + timeoutMs, rows = [], coverage = { static: {}, perTest: {} }, pageErrors = [];
    let hitCount = 0;
    for (const entry of plan) {
      const out = await this.page(entry, ns, Math.max(1, deadline - Date.now()));
      if (!out.rows) return out;
      rows.push(...out.rows);
      hitCount += out.hitCount ?? 0;
      if (out.pageErrors) pageErrors.push(...out.pageErrors);
      for (const [id, n] of Object.entries(out.coverage?.static ?? {})) coverage.static[id] = (coverage.static[id] ?? 0) + n;
      Object.assign(coverage.perTest, out.coverage?.perTest ?? {});
      if (entry.bail && (out.pageErrors || out.rows.some(r => r.error))) break;
    }
    return { rows, coverage, hitCount, ...(pageErrors.length ? { pageErrors } : {}) };
  }

  async page(entry, ns, timeoutMs) {
    const page = await this.context.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await page.addInitScript(n => { for (const o of [Math, JSON, Reflect]) Object.freeze(o); globalThis.__stryker__ = n; }, ns);
    let timer;
    const timeout = new Promise(ok => { timer = setTimeout(() => ok({ timeout: true }), timeoutMs); });
    try {
      const run = (async () => {
        await page.goto(this.server.url + HARNESS + MODULES[entry.module]);
        return await page.evaluate(harness, [entry]);
      })().catch(e => ({ error: String(e?.message ?? e) }));
      const out = await Promise.race([run, timeout]);
      if (out.rows && errors.length) out.pageErrors = errors;
      return out;
    } finally {
      clearTimeout(timer);
      // A page stuck in an endless loop may not close; then the browser is replaced.
      const closed = await Promise.race([page.close({ runBeforeUnload: false }).then(() => true, () => false), new Promise(ok => setTimeout(() => ok(false), 5000))]);
      if (!closed) { this.log.warn("browser-runner: a page did not close; relaunching Chromium"); await this.browser.close().catch(() => {}); await this.launch(); }
    }
  }

  plan(testFilter, bail) {
    if (!testFilter) return this.modules.map(module => ({ module, select: null, bail }));
    const by = new Map();
    for (const id of testFilter) {
      const [module, name] = [id.slice(0, id.indexOf("::")), id.slice(id.indexOf("::") + 2)];
      if (!by.has(module)) by.set(module, new Set());
      if (name !== SETUP) by.get(module).add(name);
    }
    // Cheapest module first, so a mutant some quick check kills never waits for the slow ones (bail stops after it).
    // Cases keep their order inside a module, as verify() runs them in the dry run.
    const times = this.times();
    const cost = m => [...by.get(m)].reduce((a, n) => a + (times[m + "::" + n] ?? 0), times[m + "::" + SETUP] ?? 0);
    return this.modules.filter(m => by.has(m)).sort((a, b) => cost(a) - cost(b)).map(module => ({ module, select: [...by.get(module)], bail }));
  }

  // Dry-run case times, shared through the sandbox: only one worker runs the dry run.
  times() {
    if (!this.timesCache) { try { this.timesCache = JSON.parse(readFileSync(TIMES, "utf8")); } catch { return {}; } }
    return this.timesCache;
  }

  toTests(rows) {
    return rows.map(r => ({ id: r.id, name: r.id, timeSpentMs: Math.round(r.ms ?? 0), status: r.error ? TestStatus.Failed : TestStatus.Success, ...(r.error ? { failureMessage: r.error } : {}) }));
  }

  async dryRun(options) {
    const out = await this.run(this.plan(undefined, !options.disableBail), {}, this.timeoutMs);
    if (!out.rows) return { status: out.timeout ? DryRunStatus.Timeout : DryRunStatus.Error, errorMessage: out.error ?? "dry run timed out" };
    const tests = this.toTests(out.rows);
    writeFileSync(TIMES, JSON.stringify(Object.fromEntries(tests.map(t => [t.id, t.timeSpentMs]))));
    if (out.pageErrors) tests.push({ id: "(page errors)", name: "(page errors)", timeSpentMs: 0, status: TestStatus.Failed, failureMessage: out.pageErrors.join("\n") });
    return { status: DryRunStatus.Complete, tests, mutantCoverage: out.coverage ?? { static: {}, perTest: {} } };
  }

  async mutantRun(options) {
    const ns = { activeMutant: options.activeMutant.id };
    if (options.hitLimit) Object.assign(ns, { hitLimit: options.hitLimit, hitCount: 0 });
    const out = await this.run(this.plan(options.testFilter, !options.disableBail), ns, options.timeout);
    if (out.timeout) return { status: MutantRunStatus.Timeout, reason: `browser checks exceeded ${options.timeout} ms` };
    if (!out.rows) return { status: MutantRunStatus.Error, errorMessage: out.error };
    const hit = determineHitLimitReached(out.hitCount, options.hitLimit);
    if (hit) return toMutantRunResult(hit);
    const tests = this.toTests(out.rows);
    // An uncaught page error under a mutant is a failure the user would see in the console.
    if (out.pageErrors) tests.push({ id: "(page errors)", name: "(page errors)", timeSpentMs: 0, status: TestStatus.Failed, failureMessage: out.pageErrors.join("\n") });
    return toMutantRunResult({ status: DryRunStatus.Complete, tests });
  }
}

export const strykerPlugins = [declareClassPlugin(PluginKind.TestRunner, "webglass-browser", BrowserTestRunner)];
