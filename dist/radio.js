/** The next bearing pointer source: BRG1 cycles NAV1, GPS, ADF, OFF and BRG2 NAV2, GPS, ADF, OFF (Pilot's Guide, which the
 * trainer follows; FG1000 cycles both through OFF, NAV1, NAV2, GPS, ADF). */
export function nextBrg(side, b) {
    const cycle = [side === 1 ? "NAV1" : "NAV2", "GPS", "ADF", "OFF"];
    return cycle[(cycle.indexOf(b) + 1) % cycle.length];
}
/** Initial great-circle bearing (true) and distance in nm. Shared with the NRST pages through nav.ts.
 * The standalone radio module has no runtime imports, including when the AFCS uses only isLocalizer. */
export function bearingDistance(lat1, lon1, lat2, lon2) {
    const r = Math.PI / 180;
    const dLon = ((lon2 - lon1) % 360) * r;
    const [p1, p2] = [lat1 * r, lat2 * r];
    const sin1 = Math.sin(p1), cos1 = Math.cos(p1), sin2 = Math.sin(p2), cos2 = Math.cos(p2);
    const east = Math.sin(dLon) * cos2;
    const north = cos1 * sin2 - sin1 * cos2 * Math.cos(dLon);
    const dot = sin1 * sin2 + cos1 * cos2 * Math.cos(dLon);
    // atan2 remains well conditioned for both coincident and antipodal points.
    const dist = Math.atan2(Math.hypot(east, north), dot) / r * 60;
    return { brg: (Math.atan2(east, north) / r + 360) % 360, dist };
}
export function tuneNav(radios, points, lat, lon) {
    const bearings = {};
    const out = { ...radios };
    for (const n of [1, 2]) {
        const r = radios[`nav${n}`];
        let s;
        for (const p of points) {
            if (p.type !== "VOR" || !(Math.abs(Number(p.freq) - r.active) < 0.005))
                continue;
            const bd = bearingDistance(lat, lon, p.lat, p.lon);
            if (bd.dist < (s?.dist ?? Infinity))
                s = { p, ...bd };
        }
        out[`nav${n}`] = { ...r, id: s?.p.id ?? "" };
        if (!s)
            continue;
        const brg = s.brg - (s.p.magVar ?? 0);
        bearings[`NAV${n}`] = { id: s.p.id, bearing: ((brg % 360) + 360) % 360, distance: s.dist };
    }
    return { radios: out, bearings };
}
const GLIDEPATH = new Set(["LNAV+V", "L/VNAV", "LPV", "LP+V"]);
export const hasGlidepath = (mode) => GLIDEPATH.has(mode);
// A host can supply just the HSI indications, or include the PFD's plan for the Nav III guide's GPS APR checks.
// A diversion can still use GPS NAV, but cannot arm an approach for the old plan.
export function planTarget(s) {
    if (s.directFrom?.offRoute || s.activeLeg === -1)
        return false;
    if (!s.route || s.activeLeg === undefined)
        return true;
    const leg = s.route[s.activeLeg];
    if (leg === undefined || (typeof leg !== "string" && leg.role === "MISSED"))
        return false;
    return !(s.route.length === 1 && s.directFrom && (typeof leg === "string" || !leg.approach));
}
/** Localizers are 108.10 to 111.95 MHz with an odd tenths digit; the rest of the NAV band is VORs. */
export function isLocalizer(mhz) {
    const k = Math.round(mhz * 100);
    return k >= 10810 && k <= 11195 && Math.floor(k / 10) % 2 === 1;
}
/** The CDI source as the v13 trainer names it: GPS, VOR1, LOC1, VOR2, LOC2 (FG1000 shows NAV1 and NAV2). "" for OFF. */
export function cdiLabel(source, radios) {
    if (source === "GPS" || source === "OFF")
        return source === "GPS" ? "GPS" : "";
    const n = source === "NAV1" ? 1 : 2;
    return (isLocalizer(radios[`nav${n}`].active) ? "LOC" : "VOR") + n;
}
/** The NAV radio driving the CDI can center CRS on a received VOR, never a stale localizer bearing. */
export function centerBearing(s, n) {
    const nav = n === 1 ? "nav1" : "nav2";
    const src = n === 1 ? "NAV1" : "NAV2";
    if (s.cdiSource !== src || s.failed[nav] || isLocalizer(s.radios[nav].active))
        return null;
    const b = s.bearings[src]?.bearing;
    return b !== undefined && Number.isFinite(b) ? b : null;
}
/** Nav III p.61. Null hides the entire bearing window. A missing bearing leaves NO DATA in it. */
export function bearingInfo(s, src) {
    if (src === "OFF")
        return null;
    const nav = src === "NAV1" ? "nav1" : src === "NAV2" ? "nav2" : null;
    const freq = nav ? s.radios[nav].active : undefined;
    if (freq !== undefined && isLocalizer(freq))
        return null;
    const b = nav && s.failed[nav] ? undefined : s.bearings[src];
    const ident = freq?.toFixed(2) ?? "";
    if (!b || !Number.isFinite(b.bearing))
        return { ident, bearing: null };
    return { ident: b.id || ident, bearing: b.bearing, distance: Number.isFinite(b.distance) ? b.distance : undefined };
}
/** The DME window's distance: one decimal, or dashes with no station. */
export function dmeText(p) {
    return p?.distance === undefined || !Number.isFinite(p.distance) ? "-.--NM" : `${p.distance.toFixed(1)}NM`;
}
