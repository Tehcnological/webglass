// Navigation data the pages show, and the arithmetic they share. The host supplies the data (instrumentready.com uses
// FAA NASR and CIFP); FlightGear reads its own navigation database instead.
import { mod } from "./page.js";
import { bearingDistance } from "./radio.js";
export { bearingDistance };
import type { DirectFrom, LatLon, MapPoint } from "./map.js";

export interface Runway { /** "07L-25R" */ id: string; /** Feet. */ length: number; /** Feet. */ width: number; /** e.g. "CONC", "ASPH" */ surface: string; /** e.g. "MED", "HIGH" */ lights?: string }
/** A frequency and what it is for, e.g. { use: "TOWER", freq: "118.700" }. */
export interface Freq { use: string; freq: string }

export interface Airport {
  id: string;
  name: string;
  city?: string;
  /** e.g. "AZ". */ region?: string;
  /** "PUBLIC", "PRIVATE", "MILITARY". */ use?: string;
  lat: number;
  lon: number;
  /** Feet. */ elev: number;
  /** Longest first. */ runways: Runway[];
  freqs: Freq[];
  /** Instrument approaches by name, e.g. "ILS OR LOC RWY 07R" (the PROC key loads them; see `Procedure`). */ approaches: string[];
  /** Fuel types, e.g. "100LL, A". */ fuel?: string;
}

/** A frequency to call that is not an airport's own: an ARTCC or FSS outlet, or an ASOS/AWOS. */
export interface Station {
  type: "ARTCC" | "FSS" | "WX";
  /** WX: the airport or station id; ARTCC/FSS: the facility, e.g. "ZAB". */ id: string;
  /** ARTCC/FSS: e.g. "ALBUQUERQUE CENTER"; WX: "ASOS", "AWOS-3". */ name: string;
  lat: number;
  lon: number;
  freq: string;
}

/** OpenFlightNav Schema v2 epistemic geometry status for a procedure leg. */
export type GeomStatus =
  | "RESOLVED"
  | "RESOLVED_NOMINAL"
  | "CONDITIONAL"
  | "AMBIGUOUS"
  | "UNSUPPORTED"
  | "MISSING_REQUIRED_DATA";

export type GeoJsonGeometry =
  | { type: "Point"; coordinates: number[] }
  | { type: "LineString"; coordinates: number[][] }
  | { type: "MultiLineString"; coordinates: number[][][] };

/** Metadata for a non-fix or conditional procedure leg (never fabricated with synthetic coordinates). */
export interface ConditionalProcLeg {
  section: "runway" | "common" | "transition" | "missed";
  transition?: string;
  seqNo: number;
  type: string;
  fix: string | null;
  alt: string | null;
  ceiling?: number;
  turnDir?: "L" | "R" | null;
  courseDeg?: number | null;
  courseIsTrue?: boolean;
  trueCourseDeg?: number | null;
  geomStatus: GeomStatus;
  /** Strictly null for conditional/underdetermined legs. */
  geometry: null;
  parameters: Record<string, unknown>;
}

/** A leg of a procedure (ARINC 424 path terminators, simplified): fly to `fix`. */
export interface ProcLeg {
  fix: string;
  lat: number;
  lon: number;
  /** "IF", "TF", "CF", "DF", "RF" ... as published. */ type: string;
  /** Feet, with "+" at or above, "-" at or below, "" at; null none. */ alt: string | null;
  /** A between window's upper altitude (at or below), feet; `alt` is then its floor ("3000+"). */ ceiling?: number;
  /** Fix role: initial, intermediate, final approach, missed approach point, missed approach. */ role?: "IAF" | "IF" | "FAF" | "MAP" | "MISSED";
  /** Additive Schema v2 procedure semantics (omitted on legacy Cifp records). */
  flyOver?: boolean;
  turnDir?: "L" | "R" | null;
  courseDeg?: number | null;
  courseIsTrue?: boolean;
  trueCourseDeg?: number | null;
  vpaDeg?: number | null;
  rnpNm?: number | null;
  geomStatus?: GeomStatus;
  /** Authoritative resolved/nominal WGS84 curve geometry (RF/AF/TF/CF/holds); strictly null when CONDITIONAL. */
  geometry?: GeoJsonGeometry | null;
  /** Structured ray/target/pattern parameters for conditional or curve legs. */
  parameters?: Record<string, unknown>;
}
/** An approach, departure or arrival, with its transitions, as the PROC key lists and loads them. */
export interface Procedure {
  airport: string;
  name: string;
  /** "SID" a departure, "STAR" an arrival; absent, an approach. */ kind?: "SID" | "STAR";
  /** Approach: transition name ("VECTORS" for none) to its legs, which lead into `legs`. SID and STAR: the en route
   * transitions, after a SID's `legs` and before a STAR's. */ transitions: Record<string, ProcLeg[]>;
  /** Approach: final approach legs through the missed approach point, then the missed approach (role "MISSED"). SID and
   * STAR: the common legs (may be empty). */ legs: ProcLeg[];
  /** SID and STAR: runway transitions ("RW30"; "RW13B" both 13s) to their legs, before a SID's `legs` and after a STAR's. */
  runways?: Record<string, ProcLeg[]>;
  /** Additive Schema v2 conditional/non-fix legs preserved without fabricating synthetic waypoints. */
  conditionalLegs?: ConditionalProcLeg[];
}

/** Which PROC list a procedure is on. */
export type ProcKind = "APR" | "SID" | "STAR";
export const procKind = (p: Procedure): ProcKind => p.kind ?? "APR";

/** Normalize a longitude or signed east-west separation without losing precision for nearby points. */
export const wrapLon = (d: number) => d >= -180 && d <= 180 ? d : d - 360 * Math.floor((d + 180) / 360);

/** A projected segment through the opposite meridian belongs behind the map, never across its center. */
export const behindMap = (center: LatLon, a: LatLon, b: LatLon) =>
  Math.abs(wrapLon(a.lon - center.lon) - wrapLon(b.lon - center.lon)) > 180;

/** Up to `n` of `list` within 200 nm (the NRST pages' limit), nearest first, with magnetic bearing and distance. */
export function nearest<T extends { lat: number; lon: number }>(list: T[], lat: number, lon: number, magVar: number, n = 25) {
  return list
    .map((item) => {
      const { brg, dist } = bearingDistance(lat, lon, item.lat, item.lon);
      return { item, brg: mod(brg - magVar, 360), dist };
    })
    .filter((x) => x.dist <= 200)
    .sort((a, b) => a.dist - b.dist)
    .slice(0, n);
}

// setTextElementLat / Lon: N 33°05.92', W112°04.98'. Departs from FG1000, whose sprintf space-pads the degrees, leaves
// the minutes unpadded and takes them as hundredths of a degree: the Pilot's Guide shows HDDD°MM.MM' (N  40°09.52',
// W089°20.10'). Rounded to the hundredth of a minute first, so 59.996' carries a degree.
export const latLon = (v: number, pos: string, neg: string) => {
  // An invalid position is dashed, never drawn as a plausible one (verification/specs/INPUT-VALIDITY.md).
  if (!Number.isFinite(v)) return pos === "N" ? "_ __°__.__'" : "____°__.__'";
  const h = Math.round(Math.abs(v) * 6000), lat = pos === "N";
  const deg = String(Math.floor(h / 6000)).padStart(lat ? 2 : 3, "0"), min = ((h % 6000) / 100).toFixed(2).padStart(5, "0");
  return `${v >= 0 ? pos : neg}${lat ? " " : ""}${deg}°${min}'`;
};

/** The best approach type an airport has, as the PFD's NRST window shows it. */
export function bestApproach(a: Airport): string {
  for (const [type, re] of [["ILS", /^ILS|LOC/], ["RNAV", /RNAV|GPS/], ["VOR", /VOR/], ["NDB", /NDB/]] as const) {
    if (a.approaches.some((n) => re.test(n))) return type;
  }
  return "VFR";
}

/** The frequency the PFD's NRST window shows: approach, else tower, else unicom or CTAF (NearestAirportsPFD). */
export function nrstFreq(a: Airport): [string, string] {
  for (const type of ["APPROACH", "TOWER", "UNICOM", "CTAF"]) {
    const f = a.freqs.find((x) => x.use === type);
    if (f) return [type === "CTAF" ? "UNICOM" : type, f.freq];
  }
  return ["", ""];
}

/** A flight plan entry as a point: an id of `points` or `airports`, or a point of its own. */
export function routePoint(r: string | MapPoint, points: MapPoint[], airports: Airport[]): MapPoint | undefined {
  if (typeof r !== "string") return r;
  const p = points.find((x) => x.id === r);
  if (p) return p;
  const a = airports.find((x) => x.id === r);
  return a && { id: a.id, type: "APT", lat: a.lat, lon: a.lon, name: a.name };
}

/** A flight plan's name: origin / destination, the first and last airports, so a loaded approach's fixes don't replace the destination. */
export function planName(legs: (MapPoint | undefined)[]): string {
  const apts = legs.filter((p) => p?.type === "APT");
  const ids = (apts.length > 1 ? apts : legs.filter(Boolean)).map((p) => p!.id);
  return ids.length ? `${ids[0]} / ${ids[ids.length - 1]}` : "";
}

/** An approach's fixes from `transition` on, through the missed approach, as flight plan points (a fix shared by the
 * transition's end and the approach's start once). An unknown transition gives the approach's own. */
export function approachPoints(p: Procedure, transition: string): MapPoint[] {
  const legs = [...(p.transitions[transition] ?? []), ...p.legs];
  return legs.flatMap((l, i) => once(l, i, legs) ? [{ id: l.fix, type: "WPT" as const, lat: l.lat, lon: l.lon, alt: l.alt, ...ceil(l), ...shapes(legs, i), role: l.role, approach: p.name }] : []);
}

const once = (l: ProcLeg, i: number, legs: ProcLeg[]) => i === 0 || l.fix !== legs[i - 1].fix;
const ceil = (l: ProcLeg) => (l.ceiling !== undefined ? { ceiling: l.ceiling } : {});

/** A GeoJSON position as a point. */
export const lonLat = ([lon, lat]: number[]): LatLon => ({ lat, lon });
const coords = (l: ProcLeg): number[][] => (l.geometry?.type === "LineString" ? l.geometry.coordinates : l.geometry?.type === "MultiLineString" ? l.geometry.coordinates.flat() : []);
/** What a procedure's fix at `i` carries for the maps: the RF or AF arc into it, and the hold there, which ARINC 424
 * codes as a leg of its own to the same fix. Only from legs with published geometry (`ProcLeg.geometry`). */
function shapes(legs: ProcLeg[], i: number): Pick<MapPoint, "arc" | "holding"> {
  const arc = legs[i].type === "RF" || legs[i].type === "AF" ? coords(legs[i]) : [];
  let holding: number[][] = [];
  for (let j = i; legs[j]?.fix === legs[i].fix; j++) if (/^H[AFM]$/.test(legs[j].type) && coords(legs[j]).length) holding = coords(legs[j]);
  return { ...(arc.length && { arc }), ...(holding.length && { holding }) };
}

/** The leg from `from` to `to` as the maps draw it: along `to`'s arc when that is the published path between these two,
 * else straight (a waypoint put between them, an arc that starts away from the fix before it). Not for a direct-to. */
export function legLine(from: LatLon, to: MapPoint): LatLon[] {
  const at = (c: number[], p: LatLon) => Math.abs(c[1] - p.lat) < 1e-3 && Math.abs(wrapLon(c[0] - p.lon)) < 1e-3;
  return to.arc && at(to.arc[0], from) && at(to.arc[to.arc.length - 1], to) ? to.arc.map(lonLat) : [from, to];
}

/** A procedure's fixes as flight plan points: an approach's as `approachPoints`; a SID's from `runway` through its common
 * legs to `transition`, a STAR's from `transition` through them to `runway`, marked `departure` or `arrival` with its
 * name (a fix shared by two parts once). An unknown runway or transition adds none. */
export function procedurePoints(p: Procedure, transition = "", runway = ""): MapPoint[] {
  if (!p.kind) return approachPoints(p, transition);
  const [t, r] = [p.transitions[transition] ?? [], p.runways?.[runway] ?? []];
  const legs = p.kind === "SID" ? [...r, ...p.legs, ...t] : [...t, ...p.legs, ...r];
  const mark = p.kind === "SID" ? { departure: p.name } : { arrival: p.name };
  return legs.flatMap((l, i) => once(l, i, legs) ? [{ id: l.fix, type: "WPT" as const, lat: l.lat, lon: l.lon, alt: l.alt, ...ceil(l), ...shapes(legs, i), ...mark }] : []);
}

/** Whether the GPS may fly an approach (by `approachName`'s names): RNAV (GPS) and GPS approaches. The rest ask NOT APPROVED FOR GPS. */
export function gpsApproved(name: string): boolean {
  return name.startsWith("RNAV (GPS)") || name.startsWith("GPS");
}

/** Vector-to-final makes the final approach fix active; an approach without one starts at its first leg. */
export function vtfLeg(legs: readonly (string | { role?: string })[]): number {
  return Math.max(0, legs.findIndex((l) => typeof l !== "string" && l.role === "FAF"));
}

// An approach's own fix, marked by PROC (a published fix may have no role); a waypoint entered by hand has no marker.
type Leg = string | { role?: string; approach?: string; lat?: number; lon?: number };
const isFix = (l: Leg | undefined): l is { approach: string; lat?: number; lon?: number } => typeof l === "object" && l.approach !== undefined;

/**
 * Vector-to-final with the approach's fixes from `route[start]`: the final approach fix is active, its leg on the final
 * course, drawn from the approach's own fix before it (a waypoint entered between them is skipped by starting the leg at
 * that fix's position). With no approach fix before the FAF (or no FAF), it goes direct from the aircraft at `here`.
 */
export function vtfPatch(start: number, legs: readonly Leg[], here: LatLon): { activeLeg: number; directFrom: LatLon | null; vtf: true } {
  const i = vtfLeg(legs);
  if (isFix(legs[i - 1])) return { activeLeg: start + i, directFrom: null, vtf: true };
  const fix = legs.slice(0, Math.max(0, i)).reverse().find(isFix);
  const from = fix?.lat !== undefined && fix.lon !== undefined ? { lat: fix.lat, lon: fix.lon } : here;
  return { activeLeg: start + i, directFrom: from, vtf: true };
}

type Route = (string | MapPoint)[];
/** A route entry PROC loaded as part of an approach; a waypoint entered by hand is not one. */
export const isApproach = (r: string | MapPoint): r is MapPoint => typeof r !== "string" && r.approach !== undefined;

/** The approach loaded in `route`: its fixes, which PROC marks with `approach`, from `start` on. */
// `pts` is the route from there on, with any waypoints inserted among the fixes, so its indexes are the route's from `start`.
export function loadedApproach(route: Route): { start: number; name: string; pts: Route } | null {
  const start = route.findIndex(isApproach);
  return start < 0 ? null : { start, name: (route[start] as MapPoint).approach!, pts: route.slice(start) };
}

/** PROC's change to the flight plan: the approach `pts` after the en route waypoints (replacing one loaded before), loaded, activated or vectors-to-final. */
export function approachPatch(route0: Route, pts: MapPoint[], mode: "load" | "activate" | "vectors", here: LatLon, active?: number) {
  // Loading an approach cancels Parallel Track (Pilot's Guide).
  const plain = cancelParallel(route0);
  const enroute = plain.filter((r) => !isApproach(r));
  const route = [...enroute, ...pts];
  // Loading an approach ends SUSP at the one it replaces.
  if (mode === "load") {
    const load = { route, vtf: false, susp: false };
    if (active === undefined || active < 0) return load; // a diversion is independent of the loaded approach
    // LOAD must not activate the new approach (Nav III Pilot's Guide, §5.8). If the old target disappeared,
    // leave guidance inactive until an explicit activation. The trainer's choice of fallback is unverified.
    if (plain[active] === undefined || isApproach(plain[active])) return { ...load, activeLeg: -1, directFrom: null };
    const removed = plain.slice(0, active).filter(isApproach).length;
    return removed ? { ...load, activeLeg: active - removed } : load;
  }
  if (mode === "activate") return { route, activeLeg: enroute.length, directFrom: here, vtf: false, susp: false };
  return { route, ...vtfPatch(enroute.length, pts, here), susp: false };
}

/** A route entry PROC loaded as part of a departure (SID) or an arrival (STAR). */
export const isDeparture = (r: string | MapPoint): r is MapPoint => typeof r !== "string" && r.departure !== undefined;
export const isArrival = (r: string | MapPoint): r is MapPoint => typeof r !== "string" && r.arrival !== undefined;

/**
 * PROC's change to the flight plan for a departure or arrival `p` (its `pts`), replacing one loaded before: a SID's
 * fixes after its airport (the airport first when the plan does not have it), a STAR's before the approach, else at the
 * end. The active waypoint stays active; before takeoff, flying the leg from the departure airport, the departure's first
 * fix becomes the active one, as it does when the active fix was one of the departure's replaced. Loading never makes an
 * arrival the target (as approachPatch's LOAD): with no target before, or the active fix replaced, guidance stays inactive.
 */
export function procedurePatch(route0: Route, active: number, p: Procedure, pts: MapPoint[]) {
  const sid = p.kind === "SID";
  const mine = sid ? isDeparture : isArrival;
  const route = cancelParallel(route0); // editing the plan cancels Parallel Track (Pilot's Guide)
  // An active leg past the plan's end (an empty plan's default of 1) counts as its last entry.
  const activeLeg = Math.max(0, Math.min(active, route.length - 1));
  const removed = route.slice(0, activeLeg).filter(mine).length;
  const kept = route.filter((r) => !mine(r));
  let k = activeLeg - removed;
  let at = sid ? kept.findIndex((r) => (typeof r === "string" ? r : r.id) === p.airport) + 1 : kept.findIndex(isApproach);
  if (sid && !at) {
    kept.unshift(p.airport);
    [at, k] = [1, k + 1];
  }
  if (sid && isHold(kept[at])) at++; // a hold at the departure airport stays with it
  if (!sid && at < 0) at = kept.length;
  const out = [...kept.slice(0, at), ...pts, ...kept.slice(at)];
  // Inactive guidance (a diversion off the plan, or none) stays inactive, and a diversion keeps its directFrom.
  if (active < 0) return { route: out, activeLeg: -1 };
  const replaced = route[activeLeg] !== undefined && mine(route[activeLeg]);
  if (!sid && (replaced || !route.length)) return { route: out, activeLeg: -1, directFrom: null };
  const after = sid ? k > at || (k === at && removed > 0) : k >= at;
  const leg = replaced ? at : after ? k + pts.length : k;
  return { route: out, activeLeg: Math.min(leg, Math.max(0, out.length - 1)), ...(replaced && { directFrom: null }) };
}

/** A fix entered by hand (WAYPOINT ENTRY, DIRECT TO) is an ordinary waypoint, even when picked from a loaded procedure. */
export function asWaypoint(p: MapPoint): MapPoint {
  const { approach: _a, role: _r, departure: _d, arrival: _ar, hold: _h, arc: _c, holding: _hd, ...w } = p;
  return w;
}

type Plan = { points: MapPoint[]; route: (string | MapPoint)[]; airports: Airport[] };

/** An identifier alone cannot distinguish a facility from a procedure fix elsewhere with the same name. */
export function sameFix(a?: MapPoint, b?: MapPoint): boolean {
  // navdata.ts stores NASR and CIFP to five decimals. The same fix (e.g. DOCYU) can land
  // one unit apart. Allow one such increment per axis plus floating-point subtraction error.
  const unit = 1e-5 + 360 * Number.EPSILON;
  return !!a && !!b && a.id === b.id && Math.abs(a.lat - b.lat) <= unit && Math.abs(wrapLon(a.lon - b.lon)) <= unit;
}

/** How waypoint `p` goes into the flight plan: by id when that resolves to it, an approach fix as a plain
 * waypoint, and a Parallel Track point as the entry it was offset from (an edit cancels Parallel Track). */
export function planEntry(s: Plan, p: MapPoint): string | MapPoint {
  if (p.parallel !== undefined) return p.parallel;
  return (s.points.includes(p) || p.type === "APT") && sameFix(routePoint(p.id, s.points, s.airports), p) ? p.id : asWaypoint(p);
}

/** Active flight plan entry (Nav III Pilot's Guide pp.201-202). The new waypoint precedes the highlighted one.
 * Keep a hold attached to its fix and the cursor over the following row, including the blank row for appending. */
export function insertWaypoint(s: Plan & { activeLeg: number; vtf: boolean; directFrom: DirectFrom | null }, row: number, p: MapPoint) {
  const route = cancelParallel(s.route);
  const at = isHold(route[row]) ? row + 1 : row;
  route.splice(at, 0, planEntry(s, p));
  let activeLeg = s.activeLeg;
  if (s.directFrom?.offRoute) activeLeg = -1;
  else if (!s.route.length) activeLeg = 0;
  else if (s.route.length === 1 && !s.directFrom && activeLeg === 0) activeLeg = 1;
  else if (at <= activeLeg) activeLeg++;
  const patch = { route, activeLeg, ...vtfEdit(s.vtf, at, s.activeLeg) };
  return { patch, next: at + 1 };
}

/** A waypoint by identifier: navigation points, then flight plan points (approach fixes), then airports. */
export const findPoint = (s: Plan, id: string): MapPoint | undefined =>
  s.points.find((p) => p.id === id) ?? s.route.find((r): r is MapPoint => typeof r === "object" && r.id === id) ?? routePoint(id, [], s.airports);

/** The navigation target can be outside the loaded flight plan. */
export function activeWaypoint(s: Plan & { activeLeg: number; directFrom?: DirectFrom | null }): MapPoint | undefined {
  return s.directFrom?.offRoute ?? routePoint(s.route[s.activeLeg] ?? "", s.points, s.airports);
}

/** A flight plan row a window remembers while the other display can edit the plan (see followRow). */
export interface PlanRow { route: Route; at: number }
export const planRow = (route: Route, at: number): PlanRow => ({ route: [...route], at });

// Equal entries: the same identifier, or points with the same fields (a host may send an equal plan as new objects).
export function sameEntry(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const entries = Object.entries(a);
  return entries.length === Object.keys(b).length &&
    entries.every(([k, v]) => Object.hasOwn(b, k) && sameEntry(v, (b as Record<string, unknown>)[k]));
}

/**
 * Where `row` is in `route` now, or null once an edit changed or removed it. Each flight plan edit is one contiguous
 * change (an insertion, deletion or procedure swap), so the entries before and after it are unchanged: a row there
 * follows them, even past a repeated identifier. Rebases `row` on `route`; a stale row stays stale.
 */
// shortcut: two edits between calls count as one change spanning both, so a row between them goes stale; callers resolve on every redraw and ENT.
export function followRow(row: PlanRow, route: Route): number | null {
  const [a, b] = [row.route, route];
  if (row.at < 0 || row.at >= a.length) return null;
  const n = Math.min(a.length, b.length);
  let pre = 0, suf = 0;
  while (pre < n && sameEntry(a[pre], b[pre])) pre++;
  if (pre === a.length && pre === b.length) return row.at;
  while (suf < n && sameEntry(a[a.length - 1 - suf], b[b.length - 1 - suf])) suf++;
  // Overlapping matches are ambiguous. After A,B,B,C becomes A,B,C either B could have been deleted.
  if (row.at >= Math.min(pre, n - suf)) {
    row.at = row.at >= a.length - Math.min(suf, n - pre) ? row.at + b.length - a.length : -1;
  }
  row.route = [...route];
  return row.at >= 0 ? row.at : null;
}

/** Preserve a selection from a flight plan row, including repeated identifiers and procedure coordinates. */
export function directPoint(s: Plan & { directFrom?: DirectFrom | null }, id: string | null, row?: number) {
  if (!id) return undefined;
  if (row === undefined) return s.directFrom?.offRoute?.id === id ? s.directFrom.offRoute : findPoint(s, id);
  const p = routePoint(s.route[row] ?? "", s.points, s.airports);
  return p?.id === id ? p : undefined;
}

/** DIRECT TO's ACTIVATE. A route selection, unlike a typed identifier, identifies an occurrence in the plan. */
export function directToPatch(s: Plan & LatLon & { activeLeg?: number; directFrom?: DirectFrom | null }, p: MapPoint, row?: number) {
  // A direct-to cancels Parallel Track (Pilot's Guide): the plan goes back to its own waypoints.
  const route = cancelParallel(s.route);
  // An offset point (the active one DIRECT TO offers) goes direct to the waypoint it came from.
  const target = p.parallel !== undefined ? routePoint(p.parallel, s.points, s.airports) : p;
  const matches = (r: string | MapPoint) => sameFix(routePoint(r, s.points, s.airports), target);
  const i = row !== undefined && route[row] !== undefined && matches(route[row]) ? row : route.findIndex(matches);
  const directFrom = { lat: s.lat, lon: s.lon };
  // A direct-to ends SUSP, even one to the missed approach point: the aircraft flies back to it.
  if (i >= 0) return { ...(s.route.some(isParallel) && { route }), activeLeg: i, directFrom, vtf: false, susp: false };
  // An off-plan diversion must leave a loaded plan available to resume (Nav III Pilot's Guide pp.192, 455).
  // -1 prevents accidental sequencing, and a new activation or cancellation replaces this whole direct leg.
  // Replacing a standalone Direct-To must not resurrect its one-point route when cancelled.
  const standalone = route.length === 1 && s.activeLeg === 0 && s.directFrom && !isApproach(route[0]);
  if (route.length && !standalone) {
    return { route, activeLeg: -1, directFrom: { ...directFrom, offRoute: asWaypoint(p) }, vtf: false, susp: false };
  }
  return { route: [planEntry(s, p)], activeLeg: 0, directFrom, vtf: false, susp: false };
}

type Active = Plan & LatLon & { activeLeg: number; directFrom?: DirectFrom | null };

/** The loaded approach's missed approach point, when it is the active waypoint. */
function activeMap(s: { route: Route; activeLeg: number }): MapPoint | null {
  const m = s.route[s.activeLeg];
  return m !== undefined && isApproach(m) && m.role === "MAP" ? m : null;
}

/** Whether the aircraft has passed the active missed approach point: beyond it along the leg into it. */
export function pastMap(s: Active): boolean {
  const m = activeMap(s);
  const a = s.directFrom ?? routePoint(s.route[s.activeLeg - 1] ?? "", s.points, s.airports);
  if (!m || !a) return false;
  const { to } = local(m);
  const [[ax, ay], [hx, hy]] = [to(a), to(s)];
  return ax * hx + ay * hy < 0;
}

/**
 * SUSP (Pilot's Guide; FG1000 sequences onto the missed approach): past the loaded approach's missed approach point
 * waypoint sequencing suspends, the MAP staying active, until SUSP or ACTIVATE MISSED APPROACH makes the missed
 * approach active. It ends whenever the MAP stops being the active waypoint. An active hold suspends it too, until SUSP
 * or Remove Hold. Never in OBS mode, even when a host shares `susp` from a unit that cannot see OBS (the MFD), so the
 * OBS key can always be turned off.
 */
export function suspended(s: Active & { susp?: boolean; obs?: boolean }): boolean {
  return !s.obs && (isHold(s.directFrom?.offRoute) || isHold(s.route[s.activeLeg]) || (activeMap(s) !== null && (!!s.susp || pastMap(s))));
}

/** SUSP and ACTIVATE MISSED APPROACH: the first missed approach leg active, from `from` (null: from the MAP, as both use it). Null with no missed approach. */
export function missedPatch(route: Route, from: LatLon | null) {
  const i = route.findIndex((r) => isApproach(r) && r.role === "MISSED");
  return i < 0 ? null : { activeLeg: i, directFrom: from, vtf: false, susp: false };
}

/**
 * The SUSP key: at a hold, the leg after it, drawn from the hold entry at the fix (not a direct-to); at the MAP, the
 * missed approach. Null keeps it suspended: a hold last in the plan (our reading: nothing to sequence onto), no missed approach.
 */
export function resumePatch(s: { route: Route; activeLeg: number; directFrom?: DirectFrom | null } & Partial<LatLon>) {
  const from = s.directFrom;
  if (isHold(from?.offRoute)) {
    const directFrom = from.resume ? { lat: s.lat ?? from.lat, lon: s.lon ?? from.lon, offRoute: from.resume } : null;
    return { activeLeg: -1, directFrom, vtf: false, susp: false };
  }
  if (!isHold(s.route[s.activeLeg])) return missedPatch(s.route, null);
  return s.activeLeg + 1 < s.route.length ? { activeLeg: s.activeLeg + 1, directFrom: null, vtf: false, susp: false } : null;
}

/**
 * The Direct-to window's Cancel Direct-To NAV (Pilot's Guide): the plan resumes on the leg closest to the aircraft; a
 * standalone direct-to leaves nothing to fly. Null (dim) with no direct-to, or on vector-to-final.
 */
export function cancelDirectTo(s: Plan & LatLon & { activeLeg: number; directFrom: DirectFrom | null; vtf?: boolean }) {
  if (!s.directFrom || s.vtf) return null;
  const pts = s.route.map((r) => routePoint(r, s.points, s.airports));
  // Distance from the aircraft to each leg, flat-earth nm: close enough to pick a leg.
  const { nearest } = local(s);
  let [leg, best] = [-1, Infinity];
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const d = a && b ? nearest(a, b).d : Infinity;
    if (d < best) [leg, best] = [i, d];
  }
  // A gap in the database cannot turn an existing plan into a standalone direct-to.
  if (s.route.length === 1 && !s.directFrom.offRoute && !isApproach(s.route[0])) {
    return { route: [], activeLeg: 0, directFrom: null, vtf: false };
  }
  return { activeLeg: leg, directFrom: null, vtf: false };
}

/**
 * Vector-to-final after a waypoint is inserted or deleted at `at`, with the final approach fix active at `activeLeg`. Its
 * intercept may start at any approach fix before the FAF or at the aircraft (see `vtfPatch`), so an edit at or before the
 * FAF ends it and its intercept, and the active leg is drawn as an ordinary one; an edit after the FAF keeps it.
 */
export function vtfEdit(vtf: boolean, at: number, activeLeg: number): { vtf: boolean; directFrom?: null } {
  if (!vtf) return { vtf: false };
  return at > activeLeg ? { vtf: true } : { vtf: false, directFrom: null };
}

// Flat-earth nm around `o` (x east, y north): close enough over a flight plan leg for the FPL tools below.
function local(o: LatLon) {
  const k = 60 * Math.cos((o.lat * Math.PI) / 180);
  const to = (p: LatLon): [number, number] => [wrapLon(p.lon - o.lon) * k, (p.lat - o.lat) * 60];
  return {
    to,
    nearest(a: LatLon, b: LatLon) {
      const x = to(a), y = to(b);
      if (!behindMap(o, a, b)) return onLeg(x, y);
      // Across the far seam the projected line would run through us. Use the nearer end.
      const xy = Math.hypot(...x) <= Math.hypot(...y) ? x : y;
      return { xy, d: Math.hypot(...xy) };
    },
    from: ([x, y]: [number, number]): LatLon => ({ lat: o.lat + y / 60, lon: wrapLon(o.lon + x / k) }),
  };
}

/** The point of leg a-b closest to the frame's origin, and its distance (a `local` frame). */
function onLeg([ax, ay]: [number, number], [bx, by]: [number, number]) {
  const [dx, dy] = [bx - ax, by - ay];
  const t = Math.max(0, Math.min(1, (-ax * dx - ay * dy) / (dx * dx + dy * dy || 1)));
  const xy: [number, number] = [ax + t * dx, ay + t * dy];
  return { xy, d: Math.hypot(...xy) };
}

const ids = (route: Route) => new Set(route.map((r) => (typeof r === "string" ? r : r.id)));

/** A user waypoint name from `id` not already among `taken`: `id` and a digit. */
// shortcut: the Pilot's Guide only says the name comes from the reference's; upgrade if the trainer shows its scheme.
export function userName(id: string, taken: Route): string {
  const used = ids(taken);
  for (let n = 1; ; n++) if (!used.has(`${id.slice(0, 5)}${n}`)) return `${id.slice(0, 5)}${n}`;
}

/**
 * Closest Point of FPL (Pilot's Guide): the point on the plan nearest the reference waypoint `ref`, as a user waypoint
 * named apart from the plan's and `points`, with the true bearing and distance to it from `ref`. Null with no leg.
 */
export function closestPointOfFpl(s: Plan, ref: MapPoint) {
  const pts = s.route.map((r) => routePoint(r, s.points, s.airports));
  const { nearest, from } = local(ref);
  let best: { d: number; xy: [number, number] } | null = null;
  for (let i = 1; i < pts.length; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    const c = a && b && nearest(a, b);
    if (c && (!best || c.d < best.d)) best = c;
  }
  if (!best) return null;
  const p = from(best.xy);
  const point: MapPoint = { id: userName(ref.id, [...s.route, ...s.points]), type: "WPT", lat: p.lat, lon: p.lon };
  return { point, ...bearingDistance(ref.lat, ref.lon, p.lat, p.lon) };
}

/**
 * Create ATK Offset Waypoint (Pilot's Guide): a waypoint `nm` (1 to 999, negative before) along the plan from the one at
 * `at`, to insert at the returned `at`. Null where the Pilot's Guide forbids it: past the leg's length (on the active
 * waypoint, the distance to go), with no leg that side, or at or after the final approach fix; and where one with
 * the same name is already in the plan.
 */
export function atkOffset(s: Plan & LatLon & { activeLeg: number; directFrom?: LatLon | null }, at: number, nm: number) {
  const faf = s.route.findIndex((r) => isApproach(r) && r.role === "FAF");
  if (!Number.isInteger(nm) || !nm || Math.abs(nm) > 999 || (faf >= 0 && at >= faf)) return null;
  const pts = s.route.map((r) => routePoint(r, s.points, s.airports));
  const w = pts[at];
  // Along the plan's leg that side; before the active waypoint, also short of the aircraft's distance to go.
  const here = nm < 0 && at === s.activeLeg ? { lat: s.lat, lon: s.lon } : undefined;
  // On a direct-to, the leg into the active waypoint starts where the direct-to did.
  const other = (here && s.directFrom) || pts[at + Math.sign(nm)] || here;
  if (!w || !other) return null;
  const { to, from } = local(w);
  const [x, y] = to(other);
  const len = Math.hypot(x, y);
  if (Math.abs(nm) >= len || (here && Math.abs(nm) >= Math.hypot(...to(here)))) return null;
  const p = from([(x * Math.abs(nm)) / len, (y * Math.abs(nm)) / len]);
  const point: MapPoint = { id: `${w.id.slice(0, 5)}${nm < 0 ? "-" : "+"}${Math.abs(nm)}`, type: "WPT", lat: p.lat, lon: p.lon };
  // The same offset again would repeat the name (and the place): refused.
  return ids(s.route).has(point.id) ? null : { at: nm < 0 ? at : at + 1, point };
}

export const isParallel = (r: string | MapPoint): r is MapPoint => typeof r !== "string" && r.parallel !== undefined;

/** The plan without Parallel Track: each offset point back to the entry it came from. */
export const cancelParallel = (route: Route): Route => route.map((r) => (isParallel(r) ? r.parallel! : r));

/**
 * Parallel Track (Pilot's Guide): the plan with its en route points from the active leg's start on offset `nm` (1 to
 * 99) to side `L` or `R`, named with a lower case p, so both legs at a turn stay `nm` off. The approach is not offset.
 * Null where the Pilot's Guide makes it unavailable: on a direct-to, an approach leg, or a turn over 120 degrees.
 */
// shortcut: it does not cancel itself when the offset tracks would overlap; upgrade with a leg-length check if needed.
export function parallelTrack(s: Plan & { activeLeg: number; directFrom: LatLon | null }, side: "L" | "R", nm: number): Route | null {
  const route = cancelParallel(s.route);
  const end = route.findIndex(isApproach) < 0 ? route.length : route.findIndex(isApproach);
  const start = Math.max(0, s.activeLeg - 1);
  if (s.directFrom || nm < 1 || nm > 99 || !Number.isInteger(nm) || s.activeLeg < 0 || s.activeLeg >= end || end - start < 2) return null;
  const pts = route.map((r) => routePoint(r, s.points, s.airports));
  // A zero-length leg has no direction to offset from: invalid geometry.
  for (let i = start + 1; i < end; i++) {
    const [a, b] = [pts[i - 1], pts[i]];
    if (!a || !b || bearingDistance(a.lat, a.lon, b.lat, b.lon).dist < 1e-6) return null;
  }
  const out = [...route];
  for (let i = start; i < end; i++) {
    const p = pts[i];
    if (!p) return null;
    const { to, from } = local(p);
    // Unit directions of the legs in and out of p, in p's frame; the first and last have one leg.
    const dir = (q: MapPoint | undefined, sign: number) => {
      if (!q) return null;
      const [x, y] = to(q);
      const l = Math.hypot(x, y) || 1;
      return [(sign * x) / l, (sign * y) / l] as [number, number];
    };
    const din = i > start ? dir(pts[i - 1], -1) : null;
    const dout = i < end - 1 ? dir(pts[i + 1], 1) : null;
    const [ux, uy] = din && dout ? [din[0] + dout[0], din[1] + dout[1]] : (din ?? dout)!;
    const turn = din && dout ? Math.acos(Math.max(-1, Math.min(1, din[0] * dout[0] + din[1] * dout[1]))) : 0;
    if (turn > (120 * Math.PI) / 180) return null;
    const l = Math.hypot(ux, uy);
    const k = ((side === "R" ? 1 : -1) * nm) / Math.cos(turn / 2) / l;
    const q = from([uy * k, -ux * k]); // right of (ux, uy) is (uy, -ux)
    out[i] = { id: `${p.id}p`, type: "WPT", lat: q.lat, lon: q.lon, parallel: route[i] };
  }
  return out;
}

/** A hold (Pilot's Guide's Hold At Waypoint): inbound `course`, magnetic degrees; turns; legs of `time` minutes or `distance` nm. */
export interface Hold { course: number; turn: "L" | "R"; time?: number; distance?: number }

/** A hold leg: an entry of its own after the fix it holds at, at the fix's position, with `hold`. */
export const isHold = (r: string | MapPoint | undefined): r is MapPoint & { hold: Hold } => typeof r === "object" && r.hold !== undefined;

// The hold leg for `fix`: its id and position; it goes with a procedure the fix came from, but has no role of its own.
const holdLeg = (fix: MapPoint, hold: Hold): MapPoint => ({ id: fix.id, type: fix.type, lat: fix.lat, lon: fix.lon, hold,
  ...Object.fromEntries((["approach", "departure", "arrival"] as const).filter((m) => fix[m] !== undefined).map((m) => [m, fix[m]])) });

/** Hold At Waypoint: `hold` at the plan's entry `at`, as a hold leg after it (replacing a hold already there). */
export function holdAtWaypoint(s: Plan & { activeLeg: number; vtf: boolean }, at: number, hold: Hold) {
  // Editing the plan cancels Parallel Track (Pilot's Guide).
  const route = cancelParallel(s.route);
  const fix = routePoint(route[at] ?? "", s.points, s.airports);
  if (!fix) return null;
  if (isHold(route[at + 1])) {
    route[at + 1] = holdLeg(fix, hold);
    return { route, activeLeg: s.activeLeg, vtf: s.vtf };
  }
  route.splice(at + 1, 0, holdLeg(fix, hold));
  return { route, activeLeg: at + 1 <= s.activeLeg ? s.activeLeg + 1 : s.activeLeg, ...vtfEdit(s.vtf, at + 1, s.activeLeg) };
}

/** Hold At Present Position: a user waypoint here (to add to `points`), flown direct, with `hold` after it, before the active waypoint. */
export function holdAtPresentPosition(s: Plan & LatLon & { activeLeg: number; directFrom?: DirectFrom | null }, hold: Hold) {
  const route = cancelParallel(s.route);
  // shortcut: named PPOS and a digit, our own; upgrade if the trainer shows its scheme.
  const point: MapPoint = { id: userName("PPOS", [...route, ...s.points]), type: "WPT", lat: s.lat, lon: s.lon };
  // Nav III p.228 activates the present-position hold immediately. With no active plan leg there is no row to
  // insert before. Keep the hold outside the plan too. Resuming the previous diversion is a simulator convention.
  if (s.activeLeg < 0) {
    const target = s.directFrom?.offRoute;
    const resume = isHold(target) ? s.directFrom?.resume : target;
    const directFrom: DirectFrom = { lat: s.lat, lon: s.lon, offRoute: holdLeg(point, hold), ...(resume && { resume }) };
    return { points: [...s.points, point], route, activeLeg: -1, directFrom, vtf: false, susp: true };
  }
  // An active hold follows its fix. Insert after the pair, as in insertWaypoint, so leaving
  // the new hold continues to the next waypoint without re-entering the previous hold.
  const at = isHold(route[s.activeLeg]) ? s.activeLeg + 1 : Math.min(s.activeLeg, route.length);
  route.splice(at, 0, point.id, holdLeg(point, hold));
  return { points: [...s.points, point], route, activeLeg: at, directFrom: { lat: s.lat, lon: s.lon }, vtf: false, susp: false }; // a direct-to ends SUSP
}

/**
 * The next index on reaching a waypoint. Never automatically cross a hold or the MAP (Pilot's Guide, missed
 * approach). A host may call this just short of the MAP, before the display has detected passage and set SUSP.
 */
export const sequenceLeg = (route: Route, activeLeg: number) =>
  activeLeg < 0 || isHold(route[activeLeg]) || activeMap({ route, activeLeg }) ? activeLeg : Math.min(activeLeg + 1, Math.max(0, route.length - 1));

/** On reaching a waypoint, apply this change to the host and both displays. A direct-to origin and a vectors
 * intercept belong to one leg only. Null means keep the current leg, including its origin. */
export function sequencePatch(s: { route: Route; activeLeg: number; directFrom?: DirectFrom | null; obs?: boolean; susp?: boolean }) {
  if (s.obs || s.susp || s.directFrom?.offRoute || s.route[s.activeLeg] === undefined) return null;
  const activeLeg = sequenceLeg(s.route, s.activeLeg);
  return activeLeg === s.activeLeg ? null : { activeLeg, directFrom: null, vtf: false };
}

/** Nav III p.214 names the FAF and MAP. Procedure removal is a separate operation. */
export const protectedFix = (r: Route[number] | undefined) =>
  r !== undefined && isApproach(r) && (r.role === "FAF" || r.role === "MAP");

/** CLR (or Remove Hold) on the plan's entry `at`: deletes it, and a fix's hold with it. Deleting the active leg resumes on the one after. */
export function deleteEntry(s: { route: Route; activeLeg: number; vtf: boolean; directFrom?: LatLon | null }, at: number) {
  if (s.route[at] === undefined || protectedFix(s.route[at])) return null;
  const route0 = cancelParallel(s.route); // editing the plan cancels Parallel Track (Pilot's Guide)
  const n = !isHold(route0[at]) && isHold(route0[at + 1]) ? 2 : 1;
  const route = route0.filter((_, i) => i < at || i >= at + n);
  const activeLeg = Math.min(s.activeLeg - Math.max(0, Math.min(n, s.activeLeg - at)), Math.max(0, route.length - 1));
  const deletedTarget = at <= s.activeLeg && s.activeLeg < at + n;
  return { route, activeLeg: s.activeLeg < 0 ? -1 : Math.max(0, activeLeg), ...vtfEdit(s.vtf, at, s.activeLeg), ...(deletedTarget && s.directFrom && { directFrom: null }) };
}

/**
 * A hold's racetrack, our own drawing: the fix, the end of the turn there, the end of the outbound leg and the start of
 * the inbound leg, with the turn radius `r` in nm. Standard rate turns (180 degrees a minute) at `gs` knots; legs of
 * the hold's distance, or its time at `gs`.
 */
export function holdTrack(fix: LatLon, h: Hold, magVar: number, gs: number) {
  const r = gs / (60 * Math.PI);
  const len = h.distance ?? (gs * (h.time ?? 1)) / 60;
  const a = ((h.course + magVar) * Math.PI) / 180;
  const [ux, uy] = [Math.sin(a), Math.cos(a)]; // inbound, east and north
  const k = h.turn === "R" ? 1 : -1;
  const [vx, vy] = [k * uy, -k * ux]; // right of the inbound course is (uy, -ux)
  const { from } = local(fix);
  const at = (along: number, across: number) => from([ux * along + vx * across, uy * along + vy * across]);
  return { pts: [at(0, 0), at(0, 2 * r), at(-len, 2 * r), at(-len, 0)], r };
}

/** A VOR's service class as the Garmin guides spell it (Nav III p.178; AIM 1-1-8). */
export const VOR_CLASS: Record<string, string> = { H: "HIGH ALTITUDE", L: "LOW ALTITUDE", T: "TERMINAL" };
/** An NDB frequency in kHz to one decimal, as published values are shown (Nav III Figure 5-41: 521.0). */
export const ndbFreq = (f: string | undefined) => (!f ? "" : /^\d+$/.test(f) ? `${f}.0` : f);
/** A distance in nautical miles as the guides show it: tenths below 100, whole miles from 100 (Nav III p.251, Figures 5-86, 5-88). */
export const nmValue = (d: number) => (d < 99.95 ? d.toFixed(1) : String(Math.round(d)));
