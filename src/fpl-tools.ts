// The windows the flight plan PAGE MENU opens for Closest Point of FPL, Parallel Track, Create ATK Offset Waypoint,
// Hold At Waypoint and Hold At Present Position, shared by the MFD page and the PFD window, from the Pilot's Guide's
// steps (FG1000 has none). Window titles and field names are drawn here, not the trainer's. DOM-free, so it can be
// tested on its own.
import { atkOffset, bearingDistance, nmValue, cancelParallel, closestPointOfFpl, deleteEntry, findPoint, followRow, holdAtPresentPosition, holdAtWaypoint,
  isApproach, isHold, isParallel, parallelTrack, planRow, protectedFix, routePoint, vtfEdit, type Airport, type Hold, type PlanRow } from "./nav.js";
import { deg3, mod } from "./page.js";
import type { Speller } from "./procedures.js";
import type { LatLon, MapPoint } from "./map.js";

export const FPL_TOOLS = ["Closest Point Of FPL", "Parallel Track", "Create ATK Offset Waypoint", "Hold At Waypoint", "Hold At Present Position"] as const;
export type FplToolName = (typeof FPL_TOOLS)[number];

type Route = (string | MapPoint)[];
export type ToolState = LatLon & {
  points: MapPoint[]; airports: Airport[]; route: Route; activeLeg: number; directFrom: LatLon | null; vtf: boolean; magVar: number;
  /** Magnetic, for Hold At Present Position's course: the MFD's track, else the PFD's heading. */ track?: number; heading?: number;
  /** Feet, for the hold's default leg time and distance; missing counts as 0 ft (the trainer's invalid altitude). */ alt?: number;
};
export interface ToolRow { label: string; value?: string; cur?: boolean; dim?: boolean; title?: boolean }
/** What ENT does: the change to make, if any, and whether the window closes. */
export type ToolEnt = { patch?: { route?: Route; activeLeg?: number; vtf?: boolean; directFrom?: LatLon | null; points?: MapPoint[]; susp?: boolean }; close: boolean };

/** Whether the flight plan menu offers `name`; ATK and Hold At Waypoint need the waypoint `sel` under the cursor. */
export function toolEnabled(name: FplToolName, s: ToolState, sel: number | null): boolean {
  if (name === "Hold At Present Position") return true;
  // On a hold (Edit Hold) too.
  if (name === "Hold At Waypoint") return sel !== null && !!routePoint(s.route[sel] ?? "", s.points, s.airports);
  const legs = s.route.filter((r) => routePoint(r, s.points, s.airports)).length > 1;
  // Not from a hold: its leg has no length to measure along.
  return name === "Create ATK Offset Waypoint" ? legs && sel !== null && sel < s.route.length && !isHold(s.route[sel]) : legs;
}

/** The trainer's label for Hold At Waypoint's slot: Edit Hold on a hold, or on a fix with a hold after it. */
export const holdLabel = (route: Route, sel: number | null) =>
  sel !== null && (isHold(route[sel]) || isHold(route[sel + 1])) ? "Edit Hold" : "Hold At Waypoint";

/** A question the flight plan asks before a change (the trainer): its lines, its two choices, and the change the
 * first makes, worked out from the state when ENT carries it out (null: nothing to do by then). */
export interface Confirm { title: string; lines: string[]; yes: string; no?: string; patch: (s: ToolState) => ToolEnt["patch"] | null }

/** Nav III p.200. Reject the entire edit, including any minimums or guidance that go with it.
 * Count all procedure waypoints. A hold leg at an existing fix uses that fix's slot (our convention).
 * A host can supply a larger plan. Still let the pilot shorten it and make changes that add no fixes. */
export function planLimit(max: number | undefined, route: Route, next?: Route): Confirm | null {
  if (max === undefined || !next || next.length <= max) return null;
  const count = (r: Route) => r.reduce((n, fix) => n + (isHold(fix) ? 0 : 1), 0);
  if (count(next) <= Math.max(max, count(route))) return null;
  return { title: "", lines: ["Flight plan is full.", "Remove unnecessary", "waypoints."], yes: "OK", patch: () => null };
}

/** The trainer's questions for the PAGE MENU's Delete Flight Plan and Invert Flight Plan (lines split to fit). */
export const MENU_QUESTIONS: Record<string, string[]> = {
  "Delete Flight Plan": ["Delete all waypoints", "in flight plan?"],
  "Invert Flight Plan": ["Invert active", "flight plan?"],
};

/** CLR on the flight plan entry `at` (the trainer asks first): Remove <IDENT>?, or Remove Holding Pattern? on a hold. */
export function removeConfirm(s: ToolState, at: number): Confirm | null {
  const r = s.route[at];
  const p = r === undefined ? undefined : routePoint(r, s.points, s.airports);
  if (r === undefined) return null;
  if (protectedFix(r)) return { title: "", lines: ["Invalid flight plan", "modification."], yes: "OK", patch: () => null };
  const line = isHold(r) ? "Remove Holding Pattern?" : `Remove ${p?.id ?? String(r)}?`;
  // The other display may edit the plan while the question is open: the row asked about, wherever it is by then.
  const row = planRow(s.route, at);
  // shortcut: the shared dialog's button labels are not known; YES and NO.
  return { title: "", lines: [line], yes: "YES", no: "NO", patch: (now) => {
    const i = followRow(row, now.route);
    return i === null ? null : deleteEntry(now, i);
  } };
}

/** The trainer's ACTIVATE LEG window for the leg into entry `at`: from and to, ACTIVATE or CANCEL. Null where there is
 * no leg to activate (the first entry, past the end, or a waypoint that does not resolve). */
export function activateLegConfirm(s: ToolState, at: number): Confirm | null {
  const at2 = (i: number) => routePoint(s.route[i] ?? "", s.points, s.airports);
  const [from, to] = [at2(at - 1), at2(at)];
  if (at < 1 || !from || !to) return null;
  // The other display may edit the plan while the question is open. Remember the pair the pilot saw, still one leg.
  const [start, end] = [planRow(s.route, at - 1), planRow(s.route, at)];
  // Activating a leg cancels Parallel Track (Pilot's Guide).
  return {
    title: "ACTIVATE LEG", lines: [`${from.id} → ${to.id}`], yes: "ACTIVATE", no: "CANCEL",
    patch: (now) => {
      const [i, j] = [followRow(start, now.route), followRow(end, now.route)];
      return i !== null && j === i + 1 ? { ...(now.route.some(isParallel) && { route: cancelParallel(now.route) }), activeLeg: j, directFrom: null, vtf: false } : null;
    },
  };
}

/** Why Parallel Track cannot be activated, as the trainer words it, or null when it can. */
export function parallelUnavailable(s: ToolState, side: "L" | "R", nm: number): string | null {
  if (parallelTrack(s, side, nm)) return null;
  if (s.directFrom) return "Not Allowed for Active Leg";
  const leg = cancelParallel(s.route)[s.activeLeg];
  if (leg !== undefined && isApproach(leg)) return "Approach Leg Active";
  return "Invalid Route Geometry";
}

const isHoldTool = (name: FplToolName) => name === "Hold At Waypoint" || name === "Hold At Present Position";

/** A hold leg's flight plan row, MFD and PFD: HOLD, the inbound course, and for a hold defined by distance that distance
 * (NXi Figure 5-70: HOLD 297° 7.0NM); a timed hold shows its turns (our own; the guides show no timed hold row). */
export const holdRow = (h: Hold, unit = "NM") =>
  ({ Leg: "HOLD", DTK: deg3(h.course), DIS: h.distance != null && Number.isFinite(h.distance) ? `${nmValue(h.distance)}${unit}` : h.turn === "R" ? "RIGHT" : "LEFT" });

const HOLD_ROWS = 5; // course, INBOUND/OUTBOUND, turn, leg type, leg length; then LOAD?

/** The trainer's default hold leg time, minutes: 1:00 at or below 14,000 ft, 1:30 above. */
export const holdTime = (alt: number) => (alt > 14000 ? 1.5 : 1);

/** The trainer's default hold leg distance, nm, by altitude (feet). */
export function holdDistance(alt: number): number {
  const steps: [number, number][] = [[6500, 4], [14500, 6], [20500, 10], [26500, 11], [34500, 12], [38500, 13], [44500, 14], [46500, 15]];
  return steps.find(([ft]) => alt < ft)?.[1] ?? 16;
}

/** Minutes as the trainer's M:SS. */
const minSec = (min: number) => {
  const s = Math.round(min * 60);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export class FplTool {
  name: FplToolName = "Parallel Track";
  /** The field the cursor is on. */ row = 0;
  private side: "L" | "R" = "L";
  private nm = 1;
  private offset = 1;
  /** The waypoint row ATK and Hold At Waypoint act on, as the other display's edits move it. */
  private sel: PlanRow = planRow([], 0);
  private ref: string | null = null;
  private found: { brg: number; dist: number } | null = null;
  // The hold: course (magnetic) inbound or outbound, turns, legs by time (minutes) or distance (nm).
  private hold = { course: 360, outbound: false, turn: "R" as "L" | "R", byTime: true, time: 1, dist: 4 };

  /** The question asked, when the window is one (see ask). */
  confirm: Confirm | null = null;

  constructor(private entry: Speller) {}

  /** Opens a question instead of a tool's window, on its first choice. */
  ask(c: Confirm) {
    [this.confirm, this.row] = [c, 0];
    this.entry.cancel();
  }

  /** Opens `name`'s window; `sel` is the flight plan waypoint under the cursor (ATK, Hold At Waypoint). */
  open(name: FplToolName, s: ToolState, sel = 0) {
    // Edit Hold on the hold leg: the window is its fix's.
    if (name === "Hold At Waypoint" && isHold(s.route[sel]) && sel > 0) sel--;
    this.confirm = null;
    [this.name, this.sel, this.row, this.side, this.nm, this.offset, this.ref, this.found] = [name, planRow(s.route, sel), 0, "L", 1, 1, null, null];
    // The trainer: right turns, inbound, and leg time and distance defaults by the aircraft's altitude.
    const alt = s.alt ?? 0;
    this.hold = { course: Math.round(this.inbound(s)) || 360, outbound: false, turn: "R", byTime: true, time: holdTime(alt), dist: holdDistance(alt) };
    // Edit Hold: the window opens on the hold already there; LOAD? replaces it.
    const held = name === "Hold At Waypoint" ? s.route[sel + 1] : undefined;
    if (isHold(held)) {
      const h = held.hold;
      Object.assign(this.hold, { course: h.course, turn: h.turn, byTime: h.distance === undefined }, h.time !== undefined && { time: h.time },
        h.distance !== undefined && { dist: h.distance });
    }
    this.entry.cancel();
    // Pilot's Guide: with Parallel Track on, the window opens on CANCEL PARALLEL TRACK?.
    if (name === "Parallel Track" && s.route.some(isParallel)) this.row = 2;
  }

  /** The hold's default inbound course, magnetic: the leg into the waypoint (from the aircraft on the first), or for
   * present position the track (the PFD has no track input: its heading). */
  private inbound(s: ToolState): number {
    if (this.name === "Hold At Present Position") return s.track ?? s.heading ?? 0;
    if (this.name !== "Hold At Waypoint") return 0;
    const at = (i: number) => routePoint(s.route[i] ?? "", s.points, s.airports);
    const w = at(this.sel.at); // opening: the row as the pilot chose it
    let i = this.sel.at - 1;
    while (i >= 0 && isHold(s.route[i])) i--;
    const from = at(i) ?? s;
    return w ? mod(bearingDistance(from.lat, from.lon, w.lat, w.lon).brg - s.magVar, 360) : 0;
  }

  /** The waypoint row now, or null once the other display changed or removed it: then the window acts on nothing. */
  private at(s: ToolState) {
    return followRow(this.sel, s.route);
  }

  private holdOf(): Hold {
    const h = this.hold;
    const course = h.outbound ? mod(h.course + 179, 360) + 1 : h.course;
    return { course, turn: h.turn, ...(h.byTime ? { time: h.time } : { distance: h.dist }) };
  }

  rows(s: ToolState): ToolRow[] {
    const c = this.confirm;
    if (c) return [{ label: c.title, title: true }, ...c.lines.map((label) => ({ label })), { label: c.yes, cur: this.row === 0 }, ...(c.no ? [{ label: c.no, cur: this.row === 1 }] : [])];
    if (isHoldTool(this.name)) {
      const h = this.hold;
      const w = this.name === "Hold At Waypoint" ? routePoint(s.route[this.at(s) ?? -1] ?? "", s.points, s.airports) : undefined;
      return [
        { label: this.name === "Hold At Waypoint" ? "HOLD AT WAYPOINT" : "HOLD AT P.POS", title: true },
        { label: "WAYPOINT", value: this.name === "Hold At Waypoint" ? w?.id ?? "" : "P.POS" },
        { label: "COURSE", value: deg3(h.course), cur: this.row === 0 },
        { label: "", value: h.outbound ? "OUTBOUND" : "INBOUND", cur: this.row === 1 },
        { label: "TURN", value: h.turn === "R" ? "RIGHT" : "LEFT", cur: this.row === 2 },
        { label: "LEG", value: h.byTime ? "TIME" : "DIST", cur: this.row === 3 },
        h.byTime
          ? { label: "TIME", value: minSec(h.time), cur: this.row === 4 }
          : { label: "DISTANCE", value: `${h.dist.toFixed(1)}NM`, cur: this.row === 4 },
        { label: "LOAD?", cur: this.row === HOLD_ROWS },
      ];
    }
    if (this.name === "Closest Point Of FPL") {
      const f = this.found;
      return [
        { label: "CLOSEST POINT OF FPL", title: true },
        { label: "", value: this.entry.editing ? this.entry.value : this.ref ?? "_____", cur: true },
        { label: "BRG", value: f ? deg3(f.brg - s.magVar) : "___°" },
        { label: "DIS", value: f ? `${f.dist.toFixed(1)}NM` : "___._NM" },
      ];
    }
    if (this.name === "Create ATK Offset Waypoint") {
      const w = routePoint(s.route[this.at(s) ?? -1] ?? "", s.points, s.airports);
      return [
        { label: "ALONG TRACK OFFSET", title: true },
        { label: "WAYPOINT", value: w?.id ?? "" },
        { label: "OFFSET", value: `${this.offset > 0 ? "+" : ""}${this.offset}NM`, cur: true },
      ];
    }
    // The trainer: a status line under the fields; while active the fields are grey and locked.
    const on = s.route.some(isParallel);
    const why = on ? null : parallelUnavailable(s, this.side, this.nm);
    const status: ToolRow[] = on ? [{ label: "Parallel Track Active" }] : why ? [{ label: "Parallel Track Unavailable" }, { label: why }] : [];
    return [
      { label: "PARALLEL TRACK", title: true },
      { label: "DIRECTION", value: this.side === "L" ? "LEFT" : "RIGHT", cur: this.row === 0, dim: on },
      { label: "DISTANCE", value: `${this.nm}NM`, cur: this.row === 1, dim: on },
      ...status,
      on
        ? { label: "CANCEL PARALLEL TRACK?", cur: this.row === 2 }
        : { label: "ACTIVATE PARALLEL TRACK?", cur: this.row === 2, dim: !!why },
    ];
  }

  /** The FMS knob: the small one picks a value (spells, on Closest Point), the large one moves (ATK: by 10 nm). */
  // shortcut: ATK's distance changes by 1 nm (small) or 10 nm (large), not digit by digit; upgrade if a lesson needs it.
  /** Whether the small knob would spell (Closest Point's waypoint; keyboard typing goes there). */
  typing() {
    return !this.confirm && this.name === "Closest Point Of FPL";
  }

  fms(_s: ToolState, outer: boolean, d: number) {
    if (this.confirm) {
      this.row = this.confirm.no && d > 0 ? 1 : 0;
      return;
    }
    if (isHoldTool(this.name)) {
      // shortcut: the course steps 1 degree, the time half a minute and the distance 1 nm a click, where the trainer
      // takes digits; upgrade if a lesson needs it. Limits are the trainer's: 0:30 to 9:59, 1.0 to 99.9 nm.
      const h = this.hold;
      if (outer) this.row = Math.max(0, Math.min(HOLD_ROWS, this.row + d));
      else if (this.row === 0) h.course = mod(h.course - 1 + d, 360) + 1;
      // The same hold: the course shown turns to the other direction's.
      else if (this.row === 1) [h.outbound, h.course] = [!h.outbound, mod(h.course + 179, 360) + 1];
      else if (this.row === 2) h.turn = h.turn === "R" ? "L" : "R";
      else if (this.row === 3) h.byTime = !h.byTime;
      else if (this.row === 4 && h.byTime) {
        // Steps stay on the half minute below the 9:59 cap.
        const half = (d < 0 ? Math.ceil : Math.floor)(h.time * 2) / 2;
        h.time = Math.max(0.5, Math.min(599 / 60, half + d / 2));
      }
      else if (this.row === 4) h.dist = Math.max(1, Math.min(99.9, h.dist + d));
    } else if (this.name === "Closest Point Of FPL") {
      if (outer) this.entry.outer(d);
      else {
        this.entry.inner(d);
        this.found = null; // a new identifier: the old result no longer applies
      }
    } else if (this.name === "Create ATK Offset Waypoint") {
      // Steps over 0: +1 and -1 are one click apart.
      const k = (this.offset > 0 ? this.offset - 1 : this.offset) + d * (outer ? 10 : 1);
      this.offset = Math.max(-999, Math.min(999, k >= 0 ? k + 1 : k));
    } else if (_s.route.some(isParallel)) this.row = 2; // active: only CANCEL PARALLEL TRACK?
    else if (outer) this.row = Math.max(0, Math.min(2, this.row + d));
    else if (this.row === 0) this.side = this.side === "L" ? "R" : "L";
    else if (this.row === 1) this.nm = Math.max(1, Math.min(99, this.nm + d));
  }

  /** CLR: cancels an identifier being spelled; otherwise true, the window closes. */
  clr(): boolean {
    if (this.confirm) return true; // as the second choice
    if (!this.entry.editing) return true;
    this.entry.cancel();
    return false;
  }

  ent(s: ToolState): ToolEnt {
    if (this.confirm) {
      const patch = this.row === 0 ? this.confirm.patch(s) : null;
      return patch ? { patch, close: true } : { close: true };
    }
    if (isHoldTool(this.name)) {
      if (this.row < HOLD_ROWS) {
        this.row++;
        return { close: false };
      }
      const at = this.name === "Hold At Waypoint" ? this.at(s) : null;
      if (this.name === "Hold At Waypoint" && at === null) return { close: true };
      const patch = at !== null ? holdAtWaypoint(s, at, this.holdOf()) : holdAtPresentPosition(s, this.holdOf());
      return patch ? { patch, close: true } : { close: false };
    }
    if (this.name === "Closest Point Of FPL") {
      if (!this.entry.editing) return { close: !!this.found };
      this.ref = this.entry.ent();
      const ref = this.ref ? findPoint(s, this.ref) : undefined;
      const c = ref && closestPointOfFpl(s, ref);
      this.found = c ? { brg: c.brg, dist: c.dist } : null;
      // The user waypoint goes in the host's points, where the map and the waypoint lookups find it.
      return c ? { patch: { points: [...s.points, c.point] }, close: false } : { close: false };
    }
    if (this.name === "Create ATK Offset Waypoint") {
      // Editing the plan cancels Parallel Track (Pilot's Guide).
      const at = this.at(s);
      if (at === null) return { close: true };
      const route = cancelParallel(s.route);
      const r = atkOffset({ ...s, route }, at, this.offset);
      if (!r) return { close: false };
      route.splice(r.at, 0, r.point);
      // One inserted on the active leg is the active waypoint only if it is still ahead of the aircraft.
      let activeLeg = r.at < s.activeLeg ? s.activeLeg + 1 : s.activeLeg;
      const to = routePoint(route[r.at + 1] ?? "", s.points, s.airports);
      if (r.at === s.activeLeg && to) {
        // Along-track distance back from the active waypoint, on the leg into it (off course, slant distance misleads).
        const from = s.directFrom ?? routePoint(route[r.at - 1] ?? "", s.points, s.airports) ?? s;
        const leg = bearingDistance(to.lat, to.lon, from.lat, from.lon).brg;
        const back = (p: LatLon) => {
          const { brg, dist } = bearingDistance(to.lat, to.lon, p.lat, p.lon);
          return dist * Math.cos(((brg - leg) * Math.PI) / 180);
        };
        if (back(r.point) >= back(s)) activeLeg++;
      }
      return { patch: { route, activeLeg, ...vtfEdit(s.vtf, r.at, s.activeLeg) }, close: true };
    }
    if (this.row < 2) {
      this.row++;
      return { close: false };
    }
    if (s.route.some(isParallel)) return { patch: { route: cancelParallel(s.route) }, close: true };
    const route = parallelTrack(s, this.side, this.nm);
    return route ? { patch: { route }, close: true } : { close: false };
  }
}
