// Task A: the L1 candidate lookup (C2) in plain JavaScript, no dependencies, with explicit out-of-range status,
// and its checks: agreement with the Python reference evaluation, the A4 out-of-range suite (applied to #71's
// lookup as written in research/propagation/scripts/bench.mjs and to C2), A5 NaN/Inf, A7 speed.
// Research only. Node is a proxy for a browser JIT, not a browser measurement.
// Usage: node lut.mjs  (after lut_qualify.py). Writes results/lut_js.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LUT = join(root, '.cache', 'lut');
const i16 = (f) => { const b = readFileSync(f); return new Int16Array(b.buffer, b.byteOffset, b.length / 2); };

// ---------------------------------------------------------------- C2 candidate
// Stored: P.528-5 (p = 95 %, h1 = 5 m, 113 MHz, horizontal) basic transmission loss minus free-space loss over the
// straight chord, int16 at 0.1 dB. Distances 0 to 5 km at 0.625 km (8 nodes), then 5 to 500 km at 2.5 km (199 nodes).
// Heights: 95 log-spaced nodes, 1.5 to 20,000 m above the station's ground. Frequency: free-space term exact,
// excess taken at 113 MHz.
export const DOMAIN = Object.freeze({ dMinKm: 0, dMaxKm: 500, h2MinM: 1.5, h2MaxM: 20000, fMinMHz: 108, fMaxMHz: 117.95 });
const NF = 8, NC = 199, ND = NF + NC, NH = 95, LH0 = Math.log(1.5), LH1 = Math.log(20000), RE = 6371;

export function makeLookup(table) {
  if (table.length !== ND * NH) throw new Error('C2 table has the wrong size');
  // Returns { ok: true, lossDb } or { ok: false, status }. Never clamps silently.
  return function lossDb(dKm, h2M, fMHz = 113) {
    if (!Number.isFinite(dKm) || !Number.isFinite(h2M) || !Number.isFinite(fMHz)) return { ok: false, status: 'NOT_FINITE' };
    if (dKm < DOMAIN.dMinKm) return { ok: false, status: 'NEGATIVE_DISTANCE' };
    if (dKm > DOMAIN.dMaxKm) return { ok: false, status: 'BEYOND_TABLE_DISTANCE' };
    if (h2M < DOMAIN.h2MinM) return { ok: false, status: 'BELOW_MIN_HEIGHT' }; // aircraft below station ground: P.528 has no answer
    if (h2M > DOMAIN.h2MaxM) return { ok: false, status: 'ABOVE_MAX_HEIGHT' };
    if (fMHz < DOMAIN.fMinMHz || fMHz > DOMAIN.fMaxMHz) return { ok: false, status: 'FREQUENCY_OUT_OF_BAND' };
    const x = Math.min(dKm < 5 ? dKm / 0.625 : NF + (dKm - 5) / 2.5, ND - 1.000001); // piecewise-uniform node index
    const fh = Math.min((Math.log(h2M) - LH0) / (LH1 - LH0) * (NH - 1), NH - 1.000001);
    const i = x | 0, j = fh | 0, ti = x - i, tj = fh - j, k = i * NH + j;
    const ex = 0.1 * ((1 - ti) * (1 - tj) * table[k] + ti * (1 - tj) * table[k + NH] + (1 - ti) * tj * table[k + 1] + ti * tj * table[k + NH + 1]);
    const a1 = RE + 0.005, a2 = RE + h2M / 1000;
    const r = Math.sqrt(Math.max(a1 * a1 + a2 * a2 - 2 * a1 * a2 * Math.cos(dKm / RE), 1e-12));
    return { ok: true, lossDb: ex + 32.45 + 20 * Math.log10(fMHz) + 20 * Math.log10(r) };
  };
}

// ---------------------------------------------------------------- #71's lookup, copied as written (bench.mjs)
const P528 = i16(join(LUT, 'vor_t71.i16'));
const ND71 = 201, NH71 = 48, DMAX = 500, H2MIN = Math.log(1.5), H2MAX = Math.log(20000);
function p528_71(dkm, h2) {
  const fd = Math.min(dkm / DMAX * (ND71 - 1), ND71 - 1.000001);
  const fh = Math.min(Math.max((Math.log(Math.max(h2, 1.5)) - H2MIN) / (H2MAX - H2MIN) * (NH71 - 1), 0), NH71 - 1.000001);
  const i = fd | 0, j = fh | 0, ti = fd - i, tj = fh - j, k = i * NH71 + j;
  return 0.1 * ((1 - ti) * (1 - tj) * P528[k] + ti * (1 - tj) * P528[k + NH71] + (1 - ti) * tj * P528[k + 1] + ti * tj * P528[k + NH71 + 1]);
}

// ---------------------------------------------------------------- checks
const C2 = makeLookup(i16(join(LUT, 'vor_c2.i16')));
const V = JSON.parse(readFileSync(join(LUT, 'vectors.json'), 'utf8'));
// node grid sanity: the JS piecewise index must reproduce the Python node list
for (let n = 0; n < ND; n++) {
  const d = V.c2_d[n], x = d < 5 ? d / 0.625 : NF + (d - 5) / 2.5;
  if (Math.abs(x - n) > 1e-9) throw new Error(`node ${n}: ${d} km maps to ${x}`);
}
let maxPy = 0, maxRef = 0;
for (let n = 0; n < V.d.length; n++) {
  const r = C2(V.d[n], V.h2[n]);
  if (!r.ok) throw new Error('in-domain vector refused: ' + r.status);
  maxPy = Math.max(maxPy, Math.abs(r.lossDb - V.py_c2[n]));
  maxRef = Math.max(maxRef, Math.abs(r.lossDb - V.ref[n]));
  maxPy = Math.max(maxPy, Math.abs(p528_71(V.d[n], V.h2[n]) - V.py_t71[n]));
}
if (maxPy > 1e-6) throw new Error('JS and Python lookups disagree by ' + maxPy);

// A4 out-of-range suite: an answer is "explicit" if it is a status, "silent" if it is a number
const suite = [
  ['d < 0', -1, 3000], ['d = 500.01 km', 500.01, 3000], ['d = 1000 km', 1000, 10000], ['h2 = 1.0 m', 100, 1.0],
  ['h2 = 0', 100, 0], ['h2 negative (aircraft below station)', 100, -300], ['h2 = 25 km', 100, 25000],
  ['d NaN', NaN, 3000], ['h2 NaN', 100, NaN], ['d Infinity', Infinity, 3000], ['h2 Infinity', 100, Infinity],
];
const a4 = { t71: {}, c2: {} };
for (const [name, d, h] of suite) {
  const v = p528_71(d, h);
  a4.t71[name] = Number.isFinite(v) ? `silent number ${v.toFixed(1)} dB` : `non-finite ${v}`;
  const r = C2(d, h);
  a4.c2[name] = r.ok ? `silent number ${r.lossDb.toFixed(1)} dB` : r.status;
}
for (const [name, f] of [['f = 107.9 MHz', 107.9], ['f = 118.0 MHz', 118.0], ['f = 1087 MHz (DME)', 1087], ['f NaN', NaN]]) {
  a4.t71[name] = 'no frequency argument: caller adds 20 log10(f/113) for any f';
  const r = C2(100, 3000, f);
  a4.c2[name] = r.ok ? `silent number ${r.lossDb.toFixed(1)} dB` : r.status;
}
const a4pass = (o) => Object.values(o).every((s) => !s.startsWith('silent') && !s.startsWith('non-finite') && !s.startsWith('no frequency'));

// A5: 1e6 seeded in-domain queries + edges, no NaN/Inf
let seed = 20261216;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
let bad = 0;
const N5 = 1_000_000;
for (let n = 0; n < N5; n++) {
  const r = C2(rnd() * 500, Math.exp(LH0 + rnd() * (LH1 - LH0)), 108 + rnd() * 9.95);
  if (!r.ok || !Number.isFinite(r.lossDb)) bad++;
}
for (const d of [0, 1e-9, 0.625, 4.999999, 5, 5.000001, 499.999999, 500]) for (const h of [1.5, 1.5000001, 5, 19999.999, 20000]) {
  const r = C2(d, h);
  if (!r.ok || !Number.isFinite(r.lossDb)) bad++;
}

// A7 speed: lookups only, plus the same with the per-update geodesy #71 included, JIT warm
const N7 = 4_000_000, q = new Float64Array(N7 * 2);
for (let n = 0; n < N7; n++) { q[2 * n] = rnd() * 400; q[2 * n + 1] = Math.exp(LH0 + rnd() * (LH1 - LH0)); }
const bench = (fn) => {
  let acc = 0, ns = 0;
  for (let rep = 0; rep < 3; rep++) {
    const t = process.hrtime.bigint();
    for (let n = 0; n < N7; n++) acc += fn(q[2 * n], q[2 * n + 1]);
    ns = Number(process.hrtime.bigint() - t) / N7;
  }
  return { ns_per_lookup: ns, checksum: acc };
};
const speed = {
  c2: bench((d, h) => { const r = C2(d, h, 113.3); return r.ok ? r.lossDb : 0; }),
  t71: bench((d, h) => p528_71(d, h) + 20 * Math.log10(113.3 / 113)),
};
const c2bytes = readFileSync(join(LUT, 'vor_c2.i16'));
const out = {
  node: process.version,
  note: 'Node timing is a proxy for a browser JIT, not a browser measurement',
  js_vs_python_max_abs_db: maxPy, c2_vs_reference_max_abs_db_on_300_fresh_vectors: maxRef,
  A4: { suite: a4, t71_pass: a4pass(a4.t71), c2_pass: a4pass(a4.c2) },
  A5: { queries: N5 + 40, nan_inf_or_refused: bad, pass: bad === 0 },
  A6: { c2_raw_bytes: c2bytes.length, c2_gzip_bytes: gzipSync(c2bytes, { level: 9 }).length },
  A7: { ...speed, pass: speed.c2.ns_per_lookup <= 1000 },
};
writeFileSync(join(root, 'results', 'lut_js.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
