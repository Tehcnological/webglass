// NXi MFD windows over a page: Page Menu, Map Settings, Direct To and the Procedures menu (G1000 NXi Pilot's Guide,
// PDF 46, 162, 205, 252). Windows the flight plan page opens (waypoint entry, its tools) are drawn with it in fpl.ts. DOM-free.
import type { DirectToPage, PageMenuPage, ProceduresPage } from "../../mfd/windows.js";
import type { MapSetupPage } from "../../mfd/map.js";
import { SETUP_GROUPS } from "../../map-setup.js";
import type { MapGeometry, MapPoint } from "../../map.js";
import { mapUp } from "../../map.js";
import { CYAN, TITLE_GRAY, OFF_GRAY, VAL_WHITE, t, button, mfdWindow, groupBox, deg3, valUnit, mapBox, northArrow, boxTitle, fontW } from "../kit.js";
import { pageMenu, mapSettings } from "../mfd-draw.js";
import { gaps, hi, submenuBox, wptEntry, type PageDraw } from "./page.js";
import { boxMap } from "./fpl.js";

const title = (s: string) => s.split(" ").map((w) => (/^(VOR|NDB|GPS|FPL)$/.test(w) ? w : w[0] + w.slice(1).toLowerCase())).join(" ");

export const WINDOWS: Record<string, PageDraw> = {
  PageMenu(_c, p) {
    const v = (p as PageMenuPage).view();
    return pageMenu(v.options.length ? v.options.map((o) => ({ text: o.label, dim: !o.enabled })) : [{ text: "No Options", dim: true }], v.options.length ? v.at : -1);
  },
  // Map Settings (PDF 162): the group, then its rows; settings this package has no data for are subdued (no value).
  MapSetup(_c, p) {
    const v = (p as MapSetupPage).view(), grp = SETUP_GROUPS[v.group];
    return mapSettings(grp.name, grp.rows.map((r) => ({ label: title(r.label), value: r.value?.(v.settings) })), v.at === -1 ? -2 : v.at);
  },
  // Direct To (PDF 205), the full-height window at the right: the identifier with its symbol, city and name; VNV; a map
  // on the waypoint; its bearing and distance; the course; Activate? and Hold?.
  DirectTo(c, p) {
    const v = (p as DirectToPage).view(), s = c.state, X = 700, BW = 310, L = X + 7, R = X + BW - 7;
    const id = gaps(v.entry.editing ? v.entry.value : v.id ?? "_____"), pt = v.point ?? undefined;
    // The 60-tall entry centered in its 80-tall box.
    const idm = v.crsr && !v.onActivate ? hi(L, 142, id, 18, "start", fontW(id, 18)) : t(L, 142, id, 18, CYAN);
    let body = groupBox({ x: X, y: 111, w: BW, h: 80, title: "Ident, Facility, City",
      body: wptEntry(L, 121, R - L, idm, pt, v.airport?.city ?? pt?.city ?? "", v.airport?.name ?? pt?.name ?? "") });
    body += groupBox({ x: X, y: 211, w: BW, h: 43, title: "VNV",
      // shortcut: no vertical navigation, so the altitude and offset are not editable; MSL follows an airport's altitude, 4 after it.
      body: `<text x="${L}" y="240" font-size="20" style="fill:${CYAN}">${gaps("_____")}FT${v.airport ? `<tspan dx="4">MSL</tspan>` : ""}</text>` + t(R - 20, 240, "+0NM", 20, CYAN, "end") });
    const m: MapGeometry = { x: X + 10, y: 275, w: 290, h: 250, cx: X + 155, cy: 400, px: 125 };
    body += groupBox({ x: X + 9, y: 274, w: 292, h: 252, title: "Map" }) +
      (pt ? boxMap(c, "dto-map", m, pt, undefined, 10) + mapBox(m.x + 2, m.y + 10, s.orientation, "", 14) + northArrow(m.x + 22, m.y + 50, 40, -mapUp(s)) + boxTitle(X + 9, 274, "Map") : "");
    const lab = (x: number, s1: string) => t(x, 575, s1, 15, TITLE_GRAY);
    body += groupBox({ x: X, y: 546, w: BW, h: 43, title: "Location",
      body: lab(L, "BRG") + t(L + 35, 575, v.crs === null ? gaps("___°") : deg3(v.crs), 20, VAL_WHITE) +
        lab(L + 118, "DIS") + valUnit(L + 153, 575, v.dist === null ? gaps("__._") : v.dist.toFixed(1), 20, "NM", 14, VAL_WHITE, "start") });
    body += groupBox({ x: X, y: 609, w: BW / 2, h: 43, title: "Course", body: t(X + BW / 4, 638, v.crs === null ? gaps("___°") : deg3(v.crs), 20, CYAN, "middle") });
    // Activate? and Hold? spread evenly across the window: equal space before, between and after.
    const gap = (BW - 96 - 68) / 3;
    body += button(X + gap, 676, 96, 30, "Activate?", { cursor: v.crsr && v.onActivate, size: 20, ink: VAL_WHITE }) +
      button(X + 2 * gap + 96, 676, 68, 30, "Hold?", { size: 20, ink: VAL_WHITE });
    if (v.sub.open) body += submenuBox(L + 8, 156, { ...v.sub, items: v.sub.items.map(String) });
    return mfdWindow({ title: "Direct To", body });
  },
  // The Procedures window (PDF 252): its options (unusable ones subdued), what is loaded, and how to leave; NOT APPROVED
  // FOR GPS asks Yes or No.
  Procedures(c, p) {
    const v = (p as ProceduresPage).view();
    const X = 700, BW = 310, L = X + 7;
    if (v.view === "ask") return mfdWindow({ title: "Not Approved for GPS", h: 200, body:
      t(L, 122, "GPS guidance is for monitoring only.", 16, VAL_WHITE) + t(L, 148, v.question, 16, VAL_WHITE) +
      button(X + 40, 170, 80, 28, "Yes", { cursor: v.yes, ink: VAL_WHITE }) + button(X + 190, 170, 80, 28, "No", { cursor: !v.yes, ink: VAL_WHITE }) });
    const items = ["Activate Vector-to-Final", "Activate Approach", "Activate Missed Approach", "Select Approach", "Select Arrival", "Select Departure"];
    // The flight plan's loaded procedures, from the legs PROC put in it.
    const pts = c.state.route.filter((r): r is MapPoint => typeof r !== "string");
    const loaded = (k: "approach" | "arrival" | "departure") => pts.find((q) => q[k])?.[k] ?? gaps("____-");
    const lines = ["Approach:", loaded("approach"), "Arrival:", loaded("arrival"), "Departure:", loaded("departure")];
    return mfdWindow({ title: "Procedures", body:
      groupBox({ x: X, y: 111, w: BW, h: 16 + items.length * 25, title: "Options",
        body: items.map((s1, i) => i === v.item && v.crsr ? hi(L, 136 + i * 25, s1, 18) : t(L, 136 + i * 25, s1, 18, v.enabled[i] ? CYAN : OFF_GRAY)).join("") }) +
      groupBox({ x: X, y: 297, w: BW, h: 16 + lines.length * 31, title: "Loaded", body: lines.map((s1, i) => t(L, 324 + i * 31, s1, 18, "#ffffff")).join("") }) +
      t(X - 5 + 45 + 112, 700, 'Press the "PROC" key to', 18, VAL_WHITE, "middle") + t(X - 5 + 45 + 112, 721, "view the previous page", 18, VAL_WHITE, "middle") });
  },
};
