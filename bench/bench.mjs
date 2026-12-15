// Browser performance benchmark. Page side: mounts displays, drives a deterministic workload one frame at a time, and
// records structural metrics (DOM mutations) next to timings. scripts/bench.mjs runs it in Playwright and adds CDP metrics.
// The workload is part of the protected verification policy: do not shorten it or thin the dataset to improve a number.
// `dist` is the build under test: "../dist/" for this checkout, or another build copied in for an A/B comparison.
async function profiles(dist) {
  const [classic, nxi] = await Promise.all([import(dist + "glass-pfd.js"), import(dist + "nxi/index.js")]);
  return { classic: [classic.GlassPfd, classic.GlassMfd], nxi: [nxi.NxiPfd, nxi.NxiMfd] };
}

// Deterministic PRNG (mulberry32) so every run sees the same dataset.
function rng(seed) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// shortcut: synthetic points around KPHX, not an FAA NASR extract; swap in a NASR-derived fixture for the dense tier.
export function dataset(count, seed = 1) {
  const r = rng(seed), types = ["FIX", "FIX", "FIX", "VOR", "NDB", "AIRPORT"];
  return Array.from({ length: count }, (_, i) => {
    const type = types[Math.floor(r() * types.length)];
    const p = { id: (type === "FIX" ? "F" : type[0]) + i.toString(36).toUpperCase().padStart(4, "0"), type, lat: 33.4 + (r() - 0.5) * 3, lon: -112 + (r() - 0.5) * 3 };
    if (type === "VOR") p.freq = 108 + Math.round(r() * 99) * 0.1;
    return p;
  });
}

// Flight state at frame n (60 frames per simulated second), independent of wall-clock time.
export function pfdState(n) {
  const t = n / 60;
  return {
    pitch: 5 * Math.sin(t * 0.5), roll: 25 * Math.sin(t * 0.3), slip: 0.2 * Math.sin(t), ias: 100 + 10 * Math.sin(t * 0.2),
    iasTrend: 2 * Math.cos(t * 0.2), alt: 3000 + 500 * Math.sin(t * 0.1), altTrend: 50 * Math.cos(t * 0.1),
    vsi: 500 * Math.cos(t * 0.1), heading: (t * 3) % 360, turnRate: 3 * Math.cos(t * 0.3), track: (t * 3 + 2) % 360,
    groundspeed: 105, course: 260, cdiDots: 2 * Math.sin(t * 0.4), gs: Math.sin(t * 0.25),
    bearings: { NAV1: { id: "PXR", bearing: (45 + t) % 360, distance: 8.2 } },
  };
}

// The aircraft starts at `center` and moves about 0.0006 degrees per simulated second (105 kt), turning slowly.
export function mfdState(n, extra, center = [33.4, -112]) {
  const t = n / 60;
  return { heading: (t * 3) % 360, track: (t * 3 + 2) % 360, groundspeed: 105, lat: center[0] + t * 0.0005, lon: center[1] + t * 0.0003, range: 10, ...extra };
}

const frame = () => new Promise(requestAnimationFrame);

function percentile(sorted, p) {
  return sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : 0;
}

function summary(values) {
  const s = [...values].sort((a, b) => a - b), sum = s.reduce((a, b) => a + b, 0);
  return { n: s.length, mean: s.length ? sum / s.length : 0, p50: percentile(s, 0.5), p95: percentile(s, 0.95), p99: percentile(s, 0.99), max: s.at(-1) ?? 0 };
}

// Scenarios. `same` repeats one state to measure unchanged-state mutations. `points` is a synthetic dataset size;
// `fixture` a bench/fixtures/ file built from FAA NASR data (scripts/nasr-fixture.mjs), flown from its center.
export const SCENARIOS = {
  "idle-pfd": { displays: ["pfd"], frames: 300, same: true },
  "idle-dual": { displays: ["pfd", "mfd"], frames: 300, same: true, points: 200 },
  "flight-pfd": { displays: ["pfd"], frames: 600 },
  "flight-dual": { displays: ["pfd", "mfd"], frames: 600, points: 200 },
  "flight-dual-dense": { displays: ["pfd", "mfd"], frames: 600, points: 5000 },
  "flight-dual-nasr-kphx": { displays: ["pfd", "mfd"], frames: 600, fixture: "nasr-kphx-100" },
  "flight-dual-nasr-kord": { displays: ["pfd", "mfd"], frames: 600, fixture: "nasr-kord-100" },
  "flight-dual-nasr-kewr": { displays: ["pfd", "mfd"], frames: 600, fixture: "nasr-kewr-150" },
  "lifecycle-mount": { displays: ["pfd", "mfd"], frames: 0, mounts: 20, points: 200 },
};

const fixtures = new Map();
async function fixture(name) {
  if (!fixtures.has(name)) fixtures.set(name, await (await fetch(new URL(`./fixtures/${name}.json`, import.meta.url))).json());
  return fixtures.get(name);
}

// One measured pass. `frames` overrides the scenario's frame count (the runner's warmup uses a shorter pass).
export async function run(root, profile, name, dist = "../dist/", frames) {
  const spec = SCENARIOS[name], [Pfd, Mfd] = (await profiles(dist))[profile];
  const fx = spec.fixture ? await fixture(spec.fixture) : null;
  const nav = fx ? { points: fx.points, airways: fx.airways } : spec.points ? { points: dataset(spec.points) } : null;
  const center = fx?.source.center;
  const count = frames ?? spec.frames;
  root.replaceChildren();
  const mountMs = [];
  const mount = () => {
    const out = {};
    for (const d of spec.displays) {
      const box = root.appendChild(document.createElement("div"));
      const t0 = performance.now();
      out[d] = d === "pfd" ? new Pfd(box, { bezel: true }) : new Mfd(box, { bezel: true });
      if (d === "mfd" && nav) out[d].set(mfdState(0, nav, center));
      mountMs.push(performance.now() - t0);
    }
    return out;
  };
  const destroy = units => { for (const u of Object.values(units)) u.destroy(); root.replaceChildren(); };

  if (spec.mounts) {
    for (let i = 0; i < spec.mounts; i++) { destroy(mount()); await frame(); }
    return { profile, scenario: name, mountMs: summary(mountMs), domNodesAfter: document.getElementsByTagName("*").length };
  }

  const units = mount();
  await document.fonts.ready;
  for (let i = 0; i < 5; i++) await frame(); // settle first paint

  let records = 0, nodes = 0;
  const mo = new MutationObserver(list => { records += list.length; for (const r of list) nodes += r.addedNodes.length + r.removedNodes.length; });
  mo.observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
  const long = [];
  const po = new PerformanceObserver(l => { for (const e of l.getEntries()) long.push(e.duration); });
  try { po.observe({ type: "longtask" }); } catch {}

  const setMs = [], frameMs = [], mutPerFrame = [];
  let last = await frame();
  for (let n = 0; n < count; n++) {
    const k = spec.same ? 0 : n + 1;
    const t0 = performance.now();
    units.pfd?.set(pfdState(k));
    units.mfd?.set(mfdState(k, {}, center));
    setMs.push(performance.now() - t0);
    const before = records;
    const now = await frame();
    mo.takeRecords().forEach(() => records++);
    mutPerFrame.push(records - before);
    frameMs.push(now - last);
    last = now;
  }
  mo.disconnect(); po.disconnect();
  const result = {
    profile, scenario: name, frames: count, points: nav?.points.length ?? 0, fixture: spec.fixture ?? null,
    mountMs: summary(mountMs), setMs: summary(setMs), frameMs: summary(frameMs),
    mutationRecords: records, mutatedNodes: nodes, mutationRecordsPerFrame: summary(mutPerFrame),
    longTasks: long.length, longTaskMs: long.reduce((a, b) => a + b, 0),
    domNodes: root.getElementsByTagName("*").length,
  };
  destroy(units);
  return result;
}
