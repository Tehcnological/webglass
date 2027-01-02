// NXi MFD NRST group pages, the map on the aircraft on the left and group boxes on the right: Nearest Airports (PDF 188),
// Nearest Intersections, NDB, VOR and User WPTS (PDF 193, 194) and Nearest Frequencies (PDF 108, 111), from the G1000
// NXi Pilot's Guide (190-03296-00). DOM-free.
import type { NearestAirportsPage, NearestFrequenciesPage, NearestNavPage, NearestUserPage } from "../../mfd/nrst.js";
import type { MapPoint } from "../../map.js";
import { latLon } from "../../nav.js";
import { firstRow } from "../../ui-model.js";
import { CYAN, NEAR_WHITE, LINE_GRAY, t, scrollBar, deg3, valUnit } from "../kit.js";
import { symbol } from "../map-draw.js";
import { MAP_PARTIAL, pageMap } from "./map.js";
import { PX, PW, R, pbox, curText, fit, nm, freqPill, aptPoint, runwaysBox, freqsBox, panel, type PageDraw } from "./page.js";

const L = PX + 7;
const latLonRows = (y: number, p: { lat: number; lon: number } | undefined) => p ? t(L, y, latLon(p.lat, "N", "S"), 20, "#ffffff") + t(L, y + 28, latLon(p.lon, "E", "W"), 20, "#ffffff") : "";
/** Solid white block arrow, 16 square, on the selected row at x for text baseline y: a shaft a third of its height to 4/7 across, then the head. */
const selArrow = (x: number, y: number) => { const c = y - 7; return `<path d="M${x} ${+(c - 2.7).toFixed(1)}H${x + 9.1}V${c - 8}L${x + 16} ${c}L${x + 9.1} ${c + 8}V${+(c + 2.7).toFixed(1)}H${x}Z" fill="#ffffff"/>`; };

/**
 * A nearest list: `n` rows 30 apart scrolled to the selected one, each with the arrow when selected, the identifier (under
 * the cursor when `cursor`), its symbol, magnetic bearing and distance; "None Within 200NM" when empty.
 */
function nearestList(y: number, n: number, title: string, rows: { item: MapPoint; brg: number; dist: number }[], sel: number, cursor: boolean) {
  const h = n * 28 + 20, top = firstRow(sel, rows.length, n);
  let m = rows.slice(top, top + n).map((r, i) => {
    const by = y + 31 + i * 28, on = top + i === sel;
    return (on ? selArrow(PX + 9, by) : "") + curText(PX + 29, by, r.item.id, 20, on && cursor) + symbol(r.item, PX + 120, by - 7) +
      t(PX + 194, by, deg3(r.brg), 20, NEAR_WHITE, "end") + nm(PX + PW - 16, by, r.dist);
  }).join("");
  if (!rows.length) m = t(PX + PW / 2, y + 31, "None Within 200NM", 18, NEAR_WHITE, "middle");
  if (rows.length > n) m += scrollBar(PX + PW - 6, y + 8, y + h - 6, top / rows.length, (top + n) / rows.length);
  return pbox(y, h, title, m);
}

/** VOR class as the Information box names it. */
const VOR_CLASS: Record<string, string> = { H: "High Altitude", L: "Low Altitude", T: "Terminal" };
const magVarText = (mv: number) => (mv < 0 ? `${Math.round(-mv)}°W` : `${Math.round(mv)}°E`);

// Nearest VOR, NDB and Intersections: twelve rows, then the selected one's details; the VOR's and NDB's frequency takes
// the cursor (FREQ).
const nearestNav: PageDraw = (c, page) => {
  const v = (page as NearestNavPage).view(), p = v.point;
  const title = { VOR: "Nearest VOR", NDB: "Nearest NDB", FIX: "Nearest INT" }[v.type];
  let out = pageMap(c, page, MAP_PARTIAL) + panel(PX - 7) + nearestList(68, 12, title, v.items, v.sel, v.crsr && v.grp === "LIST");
  if (v.type === "FIX") {
    const r = v.radial;
    return out + pbox(444, 76, "Information", latLonRows(475, p)) +
      pbox(540, 76, "Reference VOR", r ? t(L, 571, r.vor.id, 20, NEAR_WHITE) + symbol(r.vor, PX + 84, 564) + (r.vor.freq ? t(R, 571, r.vor.freq, 20, NEAR_WHITE, "end") : "") +
        t(PX + 64, 599, deg3(r.brg), 20, NEAR_WHITE, "end") + nm(PX + 160, 599, r.dist) : "");
  }
  // VOR: its class and magnetic variation, then its position (no name or city).
  const vor = v.type === "VOR", first = vor ? (p ? VOR_CLASS[p.cls ?? ""] ?? "VOR" : "") : p?.kind ?? "";
  out += pbox(444, 124, "Information", t(L, 475, first, 20, "#ffffff") + (vor && p?.magVar != null ? t(R, 475, magVarText(p.magVar), 20, "#ffffff", "end") : "") + latLonRows(503, p));
  const on = v.crsr && v.grp === "FREQ", cw = Math.round((PW - 14) * 0.3);
  return out + pbox(588, 58, "Frequency", p?.freq ? `<rect x="${L}" y="604" width="${cw}" height="28" rx="14" fill="${on ? CYAN : "#000000"}" stroke="${LINE_GRAY}"/>` +
    t(L + cw / 2, 624, p.freq, 18, on ? "#000000" : NEAR_WHITE, "middle") : "");
};

export const NRST_PAGES: Record<string, PageDraw> = {
  // Nearest Airports: five rows, then the selected airport's information, runway, frequencies and approaches, each a
  // group for the FMS knob (APT, RNWY, FREQ, APR).
  NearestAirports(c, page) {
    const v = (page as NearestAirportsPage).view(), a = v.apt, on = (g: string) => v.crsr && v.grp === g;
    const list = v.list.map((n) => ({ ...n, item: aptPoint(n.item) }));
    // Panel boxes as the NXi stacks them: the list 68 to 228, Information, Runways, Frequencies, Approaches to the softkeys.
    let out = pageMap(c, page, MAP_PARTIAL) + panel(PX - 7) + nearestList(68, 5, "Nearest Airports", list, v.sel, on("APT"));
    out += pbox(248, 96, "Information", a ? t(L, 279, fit(a.name.toUpperCase(), 20, PW - 16), 20, NEAR_WHITE) +
      t(L, 307, fit((a.city ?? "").toUpperCase(), 20, PW - 100), 20, NEAR_WHITE) + valUnit(R, 307, Math.round(a.elev), 20, "FT", 14, NEAR_WHITE) : "");
    out += runwaysBox(364, a, v.rwy, on("RNWY")) + freqsBox(480, 104, 3, v.freqs, v.freqSel, on("FREQ"));
    const n = 4, top = firstRow(v.aprSel, v.approaches.length, n);
    let apr = v.approaches.slice(top, top + n).map((s, i) => curText(L, 635 + i * 28, fit(`${a?.id}-${s}`, 20, PW - 24), 20, on("APR") && top + i === v.aprSel)).join("");
    if (v.approaches.length > n) apr += scrollBar(PX + PW - 5, 612, 727, top / v.approaches.length, (top + n) / v.approaches.length);
    return out + pbox(604, 133, "Approaches", apr);
  },
  NearestIntersections: nearestNav,
  NearestNDB: nearestNav,
  NearestVOR: nearestNav,
  // Nearest User WPTS: twelve rows, then the selected one's comment and position.
  NearestUserWaypoints(c, page) {
    const v = (page as NearestUserPage).view(), p = v.items[v.sel]?.item;
    return pageMap(c, page, MAP_PARTIAL) + panel(PX - 7) + nearestList(68, 12, "Nearest User", v.items, v.sel, v.crsr) +
      pbox(444, 104, "Information", t(L, 475, fit((p?.name ?? "").toUpperCase(), 20, PW - 16), 20, CYAN) + latLonRows(503, p));
  },
  // Nearest Frequencies: the nearest ARTCC and FSS (name, bearing and distance, up to three frequencies) and the
  // weather frequencies; the FMS knob picks a group, then a frequency, ENT tunes it.
  NearestFrequencies(c, page) {
    const v = (page as NearestFrequenciesPage).view(), on = (g: string) => v.crsr && v.grp === g;
    const fac = (y: number, type: "ARTCC" | "FSS") => {
      const f = v[type];
      return pbox(y, 111, `Nearest ${type}`, f ? t(L, y + 29, fit(f.item.name, 20, 150), 20, CYAN) +
        t(PX + 64, y + 59, deg3(f.brg), 20, NEAR_WHITE, "end") + nm(PX + 160, y + 59, f.dist) +
        f.freqs.map((fr, i) => freqPill(R, y + 29 + i * 30, fr, on(type) && v.sel[type] === i)).join("") : "");
    };
    const n = 12, top = firstRow(v.wxSel, v.wx.length, n);
    let wx = v.wx.slice(top, top + n).map((w, i) => {
      const by = 367 + i * 30;
      return t(L, by, w.item.id, 20, CYAN) + t(PX + 76, by, fit(w.item.name, 18, 70), 18, NEAR_WHITE) + nm(PX + 196, by, w.dist, 17) +
        freqPill(R, by, w.item.freq, on("WX") && top + i === v.wxSel);
    }).join("");
    if (v.wx.length > n) wx += scrollBar(PX + PW - 5, 346, 721, top / v.wx.length, (top + n) / v.wx.length);
    return pageMap(c, page, MAP_PARTIAL) + panel(PX - 7) + fac(68, "ARTCC") + fac(203, "FSS") + pbox(338, 389, "Nearest WX", wx);
  },
};
