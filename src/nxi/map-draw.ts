// The G1000 NXi moving map drawn from the same MapData as the classic map (map.ts): airspace, flight plan, holds, airways,
// procedure preview, symbols with boxed or haloed labels, track vector and aircraft, as the G1000 NXi Pilot's Guide shows
// them (190-03296-00, section 5). This package's own art. Returns markup in screen coordinates; DOM-free.
import { AIRSPACE_DECLUTTER, mapPlan, mapUp, orientationLabel, symbolPoints, trackPath, trackVectorEnd, type LatLon, type MapData, type MapGeometry, type MapPoint } from "../map.js";
import { behindMap, holdTrack, isHold, legLine, lonLat, sameFix, wrapLon } from "../nav.js";
import { CYAN, MAG, pol, ray, mapAircraft, mapBox, northArrow, fplLabel, fontW } from "./kit.js";
import type { Airport } from "../nav.js";

const NM_PER_DEG = 60;
const BLUE_APT = "#70a0f0", NDB_INK = "#d050d0", ORANGE = "#f08020", AIRSPACE_BLUE = "#3080f0", AIRSPACE_MAROON = "#500040";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A map not north up puts the aircraft (the map's center) 67% of the way down and draws the range at 34% of the height,
 * so the scale changes with the orientation.
 */
export function oriented(m: MapGeometry, s: Pick<MapData, "orientation">): MapGeometry {
  return !s.orientation || s.orientation === "NORTH UP" ? m : { ...m, cy: +(m.y + m.h * 0.67).toFixed(1), px: +(m.h * 0.34).toFixed(1) };
}

const haloText = (x: number, y: number, s: string, size: number, bold = false, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-size="${size}"${bold ? ` font-weight="bold"` : ""} text-anchor="${anchor}" style="fill:#ffffff;stroke:#000000;stroke-width:6;paint-order:stroke">${s}</text>`;

/**
 * Heading or track up (Pilot's Guide p.157): a compass arc 120 degrees wide over the aircraft at the range, ticks inward
 * every 10 degrees (longer every 30), the end ticks outward, three-digit bearings every 30 inside the arc, a lubber at
 * the top and the selected heading's bug. `up` is the magnetic bearing straight up; `bug` the selected heading. A bearing
 * label that would run into `avoid` (the range box, [left, top, right, bottom]) is left off.
 */
export function compassArc(m: MapGeometry, up: number, bug?: number, avoid?: number[]): string {
  const R = m.px, at = (r: number, a: number) => pol(m.cx, m.cy, r, a);
  let d = `M${at(R, -60)}A${R} ${R} 0 0 1 ${at(R, 60)}`, labels = "";
  for (let b = Math.ceil((up - 60) / 10) * 10; b <= up + 60; b += 10) {
    const a = b - up, n = ((b % 360) + 360) % 360, major = n % 30 === 0;
    d += ray(m.cx, m.cy, R - (major ? 10 : 5), R, a);
    if (major) {
      // The label's center sits its half diagonal plus 10 inside the arc.
      const s = String(n || 360).padStart(3, "0"), w = fontW(s, 20), half = Math.hypot(w, 15) / 2, [x, y] = at(R - half - 10, a).split(" ").map(Number);
      if (!avoid || x + w / 2 + 3 < avoid[0] || x - w / 2 - 3 > avoid[2] || y + 10 < avoid[1] || y - 10 > avoid[3]) labels += haloText(x, +(y + 7).toFixed(1), s, 20, true);
    }
  }
  const rel = bug === undefined ? NaN : ((bug - up + 540) % 360) - 180;
  return `<path d="${d}${ray(m.cx, m.cy, R, R + 10, -60)}${ray(m.cx, m.cy, R, R + 10, 60)}" fill="none" stroke="#ffffff" stroke-width="2"/>` + labels +
    (Math.abs(rel) <= 60 ? `<path transform="translate(${m.cx} ${m.cy}) rotate(${+rel.toFixed(1)})" d="M-10 ${-R}H-2.5L0 ${+(-R + 6.7).toFixed(1)}L2.5 ${-R}H10V${-R + 10}H-10Z" fill="${CYAN}" stroke="#000000" stroke-width="2" paint-order="stroke"/>` : "") +
    `<path d="M${m.cx - 7.5} ${+(m.cy - R - 13.3).toFixed(1)}H${m.cx + 7.5}L${m.cx} ${+(m.cy - R + 6.7).toFixed(1)}Z" fill="#ffffff"/>`;
}

/** How far above a waypoint its flight plan label box sits, and its other label's bottom, by type. */
const BOX_UP: Record<MapPoint["type"], number> = { APT: 15, VOR: 11, NDB: 11, WPT: 12, FIX: 8 };
const LABEL_UP: Record<MapPoint["type"], number> = { APT: 12, VOR: 8, NDB: 8, WPT: 8, FIX: 5 };

/** An airport's longest runway's heading, degrees magnetic, from its number; undefined with no runways. */
export function runwayHeading(a: Pick<Airport, "runways"> | undefined): number | undefined {
  const r = a?.runways.reduce<Airport["runways"][number] | undefined>((b, x) => (!b || x.length > b.length ? x : b), undefined);
  const n = r && parseInt(r.id, 10);
  return n ? n * 10 : undefined;
}

/** One map symbol by point type, centered on (x, y); an airport with `rwy` (screen degrees) carries its runway line, in 22.5 degree steps. */
export function symbol(p: MapPoint, x: number, y: number, rwy?: number): string {
  switch (p.type) {
    case "APT":
      return `<path d="M${x - 2} ${y - 10}h4v20h-4zM${x - 10} ${y - 2}v4h20v-4z" fill="${BLUE_APT}" stroke="#000000" stroke-width=".8"/>` +
        `<circle cx="${x}" cy="${y}" r="7" fill="${BLUE_APT}" stroke="#000000"/>` +
        (rwy === undefined ? "" : `<path d="${ray(x, y, -6, 6, Math.round(rwy / 22.5) * 22.5)}" stroke="#ffffff" stroke-width="2"/>`);
    case "VOR": {
      const hex = [0, 60, 120, 180, 240, 300].map((a) => pol(x, y, 7, a + 30)).join("L");
      const kind = (p.kind ?? "").toUpperCase();
      const blocks = kind.includes("TAC") ? `<g fill="${CYAN}" stroke="#000000" stroke-width=".6">${[0, 120, 240].map((a) => `<rect x="${x - 4}" y="${y - 11}" width="8" height="4" transform="rotate(${a} ${x} ${y})"/>`).join("")}</g>` : "";
      const box = kind.includes("DME") ? `<rect x="${x - 9}" y="${y - 7}" width="18" height="14" fill="#000000" stroke="${CYAN}" stroke-width="1.5"/>` : "";
      return blocks + box + `<path d="M${hex}Z" fill="#000000" stroke="${CYAN}" stroke-width="2"/><circle cx="${x}" cy="${y}" r="1.6" fill="${CYAN}"/>`;
    }
    case "NDB":
      return `<circle cx="${x}" cy="${y}" r="2.6" fill="none" stroke="${NDB_INK}" stroke-width="1.5"/><circle cx="${x}" cy="${y}" r="1" fill="${NDB_INK}"/>` +
        [[5, 8], [9, 12]].map(([r, n]) => Array.from({ length: n }, (_, k) => { const [px, py] = pol(x, y, r, (k * 360) / n).split(" "); return `<circle cx="${px}" cy="${py}" r=".9" fill="${NDB_INK}"/>`; }).join("")).join("");
    case "FIX":
      return `<path d="M${x} ${y - 6}L${x + 5.5} ${y + 4}H${x - 5.5}Z" fill="${CYAN}" stroke="#000000" stroke-width=".6"/>`;
    case "WPT":
      return `<rect x="${x - 3.5}" y="${y - 3.5}" width="7" height="7" fill="${ORANGE}" stroke="#000000" stroke-width=".6"/>`;
  }
}

/** The map's markup in screen coordinates: clip it to `m` yourself (the caller owns the window). */
export function drawNxiMap(s: MapData, m: MapGeometry, declutter = 0): string {
  if (![s.lat, s.lon, (s.center ?? s).lat, (s.center ?? s).lon].every(Number.isFinite)) return ""; // no position, no symbols
  const up = mapUp(s), scale = m.px / s.range, cos = Math.cos((s.lat * Math.PI) / 180), rad = (up * Math.PI) / 180, c = s.center ?? s;
  // Longitudes east and west of the center across the date line (an airspace ring keeps to its first vertex's side, as map.ts).
  const xy = (p: LatLon, anchor = c.lon): [number, number] => {
    const e = (anchor === c.lon ? wrapLon(p.lon - c.lon) : wrapLon(anchor - c.lon) + wrapLon(p.lon - anchor)) * NM_PER_DEG * cos * scale, n = (p.lat - c.lat) * NM_PER_DEG * scale;
    return [+(m.cx + e * Math.cos(rad) - n * Math.sin(rad)).toFixed(1), +(m.cy - (e * Math.sin(rad) + n * Math.cos(rad))).toFixed(1)];
  };
  // The plan as navigation resolves it (first database occurrence, airports too), its indices kept even with a gap.
  const plan = mapPlan(s), { byId, route } = plan;
  const line = (a: LatLon, b: LatLon, stroke: string, w: number, extra = "") => { if (behindMap(c, a, b)) return ""; const [[x1, y1], [x2, y2]] = [xy(a), xy(b)]; return `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${stroke}" stroke-width="${w}"${extra}/>`; };
  const track = (pts: LatLon[], stroke: string, w: number, extra = "") => pts.length > 2 ? `<path d="${trackPath(pts, c, xy)}" fill="none" stroke="${stroke}" stroke-width="${w}"${extra}/>` : line(pts[0], pts[1], stroke, w, extra);

  let out = "";
  // Airspace under everything: B solid blue, C solid maroon, D dashed blue.
  for (const a of s.airspaces) {
    if (declutter > AIRSPACE_DECLUTTER.nxi[a.cls]) continue;
    const d = a.rings.map((r) => "M" + r.map(([lat, lon]) => xy({ lat, lon }, r[0][1]).join(" ")).join("L") + "Z").join("");
    out += `<path d="${d}" fill="none" stroke="${a.cls === "C" ? AIRSPACE_MAROON : AIRSPACE_BLUE}" stroke-width="1.5"${a.cls === "D" ? ` stroke-dasharray="5 5"` : ""}/>`;
  }
  // Airways: low gray, high green.
  for (const a of s.airways ?? []) for (let i = 1; i < a.points.length; i++) {
    const [p, q] = [byId.get(a.points[i - 1]), byId.get(a.points[i])];
    if (p && q) out += line(p, q, a.type === "LO" ? "#808080" : "#00c000", 2);
  }
  // Flight plan: flown legs gray 2, the active leg magenta 4, legs ahead white 4, an arrow mid-leg on the legs not flown.
  for (let i = 1; i < route.length; i++) {
    const from = i === s.activeLeg && s.directFrom ? s.directFrom : route[i - 1], to = route[i], act = i === s.activeLeg, done = i < s.activeLeg;
    if (!from || !to || behindMap(c, from, to)) continue;
    const pts = from === s.directFrom ? [from, to] : legLine(from, to), mid = pts.length >> 1;
    out += track(pts, act ? MAG : done ? "#d0d0d0" : "#ffffff", done ? 2 : 4);
    if (!done) {
      const [[x1, y1], [x2, y2]] = [xy(pts[mid - 1]), xy(pts[mid])], a = (Math.atan2(x2 - x1, y1 - y2) * 180) / Math.PI;
      out += `<path transform="translate(${(x1 + x2) / 2} ${(y1 + y2) / 2}) rotate(${a.toFixed(1)})" d="M0 -7L5 4H-5Z" fill="${act ? MAG : "#ffffff"}" stroke="#404040" stroke-opacity=".7" stroke-width="3" paint-order="stroke"/>`;
    }
  }
  // Direct To: the course from where it started, to the first plan waypoint or to an off-route target (its hold, if any, instead).
  const direct = plan.diversion ?? (s.activeLeg === 0 ? route[0] : undefined);
  if (s.directFrom && direct && !direct.hold) out += line(s.directFrom, direct, MAG, 4);
  const hold = (p: MapPoint | undefined, act: boolean) => {
    if (!p?.hold) return;
    const { pts, r } = holdTrack(p, p.hold, s.magVar ?? 0, (s.groundspeed ?? 0) < 30 ? 90 : s.groundspeed!);
    const [a, b, cc, d] = pts.map((q) => xy(q).join(" "));
    const arc = `A${r * scale} ${r * scale} 0 0 ${p.hold.turn === "R" ? 1 : 0}`;
    out += `<path d="M${a}${arc} ${b}L${cc}${arc} ${d}Z" fill="none" stroke="${act ? MAG : "#ffffff"}" stroke-width="3"/>`;
  };
  route.forEach((p, i) => hold(p, i === s.activeLeg));
  hold(plan.diversion, true);
  // A published hold, until the pilot puts one of their own there.
  route.forEach((p, i) => { if (p?.holding && !isHold(route[i + 1])) out += track(p.holding.map(lonLat), "#ffffff", 3); });
  const preview = s.preview ?? [];
  preview.forEach((p, i) => {
    const missed = p.role === "MISSED", look = ["#ffffff", missed ? 2 : 3, missed ? ` stroke-dasharray="8 6"` : ""] as const;
    if (i) out += track(legLine(preview[i - 1], p), ...look);
    if (p.holding) out += track(p.holding.map(lonLat), ...look);
  });
  if (s.nearestLine && !behindMap(c, s, s.nearestLine)) { const [[x1, y1], [x2, y2]] = [xy(s), xy(s.nearestLine)];
    out += `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="#000000" stroke-width="4"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="#ffffff" stroke-width="2" stroke-dasharray="6 3 1.5 3"/>`; }

  // Symbols, then labels: flight plan points boxed (the active one magenta), the rest haloed above; a halo label that
  // would cover a symbol or come within 4 of another label (its halo is 3) moves left, then right, else is left off.
  const shown = symbolPoints(s, declutter, plan).map((p) => ({ p, at: xy(p) }))
    .filter(({ at: [x, y] }) => x > m.x - 30 && x < m.x + m.w + 30 && y > m.y - 30 && y < m.y + m.h + 30);
  // By position as well as name: another facility with the plan's identifier is not on it.
  const planned = [...route, plan.diversion, ...preview];
  const inPlan = (p: MapPoint) => planned.some((q) => sameFix(q, p));
  const placed: number[][] = [];
  // A label stays inside the map: a point off it gets none; a plan box that would run off the right side hangs left of its point.
  const inside = (b: number[]) => b[0] >= m.x + 2 && b[2] <= m.x + m.w - 2 && b[1] >= m.y + 2 && b[3] <= m.y + m.h - 2;
  const onMap = (x: number, y: number) => x >= m.x && x <= m.x + m.w && y >= m.y && y <= m.y + m.h;
  const boxes = new Map<MapPoint, number[]>();
  for (const { p, at: [x, y] } of shown) if (inPlan(p) && onMap(x, y)) {
    const w = fontW(p.id, 16) + 4, by = y - BOX_UP[p.type], b = [x, by - 20, x + w, by];
    if (!inside(b)) (b[0] = x - w), (b[2] = x);
    if (inside(b)) placed.push(b), boxes.set(p, b);
  }
  const hit = (b: number[], me: MapPoint) => shown.some(({ p, at: [x, y] }) => p !== me && x > b[0] - 9 && x < b[2] + 9 && y > b[1] - 9 && y < b[3] + 9) ||
    placed.some((q) => b[0] < q[2] + 4 && b[2] > q[0] - 4 && b[1] < q[3] + 4 && b[3] > q[1] - 4);
  const airports = (s as MapData & { airports?: Airport[] }).airports ?? [], declination = s.magVar ?? 0;
  let labels = "";
  for (const { p, at: [x, y] } of shown) {
    const rwy = p.type === "APT" ? runwayHeading(airports.find((a) => a.id === p.id)) : undefined;
    out += symbol(p, x, y, rwy === undefined ? undefined : rwy + declination - up);
    if (inPlan(p)) { const b = boxes.get(p); if (b) labels += fplLabel(b[0], b[3], p.id, sameFix(plan.active, p)); continue; }
    if (!onMap(x, y)) continue;
    const size = 16, w = fontW(p.id, size), by = y - LABEL_UP[p.type];
    for (const [lx, anchor] of [[x, "middle"], [x + 6, "end"], [x - 6, "start"]] as [number, string][]) {
      const x0 = anchor === "middle" ? lx - w / 2 : anchor === "end" ? lx - w : lx, b = [x0, by - size * 0.75, x0 + w, by];
      if (inside(b) && !hit(b, p)) { placed.push(b); labels += haloText(lx, by, esc(p.id), size, false, anchor); break; }
    }
  }
  out += labels;
  // Track vector (cyan over a dark line), then the aircraft.
  const [ax, ay] = xy(s);
  if (s.trackVector && s.groundspeed && s.track !== undefined) {
    const [tx, ty] = xy(trackVectorEnd({ lat: s.lat, lon: s.lon, track: s.track, groundspeed: s.groundspeed, magVar: s.magVar }, s.trackVector));
    out += `<path d="M${ax} ${ay}L${tx} ${ty}" stroke="#505050" stroke-width="4"/><path d="M${ax} ${ay}L${tx} ${ty}" stroke="${CYAN}" stroke-width="2"/>`;
  }
  out += mapAircraft(ax, ay, +(s.heading + (s.magVar ?? 0) - up).toFixed(1), true);
  return out;
}

/**
 * The map's corner indicators: the orientation box at the top left with the north arrow (mini compass) under it, and a
 * range ring (north up) or compass arc at the range, its range box on it up and to the left. `label` is the range as
 * shown, e.g. ["10", "NM"]; `headingBug`, magnetic, puts the selected heading's bug on the compass arc.
 */
export function mapIndicators(s: MapData & { headingBug?: number }, m: MapGeometry, label: [string, string], ring = true): string {
  const up = mapUp(s), [rx, ry] = pol(m.cx, m.cy, m.px, -45).split(" ").map(Number), big = m.w >= 400, mv = s.magVar ?? 0;
  const bw = fontW(label[0], 16) + fontW(label[1], 11.2) + 7, bx = +(rx - bw / 2).toFixed(1);
  return (ring ? (s.orientation === "NORTH UP" || !s.orientation ? `<circle cx="${m.cx}" cy="${m.cy}" r="${m.px}" fill="none" stroke="#ffffff" stroke-width="2"/>` : compassArc(m, up - mv, s.headingBug, [bx, ry - 10, bx + bw, ry + 11])) : "") +
    mapBox(bx, ry - 10, label[0], label[1]) +
    (big ? mapBox(m.x - 1, m.y + 1, orientationLabel(s.orientation)) + northArrow(m.x + 36, m.y + 57, 64, -up) : mapBox(m.x + 1, m.y + 1, orientationLabel(s.orientation), "", 14) + northArrow(m.x + 18, m.y + 44, 32, -up));
}

