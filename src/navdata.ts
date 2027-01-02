// FAA NASR and CIFP data (public domain) as WebGlass takes it: the NASR and CIFP records, the transformations
// from the FAA's files to them, and `near`, which picks what a map needs. Build-time code, moved here from instrumentready.com
// on 2026-11-07; no display imports it. The host downloads and unpacks the files. Not for navigation.
import type { Airport, ConditionalProcLeg, GeoJsonGeometry, GeomStatus, ProcLeg, Procedure, Station } from "./nav.js";
import type { Airspace, Airway, MapPoint } from "./map.js";

export type NasrRunway = [id: string, /** feet */ length: number, /** feet */ width: number, surface: string, lights: string];

export interface Nasr {
  cycle: string; // effective date of the NASR cycle
  navaids: [id: string, type: "VOR" | "NDB", lat: number, lon: number, freq: number, name: string, kind: string, city: string,
    state: string, /** degrees, east positive */ magVar: number, cls: string][];
  fixes: [id: string, lat: number, lon: number, state: string][];
  airports: [id: string, icao: string, name: string, lat: number, lon: number, freqs: [use: string, freq: string][],
    /** feet */ elev: number, /** longest first */ runways: NasrRunway[], city: string, state: string, fuel: string][];
  stations: [type: Station["type"], id: string, name: string, lat: number, lon: number, freq: string][];
  airspace: [cls: "B" | "C" | "D", name: string, floor: number | "SFC", ceiling: number, rings: [lat: number, lon: number][][]][];
  /** Points in order, by id and which list has them. Missing from records built before airways were. */
  airways?: [id: Airway["id"], type: Airway["type"], points: [id: string, type: "VOR" | "NDB" | "FIX"][]][];
}

/** `ceiling`, a between (B) window's upper altitude in feet, `alt` then holding its floor; absent in records built before it. */
export type CifpLeg = [fix: string, lat: number, lon: number, type: string, alt: string | null, role: ProcLeg["role"] | null, ceiling?: number];
/**
 * An approach (four elements, as records built before SIDs and STARs have them), or a SID or STAR: `transitions` are
 * then its en route transitions, `legs` its common legs and `runways` its runway transitions ("RW30", "RW13B").
 */
export type CifpProcedure = [airport: string, name: string, transitions: Record<string, CifpLeg[]>, legs: CifpLeg[],
  kind?: "SID" | "STAR", runways?: Record<string, CifpLeg[]>];
export interface Cifp {
  cycle: string;
  procedures: CifpProcedure[];
}

/** Keys that can shadow or mutate Object.prototype if copied into plain objects from untrusted JSON/navdata. */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const nullRecord = <T>(): Record<string, T> => Object.create(null) as Record<string, T>;

/** Degrees east from lon1 to lon2, the short way, so the Aleutians measure right across 180. */
const dLon = (lon1: number, lon2: number) => ((((lon2 - lon1) % 360) + 540) % 360) - 180;

/** Distance in nm, flat-earth: fine for picking what is on a map a few hundred nm across. */
function nm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const x = dLon(lon1, lon2) * Math.cos(((lat1 + lat2) / 2) * (Math.PI / 180));
  return Math.hypot(x, lat2 - lat1) * 60;
}

/** Distance in nm from a position to the segment a-b, flat-earth as `nm`. */
function toSegment(lat: number, lon: number, a: MapPoint, b: MapPoint): number {
  const k = Math.cos(lat * (Math.PI / 180));
  const [ax, ay, dx, dy] = [dLon(lon, a.lon) * k, a.lat - lat, dLon(a.lon, b.lon) * k, b.lat - a.lat];
  const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(ax + t * dx, ay + t * dy) * 60;
}

const navPoint = ([id, type, la, lo, freq, name, kind, city, state, magVar, cls]: Nasr["navaids"][number]): MapPoint => ({
  id, type, lat: la, lon: lo, name, kind, city, region: state, magVar, cls, freq: type === "VOR" ? freq.toFixed(2) : String(freq),
});
const fixPoint = ([id, la, lo, state]: Nasr["fixes"][number]): MapPoint => ({ id, type: "FIX", lat: la, lon: lo, region: state });

// Every navaid and fix by "type id", built once per record: near() runs as the aircraft moves.
const byKey = new WeakMap<Nasr, Map<string, MapPoint>>();
function pointsOf(data: Nasr): Map<string, MapPoint> {
  let at = byKey.get(data);
  if (!at) {
    // shortcut: two navaids of one type sharing an id (distant two-letter NDBs) resolve to the first; none is on a V, T,
    // J or Q route in cycle 2026-10-29. Resolve by state if one ever is.
    at = new Map();
    for (const n of data.navaids) if (!at.has(`${n[1]} ${n[0]}`)) at.set(`${n[1]} ${n[0]}`, navPoint(n));
    for (const f of data.fixes) if (!at.has(`FIX ${f[0]}`)) at.set(`FIX ${f[0]}`, fixPoint(f));
    byKey.set(data, at);
  }
  return at;
}

/**
 * Map points, airspace, airports, frequencies, procedures (approaches, SIDs and STARs) and airways near a position, in the shapes WebGlass
 * takes. An airway comes as the run of its segments within range, whole, and its points outside range join `points`.
 */
export function near(data: Nasr, cifp: Cifp, lat: number, lon: number, range: number) {
  const within = (r: number) => (la: number, lo: number) => nm(lat, lon, la, lo) <= r;
  const inRange = within(range);
  const apts = data.airports.filter((a) => inRange(a[3], a[4]));
  const procedures: Procedure[] = [];
  const ids = new Set(apts.map((a) => a[1] || a[0]));
  const leg = ([fix, la, lo, type, alt, role, ceiling]: CifpLeg): ProcLeg =>
    ({ fix, lat: la, lon: lo, type, alt, ...(role && { role }), ...(ceiling !== undefined && { ceiling }) });
  const legsOf = (r: Record<string, CifpLeg[]>) => {
    const out = nullRecord<ProcLeg[]>();
    if (!r || typeof r !== "object") return out;
    for (const [t, l] of Object.entries(r)) {
      if (UNSAFE_KEYS.has(t) || !Array.isArray(l)) continue;
      out[t] = l.map(leg);
    }
    return out;
  };
  for (const [airport, name, trans, legs, kind, runways] of cifp.procedures) {
    if (!ids.has(airport)) continue;
    procedures.push({ airport, name, legs: legs.map(leg), transitions: legsOf(trans), ...(kind && { kind, runways: legsOf(runways ?? {}) }) });
  }
  const airports: Airport[] = apts.map(([id, icao, name, la, lo, freqs, elev, runways, city, state, fuel]) => ({
    id: icao || id, name, city, region: state, use: "PUBLIC", lat: la, lon: lo, elev, fuel,
    runways: runways.map(([rid, length, width, surface, lights]) => ({ id: rid, length, width, surface, lights })),
    freqs: freqs.map(([use, freq]) => ({ use, freq })),
    approaches: procedures.filter((p) => p.airport === (icao || id) && !p.kind).map((p) => p.name),
  }));
  const points: MapPoint[] = [
    ...airports.map((a): MapPoint => ({ id: a.id, type: "APT", lat: a.lat, lon: a.lon, name: a.name })),
    // The NRST pages list VORs and NDBs out to 200 nm.
    ...data.navaids.filter((n) => within(Math.max(range, 200))(n[2], n[3])).map(navPoint),
    ...data.fixes.filter((f) => inRange(f[1], f[2])).map(fixPoint),
  ];
  const airways: Airway[] = [];
  if (data.airways?.length) {
    const at = pointsOf(data);
    const used: MapPoint[] = [];
    for (const [id, type, pts] of data.airways) {
      const ps = pts.map(([pid, t]) => at.get(`${t} ${pid}`));
      let run: MapPoint[] = [];
      for (let i = 1; i <= ps.length; i++) { // the pass past the end closes the last run
        const [p, q] = [ps[i - 1], ps[i]];
        if (p && q && toSegment(lat, lon, p, q) <= range) {
          if (!run.length) run.push(p);
          run.push(q);
        } else if (run.length) {
          airways.push({ id, type, points: run.map((r) => r.id) });
          used.push(...run);
          run = [];
        }
      }
    }
    // Added after the rest even when another point has the id (an airport, say), as the map takes an id's last point.
    const have = new Set(points.map((p) => `${p.type} ${p.id}`));
    for (const p of used) {
      if (!have.has(`${p.type} ${p.id}`)) points.push(p);
      have.add(`${p.type} ${p.id}`);
    }
  }
  const airspaces: Airspace[] = data.airspace
    .filter(([, , , , rings]) => rings.some((r) => r.some(([la, lo]) => inRange(la, lo))))
    .map(([cls, , , , rings]) => ({ cls, rings }));
  // The NRST pages look up to 200 nm for centers and flight service.
  const stations: Station[] = data.stations.filter((s) => within(Math.max(range, 200))(s[3], s[4]))
    .map(([type, id, name, la, lo, freq]) => ({ type, id, name, lat: la, lon: lo, freq }));
  return { points, airspaces, airports, stations, procedures, airways };
}

// ARINC 424 approach types (route type of the final approach) as the charts name them.
const TYPES: Record<string, string> = {
  I: "ILS", L: "LOC", B: "LOC BC", R: "RNAV (GPS)", H: "RNAV (RNP)", P: "GPS", V: "VOR", S: "VOR/DME", D: "VOR/DME", N: "NDB",
  Q: "NDB/DME", X: "LDA", U: "SDF", T: "TACAN",
};
const CIRCLING: Record<string, string> = {
  RNV: "RNAV (GPS)", VDM: "VOR/DME", VOR: "VOR", NDB: "NDB", GPS: "GPS", LOC: "LOC", LDA: "LDA", LBC: "LOC BC", TCN: "TACAN", SDF: "SDF", ILS: "ILS",
};

/** "I07L" -> "ILS RWY 07L", "R08-Y" -> "RNAV (GPS) Y RWY 08", "VDM-A" -> "VOR/DME-A". */
export function approachName(id: string): string {
  const c = id.match(/^([A-Z]{3})-([A-Z])$/);
  if (c) return `${CIRCLING[c[1]] ?? c[1]}-${c[2]}`;
  const r = id.match(/^([A-Z])(\d\d[LRC]?)-?([A-Z]?)$/);
  return r ? `${TYPES[r[1]] ?? r[1]}${r[3] ? ` ${r[3]}` : ""} RWY ${r[2]}` : id;
}

// N33263204 / W112193234: degrees, minutes, seconds in hundredths.
function coord(s: string): number | null {
  if (!/^[NSEW]\d{8,9}$/.test(s)) return null;
  const n = s.length - 6; // after the degrees: minutes, then seconds in hundredths
  const v = Number(s.slice(1, n)) + Number(s.slice(n, n + 2)) / 60 + Number(s.slice(n + 2)) / 360000;
  return Math.round((s[0] === "S" || s[0] === "W" ? -v : v) * 1e5) / 1e5;
}

/** Fix positions from the CIFP's waypoint, runway and navaid records. Keys come from cifpFixKey. */
function cifpPositions(lines: string[]): Map<string, [number, number]> {
  const at = new Map<string, [number, number]>();
  for (const l of lines) {
    if (l[0] !== "S") continue;
    const sec = l[4] === "P" ? (l[5] === "N" ? "PN" : `P${l[12]}`) : l.slice(4, 6);
    let key: string | null = null;
    if (sec === "PC" || sec === "PG" || sec === "PN") key = `${sec}|${l.slice(6, 10).trim()}|${l.slice(13, 18).trim()}`;
    else if (sec === "PA") key = `PA|${l.slice(6, 10).trim()}|${l.slice(6, 10).trim()}`; // the airport's reference point
    else if (sec === "EA" || sec === "D " || sec === "DB") key = `${sec}|${l.slice(13, 18).trim()}|${l.slice(19, 21)}`;
    if (!key || at.has(key)) continue;
    // A navaid with no VOR (DME or TACAN only) leaves the VOR's position blank and gives the DME's.
    const o = sec === "D " && !l.slice(32, 51).trim() ? 23 : 0;
    const la = coord(l.slice(32 + o, 41 + o));
    const lo = coord(l.slice(41 + o, 51 + o));
    if (la !== null && lo !== null) at.set(key, [la, lo]);
  }
  return at;
}

/** The key cifpPositions files an approach leg's fix under. */
function cifpFixKey(l: string, airport: string, fix: string): string {
  const sec = l.slice(36, 38);
  return sec[0] === "P" ? `${sec}|${airport}|${fix}` : `${sec}|${fix}|${l.slice(34, 36)}`;
}

/**
 * A leg's altitude constraint, as the chart gives it, flight levels in feet: [alt, ceiling]. ARINC 424-18 5.29 "B" is at
 * or above Altitude (2) and at or below Altitude (1) (BRUSR ONE: "cross BRUSR at/above 13000 and at/below 17000" is
 * "B 17000 13000"); `alt` is then the floor with "+" and `ceiling` the upper altitude.
 */
function cifpAlt(l: string): [string | null, number | undefined] {
  const [desc, alt1, alt2] = [l[82], l.slice(84, 89).trim(), l.slice(89, 94).trim()];
  const ft = (a: string) => (/^\d+$/.test(a) ? Number(a) : /^FL\d+$/.test(a) ? Number(a.slice(2)) * 100 : null);
  const [a1, a2] = [ft(alt1), ft(alt2)];
  if (a1 === null) return [null, undefined];
  if (desc === "B" && a2 !== null) return [`${a2}+`, a1];
  return [`${a1}${desc === "+" || desc === "-" ? desc : ""}`, undefined];
}

/** A leg that does not go to the fix it names, so it is never a waypoint: heading legs (VM names the airport on vectored
 * procedures), course legs to an altitude, distance, intercept or radial, and FA and FM, which fly a course from their
 * fix, unless the leg before (`prev`, its fix) ended there. Also a departure transition that starts (IF) at the
 * departure airport (`home`), which the plan has. */
const offFix = (type: string, fix: string | null, prev?: string, home?: string) =>
  /^(V|C[^F])/.test(type) || (/^F[AM]$/.test(type) && fix !== prev) || (type === "IF" && fix === home);

/** Waypoint description code, 4th character: the fix's role on the way in. */
const cifpRole = (l: string): CifpLeg[5] => ("ACD".includes(l[42]) ? "IAF" : "BI".includes(l[42]) ? "IF" : l[42] === "F" ? "FAF" : l[42] === "M" ? "MAP" : null);

/**
 * Procedures from the FAA CIFP file (ARINC 424-18, 132 columns): approach (section P, subsection F), SID (D) and STAR
 * (E) records, with their fixes' positions from the waypoint, runway and navaid records. Legs without a fix (heading
 * and altitude legs) are left out. A SID's or STAR's records go by transition identifier: "RW..." a runway transition,
 * blank or ALL the common legs, any other an en route transition.
 */
export function parseCifp(text: string): Cifp["procedures"] {
  const lines = text.split(/\r?\n/);
  const at = cifpPositions(lines);
  const procs = new Map<string, CifpProcedure & { missed: boolean }>();
  for (const l of lines) {
    if (l[0] !== "S" || l[4] !== "P" || !"DEF".includes(l[12]) || !"01".includes(l[38])) continue;
    const kind = l[12] === "D" ? "SID" : l[12] === "E" ? "STAR" : undefined;
    const airport = l.slice(6, 10).trim();
    const id = l.slice(13, 19).trim();
    const trans = l.slice(20, 25).trim();
    const k = `${l[12]} ${airport} ${id}`;
    let p = procs.get(k);
    if (!p) procs.set(k, (p = Object.assign((kind ? [airport, id, nullRecord<CifpLeg[]>(), [], kind, nullRecord<CifpLeg[]>()] : [airport, approachName(id), nullRecord<CifpLeg[]>(), []]) as CifpProcedure, { missed: false })));
    const safeTrans = UNSAFE_KEYS.has(trans) ? "" : trans;
    const rwy = kind && safeTrans.startsWith("RW") ? (p[5]![safeTrans] ??= []) : null; // named even when its legs have no fix
    const fix = l.slice(29, 34).trim();
    if (!fix) continue;
    const pos = at.get(cifpFixKey(l, airport, fix));
    if (!pos) continue;
    const role: CifpLeg[5] = kind ? null : p.missed ? "MISSED" : cifpRole(l);
    const [alt, ceiling] = cifpAlt(l);
    const leg: CifpLeg = [fix, pos[0], pos[1], l.slice(47, 49), alt, role];
    if (ceiling !== undefined) leg.push(ceiling);
    const list = rwy ?? (kind ? (!safeTrans || safeTrans === "ALL" ? p[3] : (p[2][safeTrans] ??= [])) : l[19] === "A" ? (p[2][safeTrans || "VECTORS"] ??= []) : p[3]);
    if (offFix(leg[3], fix, list.at(-1)?.[0], kind === "SID" ? airport : undefined)) continue;
    list.push(leg);
    if (role === "MAP") p.missed = true;
  }
  const some = (r: Record<string, CifpLeg[]>) => Object.values(r).some((x) => x.length);
  return [...procs.values()]
    .map(([a, n, t, legs, kind, rwys]): CifpProcedure => {
      if (kind) return [a, n, t, legs, kind, rwys];
      const merged = nullRecord<CifpLeg[]>();
      merged.VECTORS = [];
      for (const [k, v] of Object.entries(t)) if (!UNSAFE_KEYS.has(k)) merged[k] = v;
      return [a, n, merged, legs];
    })
    .filter((p) => p[3].length || (p[4] && (some(p[2]) || some(p[5]!))))
    .sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
}

/**
 * The NASR CSV files buildNasr reads, by file name without .csv, as rows of column name to value. AWY_SEG_ALT (from the
 * AWY zip) is optional: without it there are no airways.
 */
export type NasrCsv = Record<"NAV_BASE" | "FIX_BASE" | "APT_BASE" | "APT_RWY" | "FRQ" | "ILS_BASE", Record<string, string>[]>
  & { AWY_SEG_ALT?: Record<string, string>[] };

/**
 * NASR records from the 28-day subscription's CSV files: navaids (VOR, VOR/DME, VORTAC, NDB, NDB/DME) in service, fixes,
 * public-use airports with their frequencies, runways and details, ARTCC, FSS and weather frequencies, and V, T, J and Q
 * airways. Class B, C and D airspace comes from a shapefile, so the host builds it and passes it in.
 */
export function buildNasr(cycle: string, csv: NasrCsv, airspace: Nasr["airspace"]): Nasr {
  const round = (v: string | number) => Math.round(Number(v) * 1e5) / 1e5;
  const vhf = (f: string) => Number(f) >= 118 && Number(f) < 137;
  const magVar = (v: string, hemis: string) => (Number(v) || 0) * (hemis === "W" ? -1 : 1);

  // Navaids: VORs and NDBs, in service. Service volume as the G1000 names it, from the last letter of ALT_CODE: T, L, H, VL, VH.
  const NAV_TYPES: Record<string, "VOR" | "NDB"> = { VOR: "VOR", "VOR/DME": "VOR", VORTAC: "VOR", NDB: "NDB", "NDB/DME": "NDB" };
  const CLASS: Record<string, string> = { H: "HIGH ALT", L: "LOW ALT", T: "TERMINAL" };
  const navRows = csv.NAV_BASE;
  const navaids: Nasr["navaids"] = navRows
    .filter((r) => NAV_TYPES[r.NAV_TYPE] && r.NAV_STATUS.startsWith("OPERATIONAL"))
    .map((r) => [r.NAV_ID, NAV_TYPES[r.NAV_TYPE], round(r.LAT_DECIMAL), round(r.LONG_DECIMAL), Number(r.FREQ), r.NAME, r.NAV_TYPE,
      r.CITY, r.STATE_CODE, magVar(r.MAG_VARN, r.MAG_VARN_HEMIS), CLASS[r.ALT_CODE?.at(-1) ?? ""] ?? ""]);

  const fixes: Nasr["fixes"] = csv.FIX_BASE.map((r) => [r.FIX_ID, round(r.LAT_DECIMAL), round(r.LONG_DECIMAL), r.STATE_CODE]);

  // Airport frequencies under the G1000's labels; NASR's other uses (STAR and DP names, CLASS B, ...) are left out.
  const USES: [RegExp, string][] = [[/^D?-?ATIS$/, "ATIS"], [/^LCL\//, "TOWER"], [/^GND\//, "GROUND"], [/^CD(\/|$)/, "CLEARANCE"],
    [/^APCH\//, "APPROACH"], [/^DEP\//, "DEPARTURE"], [/^CTAF$/, "CTAF"], [/^UNICOM$/, "UNICOM"]];
  const apt = csv.APT_BASE.filter((r) => r.SITE_TYPE_CODE === "A" && r.FACILITY_USE_CODE === "PU" && r.ARPT_STATUS === "O");
  const icao = new Map(apt.map((r) => [r.ARPT_ID, r.ICAO_ID || r.ARPT_ID]));
  const freqs = new Map<string, [string, string][]>();
  const add = (id: string, use: string, f: string) => {
    const list = freqs.get(id) ?? [];
    const freq = Number(f).toFixed(3);
    if (!list.some(([u, x]) => u === use && x === freq)) list.push([use, freq]);
    freqs.set(id, list);
  };
  const frq = csv.FRQ;
  for (const r of frq) {
    if (!r.FREQ || !vhf(r.FREQ)) continue;
    if (r.FACILITY_TYPE === "ASOS_AWOS") add(r.SERVICED_FACILITY, r.SERVICED_SITE_TYPE.split("-")[0], r.FREQ);
    for (const use of r.FREQ_USE.split(" ")) {
      const label = USES.find(([re]) => re.test(use))?.[1];
      if (label) add(r.SERVICED_FACILITY, label, r.FREQ);
    }
  }
  for (const r of csv.ILS_BASE) {
    if (r.LOC_FREQ) add(r.ARPT_ID, `${["LS", "LD", "LG"].includes(r.SYSTEM_TYPE_CODE) ? "ILS" : "LOC"} ${r.RWY_END_ID}`, r.LOC_FREQ);
  }
  const runways = new Map<string, Nasr["airports"][number][7]>();
  for (const r of csv.APT_RWY) {
    const list = runways.get(r.ARPT_ID) ?? [];
    list.push([r.RWY_ID.replace("/", "-"), Number(r.RWY_LEN) || 0, Number(r.RWY_WIDTH) || 0, r.SURFACE_TYPE_CODE, r.RWY_LGT_CODE]);
    runways.set(r.ARPT_ID, list);
  }
  const airports: Nasr["airports"] = apt.map((r) => [r.ARPT_ID, r.ICAO_ID, r.ARPT_NAME, round(r.LAT_DECIMAL), round(r.LONG_DECIMAL),
    freqs.get(r.ARPT_ID) ?? [], Math.round(Number(r.ELEV)), (runways.get(r.ARPT_ID) ?? []).sort((a, b) => b[1] - a[1]),
    r.CITY, r.STATE_CODE, (r.FUEL_TYPES ?? "").split(",").filter(Boolean).join(", ")]);

  // Frequencies that are not an airport's own: center outlets (RCAG) under their ARTCC, flight service outlets (RCO)
  // under their FSS, and ASOS/AWOS and ATIS for NRST - NEAREST FREQUENCIES' weather list.
  // Center names come from the navaids' ARTCC columns ("ALBUQUERQUE"), FSS names from the FSS records.
  const names = new Map(frq.filter((r) => r.FACILITY_TYPE === "FSS").map((r) => [r.FACILITY, r.FAC_NAME]));
  for (const r of navRows) for (const [id, name] of [[r.LOW_ALT_ARTCC_ID, r.LOW_ARTCC_NAME], [r.HIGH_ALT_ARTCC_ID, r.HIGH_ARTCC_NAME]]) {
    if (id && name) names.set(id, `${name} CENTER`);
  }
  const stations: Nasr["stations"] = [];
  const seen = new Set<string>();
  for (const r of frq) {
    if (!r.FREQ || !vhf(r.FREQ) || !r.LAT_DECIMAL) continue;
    const at = [round(r.LAT_DECIMAL), round(r.LONG_DECIMAL)] as const;
    let s: Nasr["stations"][number] | null = null;
    if (r.FACILITY_TYPE === "RCAG" && r.ARTCC_OR_FSS_ID) {
      s = ["ARTCC", r.ARTCC_OR_FSS_ID, names.get(r.ARTCC_OR_FSS_ID) ?? r.ARTCC_OR_FSS_ID, ...at, r.FREQ];
    } else if (r.FACILITY_TYPE === "RCO" && r.ARTCC_OR_FSS_ID) s = ["FSS", r.ARTCC_OR_FSS_ID, names.get(r.ARTCC_OR_FSS_ID) ?? r.ARTCC_OR_FSS_ID, ...at, r.FREQ];
    else if (r.FACILITY_TYPE === "ASOS_AWOS") s = ["WX", icao.get(r.SERVICED_FACILITY) ?? r.SERVICED_FACILITY, r.SERVICED_SITE_TYPE, ...at, r.FREQ];
    else if (/(^| )D?-?ATIS( |$)/.test(r.FREQ_USE) && icao.has(r.SERVICED_FACILITY)) s = ["WX", icao.get(r.SERVICED_FACILITY)!, "ATIS", ...at, r.FREQ];
    const k = s && `${s[0]} ${s[1]} ${s[5]}`;
    if (s && !seen.has(k!)) {
      seen.add(k!);
      stations.push(s);
    }
  }

  // Airways: Victor and T routes low, jet and Q routes high (AIM 5-3-4); colored, oceanic and helicopter (TK) routes are
  // left out. Rows are taken by AWY_ID, AWY_LOCATION, POINT_SEQ, the FAA's order, whatever order they come in. An airway breaks where NASR marks a
  // gap and where it names a point with no navaid or fix record here (border points, DME and TACAN points).
  const navKeys = new Set(navaids.map((n) => `${n[0]} ${n[1]}`));
  const fixIds = new Set(fixes.map((f) => f[0]));
  const FIX_TYPES = new Set(["CN", "MR", "MW", "NRS", "RADAR", "RP", "VFR", "WP"]); // FROM_PT_TYPE's fix types; the rest are navaids
  const airways: NonNullable<Nasr["airways"]> = [];
  let run: [string, "VOR" | "NDB" | "FIX"][] = [];
  let [id, loc] = ["", ""]; // the airway `run` is on; Alaska and the contiguous U.S. reuse ids
  const close = () => {
    if (run.length > 1) airways.push([id, "VT".includes(id[0]) ? "LO" : "HI", run]);
    run = [];
  };
  const seq = (csv.AWY_SEG_ALT ?? []).filter((r) => /^[VTJQ]\d+$/.test(r.AWY_ID)).sort((a, b) =>
    a.AWY_ID.localeCompare(b.AWY_ID) || a.AWY_LOCATION.localeCompare(b.AWY_LOCATION) || Number(a.POINT_SEQ) - Number(b.POINT_SEQ));
  for (const r of seq) {
    if (r.AWY_ID !== id || r.AWY_LOCATION !== loc) {
      close();
      [id, loc] = [r.AWY_ID, r.AWY_LOCATION];
    }
    const t = r.FROM_PT_TYPE.trim();
    const type = FIX_TYPES.has(t) ? "FIX" : NAV_TYPES[t];
    if (type === "FIX" ? fixIds.has(r.FROM_POINT) : navKeys.has(`${r.FROM_POINT} ${type}`)) run.push([r.FROM_POINT, type]);
    else close();
    if (r.AWY_SEG_GAP_FLAG === "Y") close();
  }
  close();

  return { cycle, navaids, fixes, airports, stations, airspace, airways };
}

// ---- OpenFlightNav Schema v2 (`openflightnav.webglass_procedures.v1`) adapter ----

export interface OpenFlightNavWebGlassLeg {
  leg_uid: string;
  seq_no: number;
  path_term: string;
  fix_ident: string | null;
  lat: number | null;
  lon: number | null;
  role: "IAF" | "IF" | "FAF" | "MAP" | "MISSED" | null;
  is_flyover: boolean;
  turn_dir: "L" | "R" | null;
  course_deg: number | null;
  course_is_true: boolean;
  true_course_deg: number | null;
  dist_nm: number | null;
  hold_time_min: number | null;
  alt_desc: string | null;
  alt1_ft: number | null;
  alt2_ft: number | null;
  speed_kt: number | null;
  speed_desc: string | null;
  vpa_deg: number | null;
  rnp_nm: number | null;
  geom_status: GeomStatus | null;
  geometry: GeoJsonGeometry | null;
  parameters: Record<string, unknown>;
}

export interface OpenFlightNavWebGlassProcedure {
  airport_id: string;
  proc_type: "IAP" | "SID" | "STAR";
  proc_id: string;
  runways: Record<string, OpenFlightNavWebGlassLeg[]>;
  common: OpenFlightNavWebGlassLeg[];
  transitions: Record<string, OpenFlightNavWebGlassLeg[]>;
  missed: OpenFlightNavWebGlassLeg[];
}

export interface OpenFlightNavWebGlassBundle {
  contract: string;
  schema_version: string;
  airac_cycle: string;
  airport_id: string;
  procedures: OpenFlightNavWebGlassProcedure[];
}

function formatOfnAlt(desc: string | null, a1: number | null, a2: number | null): [string | null, number | undefined] {
  if (a1 === null) return [null, undefined];
  if (desc === "B" && a2 !== null) return [`${Math.round(a2)}+`, Math.round(a1)];
  return [`${Math.round(a1)}${desc === "+" || desc === "-" ? desc : ""}`, undefined];
}

/** Whether the maps can draw it: finite [longitude, latitude] positions, two or more to a line. */
function validGeometry(g: GeoJsonGeometry | null): boolean {
  const pos = (c: unknown) => Array.isArray(c) && Number.isFinite(c[0]) && Number.isFinite(c[1]);
  const line = (c: unknown) => Array.isArray(c) && c.length > 1 && c.every(pos);
  if (g?.type === "Point") return pos(g.coordinates);
  return g?.type === "LineString" ? line(g.coordinates) : g?.type === "MultiLineString" && Array.isArray(g.coordinates) && g.coordinates.length > 0 && g.coordinates.every(line);
}

function isResolvedStatus(s: GeomStatus | null): boolean {
  return s === "RESOLVED" || s === "RESOLVED_NOMINAL";
}

/**
 * Convert an OpenFlightNav Schema v2 WebGlass bundle (`openflightnav.webglass_procedures.v1`)
 * into WebGlass `Procedure[]` compatible with `ProcFlow` and `near()`.
 *
 * Non-fabrication guarantees:
 * - Fix-bearing legs preserve `geomStatus`, `flyOver`, `vpaDeg`, `rnpNm`, and exact WGS84 `geometry`
 *   ONLY for `RESOLVED`/`RESOLVED_NOMINAL` legs (`geometry: null` for `CONDITIONAL`/underdetermined legs).
 * - Conditional legs that do not end at a fix (`CA`, `VA`, `VI`, `VM`, `VD`, `VR`, etc., with or without a reference fix) are preserved in
 *   `Procedure.conditionalLegs` with `geometry: null` and full structured `parameters` rather than
 *   fabricating synthetic waypoints.
 */
export function importOpenFlightNavProcedures(bundle: OpenFlightNavWebGlassBundle): Procedure[] {
  if (!bundle || !bundle.contract?.startsWith("openflightnav.webglass_procedures.")) {
    throw new Error(`Unsupported OpenFlightNav WebGlass contract: ${bundle?.contract ?? "unknown"}`);
  }
  const out: Procedure[] = [];

  for (const p of bundle.procedures) {
    const kind: "SID" | "STAR" | undefined = p.proc_type === "IAP" ? undefined : p.proc_type;
    const name = kind ? p.proc_id : approachName(p.proc_id);
    const conditionalLegs: ConditionalProcLeg[] = [];

    const convertList = (
      list: OpenFlightNavWebGlassLeg[],
      section: ConditionalProcLeg["section"],
      transition?: string,
      forceMissed = false,
    ): ProcLeg[] => {
      const converted: ProcLeg[] = [];
      for (const lg of list) {
        const [alt, ceiling] = formatOfnAlt(lg.alt_desc, lg.alt1_ft, lg.alt2_ft);
        const status: GeomStatus = lg.geom_status ?? "CONDITIONAL";
        const safeGeom = isResolvedStatus(status) && validGeometry(lg.geometry) ? lg.geometry : null;
        const hasFixCoords =
          typeof lg.fix_ident === "string" &&
          lg.fix_ident.length > 0 &&
          typeof lg.lat === "number" &&
          Number.isFinite(lg.lat) &&
          typeof lg.lon === "number" &&
          Number.isFinite(lg.lon) &&
          !offFix(lg.path_term, lg.fix_ident, converted.at(-1)?.fix, kind === "SID" ? p.airport_id : undefined);

        if (!hasFixCoords) {
          conditionalLegs.push({
            section,
            ...(transition ? { transition } : {}),
            seqNo: lg.seq_no,
            type: lg.path_term,
            fix: lg.fix_ident,
            alt,
            ...(ceiling !== undefined ? { ceiling } : {}),
            turnDir: lg.turn_dir,
            courseDeg: lg.course_deg,
            courseIsTrue: lg.course_is_true,
            trueCourseDeg: lg.true_course_deg,
            geomStatus: status,
            geometry: null,
            parameters: lg.parameters ?? {},
          });
          continue;
        }

        const role: ProcLeg["role"] | undefined = kind
          ? undefined
          : forceMissed
            ? "MISSED"
            : (lg.role ?? undefined);

        converted.push({
          fix: lg.fix_ident!,
          lat: lg.lat!,
          lon: lg.lon!,
          type: lg.path_term,
          alt,
          ...(ceiling !== undefined ? { ceiling } : {}),
          ...(role ? { role } : {}),
          flyOver: lg.is_flyover,
          turnDir: lg.turn_dir,
          courseDeg: lg.course_deg,
          courseIsTrue: lg.course_is_true,
          trueCourseDeg: lg.true_course_deg,
          vpaDeg: lg.vpa_deg,
          rnpNm: lg.rnp_nm,
          geomStatus: status,
          geometry: safeGeom,
          ...(lg.parameters && Object.keys(lg.parameters).length ? { parameters: lg.parameters } : {}),
        });
      }
      return converted;
    };

    const transitions: Record<string, ProcLeg[]> = nullRecord<ProcLeg[]>();
    if (!kind) transitions.VECTORS = [];
    if (p.transitions && typeof p.transitions === "object") {
      for (const [tid, tlegs] of Object.entries(p.transitions)) {
        if (UNSAFE_KEYS.has(tid) || !Array.isArray(tlegs)) continue;
        transitions[tid] = convertList(tlegs, "transition", tid);
      }
    }
    const common = Array.isArray(p.common) ? convertList(p.common, "common") : [];
    const missed = Array.isArray(p.missed) ? convertList(p.missed, "missed", undefined, true) : [];
    const legs = kind ? common : [...common, ...missed];

    const runways: Record<string, ProcLeg[]> | undefined = kind ? nullRecord<ProcLeg[]>() : undefined;
    if (runways && p.runways && typeof p.runways === "object") {
      for (const [rid, rlegs] of Object.entries(p.runways)) {
        if (UNSAFE_KEYS.has(rid) || !Array.isArray(rlegs)) continue;
        runways[rid] = convertList(rlegs, "runway", rid);
      }
    }

    // As parseCifp: an approach needs its final legs (the FAA publishes a few with transitions only).
    const hasAny = legs.length > 0 || (runways !== undefined && [...Object.values(transitions), ...Object.values(runways)].some((x) => x.length > 0));
    if (!hasAny) continue;

    out.push({
      airport: p.airport_id,
      name,
      ...(kind ? { kind, runways } : {}),
      transitions,
      legs,
      ...(conditionalLegs.length ? { conditionalLegs } : {}),
    });
  }

  return out.sort((a, b) => a.airport.localeCompare(b.airport) || a.name.localeCompare(b.name));
}
