// Runs bench/index.html in Playwright Chromium and writes raw results with the environment that produced them.
// Usage: node scripts/bench.mjs [label] [--cpu=4] [--gate=verification/policy.json]
// label defaults to the short commit; --cpu throttles via CDP; --gate fails on a structural threshold the policy sets.
// Wall-clock numbers are reported, never gated: shared CI runners are too noisy for them (see verification/README.md).
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execSync } from "node:child_process";
import os from "node:os";
import { chromium } from "@playwright/test";
import { serve } from "./serve.mjs";

const root = process.cwd();
const server = await serve(root);

const args = process.argv.slice(2);
const cpu = Number(args.find(a => a.startsWith("--cpu="))?.slice(6) ?? 1);
const commit = execSync("git rev-parse HEAD").toString().trim();
const label = args.find(a => !a.startsWith("--")) ?? commit.slice(0, 7);

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => m.type() === "error" && errors.push(m.text()));
const cdp = await page.context().newCDPSession(page);
await cdp.send("Performance.enable");
if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
await page.goto(`${server.url}/bench/index.html`);
await page.waitForFunction(() => window.benchReady);

const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
const scenarios = await page.evaluate(() => Object.keys(window.bench.SCENARIOS));
const results = [];
for (const profile of ["classic", "nxi"]) {
  for (const scenario of scenarios) {
    await cdp.send("HeapProfiler.collectGarbage");
    const a = await metrics();
    const r = await page.evaluate(([p, s]) => window.bench.run(document.getElementById("root"), p, s), [profile, scenario]);
    const b = await metrics();
    await cdp.send("HeapProfiler.collectGarbage");
    const c = await metrics();
    r.cdp = {
      scriptMs: (b.ScriptDuration - a.ScriptDuration) * 1000,
      layoutMs: (b.LayoutDuration - a.LayoutDuration) * 1000,
      styleMs: (b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000,
      taskMs: (b.TaskDuration - a.TaskDuration) * 1000,
      layoutCount: b.LayoutCount - a.LayoutCount,
      styleCount: b.RecalcStyleCount - a.RecalcStyleCount,
      heapBefore: a.JSHeapUsedSize, heapPeak: b.JSHeapUsedSize, heapAfterGc: c.JSHeapUsedSize,
      nodesAfterGc: c.Nodes, listenersAfterGc: c.JSEventListeners,
    };
    if (r.frames) r.cdp.renderMsPerFrame = (r.cdp.taskMs) / r.frames;
    results.push(r);
    console.log(`${profile.padEnd(7)} ${scenario.padEnd(18)} set p95 ${r.setMs?.p95.toFixed(2) ?? "-"} ms  frame p95 ${r.frameMs?.p95.toFixed(1) ?? "-"} ms  task/frame ${r.cdp.renderMsPerFrame?.toFixed(2) ?? "-"} ms  mut/frame p50 ${r.mutationRecordsPerFrame?.p50 ?? "-"}  mount p50 ${r.mountMs.p50.toFixed(1)} ms`);
  }
}
await browser.close();
server.close();

const out = {
  label, commit, date: new Date().toISOString(), cpuThrottle: cpu,
  env: { node: process.version, browser: `chromium ${browser.version()}`, platform: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0]?.model, cores: os.cpus().length },
  errors, results,
};
await mkdir(join(root, "bench/results"), { recursive: true });
const file = join(root, "bench/results", `${label}${cpu > 1 ? `-cpu${cpu}` : ""}.json`);
await writeFile(file, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${file}${errors.length ? `; ${errors.length} page errors` : ""}`);
if (errors.length) process.exitCode = 1;

const gate = args.find(a => a.startsWith("--gate="))?.slice(7);
if (gate) {
  const max = JSON.parse(await readFile(gate, "utf8")).thresholds.performance.max;
  for (const r of results.filter(r => r.scenario.startsWith("idle-"))) {
    const limit = max.idle_mutation_records_per_frame_p50[r.profile], got = r.mutationRecordsPerFrame.p50;
    if (!(got <= limit)) { console.log(`performance:idle-mutations: ${r.profile} ${r.scenario} ${got} per frame, limit ${limit}`); process.exitCode = 1; }
  }
}
