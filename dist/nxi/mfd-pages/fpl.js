// NXi MFD FPL pages: FPL - Active Flight Plan in its narrow view with the map beside it (PDF 208, 210), the Waypoint
// Information window that adds a waypoint to it (PDF 183, 214) and its tool and question window (PDF 216, 232); PROC -
// Approach, Arrival and Departure Loading (PDF 252, 255, 264); and CHKLST - Checklist (PDF 488). From the G1000 NXi
// Pilot's Guide (190-03296-00). Drawn only from the page models' views and the state. DOM-free.
import { procHeader } from "../../mfd/fpl.js";
import { bearingDistance, latLon, nmValue, planName } from "../../nav.js";
import { holdRow } from "../../fpl-tools.js";
import { fplView } from "../mfd-profile.js";
import { firstRow } from "../../ui-model.js";
import { CYAN, MAG, GREEN, NEAR_WHITE, LGRAY, DIS_GRAY, PANEL_GRAY, MFD_PANEL, fontW, WIN_GRAY, TITLE_GRAY, VAL_WHITE, EDGE_GRAY, W, H, t, groupBox, button, scrollBar, mfdWindow, mapBox, valUnit, deg3 } from "../kit.js";
import { drawNxiMap, mapIndicators, oriented, symbol } from "../map-draw.js";
import { MAP_PARTIAL, pageMap, rangeParts } from "./map.js";
import { WINDOWS } from "./windows.js";
import { AREA, esc, gaps, hi, panel, submenuBox } from "./page.js";
/** A map of its own in `m` (a box or window's), centered on `center`, with a procedure to preview. */
export function boxMap(c, id, m0, center, preview, rx = 0) {
    const md = { ...c.state, center, preview, airways: c.airways(), trackVector: 0 }, [r, u] = rangeParts(c.state.range), m = m0.w < 400 ? m0 : oriented(m0, md);
    // A small map has room for its range box only, at its top right.
    const marks = m.w < 400 ? mapBox(+(m.x + m.w - fontW(r, 16) - fontW(u, 11.2) - 11).toFixed(1), m.y + 4, r, u) : mapIndicators(md, m, [r, u]);
    return `<clipPath id="nxi-${id}"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}"${rx ? ` rx="${rx}"` : ""}/></clipPath>` +
        `<g clip-path="url(#nxi-${id})"><rect x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" fill="#000000"/>${drawNxiMap(md, m, c.ui.dcltr)}` +
        `${marks}</g>`;
}
/** The right-hand panel from x to the screen's edge. */
const blank = (n) => gaps("_".repeat(n));
/** No data (underscores, maybe a unit after) with the underscores spaced, so each reads as a dash. */
const spaced = (s) => s.replace(/^(_+)(\D*)$/, (_, b, u) => blank(b.length) + u);
const dim = (on, ink = CYAN) => (on ? ink : DIS_GRAY);
// The narrow view: the map from the engine strip to x 590, the panel to the right.
export const FPL_MAP = { x: AREA.x, y: AREA.y, w: 440, h: AREA.h, cx: AREA.x + 220, cy: AREA.y + AREA.h / 2, px: AREA.h / 4 };
const FPL_ROWS = 10, WIDE_ROWS = 5, PITCH = 32, LIST_Y = 152;
// The wide view: the map under the plan box, as wide as the narrow view's.
const WIDE_TOP = LIST_Y + WIDE_ROWS * PITCH + 8 + 6, WIDE_MAP = { ...FPL_MAP, y: WIDE_TOP, h: AREA.y + AREA.h - WIDE_TOP, cy: (WIDE_TOP + AREA.y + AREA.h) / 2, px: (AREA.y + AREA.h - WIDE_TOP) / 4 };
const p2 = (n) => String(n).padStart(2, "0");
/** Wide view Fuel REM (Figure 5-48): fuel left at the waypoint in whole gallons and the endurance then (h+mm); `sec` from the aircraft,
 * null under 30 kt (the fuel now, no endurance). No endurance with no fuel left, at 10 hours or more, or with no flow. */
export function fuelCell(fuel, ff, sec) {
    const left = sec === null ? fuel : Math.max(0, fuel - (ff * sec) / 3600), h = left / ff;
    return `${Math.round(left)}GAL / ${sec === null || ff < 0.1 || !(left > 0) || h >= 10 ? "__+__" : `${Math.floor(h)}+${p2(Math.floor((h * 60) % 60))}`}`;
}
/** The Wide view's fuel cell as drawn: GAL in the unit size. */
const fuelText = (x, y, s1) => {
    const [n, rest] = s1.split("GAL");
    return `<text x="${x}" y="${y}" text-anchor="end" style="fill:${NEAR_WHITE}"><tspan font-size="20">${n}</tspan><tspan font-size="14">GAL</tspan><tspan font-size="20">${gaps(rest)}</tspan></text>`;
};
/** Wide view ETE: mm:ss under an hour, hh:mm from one; null (under 30 kt) or past 99 hours, blank. */
export function eteCell(sec) {
    if (sec === null || sec >= 99 * 3600)
        return "__:__";
    const n = Math.round(sec);
    return n < 3600 ? `${p2(Math.floor(n / 60))}:${p2(n % 60)}` : `${p2(Math.floor(n / 3600))}:${p2(Math.floor(n / 60) % 60)}`;
}
/** Wide view ETA by System Setup's time format: "2:43pm", "14:43LCL" or "14:43UTC"; null (under 30 kt), blank. */
export function etaCell(ms, s) {
    if (ms === null)
        return "__:__";
    const d = new Date(ms + (s.timeFormat === "UTC" ? 0 : s.offset * 60_000)), h = d.getUTCHours(), m = p2(d.getUTCMinutes());
    return s.timeFormat === "UTC" ? `${p2(h)}:${m}UTC` : s.timeFormat === "LOCAL 24hr" ? `${p2(h)}:${m}LCL` : `${h % 12 || 12}:${m}${h < 12 ? "am" : "pm"}`;
}
// PROC loading and Waypoint Information panels: x 730, 289 wide.
const PX = 730, PW = 289;
const pbox = (y, h, title, body = "") => groupBox({ x: PX, y, w: PW, h, title, body });
/** Text cut to about `w` units at `size`. */
const fit = (s, size, w) => (fontW(s, size) <= w ? s : s.slice(0, Math.max(1, Math.floor(w / (size * 0.56)) - 1)).trimEnd() + "...");
/** The plan list's display rows (the legs and the empty row, with a header over each procedure's legs), the row under
 * the cursor (a header the model's), the first one shown with `n` rows, and each row's baseline. */
function listLayout(v, n) {
    const head = (p) => procHeader(p) ?? "Enroute";
    const procs = v.legs.some((l) => procHeader(l.point));
    const rows = [];
    let last = "";
    v.legs.forEach((l, i) => {
        const h = head(l.point);
        if (procs && h !== last && !(i === 0 && h === "Enroute"))
            rows.push({ head: h });
        last = h;
        rows.push({ i });
    });
    rows.push({ i: v.legs.length });
    const rowOf = (i) => rows.findIndex((r) => "i" in r && r.i === i);
    const cur = rowOf(v.sel ?? v.activeLeg) - (v.head ? 1 : 0);
    const top = firstRow(cur, rows.length, n);
    return { rows, rowOf, cur, top, rowY: (r) => LIST_Y + (r - top) * PITCH + 24 };
}
/** The message window, as the guide's delete questions ask OK or Cancel (PDF 243): 338 wide at the right, centered top to bottom, its lines centered over a rule and the
 * two choices spread along the bottom with "or" between them. */
function messageWindow(lines, yes, no, onYes) {
    const h = 9 + lines.length * 22 + 9 + 2 + 36 + 7, H = h + 22, x = 686, y = Math.round(384 - H / 2), px = 697, py = y + 11, by = py + h - 7 - 32;
    const bw = (s1) => fontW(s1, 18) + 10, gap = no === null ? 0 : (316 - bw(yes) - fontW("or", 18) - bw(no)) / 4;
    // A message with one answer (Flight plan is full) has its OK centered; the guide shows no such window, so ours.
    const answers = no === null ? button(+(px + 158 - bw(yes) / 2).toFixed(1), by, +bw(yes).toFixed(1), 28, esc(yes), { cursor: true, size: 18, ink: VAL_WHITE }) :
        button(+(px + gap).toFixed(1), by, +bw(yes).toFixed(1), 28, esc(yes), { cursor: onYes, size: 18, ink: VAL_WHITE }) +
            t(+(px + 2 * gap + bw(yes) + fontW("or", 18) / 2).toFixed(1), by + 20, "or", 18, VAL_WHITE, "middle") +
            button(+(px + 316 - gap - bw(no)).toFixed(1), by, +bw(no).toFixed(1), 28, esc(no), { cursor: !onYes, size: 18, ink: VAL_WHITE });
    return `<rect x="${x + 2}" y="${y + 2}" width="334" height="${H - 4}" rx="10" fill="${MFD_PANEL}" stroke="${WIN_GRAY}" stroke-width="4"/>` +
        `<rect x="695" y="${y + 6}" width="320" height="${h + 10}" rx="10" fill="#1e1e1e"/><rect x="${px}" y="${py}" width="316" height="${h}" rx="10" fill="#000000"/>` +
        lines.map((l, i) => t(px + 158, py + 24 + i * 22, esc(l), 18, VAL_WHITE, "middle")).join("") +
        `<rect x="${px + 10}" y="${py + 18 + lines.length * 22}" width="296" height="2" fill="#1e1e1e"/>` + answers;
}
/** The Along Track Offset window (PDF 232), top left at (x, y): the parent waypoint, ATK, the offset always under the
 * cursor, NM; a line for a message under it. */
function atkWindow(x, y, id, value) {
    const base = y + 63, vw = Math.max(44, fontW(value, 20) + 6), vr = x + 205;
    return `<rect x="${x + 1}" y="${y + 1}" width="240" height="100" rx="9" fill="#3c3c3c" stroke="#c8c8c8" stroke-width="2"/><rect x="${x + 6}" y="${y + 6}" width="230" height="90" rx="6" fill="#000000"/>` +
        t(x + 121, y + 28, "Along Track Offset", 18, "#ffffff", "middle") + `<path d="M${x + 14} ${y + 37}H${x + 228}" stroke="#dcdcdc" stroke-width="2"/>` +
        t(x + 14, base, esc(id), 20) + t(+(vr - vw - 6).toFixed(1), base, "ATK", 16, "#ffffff", "end") +
        `<rect x="${+(vr - vw).toFixed(1)}" y="${base - 18}" width="${+vw.toFixed(1)}" height="24" fill="${CYAN}"/>` + t(vr - 3, base, esc(value), 20, "#000000", "end") + t(vr + 2, base, "NM", 15, CYAN);
}
export const FPL_PAGES = {
    // Active Flight Plan (PDF 208, 209): the plan's name, the legs with DTK (magnetic), DIS and ALT, the active leg magenta
    // with its bracket, flown legs dashed, the empty row after the last; a header over each procedure's legs (and Enroute
    // between them). Narrow: the map on the left. Wide (View > Wide): the plan across the top with 5 rows and Fuel REM, ETE,
    // ETA and BRG columns, the map under it on the left. View > CUM shows distance along the plan from the aircraft (the
    // DIS header reads CUM), Leg-Leg each leg's. Active VNV Profile and Selected Waypoint Weather in the right column under
    // the plan. The ALT cell is empty on the origin, departure legs, runway fixes and legs flown; a missed approach leg
    // shows its published altitude in white.
    ActiveFlightPlanNarrow(c, page) {
        const v = page.view(), s = c.state, n = v.legs.length + 1, view = fplView(c), wide = view.wide;
        // The box's content runs from CL to CR; the identifier 25 in, DTK and DIS right-aligned in their cells, ALT 20 short of the right.
        const bx = wide ? AREA.x + 5 : 594, bw = 1019 - bx, CL = bx + 7, CR = bx + bw - 7, ix = CL + 25;
        // Wide: ALT's cell 300 into the row, 86 wide with 8 of padding before it; the new cells right-aligned.
        const col = { dtk: CL + 220, dis: CL + 300, alt: wide ? CL + 394 : CR - 20 }, wc = { fuel: CL + 540, ete: CL + 640, eta: CL + 760, brg: CL + 835 };
        const N = wide ? WIDE_ROWS : FPL_ROWS;
        const { rows, rowOf, cur: curRow, top, rowY } = listLayout(v, N);
        const multi = v.legs.length > 1;
        // Distance from the aircraft along the plan to each leg not yet flown; time and fuel at the groundspeed and fuel flow.
        const along = [];
        v.legs.forEach((l, i) => {
            const p = l.point, d = i === v.activeLeg && p ? bearingDistance(s.lat, s.lon, p.lat, p.lon).dist : l.leg?.dist ?? 0;
            along[i] = i < v.activeLeg ? NaN : (i > v.activeLeg ? along[i - 1] : 0) + d;
        });
        const gs = s.groundspeed > 30 ? s.groundspeed : 0, fuel = c.engine.fuel.remaining, ff = s.engine.fuelFlow;
        let list = "";
        for (let r = top; r < Math.min(rows.length, top + N); r++) {
            const y = rowY(r), row = rows[r];
            if ("head" in row) {
                list += v.crsr && v.head && r === curRow ? hi(CL + 15, y, esc(row.head), 18) : t(CL + 15, y, esc(row.head), 18, CYAN);
                continue;
            }
            const i = row.i, cur = v.crsr && i === v.sel, leg = v.legs[i];
            if (!leg) {
                list += cur ? hi(ix, y, blank(6), 20) : t(ix, y, blank(6), 20, CYAN);
                continue;
            }
            const p = leg.point, active = multi && i === v.activeLeg, ink = active ? MAG : NEAR_WHITE;
            let id, dtk = "", dis = "", alt = "", more = "", disUnit = "NM";
            if (p?.hold) {
                ({ Leg: id, DTK: dtk, DIS: dis } = holdRow(p.hold, ""));
                if (!Number.isFinite(p.hold.distance))
                    disUnit = ""; // a timed hold's turns, not a distance
            }
            else {
                id = esc(p ? p.id : String(leg.entry));
                const flown = multi && i < v.activeLeg;
                // The active waypoint's distance is from the aircraft (a direct-to's single waypoint has no leg of its own).
                const d = view.cum ? along[i] : i === v.activeLeg && p ? bearingDistance(s.lat, s.lon, p.lat, p.lon).dist : leg.leg?.dist;
                if (leg.leg || (!flown && d !== undefined))
                    [dtk, dis] = flown ? [`${blank(3)}°`, blank(4)] : [leg.leg ? deg3(leg.leg.brg - s.magVar) : "", nmValue(d)];
                const noAlt = flown || (multi && i === 0 && p?.type === "APT") || !!p?.departure || /^RW\d/.test(p?.id ?? "");
                if (p?.role === "MISSED")
                    alt = p.alt ? valUnit(col.alt, y, esc(p.alt), 20, "FT", 15, NEAR_WHITE) : "";
                else if (!noAlt)
                    alt = p?.alt ? valUnit(col.alt, y, esc(p.alt), 20, "FT", 14, ink) : valUnit(col.alt, y, blank(5), 20, "FT", 14, NEAR_WHITE);
                // Wide: near-white on every row, blank on legs flown.
                if (wide && !flown) {
                    const sec = gs && !isNaN(along[i]) ? (along[i] / gs) * 3600 : null, legSec = sec === null ? null : view.cum ? sec : ((d ?? 0) / gs) * 3600;
                    const cell = (x, s1) => t(x, y, gaps(s1), 20, NEAR_WHITE, "end");
                    more = fuelText(wc.fuel, y, fuelCell(fuel, ff, sec)) + cell(wc.ete, eteCell(legSec)) + cell(wc.eta, etaCell(sec === null ? null : c.now() + sec * 1000, c.ui.setup)) +
                        (p ? cell(wc.brg, deg3(bearingDistance(s.lat, s.lon, p.lat, p.lon).brg - s.magVar)) : "");
                }
            }
            list += (cur ? hi(ix, y, id, 20) : t(ix, y, id, 20, active ? MAG : CYAN)) + t(col.dtk, y, dtk, 20, ink, "end") + (dis ? valUnit(col.dis, y, dis, 20, disUnit, 14, ink) : "") + alt + more;
        }
        // The active leg's bracket: from the row it starts at, into the active waypoint.
        const a = v.activeLeg, rf = rowOf(a - 1), ra = rowOf(a);
        // The active leg's arrow, 2 in from the list's left with its tip 20 further: a stub from the row it starts at down a
        // bar into the active waypoint's row; a direct-to's single waypoint gets a block arrow.
        const al = CL + 2;
        if (multi && rf >= top && ra < Math.min(rows.length, top + N) && !v.legs[a]?.point?.hold) {
            const yf = rowY(rf) - 7, ya = rowY(ra) - 7;
            list += `<path d="M${al + 15} ${yf}H${al + 8}Q${al + 3} ${yf} ${al + 3} ${yf + 5}M${al + 3} ${ya - 5}Q${al + 3} ${ya} ${al + 8} ${ya}H${al + 13}" fill="none" stroke="${MAG}" stroke-width="4"/>` +
                `<rect x="${al}" y="${yf + 4}" width="6" height="${ya - yf - 8}" fill="${MAG}"/><path d="M${al + 13} ${ya - 7}L${al + 20} ${ya}L${al + 13} ${ya + 7}Z" fill="${MAG}"/>`;
        }
        else if (!multi && s.directFrom && v.legs.length && rowOf(0) >= top) {
            const ya = rowY(rowOf(0)) - 7;
            list += `<path d="M${al} ${ya - 2}H${al + 13}V${ya - 7}L${al + 20} ${ya}L${al + 13} ${ya + 7}V${ya + 2}H${al}Z" fill="${MAG}"/>`;
        }
        if (rows.length > N)
            list += scrollBar(1012, LIST_Y, LIST_Y + N * PITCH, top / rows.length, (top + N) / rows.length);
        // Headers 14 white, each centered over its column's values: DTK, DIS (CUM with View > CUM), ALT, the distances
        // carrying NM as the altitudes carry FT (NXi Figures 5-47, 5-66); Wide adds Fuel REM over (GAL), and ETE, ETA and BRG
        // on the units' line.
        const mid = (right, sample, unit = "") => +(right - (fontW(sample, 20) + fontW(unit, 14)) / 2).toFixed(1);
        const hd = (x, s1, y = 127) => t(x, y, s1, 14, "#ffffff", "middle"), un = (x, s1) => t(x, 142, s1, 11, "#ffffff", "middle");
        const xDis = mid(col.dis, "00.0", "NM"), xFuel = mid(wc.fuel, fuelCell(fuel, ff, 0).replace("GAL", ""), "GAL");
        const heads = hd(mid(col.dtk, "000°"), "DTK") + hd(xDis, view.cum ? "CUM" : "DIS") + hd(mid(col.alt, "00000", "FT"), "ALT") +
            (wide ? hd(xFuel, "Fuel REM") + un(xFuel, "(GAL)") + hd(mid(wc.ete, "00:00"), "ETE", 142) +
                hd(mid(wc.eta, etaCell(c.now(), c.ui.setup)), "ETA", 142) + hd(mid(wc.brg, "000°"), "BRG", 142) : "");
        const planBottom = LIST_Y + N * PITCH + 8;
        const plan = groupBox({ x: bx, y: 73, w: bw, h: planBottom - 73, title: "Active Flight Plan", body: t(CL + 42, 108, esc(planName(v.points)), 20, CYAN) + heads + `<path d="M${bx} 150H${bx + bw}" stroke="${EDGE_GRAY}" stroke-width="2"/>` + list });
        // Active VNV Profile: the active waypoint and its altitude; no vertical navigation here, so the rest stays dashed.
        // It and Selected Waypoint Weather sit in the right column under the plan box in both views.
        const act = multi ? v.points[a] : undefined, lab = (x, y, s1) => t(x, y, s1, 16, TITLE_GRAY), vy = planBottom + 16;
        const VX = 594, VW = 1019 - VX, VL = VX + 7;
        const vnv = groupBox({ x: VX, y: vy, w: VW, h: 100, title: "Active VNV Profile", body: lab(VL, vy + 28, "WPT") + t(VL + 190, vy + 28, act ? esc(act.id) : blank(6), 16, VAL_WHITE, "end") + valUnit(VL + 200, vy + 28, act?.alt ? esc(act.alt) : blank(5), 16, "FT", 11, VAL_WHITE, "start") +
                lab(VL + 290, vy + 28, "TOD") + t(VL + 334, vy + 28, gaps("__:__"), 16, VAL_WHITE) +
                lab(VL, vy + 58, "VS TGT") + valUnit(VL + 200, vy + 58, blank(5), 16, "FPM", 11, CYAN) + lab(VL + 210, vy + 58, "FPA") + t(VL + 314, vy + 58, `${blank(4)}°`, 16, VAL_WHITE) +
                lab(VL, vy + 88, "VS REQ") + valUnit(VL + 200, vy + 88, blank(5), 16, "FPM", 11, VAL_WHITE) + lab(VL + 210, vy + 88, "V DEV") + valUnit(VL + 314, vy + 88, blank(5), 16, "FT", 11, VAL_WHITE, "start") });
        // Wide: panel gray across the top down to the map, and down the right column.
        const under = wide ? pageMap(c, page, WIDE_MAP) + `<path d="M${AREA.x} ${AREA.y}H${W}V${AREA.y + AREA.h}H590V${WIDE_TOP}H${AREA.x}Z" fill="${PANEL_GRAY}"/>` : pageMap(c, page, FPL_MAP) + panel(590);
        return under + plan + vnv + groupBox({ x: VX, y: vy + 118, w: VW, h: 79, title: "Selected Waypoint Weather" }) +
            t(VX + VW / 2, 725, 'Press the "FPL" key to view the previous page', 18, NEAR_WHITE, "middle");
    },
    // PROC - Approach, Arrival or Departure Loading (PDF 252, 255, 264): the procedure previewed on the map, the airport,
    // the procedure, its transition and runway (and an approach's minimums), the sequence with DTK and distance, and Load?
    // (and Activate? for an approach). NOT APPROVED FOR GPS asks over it. The PROCEDURES menu is a window (windows.ts).
    // shortcut: no Approach Channel or Primary Frequency boxes (no data for them).
    Procedures(c, page) {
        const p = page, v = p.view(), l = v.loading;
        if (!l)
            return "";
        const s = c.state, apt = v.airport, L = PX + 10;
        let out = boxMap(c, "proc-map", MAP_PARTIAL, apt, l.points) + panel(725);
        const pt = apt && s.points.find((q) => q.id === apt.id && q.type === "APT");
        const aptId = esc(spaced(l.apt));
        out += pbox(77, 102, "Airport", (l.aptCur ? hi(L, 106, aptId, 20) : t(L, 106, aptId, 20, CYAN)) +
            (pt ? symbol(pt, PX + 124, 99) : "") + t(PX + 150, 106, esc(apt?.use ?? ""), 18, NEAR_WHITE) +
            t(L, 136, esc(fit(apt?.name ?? "", 20, PW - 20)), 20, CYAN) + t(L, 165, esc(apt?.city ?? ""), 20, CYAN));
        const value = (y, title, rows, at = -1) => {
            const r = rows.find((x) => x.cur) ?? rows.find((x) => x.sel) ?? rows[at] ?? rows[0];
            const label = esc(spaced(r?.label ?? "____"));
            return pbox(y, 43, title, r?.cur ? hi(L, y + 28, label, 20) : t(L, y + 28, label, 20, dim(!r?.dim)));
        };
        const name = { APR: "Approach", SID: "Departure", STAR: "Arrival" }[l.kind];
        const fields = [[name, l.approaches, p.flow.apr]];
        if (l.kind === "APR")
            fields.push(["Transition", l.transitions]);
        else if (l.kind === "SID")
            fields.push(["Runway", l.runways], ["Transition", l.transitions]);
        else
            fields.push(["Transition", l.transitions], ["Runway", l.runways]);
        let y = 197;
        for (const [title, rows, at] of fields)
            (out += value(y, title, rows, at)), (y += 61);
        if (l.kind === "APR") {
            const m = { ...l.min, alt: spaced(l.min.alt) };
            out += pbox(y, 43, "Minimums", (m.cur ? hi(L, y + 28, m.mode, 20) : t(L, y + 28, m.mode, 20, CYAN)) +
                (m.altCur ? hi(PX + PW - 12, y + 28, m.alt, 20, "end") : t(PX + PW - 12, y + 28, m.alt, 20, m.mode === "OFF" ? DIS_GRAY : CYAN, "end")));
            y += 61;
        }
        // The sequence, each leg's DTK (magnetic) and distance from the fix before it.
        const h = 672 - y, fitN = Math.floor((h - 12) / 29);
        let seq = l.sequence.slice(0, fitN).map((r, i) => {
            const by = y + 27 + i * 29, prev = l.points[i - 1], q = l.points[i], bd = prev && q && bearingDistance(prev.lat, prev.lon, q.lat, q.lon);
            return t(L, by, esc(r.label), 20, CYAN) + (r.role ? t(L + fontW(r.label, 20) + 8, by, esc(r.role.toLowerCase()), 16, NEAR_WHITE) : "") +
                (bd ? t(PX + 196, by, deg3(bd.brg - s.magVar), 19, NEAR_WHITE, "end") + valUnit(PX + PW - 14, by, bd.dist.toFixed(1), 19, "NM", 13, NEAR_WHITE) : "");
        }).join("");
        if (l.sequence.length > fitN)
            seq += scrollBar(PX + PW - 5, y + 8, y + h - 6, 0, fitN / l.sequence.length);
        out += pbox(y, h, "Sequence", seq);
        out += l.kind === "APR"
            ? button(PX + 40, 684, 78, 26, "Load?", { cursor: l.load, size: 18, ink: NEAR_WHITE }) + t(PX + 136, 703, "or", 16, NEAR_WHITE, "middle") +
                button(PX + 154, 684, 110, 26, "Activate?", { cursor: l.activate, size: 18, ink: NEAR_WHITE })
            : button(PX + PW / 2 - 38, 684, 76, 26, "Load?", { cursor: l.load, size: 18, ink: NEAR_WHITE });
        return out + (v.view === "ask" ? WINDOWS.Procedures(c, page) : "");
    },
    // CHKLST - Checklist (PDF 488): the group and checklist on top; the items with a checkbox, dotted leader and value,
    // checked ones green with a tick; the cursor a cyan box round its item; whether it is finished, and the next checklist.
    Checklist(_c, page) {
        const v = page.view(), cl = v.list, items = cl?.items ?? [], N = 12;
        const frame = (y, h) => `<rect x="155" y="${y}" width="861" height="${h}" fill="#000000" stroke="#c0c0c0"/>`;
        let out = `<rect x="${AREA.x}" y="${AREA.y}" width="${AREA.w}" height="${AREA.h}" fill="#202020"/>` + frame(60, 99) +
            t(162, 85, esc(cl?.group ?? ""), 21, CYAN) + t(179, 116, esc(cl?.name ?? ""), 21, CYAN) + frame(166, 526);
        const top = firstRow(v.sel, items.length, N);
        items.slice(top, top + N).forEach((it, k) => {
            const i = top + k, cy = 196 + k * 41, y = cy + 7, done = v.ticks[i], ink = done ? GREEN : NEAR_WHITE;
            if (v.crsr && !v.next && i === v.sel)
                out += `<rect x="164" y="${cy - 16}" width="837" height="32" fill="none" stroke="${CYAN}" stroke-width="2"/>`;
            // The leader runs the whole row; label and value sit on a black halo, so the dots stop at the text.
            const masked = (x, s, anchor) => `<text x="${x}" y="${y}" font-size="21" text-anchor="${anchor}" style="fill:${ink};stroke:#000000;stroke-width:12;paint-order:stroke">${esc(s)}</text>`;
            out += `<rect x="176" y="${y - 15}" width="14" height="14" fill="#000000" stroke="${ink}"/>` +
                (done ? `<path d="M178 ${y - 9}l4 5l6 -10" fill="none" stroke="${GREEN}" stroke-width="2" stroke-linecap="round"/>` : "") +
                `<path d="M205 ${y - 1}H982" stroke="${ink}" stroke-width="2" stroke-dasharray="2 6"/>` + masked(199, it.name, "start") + masked(988, it.value, "end");
        });
        if (items.length > N)
            out += scrollBar(1008, 172, 686, top / items.length, (top + N) / items.length);
        if (items.length) {
            const done = v.ticks.every(Boolean);
            out += t(162, 718, done ? "Checklist Finished" : "Checklist Not Finished", 18, done ? GREEN : NEAR_WHITE);
        }
        if (cl)
            out += button(806, 698, 200, 28, "Go to Next Checklist?", { cursor: v.crsr && v.next, size: 16, ink: NEAR_WHITE });
        return out;
    },
};
export const FPL_WINDOWS = {
    // Waypoint Information (PDF 183, 214): the identifier being spelled, its symbol, name and city, a map on it, its
    // bearing (magnetic) and distance from the aircraft and its position; the waypoint submenu over the map.
    WaypointEntry(c, page) {
        const v = page.view(), s = c.state, p = v.point, X = 738, BW = 274, R = X + BW - 8, L = X + 8;
        const e = v.entry;
        let id;
        if (e.editing) {
            const ch = e.value[e.cursor] ?? "_", before = e.value.slice(0, e.cursor), after = e.value.slice(e.cursor + 1);
            id = t(L, 142, esc(before), 20, CYAN) + hi(L + fontW(before, 20), 142, esc(ch), 20) + t(L + fontW(before + ch, 20) + 2, 142, esc(gaps(after)), 20, CYAN);
        }
        else {
            const s1 = esc(p?.id ?? blank(5));
            id = v.crsr && !v.sub.open ? hi(L, 142, s1, 20) : t(L, 142, s1, 20, CYAN);
        }
        // Under the window's title as Direct To's boxes are: the first group box 55 below the window's top.
        let body = groupBox({ x: X, y: 111, w: BW, h: 88, title: "Ident, Facility, City", body: id + (p ? symbol(p, R - 24, 135) : "") +
                t(L, 169, esc(fit(p ? v.airport?.name ?? p.name ?? p.id : "", 20, BW - 16)), 20, CYAN) + t(L, 194, esc(p ? v.airport?.city ?? p.city ?? "" : ""), 20, CYAN) });
        const m = { x: X + 4, y: 229, w: BW - 8, h: 294, cx: X + BW / 2, cy: 376, px: 147 };
        body += groupBox({ x: X, y: 222, w: BW, h: 308, title: "Map" }) + (p ? boxMap(c, "wpt-entry-map", m, p) : "");
        const bd = v.leg;
        body += groupBox({ x: X, y: 550, w: BW, h: 81, title: "Location", body: t(L, 583, "BRG", 14, LGRAY) + t(X + 44, 583, bd ? deg3(bd.brg - s.magVar) : `${blank(3)}°`, 20, NEAR_WHITE) +
                t(L, 613, "DIS", 14, LGRAY) + valUnit(X + 44, 613, bd ? bd.dist.toFixed(1) : blank(3), 20, "NM", 14, NEAR_WHITE, "start") +
                t(R, 587, p ? latLon(p.lat, "N", "S") : "", 18, NEAR_WHITE, "end") + t(R, 615, p ? latLon(p.lon, "E", "W") : "", 18, NEAR_WHITE, "end") });
        body += t(X + BW / 2, 661, 'Press "ENT" to accept', 18, NEAR_WHITE, "middle");
        if (v.sub.open)
            body += submenuBox(L + 8, 156, v.sub);
        return mfdWindow({ title: "Waypoint Information", x: 730, y: 56, w: 290, h: 632, body });
    },
    // The flight plan's tool window (Closest Point of FPL, Parallel Track, ATK offset, holds) and its questions (Activate
    // Leg, Remove?): the model's rows, the title on top, labels left and values right, the row under the cursor cyan.
    // Untitled questions (Delete Flight Plan, Invert, Remove) are the message window, OK or Cancel (Figure 8-52); Create ATK Offset
    // Waypoint is its own small window under the flight plan row under the cursor.
    FplTool(c, page) {
        const rows = page.view().rows, x = 730, w = 290, L = x + 18, R = x + w - 18;
        if (rows[0]?.title && !rows[0].label) {
            // The question's lines, then its one or two answers (the rows with a cursor state).
            const answers = rows.filter((r) => r.cur !== undefined);
            return messageWindow(rows.slice(1).filter((r) => r.cur === undefined).map((r) => r.label), "OK", answers.length > 1 ? "Cancel" : null, !!answers[0]?.cur);
        }
        if (rows[0]?.label === "ALONG TRACK OFFSET") {
            const v = c.page("ActiveFlightPlanNarrow").view(), wide = fplView(c).wide, n = wide ? WIDE_ROWS : FPL_ROWS, lay = listLayout(v, n), r = lay.rowOf(v.sel ?? -1);
            const on = v.sel !== null && r >= lay.top && r < lay.top + n;
            const [ax, ay] = on ? [Math.min(W - 242, (wide ? AREA.x + 5 : 594) + 7), Math.min(H - 70 - 102, lay.rowY(r) + 8 + 6)] : [(W - 242) / 2, (H - 102) / 2];
            return atkWindow(ax, ay, rows[1]?.value ?? "", (rows[2]?.value ?? "").replace(/NM$/, ""));
        }
        const title = rows[0]?.title ? rows[0].label : "";
        const list = rows.filter((r) => !r.title);
        // The window from y 56 like the others, its box 10 under the title, the prompt under the box.
        const body = groupBox({ x: x + 8, y: 101, w: w - 16, h: 20 + list.length * 28, body: list.map((r, i) => {
                const y = 129 + i * 28, onLabel = !!r.cur && r.value === undefined;
                return (onLabel ? hi(L, y, esc(r.label), 18) : t(L, y, esc(r.label), 18, r.dim ? DIS_GRAY : NEAR_WHITE)) +
                    (r.value === undefined ? "" : r.cur ? hi(R, y, esc(r.value), 18, "end") : t(R, y, esc(r.value), 18, r.dim ? DIS_GRAY : CYAN, "end"));
            }).join("") });
        const y = 101 + 20 + list.length * 28 + 34;
        return mfdWindow({ title: esc(title), x, y: 56, w, h: y - 56 + 28, body: body + t(x + w / 2, y, "Press the FMS CRSR knob to cancel", 16, NEAR_WHITE, "middle") });
    },
};
