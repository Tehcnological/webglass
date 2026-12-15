// Runs bench/index.html in Playwright Chromium and writes raw results, a summary with run-to-run variance, and the
// environment that produced them.
//
//   node scripts/bench.mjs [label] [--runs=5] [--cpu=4] [--only=scenario,...] [--base=<checkout>] [--gate=<policy.json>]
//
// Each run is a fresh browser. Every scenario gets a discarded warmup pass (a quarter of its frames) in the same page,
// then one measured pass. With --base, the other checkout's dist/ (and the font it loads) is copied in and measured in
// the same browser, alternating which build goes first (ABBA), so both see the same machine state. Wall-clock numbers
// are reported with their spread, never gated: shared CI runners are too noisy. --gate applies the policy's structural
// thresholds to the median run of this checkout's build.
import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { execSync } from "node:child_process";
import os from "node:os";
import { chromium } from "@playwright/test";
import { serve } from "./serve.mjs";

const root = process.cwd();
const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const runs = Number(opt("runs") ?? 5), cpu = Number(opt("cpu") ?? 1), only = opt("only")?.split(","), baseDir = opt("base"), gate = opt("gate");
const commit = execSync("git rev-parse HEAD").toString().trim();
const label = args.find(a => !a.startsWith("--")) ?? commit.slice(0, 7);

const builds = [{ name: "candidate", dist: "../dist/", commit }];
if (baseDir) {
  // Copied under bench/results/ (ignored by git and the integrity inventory); the font path is relative to dist/.
  const to = join(root, "bench/results/base");
  await rm(to, { recursive: true, force: true });
  await cp(resolve(baseDir, "dist"), join(to, "dist"), { recursive: true });
  await cp(resolve(baseDir, "src/fonts"), join(to, "src/fonts"), { recursive: true });
  builds.push({ name: "base", dist: "../bench/results/base/dist/", commit: execSync("git rev-parse HEAD", { cwd: baseDir }).toString().trim() });
}

const server = await serve(root);
const raw = [], errors = [];
let browserVersion = "";
for (let run = 0; run < runs; run++) {
  const browser = await chromium.launch();
  browserVersion = browser.version();
  const page = await browser.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 1 });
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => m.type() === "error" && errors.push(m.text()));
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Performance.enable");
  if (cpu > 1) await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  await page.goto(`${server.url}/bench/index.html`);
  await page.waitForFunction(() => window.benchReady);
  const metrics = async () => Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
  const scenarios = (await page.evaluate(() => Object.entries(window.bench.SCENARIOS).map(([k, v]) => [k, v.frames])))
    .filter(([k]) => !only || only.includes(k));
  for (const profile of ["classic", "nxi"]) {
    for (const [scenario, frames] of scenarios) {
      const order = run % 2 ? [...builds].reverse() : builds;
      for (const build of order) {
        const pass = (n) => page.evaluate(([p, s, d, f]) => window.bench.run(document.getElementById("root"), p, s, d, f), [profile, scenario, build.dist, n]);
        if (frames) await pass(Math.ceil(frames / 4)); // warmup, discarded
        await cdp.send("HeapProfiler.collectGarbage");
        const a = await metrics();
        const r = await pass(undefined);
        const b = await metrics();
        await cdp.send("HeapProfiler.collectGarbage");
        const c = await metrics();
        r.run = run; r.build = build.name;
        r.cdp = {
          taskMs: (b.TaskDuration - a.TaskDuration) * 1000, layoutMs: (b.LayoutDuration - a.LayoutDuration) * 1000,
          styleMs: (b.RecalcStyleDuration - a.RecalcStyleDuration) * 1000, layoutCount: b.LayoutCount - a.LayoutCount,
          styleCount: b.RecalcStyleCount - a.RecalcStyleCount, heapPeak: b.JSHeapUsedSize, heapAfterGc: c.JSHeapUsedSize,
          nodesAfterGc: c.Nodes, listenersAfterGc: c.JSEventListeners,
        };
        if (r.frames) r.cdp.taskMsPerFrame = r.cdp.taskMs / r.frames;
        raw.push(r);
      }
    }
  }
  await browser.close();
  process.stdout.write(`run ${run + 1}/${runs} done\n`);
}
server.close();

// Spread of a per-run statistic across runs.
const spread = xs => {
  const s = [...xs].sort((a, b) => a - b), n = s.length, mean = s.reduce((a, b) => a + b, 0) / (n || 1);
  const sd = Math.sqrt(s.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, n - 1));
  return { median: s[Math.floor((n - 1) / 2)] ?? 0, min: s[0] ?? 0, max: s[n - 1] ?? 0, cv: mean ? sd / mean : 0, n };
};
const keys = [...new Set(raw.map(r => `${r.build}|${r.profile}|${r.scenario}`))];
const summary = keys.map(k => {
  const [build, profile, scenario] = k.split("|"), rs = raw.filter(r => `${r.build}|${r.profile}|${r.scenario}` === k);
  const pick = f => spread(rs.map(f).filter(v => v !== undefined));
  return rs[0].frames ? {
    build, profile, scenario, points: rs[0].points,
    setP50: pick(r => r.setMs.p50), setP95: pick(r => r.setMs.p95), setP99: pick(r => r.setMs.p99),
    frameP95: pick(r => r.frameMs.p95), frameP99: pick(r => r.frameMs.p99), taskMsPerFrame: pick(r => r.cdp.taskMsPerFrame),
    layoutStyleMsPerFrame: pick(r => (r.cdp.layoutMs + r.cdp.styleMs) / r.frames), mutationsPerFrameP50: pick(r => r.mutationRecordsPerFrame.p50),
    longTasks: pick(r => r.longTasks), heapAfterGcMB: pick(r => r.cdp.heapAfterGc / 1e6),
  } : { build, profile, scenario, mountP50: pick(r => r.mountMs.p50), mountP95: pick(r => r.mountMs.p95), nodesAfterGc: pick(r => r.cdp.nodesAfterGc), listenersAfterGc: pick(r => r.cdp.listenersAfterGc) };
});

const f = (x, d = 2) => `${x.median.toFixed(d)} [${x.min.toFixed(d)}-${x.max.toFixed(d)}] cv ${(x.cv * 100).toFixed(0)}%`;
for (const s of summary) {
  if (s.setP95) console.log(`${s.build.padEnd(9)} ${s.profile.padEnd(7)} ${s.scenario.padEnd(22)} set p95 ${f(s.setP95)}  frame p95 ${f(s.frameP95, 1)}  task/frame ${f(s.taskMsPerFrame)}  mut/frame ${s.mutationsPerFrameP50.median}`);
  else console.log(`${s.build.padEnd(9)} ${s.profile.padEnd(7)} ${s.scenario.padEnd(22)} mount p50 ${f(s.mountP50, 1)}  nodes ${s.nodesAfterGc.max} listeners ${s.listenersAfterGc.max}`);
}

const out = {
  label, commit, builds, date: new Date().toISOString(), runs, cpuThrottle: cpu, method: "fresh browser per run; per scenario a discarded warmup pass of a quarter of its frames, then one measured pass; with --base, builds alternate ABBA within each run; summary values are the median of per-run statistics with min, max and coefficient of variation across runs",
  env: { node: process.version, browser: `chromium ${browserVersion}`, platform: `${os.platform()} ${os.release()}`, cpu: os.cpus()[0]?.model?.trim(), cores: os.cpus().length },
  errors, summary, raw,
};
await mkdir(join(root, "bench/results"), { recursive: true });
const file = join(root, "bench/results", `${label}${cpu > 1 ? `-cpu${cpu}` : ""}.json`);
await writeFile(file, JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${file}${errors.length ? `; ${errors.length} page errors` : ""}`);
if (errors.length) process.exitCode = 1;

if (gate) {
  const max = JSON.parse(await readFile(gate, "utf8")).thresholds.performance.max;
  for (const s of summary.filter(s => s.build === "candidate" && s.scenario.startsWith("idle-"))) {
    const limit = max.idle_mutation_records_per_frame_p50[s.profile], got = s.mutationsPerFrameP50.max;
    if (!(got <= limit)) { console.log(`performance:idle-mutations: ${s.profile} ${s.scenario} ${got} per frame, limit ${limit}`); process.exitCode = 1; }
  }
}
