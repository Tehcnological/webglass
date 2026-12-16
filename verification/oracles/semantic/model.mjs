// Independent expectations: what the avionics should communicate, computed from the scenario alone.
// Spherical-earth navigation (AC 90-105A Appendix A's great-circle formulas on a sphere of mean radius), magnetic
// conversion (PHAK chapter 16: magnetic = true minus east variation), and the NRST rules of the Nav III guide.
// None of it comes from the code under test.

export const R_NM = 6371.0088 / 1.852; // IUGG mean earth radius in nautical miles
const RAD = Math.PI / 180;

export const wrap360 = d => ((d % 360) + 360) % 360;

export function distanceNm(a, b) {
  const [p1, p2] = [a.lat * RAD, b.lat * RAD], dp = p2 - p1, dl = (b.lon - a.lon) * RAD;
  const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
  return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Initial great-circle course, true degrees [0, 360).
export function courseTrue(a, b) {
  const [p1, p2] = [a.lat * RAD, b.lat * RAD], dl = (b.lon - a.lon) * RAD;
  return wrap360(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / RAD);
}

// PHAK ch. 16: magnetic = true - east variation (east positive).
export const toMagnetic = (trueDeg, magVar) => wrap360(trueDeg - magVar);

// A heading or bearing as Garmin shows it: whole degrees, 360 for north, three digits (Nav III Figure 5-37).
export const shownDegrees = d => { const n = Math.round(wrap360(d)) % 360 || 360; return n; };

// The ellipsoid (WGS 84) differs from the sphere by up to about 0.5% in distance and 0.2 degrees in course; a
// displayed value matches when it is within half a display step plus that model allowance.
export const MODEL = { distRel: 0.006, courseDeg: 0.35 };

export function degreesMatch(shown, exact) {
  const d = Math.abs(((shown - exact + 540) % 360) - 180);
  return d <= 0.5 + MODEL.courseDeg;
}
export function distanceMatches(shown, exact, step) {
  return Math.abs(shown - exact) <= step / 2 + exact * MODEL.distRel + 1e-9;
}

// ---- NRST (Nav III pp.171-180; NXi guide equivalents) ----
// Up to 25 nearest, within 200 nm, nearest first. Ties within the model allowance are ambiguous: either order
// is accepted (see `ambiguousOrder`).
export const NEAREST = { max: 25, rangeNm: 200 };

export function nearest(here, items, magVar) {
  return items
    .map(p => ({ ...p, dist: distanceNm(here, p), brgTrue: courseTrue(here, p) }))
    .map(p => ({ ...p, brgMag: toMagnetic(p.brgTrue, magVar) }))
    .filter(p => p.dist <= NEAREST.rangeNm)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, NEAREST.max);
}

// Two entries whose distances the model cannot order apart.
export const ambiguousOrder = (a, b) => Math.abs(a.dist - b.dist) <= Math.max(a.dist, b.dist) * MODEL.distRel + 0.05;

// Lat/lon as the guides show it: hemisphere, degrees, minutes to two decimals.
export function latLonParts(v) {
  const a = Math.abs(v), deg = Math.floor(a), min = (a - deg) * 60;
  return { deg, min };
}
