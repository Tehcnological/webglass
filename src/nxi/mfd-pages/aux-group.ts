// NXi MFD Aux pages: Trip Planning (PDF 277), Utility (PDF 58), GPS Status (PDF 36), System Setup (PDF 50) and System
// Status (PDF 32), from the G1000 NXi Pilot's Guide (190-03296-00): group boxes on panel gray, gray labels, white values,
// pilot-selectable values cyan, the field under the cursor on a cyan box. Drawn only from the page models' views and the
// state; boxes this package has no data for show dashes or No Data. DOM-free.
import type { GpsStatusPage, SystemSetupPage, SystemStatusPage, TripPlanningPage, UtilityPage } from "../../mfd/aux-group.js";
import type { ScheduleField } from "../../scheduler.js";
import { TRIP_INPUTS } from "../../mfd/aux-group.js";
import { SETUP_FIELDS, clockText, hms, setupValue, tripEte, type Setup } from "../../aux-pages.js";
import { latLon, nmValue } from "../../nav.js";
import { CYAN, GREEN, NEAR_WHITE, LGRAY, DIS_GRAY, PANEL_GRAY, FRAME_GRAY, TITLE_GRAY, t, groupBox, button, scrollBar, fontW, deg3 } from "../kit.js";
import { boxMap } from "./fpl.js";
import { AREA, esc, gaps, hi, type PageDraw } from "./page.js";

// NXi Figure 5-82 prints gallons as GAL (GAL/HR, NM/GAL); the shared inputs carry the Classic's GL.
const NXI_UNIT: Record<string, string> = { GL: "GAL", "GL/HR": "GAL/HR" };

const bg = () => `<rect x="${AREA.x}" y="${AREA.y}" width="${AREA.w}" height="${AREA.h}" fill="${PANEL_GRAY}"/>`;
const box = (x: number, y: number, w: number, h: number, title: string, body = "") => groupBox({ x, y, w, h, title, body });
const rule = (x1: number, x2: number, y: number) => `<path d="M${x1} ${y}H${x2}" stroke="${FRAME_GRAY}"/>`;
/** Underscores spaced, so each reads as a dash (no data). */
const blank = gaps;
/** A gray label at x0 and its value right-aligned at x1, a smaller unit after it; on the cursor, a cyan box. */
function lv(x0: number, x1: number, y: number, label: string, value: string, { ink = NEAR_WHITE, unit = "", cur = false, size = 20 } = {}) {
  const v = blank(value), w = fontW(v, size) + (unit ? fontW(unit, Math.round(size * 0.65)) : 0);
  const val = unit
    ? `<text x="${x1}" y="${y}" text-anchor="end" style="fill:${cur ? "#000000" : ink}"><tspan font-size="${size}">${v}</tspan><tspan font-size="${Math.round(size * 0.65)}">${unit}</tspan></text>`
    : t(x1, y, v, size, cur ? "#000000" : ink, "end");
  const hi = cur ? `<rect x="${+(x1 - w - 3).toFixed(1)}" y="${+(y - size * 0.85).toFixed(1)}" width="${+(w + 5).toFixed(1)}" height="${+(size * 1.1).toFixed(1)}" fill="${CYAN}"/>` : "";
  return (label ? t(x0, y, label, 16, LGRAY) : "") + hi + val;
}
const noData = (x: number, y: number, w: number, h: number) => t(x + w / 2, y + h / 2 + 6, "No Data", 18, LGRAY, "middle");
const tick = (x: number, y: number) => `<path d="M${x} ${y - 9}L${x + 6} ${y}L${x + 14} ${y - 18}" fill="none" stroke="${GREEN}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`;
const dateText = (ms: number, s: Pick<Setup, "timeFormat" | "offset">) => {
  const d = new Date(ms + (s.timeFormat === "UTC" ? 0 : s.offset * 60_000));
  return `${String(d.getUTCDate()).padStart(2, "0")}-${d.toLocaleString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase()}-${String(d.getUTCFullYear()).slice(2)}`;
};
/** A time of day as the setup shows it, split into the time and its unit (UTC, am, pm or LCL). */
const clock = (ms: number, s: Pick<Setup, "timeFormat" | "offset">, seconds = false): [string, string] => {
  const m = clockText(ms, s, seconds).match(/^([\d:]+)(\D*)$/)!;
  return [m[1], m[2].toUpperCase() || "LCL"];
};

// Trip Planning's input labels, by TRIP_INPUTS key.
const TRIP_LABELS: Record<string, string> = { gs: "Ground Speed", ff: "Fuel Flow", fuel: "Fuel on Board", cas: "Calibrated Airspeed", alt: "Ind Altitude", baro: "Barometric Pressure", tat: "Total Air Temp" };
// System Setup's fields as the NXi labels them, by SETUP_FIELDS index.
const SETUP_LABELS = ["Time Format", "Time Offset", "Field 1", "Field 2", "Field 3", "Field 4", "Change on 1st Click", "Timeout Seconds", "Format Allowed", "Runway Surface", "Minimum Length"];
// The LRUs System Status lists, as the classic page does; each reports in.
const LRUS = ["GDC 1", "GEA 1", "GIA 1", "GIA 2", "GMA 1", "GMU 1", "GRS 1", "GTX 1", "MFD 1", "PFD 1"];

export const AUX_PAGES: Record<string, PageDraw> = {
  // Trip Planning (PDF 277): the plan previewed on a map, page mode, the leg, departure time and the inputs (cyan in
  // MANUAL, the aircraft's in AUTO); trip, fuel and other statistics. shortcut: no ESA (no terrain data); no FPL number.
  TripPlanning(c, page) {
    const v = (page as TripPlanningPage).view(), u = v.setup, inp = v.inputs, h = v.hours;
    const cur = (i: number) => v.crsr && v.at === i;
    const or = <T,>(x: T | null | undefined, f: (x: T) => string, none: string) => (x == null ? none : f(x));
    const hm = (x: number) => `${x < 0 ? "-" : ""}${Math.floor(Math.abs(x))}+${String(Math.floor((Math.abs(x) % 1) * 60)).padStart(2, "0")}`;
    const [dep, depU] = clock(v.now, u);
    const leg = v.leg === "REM" ? "REM" : String(v.leg).padStart(2, "0");
    let input = boxMap(c, "trip-map", { x: 173, y: 95, w: 269, h: 280, cx: 307.5, cy: 235, px: 140 }) + `<rect x="173" y="95" width="269" height="280" fill="none" stroke="${FRAME_GRAY}"/>` +
      t(731, 113, "Page Mode -", 17, LGRAY, "end") + t(741, 113, v.manual ? "Manual" : "Auto", 20, NEAR_WHITE) + rule(458, 1000, 120) +
      t(458, 146, "LEG", 17, LGRAY) + (cur(0) ? hi(500, 146, leg, 20) : t(500, 146, leg, 20, CYAN)) +
      t(458, 175, esc(v.from ?? blank("____")), 20, NEAR_WHITE) + t(590, 174, "→", 18, NEAR_WHITE, "middle") + t(614, 175, esc(v.to ?? blank("____")), 20, NEAR_WHITE) + rule(458, 713, 190) +
      lv(458, 713, 229, "Departure Time", dep, { unit: depU });
    // GS, fuel flow and fuel on board in the middle column; the air data at the right. AUTO has no air data.
    const at: [number, number, number][] = [[458, 713, 259], [458, 713, 289], [458, 713, 318], [746, 1000, 146], [746, 1000, 175], [746, 1000, 204], [746, 1000, 233]];
    TRIP_INPUTS.forEach((f, i) => {
      const [x0, x1, y] = at[i], none = !v.manual && (f.key === "cas" || f.key === "tat");
      input += lv(x0, x1, y, TRIP_LABELS[f.key], none ? "____" : inp[f.key].toFixed(f.digits), { unit: NXI_UNIT[f.unit] ?? f.unit, ink: none ? DIS_GRAY : v.manual ? CYAN : NEAR_WHITE, cur: cur(i + 1) });
    });
    input += `<path d="M728 128V375" stroke="${FRAME_GRAY}"/>`;
    const f = v.fuel, rows = (x0: number, x1: number, list: [string, string, string?, boolean?][]) =>
      list.map(([l, val, unit, none], i) => lv(x0, x1, 445 + i * 29.75, l, val, { unit, ink: none ? DIS_GRAY : NEAR_WHITE })).join("");
    const [eta, etaU] = h === null ? ["__:__", ""] : clock(v.now + h * 3_600_000, u);
    const sun = (ms: number | null) => (ms === null ? ["__:__", ""] : clock(ms, u));
    const [rise, riseU] = sun(v.sun.rise), [set, setU] = sun(v.sun.set);
    return bg() + box(164, 79, 845, 311, "Input Data", input) +
      box(164, 414, 270, 280, "Trip Stats", rows(171, 427, [
        ["Desired Track", or(v.dtk, deg3, "___°")], ["Distance", or(v.dis, nmValue, "___._"), "NM"], ["ETE", or(h, (x) => tripEte(x * 3600, true), "__:__")],
        ["ETA", eta, etaU], ["ESA", "____", "FT", true], ["Sunrise", rise, riseU], ["Sunset", set, setU]])) +
      box(451, 414, 269, 280, "Fuel Stats", rows(458, 713, [
        ["Efficiency", or(f.efficiency, (x) => x.toFixed(1), "__._"), "NM/GAL"], ["Total Endurance", or(f.endurance, hm, "_+__")],
        ["Remaining Fuel", or(f.remFuel, (x) => x.toFixed(1), "__._"), "GAL"], ["Remaining Endurance", or(f.remEndurance, hm, "_+__")],
        ["Fuel Required", or(f.fuelReq, (x) => x.toFixed(1), "__._"), "GAL"], ["Total Range", or(f.range, (x) => String(Math.round(x)), "___"), "NM"]])) +
      box(738, 414, 269, 280, "Other Stats", rows(746, 1000, [
        ["Density Altitude", or(v.densityAlt, (x) => String(Math.round(x)), "_____"), "FT", !v.manual], ["True Airspeed", or(v.tas, (x) => String(Math.round(x)), "___"), "KT", !v.manual]]));
  },

  // Utility (PDF 58): the generic timer (up or down, START?, STOP? or RESET?), the flight timer and departure time with
  // what starts them, trip statistics, and the scheduler. shortcut: no Flight Data Logger box (not ported).
  Utility(_c, page) {
    const v = (page as UtilityPage).view(), u = v.setup, on = (f: string) => v.crsr && v.field === f;
    const field = (x: number, y: number, s: string, f: string, size = 20) => (on(f) ? hi(x, y, s, size) : t(x, y, s, size, CYAN));
    const [dep, depU] = v.departure === null ? ["__:__", ""] : clock(v.departure, u);
    let out = bg() + box(176, 79, 397, 104, "Timers",
      t(185, 111, "Generic", 18, LGRAY) + field(300, 111, v.up ? "Up" : "Dn", "dir") +
      button(338, 93, 102, 25, v.action[0] + v.action.slice(1).toLowerCase(), { cursor: on("action"), size: 18, ink: NEAR_WHITE }) +
      lv(450, 564, 111, "", hms(v.timer), { ink: CYAN, cur: on("time") }) +
      t(185, 141, "Flight", 18, LGRAY) + field(300, 141, v.flightFrom, "flight") + lv(450, 564, 141, "", v.flight === null ? "__:__:__" : hms(v.flight)) +
      t(185, 171, "Departure Time", 18, LGRAY) + field(346, 171, v.depFrom, "departure") + lv(450, 564, 171, "", dep, { unit: depU }));
    out += box(176, 207, 397, 134, "Trip Statistics",
      lv(185, 564, 238, "Odometer", v.odom.toFixed(1), { unit: "NM" }) + lv(185, 564, 268, "Trip Odometer", v.trip.toFixed(1), { unit: "NM" }) +
      lv(185, 564, 298, "Trip Average GS", String(v.avgGs), { unit: "KT" }) + lv(185, 564, 328, "Maximum GS", String(Math.round(v.maxGs)), { unit: "KT" }));
    // The scheduler: five reminders at a time, scrolled to keep the cursor's in view.
    const s = v.sched, N = 5, R = v.reminders, first = Math.min(Math.max(0, (s?.i ?? 0) - N + 1), R.length - N);
    let sched = "";
    R.slice(first, first + N).forEach((r, k) => {
      const i = first + k, y0 = 111 + k * 104, at = (f: ScheduleField) => v.crsr && !!s && s.i === i && s.f === f;
      // While typing, the text up to the large knob's character, blanks as underscores.
      const typed = at("text") && s!.editing ? s!.editing.join("").slice(0, Math.max(s!.pos + 1, s!.editing.join("").trimEnd().length)).replace(/ /g, "_") : "";
      const text = esc(blank(typed || r.text || "_________________"));
      const time = r.type === "Event"
        ? (r.at === null ? "__-___-__ __:__" : `${dateText(r.at, u)} ${clock(r.at, u)[0]}`)
        : hms(r.due === null ? r.timer : Math.max(0, (r.due - v.now) / 1000));
      sched += t(606, y0, "Message", 18, LGRAY) + (at("text") ? hi(975, y0, text, 18, "end") : t(975, y0, text, 18, r.text ? CYAN : NEAR_WHITE, "end")) +
        lv(606, 975, y0 + 30, "Type", r.type, { ink: CYAN, cur: at("type") }) +
        lv(606, 975, y0 + 60, r.type === "Event" ? "Time" : "Remaining", time, { ink: CYAN, cur: at("time") }) + rule(606, 981, y0 + 76);
    });
    if (R.length > N) sched += scrollBar(988, 90, 620, first / R.length, (first + N) / R.length);
    return out + box(598, 79, 397, 552, "Scheduler", sched);
  },

  // GPS Status (PDF 36): the aircraft's position, time (UTC), altitude, groundspeed and track; the receiver in use; RAIM
  // Prediction or SBAS Selection, grey. There are no satellites here: the sky view and signal bars show No Data.
  GPSStatus(c, page) {
    const v = (page as GpsStatusPage).view(), s = c.state, r = (y: number) => y + 7;
    const [utc] = clock(v.now, { timeFormat: "UTC", offset: 0 }, true);
    let out = bg() + box(167, 72, 267, 334, "Constellation", noData(167, 72, 267, 334));
    out += box(453, 72, 267, 334, "Satellite Status",
      lv(460, 713, r(96), "EPU", "__._", { unit: "NM", ink: DIS_GRAY }) + lv(460, 713, r(126), "HDOP", "__._", { ink: DIS_GRAY }) +
      lv(460, 713, r(156), "HFOM", "___", { unit: "FT", ink: DIS_GRAY }) + lv(460, 713, r(186), "VFOM", "___", { unit: "FT", ink: DIS_GRAY }) + rule(460, 713, 222) +
      lv(460, 713, r(247), "Position", latLon(s.lat, "N", "S")) + lv(460, 713, r(270), "", latLon(s.lon, "E", "W")) +
      lv(460, 713, r(297), "Time", utc, { unit: "UTC" }) + lv(460, 713, r(327), "Altitude", Number.isFinite(s.alt) ? String(Math.round(s.alt)) : "_____", { unit: "FT" }) +
      lv(460, 713, r(357), "GS", Number.isFinite(s.groundspeed) ? String(Math.round(s.groundspeed)) : "___", { unit: "KT" }) + lv(460, 713, r(387), "Track", deg3(s.track)));
    out += box(739, 72, 268, 155, "Active GPS Status", lv(746, 1000, r(96), "Active GPS", `GPS${v.rx}`));
    out += v.sbas
      ? box(739, 251, 268, 155, "SBAS Selection", ["EGNOS", "GAGAN", "MSAS", "WAAS"].map((n, i) => t(760, r(274) + i * 30, n, 20, DIS_GRAY)).join(""))
      : box(739, 251, 268, 155, "RAIM Prediction",
        lv(746, 1000, r(274), "Waypoint", esc(v.raimWpt), { ink: DIS_GRAY }) + lv(746, 1000, r(305), "ARV Time", "__:__", { ink: DIS_GRAY }) +
        lv(746, 1000, r(335), "ARV Date", "__-___-__", { ink: DIS_GRAY }) + button(795, 362, 159, 26, "Compute RAIM?", { size: 18, ink: DIS_GRAY }));
    return out + box(167, 431, 840, 253, "GPS Signal Strength", noData(167, 431, 840, 253));
  },

  // System Setup (PDF 50): three columns of group boxes, labels in title gray and values 20; the settings this package
  // carries out cyan, the rest shown at their defaults. No Page Navigation box, as in Figure 1-10 (`setupHidden`).
  SystemSetup(c, page) {
    const v = (page as SystemSetupPage).view(), u = v.setup, now = v.now, mv = c.state.magVar;
    const COLS = [[169, 265], [454, 266], [740, 265]];
    const row = (col: number, y: number, label: string, value: string, { unit = "", ink = "#ffffff", cur = false } = {}) => {
      const [x, w] = COLS[col], x1 = x + w - 7, val = blank(value), vw = fontW(val, 20) + (unit ? fontW(unit, 14) : 0);
      return t(x + 7, y, label, 15, TITLE_GRAY) + (cur ? `<rect x="${+(x1 - vw - 3).toFixed(1)}" y="${y - 17}" width="${+(vw + 5).toFixed(1)}" height="22" fill="${CYAN}"/>` : "") +
        `<text x="${x1}" y="${y}" text-anchor="end" style="fill:${cur ? "#000000" : ink}"><tspan font-size="20">${val}</tspan>${unit ? `<tspan font-size="14">${unit}</tspan>` : ""}</text>`;
    };
    type Row = [string, string, string?] | number;
    const tops = [70, 70, 70];
    const group = (col: number, title: string, rows: Row[]) => {
      const y = tops[col], h = 14 + rows.length * 29;
      tops[col] += h + 20;
      return groupBox({ x: COLS[col][0], y, w: COLS[col][1], h, title, size: 15, body: rows.map((r, k) => typeof r === "number"
        ? row(col, y + 31 + k * 29, SETUP_LABELS[r], setupValue(u, r), { ink: CYAN, cur: v.crsr && v.at === r })
        : row(col, y + 31 + k * 29, r[0], r[1], { unit: r[2] })).join("") });
    };
    const idx = (b: string) => SETUP_FIELDS.flatMap((f, i) => (f.box === b ? [i] : []));
    const [time, timeU] = clock(now, u, true), cdi = setupValue(u, idx("GPS CDI")[0]);
    return bg() +
      group(0, "Date / Time", [["Date", dateText(now, u)], ["Time", time, timeU], ...idx("DATE / TIME")]) +
      group(0, "Display Units", [["NAV Angle", "Magnetic", "(°)"], ["MAG VAR", mv < 0 ? `${Math.round(-mv)}°W` : `${Math.round(mv)}°E`], ["DIS", "Nautical", "(NM)"], ["SPD", "Nautical", "(KT)"],
        ["ALT", "Feet", "(FT)"], ["VS", "Feet/Min", "(FPM)"], ["Temperature", "Celsius", "(°C)"], ["Fuel", "Gallons", "(GL)"], ["Weight", "Pounds", "(LB)"], ["Position", "HDDD°MM.MM'"]]) +
      group(0, "BARO Transition Alert", [["Altitude", "On 18000", "FT"], ["Level", "On FL180"]]) +
      group(1, "Airspace Alerts", [["Altitude Buffer", "200", "FT"], ["CL B/TMA/AWY", "On"], ["CL C/CTA", "On"], ["CL A/D", "On"], ["Restricted", "On"], ["MOA (Military)", "On"], ["Other", "On"]]) +
      group(1, "Arrival Alert", [["Distance", "On 1.0", "NM"]]) +
      group(1, "Flight Director", [["Format Active", "Single Cue"]]) +
      group(2, "MFD Data Bar Fields", idx("MFD DATA BAR FIELDS")) +
      group(2, "GPS CDI", [...idx("GPS CDI"), ["System CDI", cdi === "AUTO" ? "2.0NM" : cdi]]) +
      group(2, "COM Configuration", [["Channel Spacing", "25.0 kHz"]]) +
      group(2, "Nearest Airport", idx("NEAREST AIRPORT"));
  },

  // System Status (PDF 32): every LRU reports in (green check); the airframe and the database boxes are grey, as there
  // are no serial numbers, versions or databases here.
  SystemStatus(_c, page) {
    const v = (page as SystemStatusPage).view();
    const lru = t(340, 110, "Status", 18, LGRAY, "middle") + LRUS.map((n, k) => {
      const y = 148 + k * 56;
      return t(190, y, n, 20, LGRAY) + tick(332, y + 2) + rule(182, 598, y + 20);
    }).join("");
    const db = ["Basemap", "Navigation", "Obstacle", "Terrain"].map((n, k) => lv(656, 985, 197 + k * 30, n, "____", { ink: DIS_GRAY })).join("");
    return bg() + box(174, 79, 447, 632, "LRU Information", lru) +
      box(648, 79, 351, 60, "Airframe", lv(656, 985, 115, "Airframe", "____", { ink: DIS_GRAY })) +
      box(648, 163, 351, 150, `${v.db} Database`, db);
  },
};
