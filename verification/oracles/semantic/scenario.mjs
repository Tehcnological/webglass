// Seeded scenario generation and failing-case minimization. Deterministic: a seed always gives the same scenario.

// mulberry32: small, fast, well distributed 32-bit PRNG.
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const r = {
    next,
    between: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => Math.floor(lo + (hi - lo + 1) * next()),
    pick: arr => arr[Math.floor(next() * arr.length)],
    chance: p => next() < p,
  };
  return r;
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
// Unique identifiers with a prefix: K + 3 letters for airports, 3 letters for VORs and NDBs, 5 for intersections.
export function ids(r, n, len, prefix = "") {
  const out = new Set();
  while (out.size < n) {
    let s = prefix;
    while (s.length < len) s += LETTERS[r.int(0, 25)];
    out.add(s);
  }
  return [...out];
}

// A point at a given distance (nm) and true bearing from `here`, on the sphere.
export function offset(here, distNm, brgTrue) {
  const R = 6371.0088 / 1.852, d = distNm / R, b = brgTrue * Math.PI / 180;
  const p1 = here.lat * Math.PI / 180, l1 = here.lon * Math.PI / 180;
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return { lat: +(p2 * 180 / Math.PI).toFixed(6), lon: +((((l2 * 180 / Math.PI) + 540) % 360) - 180).toFixed(6) };
}

// Positions around `here`: mostly spread out, some at the edges that matter (just inside and outside 200 nm,
// due north for 360 vs 000, very close, and pairs at nearly equal distance).
export function spread(r, here, n, { maxNm = 230 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const kind = r.next();
    let dist, brg;
    if (kind < 0.08) { dist = r.pick([199.2, 200.8, 0.6, 1.4]); brg = r.between(0, 360); }
    else if (kind < 0.14) { dist = r.between(2, 150); brg = r.pick([0.2, 359.8, 0.0, 180]); }
    else { dist = r.between(0.8, maxNm) ** 1 ; brg = r.between(0, 360); }
    out.push(offset(here, dist, brg));
  }
  return out;
}

// Minimize a failing scenario: drop list entries one at a time while `fails` still holds.
// `lists` names the array properties that may shrink. Returns the smallest failing scenario found.
export async function shrink(scenario, lists, fails, budget = 60) {
  let cur = scenario;
  for (const key of lists) {
    let i = 0;
    while (i < (cur[key]?.length ?? 0) && budget-- > 0) {
      const next = { ...cur, [key]: cur[key].filter((_, j) => j !== i) };
      if (await fails(next)) cur = next; else i++;
    }
  }
  return cur;
}
