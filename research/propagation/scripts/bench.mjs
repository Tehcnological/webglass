// Runtime cost per receiver update of each model's runtime form, in plain JavaScript (no dependencies),
// as a browser would run it. Every update includes the same geodesy (distance, bearing) so models compare fairly.
// M2 reimplements FlightGear src/Instrumentation/newnavradio.cxx (flightgear@13b78725, GPL-2.0-or-later) VOR range and signal quality.
// Usage: node bench.mjs  (after tables.py). Writes results/bench.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const TD = join(root, '.cache', 'tables');
const tables = JSON.parse(readFileSync(join(root, 'results', 'tables.json'), 'utf8'));
const sample = JSON.parse(readFileSync(join(root, 'data', 'sample.json'), 'utf8')).stations;
const st = sample.find((s) => s.id === 'EHK') ?? sample[0];

const R = 6371008.8, NM = 1852, FT = 0.3048, D2R = Math.PI / 180;
const i16 = (f) => { const b = readFileSync(f); return new Int16Array(b.buffer, b.byteOffset, b.length / 2); };
const i8 = (f) => { const b = readFileSync(f); return new Int8Array(b.buffer, b.byteOffset, b.length); };
const P528 = i16(join(TD, 'p528.i16'));
const ITM = i16(join(TD, `${st.id}.itm.i16`));
const KE = i8(join(TD, `${st.id}.ke.i8`));
const ND = 201, NH = 48, DMAX = 500, H2MIN = Math.log(1.5), H2MAX = Math.log(20000);
const NAZ = 72, NDN = 48, DNMAX = 120;
const HF = tables.grid.heights_ft;
const NHF = HF.length;

function inverse(lat1, lon1, lat2, lon2) {
  const p1 = lat1 * D2R, p2 = lat2 * D2R, dl = (lon2 - lon1) * D2R;
  const a = Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  const d = 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
  const az = Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl));
  return [d, (az / D2R + 360) % 360];
}
function p528(dkm, h2) {
  const fd = Math.min(dkm / DMAX * (ND - 1), ND - 1.000001);
  const fh = Math.min(Math.max((Math.log(Math.max(h2, 1.5)) - H2MIN) / (H2MAX - H2MIN) * (NH - 1), 0), NH - 1.000001);
  const i = fd | 0, j = fh | 0, ti = fd - i, tj = fh - j, k = i * NH + j;
  return 0.1 * ((1 - ti) * (1 - tj) * P528[k] + ti * (1 - tj) * P528[k + NH] + (1 - ti) * tj * P528[k + 1] + ti * tj * P528[k + NH + 1]);
}
function hIndex(h) { let j = 0; while (j < NHF - 2 && HF[j + 1] < h) j++; return j; }
function tri(T, scale, az, dn, hf) {
  const fa = az / 5, a0 = (fa | 0) % NAZ, a1 = (a0 + 1) % NAZ, ta = fa - (fa | 0);
  const fd = Math.min(Math.max(dn / (DNMAX / NDN) - 1, 0), NDN - 1.000001), d0 = fd | 0, td = fd - d0;
  const hc = Math.min(Math.max(hf, 0), HF[NHF - 1]), h0 = hIndex(hc), th = (hc - HF[h0]) / (HF[h0 + 1] - HF[h0]);
  let v = 0;
  for (const [aa, wa] of [[a0, 1 - ta], [a1, ta]])
    for (const [dd, wd] of [[d0, 1 - td], [d0 + 1, td]]) {
      const b = (aa * NDN + dd) * NHF + h0;
      v += wa * wd * ((1 - th) * T[b] + th * T[b + 1]);
    }
  return v * scale;
}
const ncdf = (z) => 0.5 * (1 + Math.tanh(0.7978845608 * (z + 0.044715 * z * z * z))); // probit approximation
const fgTbl = [[0, 10], [100, 15], [200, 20], [300, 25], [500, 30], [750, 35], [1000, 40], [14500, 100], [18000, 130], [31500, 200], [45000, 130], [60000, 100], [75000, 0]];
function interp(t, x) { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return t[i - 1][1] + (t[i][1] - t[i - 1][1]) * (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0]); return t[t.length - 1][1]; }
const fcorr = 20 * Math.log10(st.freq / 113), elev = st.elev_ft;
const cal = { off: 10, u: 0.5, g: [0.3, -0.2, 0.1, 0.05], sig: 6, qg: -2 }; // representative fitted values
const horizon = new Float32Array(72).fill(0.5); // per-azimuth terrain horizon angle (deg), 144 B as int16

const models = {
  M1_SSV: (d, az, h) => { const dn = d / NM, ha = h - elev; const r = ha < 1000 ? (ha < 0 ? 0 : 10 + 30 * ha / 1000) : ha <= 14500 ? 40 : ha <= 18000 ? 100 : ha <= 45000 ? 130 : 100; return dn <= r ? 1 : 0; },
  M2_FG: (d, az, h) => { const ha = Math.max(0, h - elev), dn = d / NM, rng = interp(fgTbl, ha) * 1.3, s = Math.hypot(dn, ha / 6076.12), c = 0.5 * ha / 6000; if (dn < c) { const t = 1 - dn / c; return 1 - t * t; } return s <= rng ? 1 : rng * rng / (s * s); },
  M3_P528: (d, az, h) => ncdf((19.2 + 123 - p528(d / 1000, (h - elev) * FT) - fcorr) / 6),
  M4_ITM: (d, az, h) => ncdf((19.2 + 123 - tri(ITM, 0.1, az, d / NM, h - elev)) / 6),
  M5_P528_cal: (d, az, h) => { const a = az * D2R, c = Math.cos(a), s = Math.sin(a); const m = 19.2 + 123 + cal.off + cal.u + cal.g[0] * c + cal.g[1] * s + cal.g[2] * (c * c - s * s) + cal.g[3] * 2 * s * c - p528(d / 1000, (h - elev) * FT) - fcorr; return ncdf(m / cal.sig) / (1 + Math.exp(cal.qg)); },
  M6_hybrid_cal: (d, az, h) => { const a = az * D2R, c = Math.cos(a), s = Math.sin(a); const m = 19.2 + 123 + cal.off + cal.u + cal.g[0] * c + cal.g[1] * s + cal.g[2] * (c * c - s * s) + cal.g[3] * 2 * s * c - p528(d / 1000, (h - elev) * FT) - fcorr - tri(KE, 0.5, az, d / NM, h - elev); const eps = Math.atan(((h - elev) * FT - 5) / d - d / 1.7e7) / D2R; const clr = Math.max(-3, Math.min(3, eps - horizon[(az / 5) | 0])); return ncdf(m / cal.sig) * (1 - 1 / (1 + Math.exp(-(cal.qg - 0.3 * clr)))); },
};
const N = 2_000_000;
const q = new Float64Array(N * 3);
let seed = 20261215;
const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
for (let i = 0; i < N; i++) { q[3 * i] = st.lat + (rnd() - 0.5) * 3; q[3 * i + 1] = st.lon + (rnd() - 0.5) * 4; q[3 * i + 2] = elev + rnd() * 30000; }
const out = { station: st.id, node: process.version, updates: N, ns_per_update: {} };
for (const [name, f] of Object.entries(models)) {
  let acc = 0;
  for (let rep = 0; rep < 2; rep++) { // second pass is measured (JIT warm)
    const t = process.hrtime.bigint();
    for (let i = 0; i < N; i++) { const [d, az] = inverse(st.lat, st.lon, q[3 * i], q[3 * i + 1]); acc += f(Math.max(d, 1), az, q[3 * i + 2]); }
    if (rep) out.ns_per_update[name] = Number(process.hrtime.bigint() - t) / N;
  }
  if (!(acc >= 0)) throw new Error('bad output ' + name);
}
const base = (() => { let acc = 0; const t = process.hrtime.bigint(); for (let i = 0; i < N; i++) { const [d] = inverse(st.lat, st.lon, q[3 * i], q[3 * i + 1]); acc += d; } return [Number(process.hrtime.bigint() - t) / N, acc]; })();
out.ns_geodesy_only = base[0];
out.gzip_bytes = { p528_global: gzipSync(Buffer.from(P528.buffer)).length, itm_station: gzipSync(Buffer.from(ITM.buffer)).length, ke_station: gzipSync(Buffer.from(KE.buffer)).length };
writeFileSync(join(root, 'results', 'bench.json'), JSON.stringify(out, null, 1));
console.log(out);
