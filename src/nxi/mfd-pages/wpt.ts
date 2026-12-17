// NXi MFD WPT group pages, the map on the left and group boxes on the right: Airport Information with its departure,
// arrival and approach views (PDF 185, 250 to 252, 264), Intersection, NDB and VOR Information (PDF 191) and User WPT
// Information (PDF 192, 195), from the G1000 NXi Pilot's Guide (190-03296-00). DOM-free.
import type { MfdController } from "../../mfd-controller.js";
import type { AirportInfoPage, NavInfoPage, UserWptPage } from "../../mfd/wpt.js";
import { USER_FIELDS } from "../../mfd/wpt.js";
import type { AprRow } from "../../apr-info.js";
import type { MapPoint } from "../../map.js";
import { VOR_CLASS, bearingDistance, latLon, ndbFreq } from "../../nav.js";
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
import { mod } from "../../page.js";
import { firstRow } from "../../ui-model.js";
import { CYAN, NEAR_WHITE, LGRAY, LINE_GRAY, t, arrowSel, scrollBar, deg3, valUnit, fontW } from "../kit.js";
import { symbol } from "../map-draw.js";
import { MAP_PARTIAL, pageMap } from "./map.js";
import { PX, PW, R, pbox, curText, fit, nm, freqPill, aptPoint, runwaysBox, freqsBox, wptEntry, esc, panel, type PageDraw } from "./page.js";

const L = PX + 8;
const magVar = (v: number | undefined) => (v == null ? "" : v < 0 ? `${Math.round(-v)}°W` : `${Math.round(v)}°E`);
/** Rows of near-white text in a box, first baseline 27 down, 27 apart. */
const rows = (y: number, lines: string[], size = 20) => lines.map((s, i) => (s ? t(L, y + 27 + i * 27, esc(s), size, NEAR_WHITE) : "")).join("");
const latLonRows = (y: number, p: { lat: number; lon: number } | undefined) => p ? t(L + 4, y, latLon(p.lat, "N", "S"), 19, NEAR_WHITE) + t(L + 4, y + 27, latLon(p.lon, "E", "W"), 19, NEAR_WHITE) : "";

/** Nearest Airport box (NDB and VOR pages): the airport and its bearing and distance from the waypoint. */
function nearestApt(y: number, n: ReturnType<NavInfoPage["view"]>["airport"]) {
  return pbox(y, 74, "Nearest Airport", n ? t(L, y + 28, esc(n.item.id), 20, CYAN) + symbol(aptPoint(n.item), PX + 124, y + 21) +
    t(PX + 64, y + 58, deg3(n.brg), 20, NEAR_WHITE, "end") + nm(PX + 160, y + 58, n.dist) : "");
}

// Intersection, NDB and VOR Information: the identifier (spelled with the FMS knobs) and the point's details.
const navInfo: PageDraw = (c, page) => {
  const v = (page as NavInfoPage).view(), p = v.point;
  const id = v.entry.editing ? v.entry.value : p?.id ?? v.id ?? "_____";
  const head = curText(L, 104, id, 20, v.crsr) + (p ? symbol(p, PX + 124, 97) : "");
  let out = pageMap(c, page, MAP_PARTIAL) + panel(PX - 7);
  if (v.type === "FIX") {
    const r = v.radial;
    out += pbox(77, 47, "Intersection", head) + pbox(148, 101, "Information", rows(148, [p?.region ?? ""]) + latLonRows(148 + 54, p)) +
      pbox(276, 100, "Nearest VOR", r ? t(L, 304, esc(r.vor.id), 20, NEAR_WHITE) + symbol(r.vor, PX + 84, 297) +
        t(L, 335, "RAD", 15, LGRAY) + t(PX + 108, 335, deg3(r.brg), 20, NEAR_WHITE, "end") + t(L, 364, "DIS", 15, LGRAY) + nm(PX + 108, 364, r.dist) : "");
    return out;
  }
  const vor = v.type === "VOR";
  out += pbox(77, 102, vor ? "VOR" : "NDB", head + (vor && p?.kind ? t(R, 104, esc(p.kind), 20, NEAR_WHITE, "end") : "") +
    t(L, 136, esc(fit((p?.name ?? "").toUpperCase(), 20, PW - 16)), 20, CYAN) + t(L, 165, esc((p?.city ?? "").toUpperCase()), 20, CYAN));
  out += pbox(203, 122, "Information", rows(203, [vor ? titleCase(VOR_CLASS[p?.cls ?? ""] ?? p?.cls ?? "") : p?.kind ?? "", p?.region ?? ""]) + latLonRows(203 + 81, p) +
    (vor ? t(PX + 200, 230, magVar(p?.magVar), 20, NEAR_WHITE, "end") : ""));
  out += pbox(349, 46, "Frequency", p?.freq ? (vor ? freqPill(PX + 110, 377, p.freq) : t(L + 18, 377, esc(ndbFreq(p.freq)), 20, NEAR_WHITE)) : "");
  return out + nearestApt(419, v.airport);
};

// Airport Information: Airport, Runways and Frequencies boxes; the FMS knob's groups are the identifier, the runway and
// the frequency list. The Airport box: the entry (identifier, symbol, city, name), then the position with the elevation.
function airportInfo(v: Extract<ReturnType<AirportInfoPage["view"]>, { info: "INFO" }>) {
  const a = v.apt, on = (g: string) => v.crsr && v.grp === g, X = PX + 7;
  const id = v.entry.editing ? v.entry.value : a?.id ?? v.id ?? "____";
  let box = wptEntry(X, 75, PW - 14, curText(X, 96, id, 18, on("ID") || v.entry.editing), a && aptPoint(a), a?.city ?? "", a?.name ?? "");
  if (a) box += t(X, 157, latLon(a.lat, "N", "S"), 20, "#ffffff") + t(X, 185, latLon(a.lon, "E", "W"), 20, "#ffffff") + valUnit(R, 185, Math.round(a.elev), 20, "FT", 14, "#ffffff");
  return pbox(68, 127, "Airport", box) + runwaysBox(215, a, v.rwy, on("RWY")) + freqsBox(331, 300, 10, v.freqs, v.freqSel, on("FREQ"));
}

// The departure, arrival and approach views (DP, STAR, APR): the short Airport box, the procedures, the selected runway and
// transition (an approach's transition and minimums), and the sequence with each leg's DTK and distance.
function procInfo(c: MfdController, v: Extract<ReturnType<AirportInfoPage["view"]>, { apr: unknown }>) {
  const a = v.apt, p = v.apr;
  let out = pbox(77, 102, "Airport", curText(L, 106, p.apt, 20, p.aptCur) + (a ? symbol(aptPoint(a), PX + 124, 99) + t(PX + 150, 106, esc(a.use ?? ""), 20, NEAR_WHITE) +
    t(L, 136, esc(fit(a.name.toUpperCase(), 20, PW - 16)), 20, CYAN) + t(L, 165, esc((a.city ?? "").toUpperCase()), 20, CYAN) : ""));
  // The procedures: the view marks only the one under the cursor, so all show, scrolled to it.
  const list = (y: number, n: number, title: string, rs: AprRow[]) => {
    const at = Math.max(0, rs.findIndex((r) => r.cur)), top = firstRow(at, rs.length, n);
    let m = rs.slice(top, top + n).map((r, i) => curText(L, y + 29 + i * 29, fit(r.label, 20, PW - 24), 20, r.cur, r.dim ? LINE_GRAY : CYAN)).join("");
    if (rs.length > n) m += scrollBar(PX + PW - 5, y + 8, y + n * 29 + 10, top / rs.length, (top + n) / rs.length);
    return pbox(y, n * 29 + 16, title, m);
  };
  const value = (y: number, title: string, rs: AprRow[]) => {
    const r = rs.find((x) => x.sel);
    return pbox(y, 43, title, r ? curText(L, y + 29, r.label, 20, r.cur) : "");
  };
  out += list(197, 4, { APR: "Approaches", SID: "Departures", STAR: "Arrivals" }[p.kind], p.approaches);
  if (p.kind === "APR") out += value(347, "Transition", p.transitions) +
    pbox(408, 43, "Minimums", arrowSel(L + 12, 437, p.min.mode, 20, { cursor: p.min.cur }) +
      curText(R, 437, p.min.alt, 20, p.min.altCur, p.min.mode === "OFF" ? LINE_GRAY : CYAN, "end"));
  else {
    const boxes: [string, AprRow[]][] = [["Runway", p.runways], ["Transition", p.transitions]];
    if (p.kind === "STAR") boxes.reverse();
    boxes.forEach(([title, rs], i) => (out += value(347 + i * 61, title, rs)));
  }
  // Sequence: DTK (magnetic) and distance from the leg before.
  const seq = p.sequence, pts = v.preview, n = 8, at = Math.max(0, seq.findIndex((r) => r.cur)), top = firstRow(at, seq.length, n);
  let m = seq.slice(top, top + n).map((r, i) => {
    const k = top + i, by = 498 + i * 29, prev = pts[k - 1], here = pts[k];
    const leg = prev && here ? bearingDistance(prev.lat, prev.lon, here.lat, here.lon) : null;
    return curText(L, by, r.label, 20, r.cur) + (r.role ? t(L + fontW(r.label, 20) + 8, by, esc(r.role.toLowerCase()), 16, NEAR_WHITE) : "") +
      (leg ? t(PX + 170, by, deg3(mod(leg.brg - c.state.magVar, 360)), 19, NEAR_WHITE, "end") + nm(R, by, leg.dist, 19) : "");
  }).join("");
  if (seq.length > n) m += scrollBar(PX + PW - 5, 477, 721, top / seq.length, (top + n) / seq.length);
  return out + pbox(469, 258, "Sequence", m);
}

export const WPT_PAGES: Record<string, PageDraw> = {
  AirportInfo(c, page) {
    const v = (page as AirportInfoPage).view();
    if (v.info === "INFO") return pageMap(c, page, MAP_PARTIAL) + panel(PX - 7) + airportInfo(v as Extract<typeof v, { info: "INFO" }>);
    const pv = v as Extract<typeof v, { apr: unknown }>;
    // The map with the procedure previewed: the controller's state with the preview added.
    return pageMap(c, page, MAP_PARTIAL, { preview: pv.preview }) + panel(PX - 7) + procInfo(c, pv);
  },
  IntersectionInfo: navInfo,
  NDBInfo: navInfo,
  VORInfo: navInfo,
  // User WPT Information: the waypoint (spelled with the FMS knobs), its comment, position (the cursor steps degrees and
  // minutes), the reference waypoints and the user waypoint list with each one's distance from the aircraft.
  UserWPTInfo(c, page) {
    const s = c.state, v = (page as UserWptPage).view(), p = v.point, on = (i: number) => v.crsr && v.at === i;
    let out = pageMap(c, page, MAP_PARTIAL) + panel(PX - 7);
    const id = v.entry.editing ? v.entry.value : p?.id ?? "______";
    out += pbox(77, 47, "User Waypoint", curText(L, 104, id, 20, on(0)) + (p ? symbol(p, PX + 124, 97) : "") +
      t(R, 104, v.renaming ? "RENAME" : esc(v.refused), 16, NEAR_WHITE, "end"));
    out += pbox(148, 48, "Comment", t(L, 177, esc(fit((p?.name ?? "").toUpperCase(), 20, PW - 16)), 20, CYAN));
    const pos = (y: number, label: string, txt: string | null, at: number) => {
      const [deg, min] = txt ? [txt.slice(0, txt.indexOf("°") + 1), txt.slice(txt.indexOf("°") + 1)] : ["___°", "__.__'"];
      return t(L, y, label, 15, LGRAY) + curText(PX + 150, y, deg, 20, on(at), CYAN, "end") + curText(PX + 156, y, min, 20, on(at + 1));
    };
    out += pbox(220, 76, "Location", pos(249, "LAT", p ? latLon(p.lat, "N", "S") : null, 1) + pos(279, "LON", p ? latLon(p.lon, "E", "W") : null, 3));
    const vor = v.radial, apt = v.airport, from = v.fromAirport;
    out += pbox(320, 90, "Reference Waypoints", t(PX + 150, 344, "RAD/BRG", 14, LGRAY, "end") + t(R, 344, "DIS", 14, LGRAY, "end") +
      (vor ? t(L, 372, esc(vor.vor.id), 20, CYAN) + t(PX + 150, 372, deg3(vor.brg), 20, CYAN, "end") + nm(R, 372, vor.dist) : "") +
      (apt && from ? t(L, 400, esc(apt.id), 20, CYAN) + t(PX + 150, 400, deg3(mod(from.brg - s.magVar, 360)), 20, CYAN, "end") + nm(R, 400, from.dist) : ""));
    const users = v.users, n = 10, sel = v.at >= USER_FIELDS.length ? v.at - USER_FIELDS.length : Math.max(0, users.indexOf(p!)), top = firstRow(sel, users.length, n);
    let list = users.slice(top, top + n).map((u: MapPoint, i) => {
      const by = 463 + i * 26;
      // Identifier and comment (NXi Figure 5-39).
      return curText(L, by, u.id, 20, on(USER_FIELDS.length + top + i)) + symbol(u, PX + 124, by - 7) + t(R, by, esc(fit((u.name ?? "").toUpperCase(), 20, R - PX - 140)), 20, NEAR_WHITE, "end");
    }).join("");
    if (users.length > n) list += scrollBar(PX + PW - 5, 442, 721, top / users.length, (top + n) / users.length);
    return out + pbox(434, 293, "User Waypoint List", list);
  },
};
