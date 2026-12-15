// One geometric leg solution for hosts driving the two displays. No display or database dependencies.
import type { MfdState, PfdState } from "./glass-pfd.js";
import { activeWaypoint, bearingDistance, routePoint } from "./nav.js";
import { mod } from "./page.js";

type Flight = Pick<MfdState, "route" | "points" | "airports" | "activeLeg" | "directFrom" | "lat" | "lon" | "magVar" | "groundspeed">;

/** PFD active-leg strip, MFD initial magnetic track and seconds to go at the present groundspeed.
 * A missing fix, inactive plan or invalid position clears stale indications. Does not model turns or sequence legs. */
export function legReadout(s: Partial<Flight>): Pick<PfdState, "leg"> & Pick<MfdState, "dtk" | "ete"> {
  const { route = [], points = [], airports = [], activeLeg = -1, directFrom, lat, lon, magVar = 0, groundspeed } = s;
  const blank = { leg: null, dtk: null, ete: null };
  const to = activeWaypoint({ route, points, airports, activeLeg, directFrom });
  const previous = directFrom ? undefined : routePoint(route[activeLeg - 1] ?? "", points, airports);
  const from = directFrom ?? previous;
  if (!to || !from || lat == null || lon == null || !Number.isFinite(magVar)) return blank;

  const live = bearingDistance(lat, lon, to.lat, to.lon);
  const inbound = bearingDistance(from.lat, from.lon, to.lat, to.lon);
  if (!Number.isFinite(live.dist) || !Number.isFinite(inbound.dist)) return blank;
  const leg = { from: previous?.id ?? null, to: to.id, dis: live.dist, brg: mod(live.brg - magVar, 360) };
  // Hold entries share their fix's coordinates. Their published course is already magnetic.
  const dtk = to.hold ? to.hold.course : inbound.dist > 1e-6 ? mod(inbound.brg - magVar, 360) : null;
  const ete = !to.hold && groundspeed && groundspeed > 0 && Number.isFinite(groundspeed) ? live.dist * 3600 / groundspeed : null;
  return { leg, dtk, ete };
}

/** The course and validity to give both the HSI and AFCS. A host can supply DTK and ETE, including explicit blanks.
 * With no route supplied the host drives the CDI manually. An empty route means GPS has no target. */
export function courseReadout(s: Pick<PfdState, "course"> & Partial<Flight & Pick<PfdState, "cdiSource" | "obs"> & Pick<MfdState, "dtk" | "ete">>) {
  const { leg, dtk, ete } = legReadout(s);
  const desired = s.dtk === undefined ? dtk : s.dtk;
  const gps = s.cdiSource === "GPS" && s.route !== undefined;
  const course = gps && !s.obs ? desired ?? NaN : s.course;
  const cdiValid = s.cdiSource !== "OFF" && Number.isFinite(course) && (!gps || !!leg);
  return { leg, dtk: desired, ete: s.ete === undefined ? ete : s.ete, course, cdiValid };
}
