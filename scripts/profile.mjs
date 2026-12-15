// CPU profile of one benchmark scenario (Chromium, CDP Profiler): self time per function and per source file, so a cost
// can be attributed before anything is optimized. Reuses the benchmark's workload unchanged.
//   node scripts/profile.mjs <profile> <scenario> [--out=bench/results/profile-<profile>-<scenario>.json]
import { writeFile, mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";
import { serve } from "./serve.mjs";

const [profile, scenario] = process.argv.slice(2);
if (!scenario) { console.error("usage: profile.mjs <classic|nxi> <scenario>"); process.exit(2); }
const out = process.argv.find(a => a.startsWith("--out="))?.slice(6) ?? `bench/results/profile-${profile}-${scenario}.json`;
const server = await serve();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 1000 }, deviceScaleFactor: 1 });
const cdp = await page.context().newCDPSession(page);
await page.goto(`${server.url}/bench/index.html`);
await page.waitForFunction(() => window.benchReady);
const pass = n => page.evaluate(([p, s, f]) => window.bench.run(document.getElementById("root"), p, s, "../dist/", f), [profile, scenario, n]);
await pass(150); // warmup
await cdp.send("Profiler.enable");
await cdp.send("Profiler.setSamplingInterval", { interval: 100 });
await cdp.send("Profiler.start");
const result = await pass(undefined);
const { profile: cpu } = await cdp.send("Profiler.stop");
await browser.close();
server.close();

// Self time per node from sample deltas.
const dt = new Map(), byId = new Map(cpu.nodes.map(n => [n.id, n]));
cpu.samples.forEach((id, i) => dt.set(id, (dt.get(id) ?? 0) + (cpu.timeDeltas[i] ?? 0) / 1000));
const fn = new Map(), file = new Map();
let total = 0;
for (const [id, ms] of dt) {
  const f = byId.get(id).callFrame, url = f.url.replace(/^https?:\/\/[^/]+\//, "") || `(${f.functionName || "native"})`;
  if (f.functionName === "(idle)" || f.functionName === "(program)") continue;
  total += ms;
  const k = `${f.functionName || "(anonymous)"} ${url}:${f.lineNumber + 1}`;
  fn.set(k, (fn.get(k) ?? 0) + ms);
  file.set(url, (file.get(url) ?? 0) + ms);
}
const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, ms]) => ({ k, ms: +ms.toFixed(1), share: +(ms / total).toFixed(3) }));
const report = { profile, scenario, frames: result.frames, points: result.points, sampledMs: +total.toFixed(1), msPerFrame: +(total / result.frames).toFixed(2), byFile: top(file, 15), byFunction: top(fn, 25) };
await mkdir("bench/results", { recursive: true });
await writeFile(out, JSON.stringify(report, null, 1) + "\n");
console.log(`${profile} ${scenario}: ${report.msPerFrame} ms sampled per frame`);
for (const x of report.byFile.slice(0, 10)) console.log(`  ${(x.share * 100).toFixed(1).padStart(5)}%  ${x.ms.toFixed(0).padStart(6)} ms  ${x.k}`);
console.log("  top functions:");
for (const x of report.byFunction.slice(0, 12)) console.log(`  ${(x.share * 100).toFixed(1).padStart(5)}%  ${x.k}`);
