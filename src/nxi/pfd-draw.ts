// The G1000 NXi PFD drawn from a draw state: attitude, tapes, VSI, HSI (360 or HSI map), strip, top bars, popups and
// softkeys, as the G1000 NXi Pilot's Guide shows them (190-03296-00, section 2). This package's own art. The draw state is
// already formatted (strings where the display shows text); nxi/pfd.ts builds it from the PFD's state. DOM-free.
import {
  W, CYAN, MAG, GREEN, YELLOW, NEAR_WHITE, RED, t, g, blanks, esc, safeColor, safeNum, pol, ray, sector, notchL, notchR, valUnit, deg3,
  softkeyBar, navBar, comBar, statusBar, dataBox, strip, oatBox, xpdrBox, timeBox, pfdPopup, mapAircraft, mapBox, xpdrEntry,
  failX, flagBox, FLASH, type SoftkeyDraw, type NavBarDraw, type ComBarDraw, type StatusDraw, type PopupDraw,
} from "./kit.js";
import { vsiText } from "../vsi.js";

/** A bearing pointer; `brg` null when the selected source has nothing to point at (dashes, no needle). */
export interface BearingDraw { src: string; ident: string; brg: number | null; dis?: string; /** NO DATA in the distance's place (PDF 75). */ noData?: boolean }
export interface VdevDraw {
  letter: string; ink?: string; mark?: "chevron" | "diamond" | "preview" | "pentagon" | "nogp";
  /** Dots, + when the path is above the aircraft. */ dev?: number;
  /** Dots either side: the acceptable window. */ limits?: number; warn?: boolean; preview?: number;
}
export interface PfdDraw {
  pitch: number; roll: number; slip: number;
  /** Flight director command relative to the aircraft, degrees: pitch above the symbol, roll right of it; null hides it. */ fd: { pitch: number; roll?: number } | null;
  ias: number; iasTrend: number; /** At or past VNE: the airspeed pointer red (PDF 48). */ overspeed?: boolean; refIas: number | null; tas: number | null; /** Overspeed: MAXSPD flashes yellow in the reference box. */ maxspd?: boolean;
  /** [label, knots], lowest first. */ vspeeds: [string, number][];
  /** [from, to, fill, half width]. */ bands: [number, number, string, boolean?][];
  alt: number; selAlt: number | null; baro: string | null; baroUnit: string;
  /** Predicted altitude change over 6 seconds, feet; absent: worked out from `vs`. */ altTrend?: number;
  /** Unusual attitude: the selected altitude, HDG and CRS boxes, OAT, transponder and clock are left off. */ ua?: boolean;
  mins: { src: string; alt: number; fill?: string } | null;
  selAltAlert?: "inverse" | "yellow" | null; vnavTarget?: number | null; vdev?: VdevDraw | null; marker?: "O" | "M" | "I" | null;
  vs: number; selVs: number | null; rvs?: number | null;
  hdg: number; selHdg: number; trk: number; turn: number;
  cdi: { src: string; mode?: string; crs: number; /** Pixels right of the pointer; null: no valid deviation, no CDI. */ dev: number | null; toFrom: "TO" | "FROM" | null; flag?: string; dr?: boolean; devInk?: string; crsLabel?: string; /** GPS crosstrack error, nm, past two dots (PDF 60). */ xtk?: string };
  brg1: BearingDraw | null; brg2: BearingDraw | null;
  nav: NavBarDraw; com: ComBarDraw; status: StatusDraw;
  oat: number; oatX?: number;
  xpdr: { code: string; mode: string; fill: string; entry?: string | null; fms?: boolean };
  tmr: string; lcl: string;
  softkeys: SoftkeyDraw[];
  /** Attitude failed, or the AHRS aligning. */ att?: "fail" | "align" | null; attMsg?: string;
  fail?: { ias?: boolean; alt?: boolean; vsi?: boolean; hdg?: boolean; oat?: boolean; xpdr?: boolean };
  inset?: { body: string; x?: number; y?: number; w?: number; h?: number } | null;
  hsiMap?: { body: string; range?: [string, string] } | null;
  dme?: { src: string; freq: string; dis: string } | null;
  /**
   * Wind (PDF 91), by option: 1 an arrow relative to the nose with speed and true direction, 2 the crosswind arrow and
   * speed, 3 headwind and crosswind arrows with their speeds. `head` + is a headwind, `cross` + from the right, knots.
   */
  wind?: { opt: number; rel: number; spd: N; dir: number; head: number; cross: number } | null;
  /** Meters (ALT Units): the altitude and selected altitude in meters. */ meters?: { alt: number; sel: number | null } | null;
  popups: PopupDraw[];
  /** Markup over the display, under the top bars and softkeys. */ extra?: string;
  /** Markup over the top bars (failure flags, flashing mode boxes). */ top?: string;
}
type N = number | string;

// CDI ink by source: GPS (FMS on the NXi) magenta, VOR and LOC green.
const gpsInk = (src: string) => (src === "GPS" || src === "FMS" ? MAG : GREEN);
/** NAV2's course needle is hollow: every part an outline only, green on a wider black line. */
const isNav2 = (src: string) => /^(VOR|LOC)2$/.test(src);
/** A course needle part: solid with a black outline, or (NAV2) hollow. */
const needle = (d: string, ink: string, hollow: boolean, outline = 1) => {
  const c = safeColor(ink, GREEN);
  return hollow
    ? `<path d="${d}" fill="none" stroke="#000000" stroke-width="4.5" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/>`
    : `<path d="${d}" fill="${c}" stroke="#000000" stroke-width="${outline}" stroke-linejoin="round"/>`;
};
const MARKER_COLORS: Record<"O" | "M" | "I", string> = { O: CYAN, M: YELLOW, I: "#ffffff" };
const ALT_ALERTS: Record<string, string[]> = { inverse: [CYAN, "#000000"], yellow: ["#000000", YELLOW] };
/** Rounded bar x0..x0+w, y0..y0+h as a path (for needle parts). */
const bar = (x: number, y: number, w: number, h: number) => { const q = w / 2;
  return `M${x} ${y + q}A${q} ${q} 0 0 1 ${x + w} ${y + q}V${y + h - q}A${q} ${q} 0 0 1 ${x} ${y + h - q}Z`; };

/** An altitude as hundreds (with its sign) and the last two digits, padded when hundreds lead: 4037 "40" "37", -50 "-" "50". */
export const selAltRuns = <T>(ft: number, f: (big: string, small: string) => T): T => {
  const a = Math.abs(ft), h = Math.trunc(a / 100), last = a % 100;
  return f(`${ft < 0 ? "-" : ""}${h || ""}`, h ? String(last).padStart(2, "0") : String(last));
};

/** The PFD's screen markup in layers, bottom first, so a frame can replace only the layers that changed (as mfdLayers). */
export function pfdLayers(s: PfdDraw): string[] {
  const F = s.fail ?? {};
  // Attitude center (460, 285); rose center (460, 581.5), rim 143.5 (Figure 2-1). The readouts sit on y 285; the altitude
  // and VSI scales center on 284.5.
  const CX = 460, AY = 285, RX = 460, HY = 581.5, RIM = 143.5, READ_Y = 285, ALT_Y = 284.5;
  // Pitch scale: a tangent projection about the aircraft symbol, 383 px per radian (Figure 2-1: 2.5 degrees 16.7 apart,
  // 10 degrees 67.5, 20 degrees 139.5).
  const FOC = 383, tanY = (deg: number) => FOC * Math.tan(Math.max(-80, Math.min(80, deg)) * Math.PI / 180);
  // IFH 7-55: some sky and some ground stay in view; the horizon stops at its 47 degrees up and 27 down positions while
  // the ladder keeps moving.
  const ladY = (p: number) => AY - tanY(p - s.pitch), HZ = AY + tanY(Math.max(-27, Math.min(47, s.pitch)));
  const IAS = s.ias, ALT = s.alt, VS = s.vs, HDG = s.hdg, CRS = s.cdi.crs, DEV = s.cdi.dev;
  // 1 px scale marks sit on pixel centers, as the figures show them.
  const crisp = (y: number) => Math.round(y - 0.5) + 0.5;
  const iasY = (kt: number) => READ_Y - (kt - IAS) * 5.675, altY = (ft: number) => ALT_Y - (ft - ALT) * 0.57, vsY = (fpm: number) => ALT_Y - fpm * 0.0675;
  // Roll turns the sky, ladder and roll scale about the attitude center (sky pointer).
  const bank = (body: string) => s.roll ? `<g transform="rotate(${-s.roll} ${CX} ${AY})">${body}</g>` : body;

  // Each cut() ends a layer; the cuts are unconditional so a layer keeps its index from frame to frame.
  let m = "";
  const layers: string[] = [], cut = () => { layers.push(m); m = ""; };

  if (s.att) m += g("attitude-off", `<rect width="${W}" height="768" fill="#000000"/>`);
  else m += g("attitude", s.roll
    ? bank(`<rect x="${-W}" y="${-W}" width="${3 * W}" height="${HZ + W}" fill="url(#nxi-sky)"/><rect x="${-W}" y="${HZ}" width="${3 * W}" height="${2 * W}" fill="#402000"/>` +
      `<path d="M${-W} ${HZ}H${2 * W}" stroke="#ffffff" stroke-width="2"/>`)
    : `<rect width="${W}" height="${Math.max(0, HZ)}" fill="url(#nxi-sky)"/><rect y="${HZ}" width="${W}" height="${Math.max(0, 768 - HZ)}" fill="#402000"/>` +
      `<path d="M0 ${HZ}H${W}" stroke="#ffffff" stroke-width="2"/>`);

  // Pitch ladder (NXi p.48): labeled marks every 10 degrees up to 90, 5 degree marks from 25 below to 45 above, and 2.5
  // degree marks only between 20 below and 20 above (28, 55 and 109 long); labels 18 on the 10s 16.5 out from the mark's
  // ends, inside an upright window from y 130 to the heading box.
  let lad = "";
  const p0 = Math.ceil((s.pitch - 17.5) / 2.5) * 2.5;
  const marked = (p: number) => p !== 0 && Math.abs(p) <= 90 && (p % 10 === 0 || (p % 5 === 0 ? p >= -25 && p <= 45 : p > -20 && p < 20));
  for (let p = p0; p <= p0 + 40; p += 2.5) {
    if (!marked(p)) continue;
    const y = +ladY(p).toFixed(2), len = p % 10 === 0 ? 109 : p % 5 === 0 ? 55 : 28;
    lad += `<path d="M${CX - len / 2} ${y}h${len}" stroke="#ffffff" stroke-width="1.5"/>`;
    if (p % 10 === 0) lad += [CX - len / 2 - 16.5, CX + len / 2 + 17].map((x) =>
      `<text x="${x}" y="${y + 6.5}" font-size="18" font-weight="bold" text-anchor="middle" style="fill:#ffffff;stroke:#000000;stroke-width:2;paint-order:stroke">${Math.abs(p)}</text>`).join("");
  }
  // Extreme pitch chevrons (PDF 109): red, pointing at the horizon, from 50 degrees up and 30 down; scaled at their pitch.
  let chev = "";
  for (let p = p0; p <= p0 + 40; p += 2.5) if (p % 10 === 0 && (p >= 50 || p <= -30)) {
    const dir = Math.sign(p), k = Math.abs(ladY(p) - ladY(p + dir * 10)) / 10;
    chev += pitchChevron(CX, ladY(p + dir * 0.5) + (p + dir * 0.5) * k, k, p);
  }
  if (!s.att) m += g("pitch-ladder", `<g clip-path="url(#nxi-clip-ladder)">${bank(lad + chev)}</g>`);

  // Roll scale (Figure 2-1): a band at radius 188.5 about the attitude center, ticks out from it (14 long, 28 at 30 and
  // 60), the zero triangle on top; fixed roll pointer and slip/skid.
  const RCY = AY, RR = 188.5;
  let roll = `M${pol(CX, RCY, RR, -60)}A${RR} ${RR} 0 0 1 ${pol(CX, RCY, RR, 60)}`;
  for (const a of [10, 20, 30, 45, 60]) for (const sg of [-1, 1]) roll += ray(CX, RCY, RR + 1, RR + 1 + (a % 30 === 0 ? 28 : 14), sg * a);
  m += g("roll-scale",
    bank(`<path d="${roll}" fill="none" stroke="#000000" stroke-width="3"/><path d="${roll}" fill="none" stroke="#ffffff" stroke-width="2"/>` +
    `<path d="M${CX - 10} ${RCY - RR - 21.5}h20L${CX} ${RCY - RR - 2}Z" fill="#ffffff" stroke="#000000" stroke-width=".5"/>`) +
    `<path d="M${CX} ${RCY - RR + 2.5}l10 19h-20Z" fill="#ffffff" stroke="#000000" stroke-width=".5"/>` +
    (s.att ? "" : `<path d="M${CX + s.slip - 12.5} ${RCY - RR + 25}h25l2.5 6h-30Z" fill="#ffffff" stroke="#000000" stroke-width=".5"/>`));

  // Flight director: magenta wedges over the wings, on the pitch scale.
  if (s.fd && !s.att) m += g("flight-director",
    `<g transform="translate(0 ${+(-tanY(s.fd.pitch)).toFixed(2)})${s.fd.roll ? ` rotate(${s.fd.roll} ${CX} ${AY})` : ""}">` + [1, -1].map((sg) =>
      `<path d="M${CX} ${AY}L${CX + sg * 120} ${AY + 30}H${CX + sg * 134}V${AY + 21}Z" fill="${MAG}" stroke="#000000" stroke-width=".5"/>`).join("") + `</g>`);

  // Aircraft symbol: swept delta, each wing bright outside and dark inside; horizon reference bars.
  // Each wing two triangles with their own outlines: bright from the tip back to 85 out, dark from 85 to 66 out.
  const wing = (sg: number) => `<path d="M${CX} ${AY}L${CX + sg * 120} ${AY + 30}H${CX + sg * 85}Z" fill="#ffff00" stroke="#000000" stroke-width=".5"/>` +
    `<path d="M${CX} ${AY}L${CX + sg * 85} ${AY + 30}H${CX + sg * 66}Z" fill="#988c00" stroke="#000000" stroke-width=".5"/>`;
  const refBar = (x: number, sg: number) => `<path d="M${x} ${AY - 4}H${x + sg * 42}L${x + sg * 45} ${AY}H${x}Z" fill="#ffff00"/>` +
    `<path d="M${x} ${AY}H${x + sg * 45}L${x + sg * 42} ${AY + 4}H${x}Z" fill="#988c00"/>` +
    `<path d="M${x} ${AY - 4}H${x + sg * 42}L${x + sg * 45} ${AY}L${x + sg * 42} ${AY + 4}H${x}Z" fill="none" stroke="#000000"/>`;
  m += g("aircraft-symbol", wing(1) + wing(-1) + refBar(250, 1) + refBar(670, -1));
  if (s.att === "fail") m += g("att-fail", failX(255, 75, 415, 315));
  if (s.att === "align") m += g("att-align",
    `<text x="${CX}" y="${AY - 40}" font-size="25" text-anchor="middle" style="fill:#ffffff;stroke:#000000;stroke-width:3;paint-order:stroke">${esc(s.attMsg ?? "AHRS ALIGN: Keep Wings Level")}</text>`);

  cut();
  // Airspeed column (Figure 2-1): tape x 155 to 240, y 115 to 480 (the inset map's top) with its own rounded top; with a
  // reference speed (or MAXSPD) the reference box sits on top of it and the two read as one frame. Failed airspeed blanks
  // both: MAXSPD comes from the airspeed and the reference's bug from the tape.
  const refOn = !!(s.refIas || s.maxspd) && !F.ias;
  const tapeFill = refOn ? "M155 115H240V480H165A10 10 0 0 1 155 470Z" : "M165 115H240V480H165A10 10 0 0 1 155 470V125A10 10 0 0 1 165 115Z";
  const tapeEdge = refOn ? "M155 115V470A10 10 0 0 0 165 480H240" : "M240 115H165A10 10 0 0 0 155 125V470A10 10 0 0 0 165 480H240";
  const iasFrame = `<path d="${tapeFill}" fill="url(#nxi-tape)"/><path d="${tapeEdge}" fill="none" stroke="#646464"/>`;
  let ias = iasFrame;
  // Speed bands x 230 to 239, the half-width (flaps) band its right 5.
  const band = (k1: number, k2: number, fill: string, half?: boolean) => `<rect x="${half ? 234 : 230}" y="${iasY(k2)}" width="${half ? 5 : 9}" height="${(k2 - k1) * 5.675}" fill="${safeColor(fill)}"/>`;
  let tape = s.bands.map(([k1, k2, fill, half]) => band(k1, k2, fill, half)).join("");
  for (let kt = Math.ceil((IAS - 35) / 5) * 5; kt <= IAS + 35; kt += 5) {
    if (kt < 20) continue;
    const y = crisp(iasY(kt)), major = kt % 10 === 0;
    tape += `<path d="M${major ? 223 : 230} ${y}H239" stroke="#ffffff"/>`;
    // The readout box hides the numbers it covers; no partial digits beside its narrow left part.
    if (major && Math.abs(y - READ_Y) > 40) tape += t(214, y + 9, kt, 25, "#ffffff", "end");
  }
  ias += `<g clip-path="url(#nxi-clip-ias-tape)">${tape}</g>`;
  // Trend vector: the speed in 6 seconds, from the pointer; it stops at the tape's ends.
  if (s.iasTrend) { const end = Math.max(115, Math.min(454, iasY(IAS + s.iasTrend)));
    ias += `<rect x="241" y="${+Math.min(end, READ_Y).toFixed(2)}" width="6" height="${+Math.abs(end - READ_Y).toFixed(2)}" fill="${MAG}" stroke="#ffffff"/>`; }
  // Readout. shortcut: whole knots only (the ones drum does not roll between digits).
  const kt = Math.max(0, Math.round(IAS)), ones = kt % 10, hund = Math.floor(kt / 100), tens = Math.floor(kt / 10) % 10;
  // Readout box about y 285 (Figure 2-1): body x 159.5 to 205.5, 41 tall; the ones' section to x 227.5, 67 tall; the
  // pointer's tip at 236.5. Digits 30.5, the ones rolling 30 apart.
  ias += `<path d="M159.5 264.5H203.5Q205.5 264.5 205.5 262.5V253.5Q205.5 251.5 207.5 251.5H225.5Q227.5 251.5 227.5 253.5V279.5L236.5 285L227.5 290.5V316.5Q227.5 318.5 225.5 318.5H207.5Q205.5 318.5 205.5 316.5V307.5Q205.5 305.5 203.5 305.5H159.5Z" fill="${s.overspeed ? RED : "#000000"}" stroke="#ffffff"/>` +
    `<rect x="170" y="266" width="18" height="38" fill="url(#nxi-digit)"/><rect x="188" y="266" width="18" height="38" fill="url(#nxi-digit)"/>` +
    `<rect x="206" y="252" width="21" height="66" fill="url(#nxi-digit)"/>` +
    (hund ? t(179, 296, hund, 30.5, "#ffffff", "middle", "dg") : "") + (hund || tens ? t(197, 296, tens, 30.5, "#ffffff", "middle", "dg") : "") +
    `<g clip-path="url(#nxi-clip-ias-ones)">${[(ones + 1) % 10, ones, (ones + 9) % 10].map((d, i) => t(215.5, 266 + i * 30, d, 30.5, "#ffffff", "middle", "dg")).join("")}` +
    `<rect x="206" y="252" width="21" height="66" fill="url(#nxi-roll)"/></g>`;
  if (F.ias) m += g("ias-fail", iasFrame + failX(155, 115, 85, 339));
  else m += g("ias-tape", ias);

  if (s.refIas && !F.ias) m += g("ref-bug", `<g clip-path="url(#nxi-clip-ias-tape)"><path d="${notchL(228, iasY(s.refIas) - 10, 12, 20)}" fill="${CYAN}" stroke="#505050"/></g>`);
  if (refOn) m += g("ref-speed",
    `<path d="M155 115V92A10 10 0 0 1 165 82H240V115" fill="#000000" fill-opacity=".83" stroke="#646464"/>` +
    (s.maxspd ? t(197.5, 105, "MAXSPD", 18, YELLOW, "middle", FLASH) : `<path d="${notchL(161, 90.5, 8, 16)}" fill="${CYAN}"/>` + valUnit(206, 104.5, s.refIas!, 17, "KT", 12, CYAN, "middle", "dg")));

  // V-speed tags at their speeds, on-tape speeds only (Figure 2-2): a black tag 18 tall from its point at x 244.5 to
  // 264.5, the letter 17.5.
  const vtag = (y: number, label: string) => `<path d="M244.5 ${y}L251 ${y - 9}H262.5Q264.5 ${y - 9} 264.5 ${y - 7}V${y + 7}Q264.5 ${y + 9} 262.5 ${y + 9}H251Z" fill="#000000"/>` +
    t(258, y + 6, label, 17.5, CYAN, "middle");
  if (!F.ias) m += g("vspeeds", s.vspeeds.filter(([, k]) => Math.abs(iasY(k) - READ_Y) <= 165).map(([label, k]) => vtag(iasY(k), label)).join(""));

  // TAS box, y 454.5 to 480: TAS 13.5, the speed 20.5 and KT 15.
  m += g("tas-box",
    `<path d="M155 454.5V470A10 10 0 0 0 165 480H240V454.5" fill="#000000" fill-opacity=".85" stroke="#303030"/>` +
    // TAS comes from the air data computer too: blank while airspeed is failed (it would read live through the flag).
    (s.tas == null || F.ias || !Number.isFinite(s.tas) ? "" : t(155.5, 472, "TAS", 13.5) + valUnit(239.5, 475, Math.round(s.tas), 20.5, "KT", 15, "#ffffff", "end")));

  cut();
  // Altitude column: selected altitude box, tape, baro box.
  // Altitude column (Figure 2-1): x 703.5 to 808.5, the selected altitude box from y 83.5, the tape from 115, the units box
  // and the baro box at the bottom (to 481.5).
  const altFrame = `<path d="M703.5 83.5H798.5A10 10 0 0 1 808.5 93.5V471.5A10 10 0 0 1 798.5 481.5H703.5Z" fill="url(#nxi-tape)" stroke="url(#nxi-tape-edge)"/>`;
  let alt = altFrame;
  let atape = "";
  for (let ft = Math.ceil((ALT - 300) / 20) * 20; ft <= ALT + 300; ft += 20) {
    const y = crisp(altY(ft)), major = ft % 100 === 0;
    atape += `<path d="M705 ${y}h${major ? 15 : 8}" stroke="#cbcbcb"/>`;
    // Meters: the metric boxes over the readout and under the selected altitude cover those labels.
    const underMeters = s.meters && ((y > 216 && y < 265) || (s.meters.sel !== null && y > 109 && y < 158));
    // Hundreds of feet (25.5), then a smaller "00" (21.5), each in its own run.
    if (major && Math.abs(y - READ_Y) >= 44 && !underMeters) atape += (ft === 0 ? "" : t(773, y + 7.5, Math.trunc(ft / 100), 25.5, "#cbcbcb", "end")) + t(801, y + 7.5, ft === 0 ? "0" : "00", 21.5, "#cbcbcb", "end");
  }
  // Trend vector: the altitude in 6 seconds; the bugs draw over it.
  const TR = s.altTrend ?? VS / 10;
  if (TR) atape += `<rect x="704" y="${altY(ALT + Math.max(TR, 0))}" width="4" height="${Math.abs(TR) * 0.57}" fill="${MAG}" stroke="#ffffff" stroke-width=".5"/>`;
  // The bugs park at the tape's ends, 300 ft away.
  const park = (ft: number) => altY(Math.max(ALT - 300, Math.min(ALT + 300, ft)));
  if (s.mins) { const minY = park(s.mins.alt);
    atape += `<path d="M708 ${minY}L716 ${minY - 5}V${minY - 19}H719V${minY - 5}L710 ${minY}L719 ${minY + 4}V${minY + 18}H716V${minY + 4}Z" fill="${safeColor(s.mins.fill, CYAN)}"/>`; }
  if (s.selAlt != null) atape += `<path d="${notchR(705, park(s.selAlt), 12, 27, 9, 8)}" fill="${CYAN}" stroke="#000000"/>`;
  alt += `<g clip-path="url(#nxi-clip-alt-tape)">${atape}</g>`;
  // Readout: the last two digits roll in 20 ft steps.
  const a = Math.round(ALT / 20) * 20, neg = a < 0, aa = Math.abs(a), last = aa % 100, tenK = Math.floor(aa / 10000), thou = Math.floor(aa / 1000) % 10, hun = Math.floor(aa / 100) % 10;
  // Box about y 285 (Figure 2-1): the nose at x 708.5, the body from 716.5, 41 tall; the rolling section x 772.5 to 805.5,
  // 67 tall; corners rounded 2. Digits 31 on cells 18.5 apart, the rolling pair 25, 27 apart; semibold, as the airspeed.
  alt += `<path d="M708.5 285L716.5 280.5V264.5H770.5Q772.5 264.5 772.5 262.5V253.5Q772.5 251.5 774.5 251.5H803.5Q805.5 251.5 805.5 253.5V316.5Q805.5 318.5 803.5 318.5H774.5Q772.5 318.5 772.5 316.5V307.5Q772.5 305.5 770.5 305.5H716.5V289.5Z" fill="#000000" stroke="#f5f5f5"/>` +
    [718.5, 737, 755.5].map((x) => `<rect x="${x}" y="266.5" width="17" height="37" fill="url(#nxi-digit)"/>`).join("") +
    `<rect x="773.5" y="252.5" width="31" height="65" fill="url(#nxi-digit)"/>` +
    (neg ? t(727, 294, "-", 31, "#ffffff", "middle", "dg") : tenK ? t(727, 294, tenK, 31, "#ffffff", "middle", "dg") : "") +
    (tenK || thou ? t(745.5, 294, thou, 31, "#ffffff", "middle", "dg") : "") +
    t(764, 294, hun, 31, "#ffffff", "middle", "dg") +
    `<g clip-path="url(#nxi-clip-alt-roll)">${[40, 20, 0, -20, -40].map((d, i) => t(789, 238 + i * 27, String((last + d + 100) % 100).padStart(2, "0"), 25, "#ffffff", "middle", "dg")).join("")}` +
    `<rect x="773.5" y="252.5" width="31" height="65" fill="url(#nxi-roll)"/></g>`;
  if (F.alt) m += g("alt-fail", altFrame + failX(703.5, 115, 105, 339));
  else m += g("alt-tape", alt);

  // Altitude alerting (PDF 105): black on cyan within 1000 ft, yellow on a deviation.
  const [saBg, saInk] = s.selAltAlert && Object.hasOwn(ALT_ALERTS, s.selAltAlert) ? ALT_ALERTS[s.selAltAlert] : ["#000000", CYAN];
  if (!s.ua) m += g("sel-alt",
    `<path d="M703.5 115V83.5H798.5A10 10 0 0 1 808.5 93.5V115" fill="${saBg}" stroke="#606060"/>` +
    `<path d="${notchR(710, 100, 8, 16, 8, 4, 2)}" fill="${saInk}"/>` +
    // Hundreds of feet then the last two digits smaller, as on the tape; a single 0 at zero; dashes with none.
    (s.selAlt == null ? t(790, 109, "----", 25.5, saInk, "end") : s.selAlt === 0 ? t(790, 109, "0", 22.5, saInk, "end")
      : selAltRuns(s.selAlt, (big, small) => valUnit(790, 109, big, 25.5, small, 22.5, saInk, "end"))));
  // VNAV target altitude (PDF 77, Figure 2-2), magenta beside the selected altitude box.
  if (s.vnavTarget != null) m += g("vnav-target",
    `<rect x="815.5" y="81.5" width="54" height="24" rx="3" fill="#000000" stroke="#606060"/>` + t(843, 101, s.vnavTarget, 21.5, MAG, "middle"));
  // The units box over the baro box (p.49). Always FEET: ALT Units > Meters is only an overlay (p.51), the tape stays in feet.
  m += g("alt-units", `<rect x="733.5" y="432" width="75" height="22" fill="#000000" stroke="#303030"/>` +
    t(770, 449, "FEET", 17.5, CYAN, "middle"));
  m += g("baro",
    `<path d="M703.5 454V481.5H798.5A10 10 0 0 0 808.5 471.5V454" fill="#000000" stroke="#303030"/>` +
    (s.baro == null ? "" : valUnit(756, 476, s.baro, 21.5, s.baroUnit, 16, CYAN, "middle")));
  if (s.vdev) m += vdevScale(s.vdev);
  // Marker beacon: the letter black on its color, flashing to the color on black (outer 0.8 s, middle 0.35 s, inner 0.25 s).
  if (s.marker && Object.hasOwn(MARKER_COLORS, s.marker)) {
    const mk = s.marker as "O" | "M" | "I", c = MARKER_COLORS[mk];
    m += g("marker", `<rect x="678" y="124" width="25" height="23" rx="5" fill="${c}" class="nxi-mk${mk}b"/>` +
      `<text x="690.5" y="143" font-size="22" font-weight="bold" text-anchor="middle" fill="#000000" class="nxi-mk${mk}t">${mk}</text>`);
  }

  cut();
  // VSI (Figure 2-1): x 808.5 to 862.5, y 131.5 to 437; the frame funnels in to the zero mark; the pointer box overhangs
  // to the right.
  const vsiFill = `<path d="M808.5 131.5H852.5A10 10 0 0 1 862.5 141.5V427A10 10 0 0 1 852.5 437H808.5Z" fill="url(#nxi-vsi)"/>`;
  let vsi = vsiFill + `<path d="M808.5 131.5H852.5A10 10 0 0 1 862.5 141.5V251.5L808.5 284.5L862.5 317.5V427A10 10 0 0 1 852.5 437H808.5" fill="none" stroke="url(#nxi-vsi-edge)"/>`;
  for (const fpm of [-2000, -1500, -1000, -500, 500, 1000, 1500, 2000]) {
    const y = crisp(vsY(fpm)), major = fpm % 1000 === 0;
    vsi += `<path d="M810 ${y}h${major ? 15 : 10}" stroke="${NEAR_WHITE}"/>`;
    if (major) vsi += t(833, y + 7.5, Math.abs(fpm) / 1000, 21.5, NEAR_WHITE);
  }
  vsi += `<path d="M825 272.5L810.5 284.5L825 296.5" fill="none" stroke="${NEAR_WHITE}" stroke-width="2"/>`;
  if (F.vsi) m += g("vsi-fail", vsiFill + failX(808.5, 131.5, 54, 305.5)); // red: Cessna NXi guide 190-02177-00 Table 1-1
  else m += g("vsi", vsi);
  // Pointer, stopped just past the scale; readout in 50 fpm steps from 100 fpm.
  const vp = vsY(Math.max(-2250, Math.min(2250, VS)));
  if (!F.vsi) m += g("vsi-pointer",
    `<path d="M810 ${vp - 1}L826 ${vp - 11.5}H874Q877 ${vp - 11.5} 877 ${vp - 8.5}V${vp + 8.5}Q877 ${vp + 11.5} 874 ${vp + 11.5}H826L810 ${vp + 1}Z" fill="#000000"/>` +
    (vsiText(VS) ? t(874, vp + 7.5, vsiText(VS), 20, "#ffffff", "end", "dg") : ""));
  // Required vertical speed: a magenta chevron, descent only.
  if (s.rvs != null && !F.vsi) { const y = vsY(Math.max(-2200, Math.min(0, s.rvs)));
    m += g("rvs", `<path d="M810 ${y - 3}L824 ${y - 12}V${y - 8}L811.6 ${y}L824 ${y + 8}V${y + 12}L810 ${y + 3}Z" fill="${MAG}"/>`); }
  if (s.selVs != null) {
    if (!F.vsi) m += g("sel-vs-bug", `<path d="${notchR(810, vsY(Math.max(-2250, Math.min(2250, s.selVs))), 8, 18, 10, 6, 2)}" fill="${CYAN}" stroke="#000000"/>`);
    m += g("sel-vs", `<rect x="809" y="107" width="80" height="24" rx="5" fill="#001341"/>` + t(849, 126, s.selVs, 20, CYAN, "middle"));
  }

  cut();
  if (s.hsiMap) m += hsiMapLayout(s);
  else {
    // HSI, 360 layout. Everything on the rose is drawn upright, then turned.
    const rot = (b: number) => `transform="rotate(${b - HDG} ${RX} ${HY})"`;
    let rose = `<circle cx="${RX}" cy="${HY}" r="${RIM}" fill="#000000" fill-opacity=".3"/>`;
    let ticks = "";
    for (let b = 0; b < 360; b += 5) ticks += ray(RX, HY, RIM, RIM - (b % 10 === 0 ? 14.5 : 8), b);
    rose += `<path d="${ticks}" stroke="#ffffff" stroke-width="2"/>`;
    // A heading failure blanks the labels; the ticks stay. Cardinals 26 on radius 105, the rest 20 on 109 (baselines).
    for (let b = 0; b < 360 && !F.hdg; b += 30) {
      const card = ({ 0: "N", 90: "E", 180: "S", 270: "W" } as Record<number, string>)[b];
      rose += `<text x="${RX}" y="${HY - RIM + (card ? 38.5 : 34.5)}" font-size="${card ? 26 : 20}" text-anchor="middle" transform="rotate(${b} ${RX} ${HY})">${card ?? b / 10}</text>`;
    }
    m += g("rose", `<g ${rot(0)}>${rose}</g>`);

    // On a heading failure the pointers go; the inner ring stays.
    if (s.brg1 || s.brg2) {
      let brg = `<circle cx="${RX}" cy="${HY}" r="78" fill="none" stroke="#ffffff"/>`;
      if (F.hdg) m += g("bearing-pointers", brg);
      else {
      const head = `M${RX} ${HY - 115}V${HY - 108}M${RX - 16} ${HY - 92}L${RX} ${HY - 108}L${RX + 16} ${HY - 92}`;
      if (s.brg1?.brg != null) brg += `<path ${rot(s.brg1.brg)} d="${head}M${RX} ${HY - 108}V${HY - 78}M${RX} ${HY + 79}V${HY + 123}"/>`;
      if (s.brg2?.brg != null) brg += `<path ${rot(s.brg2.brg)} d="${head}M${RX - 5} ${HY - 103}V${HY - 78}M${RX + 5} ${HY - 103}V${HY - 78}` +
        `M${RX - 5} ${HY + 79}V${HY + 115}H${RX + 5}V${HY + 79}M${RX} ${HY + 115}V${HY + 123}"/>`;
      m += g("bearing-pointers", `<g fill="none" stroke="${CYAN}" stroke-width="2">${brg}</g>`);
      }
    }

    // Course pointer, deviation bar, TO/FROM, dots; NAV2's needle hollow (the TO/FROM triangle stays solid). Figure 2-1:
    // the head 19.5 long and 29 wide, the needle 4 wide, the deviation bar 109 long, the tail from 61.5 out to 128.
    // A failed heading leaves the course pointer upright with no deviation bar or TO/FROM, the dots kept (IFH Figs. 7-73,
    // 7-74; the Classic unit, inferred for the NXi).
    const cdiInk = gpsInk(s.cdi.src), tf = F.hdg ? null : s.cdi.toFrom, hollow = isNav2(s.cdi.src);
    m += g("course-pointer",
      `<g ${rot(F.hdg ? HDG : CRS)}>` +
      needle(`M${RX} ${HY - 131}L${RX + 14.5} ${HY - 111.5}H${RX + 2}V${HY - 67}A2 2 0 0 1 ${RX - 2} ${HY - 67}V${HY - 111.5}H${RX - 14.5}Z`, cdiInk, hollow) +
      (tf === "TO" ? `<path d="M${RX} ${HY - 71}L${RX + 10} ${HY - 60}H${RX - 10}Z" fill="${cdiInk}" stroke="#000000"/>` : tf === "FROM" ? `<path d="M${RX} ${HY + 71}L${RX + 10} ${HY + 60}H${RX - 10}Z" fill="${cdiInk}" stroke="#000000"/>` : "") +
      (DEV === null || F.hdg ? "" : g("cdi", needle(bar(RX - 2 + DEV, HY - 53.5, 4, 109), s.cdi.devInk ?? cdiInk, hollow))) +
      needle(bar(RX - 2, HY + 61.5, 4, 66.5), cdiInk, hollow) +
      [-64, -32, 32, 64].map((d) => `<circle cx="${RX + d}" cy="${HY}" r="4" fill="none" stroke="#ffffff"/>`).join("") + `</g>`);

    m += g("hsi-aircraft",
      // Figure 2-1: a plain cross, the fuselage 4 wide from 12.5 above center to 14.5 below, wings 39 across and 6 deep, a
      // tail plane 16 across.
      `<g fill="#ffffff"><rect x="${RX - 2}" y="${HY - 12.5}" width="4" height="27" rx="2"/><rect x="${RX - 19.5}" y="${HY - 4.5}" width="39" height="6" rx="3"/>` +
      `<rect x="${RX - 8}" y="${HY + 10.5}" width="16" height="4" rx="2"/></g>` +
      `<g font-weight="bold">${t(399, HY - 27, s.cdi.src, 19.5, cdiInk)}${s.cdi.mode ? t(479, HY - 27, s.cdi.mode, 19.5, cdiInk) : ""}` +
      // OBS or SUSP below right of center; DR below left (PDF 282).
      `${s.cdi.flag ? t(479, HY + 65, s.cdi.flag, 19.5, cdiInk) : ""}</g>` +
      // Crosstrack error centered under the aircraft (Figure 2-18). shortcut: not drawn in the HSI map layout.
      (s.cdi.xtk ? valUnit(RX, HY + 43, `XTK ${s.cdi.xtk}`, 19.5, "NM", 14, cdiInk, "middle") : "") + (s.cdi.dr ? flagBox(406, HY + 61, "DR") : ""));

    if (!F.hdg) m += g("track-bug",
      `<path ${rot(s.trk)} d="M${RX} ${HY - 152.5}L${RX + 4} ${HY - 143.5}V${HY - 141.5}L${RX} ${HY - 132.5}L${RX - 4} ${HY - 141.5}V${HY - 143.5}Z" fill="${MAG}" stroke="#000000"/>`);
    // Heading bug (Figure 2-1): 22 wide, 129 to 140 from center, the notch to 134.5.
    if (!F.hdg) m += g("heading-bug",
      `<path ${rot(s.selHdg)} d="M${RX} ${HY - 134.5}L${RX + 5} ${HY - 140}H${RX + 11}V${HY - 129}H${RX - 11}V${HY - 140}H${RX - 5}Z" fill="${CYAN}" stroke="#000000"/>`);
    m += g("rose-marks", `<path d="${[-90, -45, 45, 90].map((b) => ray(RX, HY, RIM + 3.5, RIM + 17.5, b)).join("")}" stroke="#ffffff" stroke-width="3"/>`);
    // Turn rate band 24 degrees either side, to 166 out. shortcut: the turn trend has no arrowhead past the band.
    const TURN = Math.max(-24, Math.min(24, s.turn));
    m += g("turn-rate",
      `<path d="${sector(RX, HY, RIM, RIM + 22.5, -24, 24)}" fill="#000000" fill-opacity=".3"/>` +
      `<path d="${[-18, -9, 9, 18].map((b) => ray(RX, HY, RIM + 2.5, RIM + 17.5, b)).join("")}" stroke="#ffffff" stroke-width="2"/>` +
      (TURN ? `<path d="${sector(RX, HY, RIM, RIM + 6, Math.min(0, TURN), Math.max(0, TURN))}" fill="${MAG}" stroke="#000000" stroke-width=".5"/>` : ""));
    m += g("lubber", `<path d="M${RX - 8} ${HY - 151.5}H${RX + 8}L${RX} ${HY - 132}Z" fill="#ffffff" stroke="#808080" stroke-width=".5"/>`);
    // Heading readout (Figure 2-1): x 418.5 to 501.5, y 396.5 to 429.5, the heading 34.5.
    m += g("heading-box",
      `<rect x="418.5" y="396.5" width="83" height="33" rx="3" fill="#000000" stroke="#ffffff"/>` +
      (F.hdg ? failX(418.5, 396.5, 83, 33) : t(RX, 424, deg3(HDG), 34.5, "#ffffff", "middle")));
    if (!s.ua) m += g("hdg-crs", dataBox(275.5, 424, "HDG", deg3(s.selHdg)) + dataBox(552.5, 424, s.cdi.crsLabel ?? "CRS", deg3(CRS), gpsInk(s.cdi.src)));
  }

  cut();
  // Minimums (Figure 2-2): x 589.5 to 696.5, y 455 to 481.5; BARO 13 over MIN 17, the altitude 21.5 with FT 15.
  if (s.mins) m += g("minimums",
    `<rect x="589.5" y="455" width="107" height="26.5" rx="5" fill="#000000" fill-opacity=".5"/>` +
    t(593, 466, s.mins.src, 13) + t(594, 480, "MIN", 17) + valUnit(695.5, 476, s.mins.alt, 21.5, "FT", 15, s.mins.fill ?? CYAN));

  // DME window above the strip (Figure 2-2): 70 x 79.5 from y 601; further left in the HSI map layout.
  if (s.dme) { const x = s.hsiMap ? 212.5 : 240;
    m += g("dme",
      `<rect x="${x}" y="601" width="70" height="79.5" rx="5" fill="#000000" fill-opacity=".5"/>` + t(x + 2.5, 617, "DME", 18) + t(x + 2.5, 636, s.dme.src, 18, CYAN) +
      t(x + 2.5, 658, s.dme.freq, 21, CYAN) + valUnit(x + 2.5, 677, s.dme.dis, 18, " NM", 17.5, "#ffffff", "start")); }
  // Wind (PDF 91; Figure 2-2), in a box x 245.5 to 332.5, y 458.5 to 511, under the HDG box. Option 1: the arrow (turned to
  // where the wind blows, relative to the nose) with the true direction over the speed; option 2: the arrow and the
  // crosswind; option 3: a cross about (264.5, 473) with an arrowhead on each bar the wind pushes toward, crosswind 21.5 at
  // the right, headwind below.
  if (s.wind) {
    const w = s.wind, ARROW = "M270.5 470L275.5 475H271.5V491H269.5V475H265.5Z";
    const arrow = (rot: number) => `<path transform="rotate(${Math.round(rot)} 270.5 480.5)" d="${ARROW}" fill="${NEAR_WHITE}" stroke="#808080"/>`;
    let body: string;
    if (w.opt === 3) {
      const left = w.cross >= 0, down = w.head >= 0;
      body = `<path d="M255 471.5H274V474.5H255ZM263 464H266V483H263Z" fill="${NEAR_WHITE}" stroke="#808080"/>` +
        `<path d="${left ? "M251 473L256 468V478Z" : "M278 473L273 468V478Z"}${down ? "M264.5 487L259.5 482H269.5Z" : "M264.5 459.5L259.5 464.5H269.5Z"}" fill="${NEAR_WHITE}"/>` +
        t(279, 483, Math.abs(Math.round(w.cross)), 21.5) + t(264, 507, Math.abs(Math.round(w.head)), 21.5, "#ffffff", "middle");
    } else if (w.opt === 2) body = arrow(w.cross >= 0 ? -90 : 90) + t(287.5, 490, Math.abs(Math.round(w.cross)), 21.5);
    else body = arrow(w.rel) + t(287.5, 478, deg3(w.dir), 17) + valUnit(287.5, 501, w.spd, 17, "KT", 12, "#ffffff", "start");
    m += g("wind", `<rect x="245.5" y="458.5" width="87" height="52.5" rx="5" fill="#000000" fill-opacity=".5"/>` + body);
  }
  // Metric altitudes (ALT Units > Meters): the selected altitude under its box, the altitude over the readout.
  if (s.meters && !F.alt) m += g("meters",
    (s.meters.sel !== null ? `<rect x="727.5" y="118" width="80" height="23" fill="#000000"/>` + valUnit(803.5, 136, s.meters.sel, 20, "M", 14, CYAN) : "") +
    `<rect x="726.5" y="225" width="79" height="23" rx="4" fill="#000000"/>` + valUnit(801.5, 243, s.meters.alt, 20, "M", 14, "#ffffff"));

  cut();
  // Bottom strip, y 682.5 to 738, straight across in the HSI map layout (PDF 79).
  m += s.hsiMap ? g("strip", `<path d="M0 682.5H${W}V738H0Z" fill="url(#nxi-strip)"/>`) : strip();
  cut();
  // Inset map, lower left (Figure 5-1): x 0 to 242, from the TAS box's bottom (481) down over the top of the strip (707).
  if (s.inset) {
    const { x = 0, y = 481, w = 242, h = 226, body = "" } = s.inset;
    m += g("inset-map",
      `<clipPath id="nxi-clip-inset"><rect x="${x}" y="${y}" width="${w}" height="${h}"/></clipPath>` +
      `<g clip-path="url(#nxi-clip-inset)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000000"/>${body}</g>` +
      `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" fill="none" stroke="#646464"/>`);
  }

  cut();
  // Bearing info on the strip (Figure 2-2): distance above (21.5, NM 15.5), bearing and ident (21.5) and source (17.5)
  // below, beside the rose.
  const dist = (x: number, b: BearingDraw, anchor: string) => b.noData ? t(x, 707, "NO DATA", 17.5, "#ffffff", anchor) : b.dis ? valUnit(x, 707, b.dis, 21.5, "NM", 15.5, MAG, anchor) : "";
  const line = (b: BearingDraw) => `<tspan font-size="21.5" style="fill:${MAG}">${b.brg === null ? blanks("___°") : deg3(b.brg)}</tspan><tspan dx="8" font-size="21.5">${esc(b.ident)}</tspan>`;
  if (s.brg1) m += g("brg1-info",
    dist(346, s.brg1, "end") +
    `<text x="397" y="733" text-anchor="end">${line(s.brg1)}<tspan dx="7" font-size="17.5" style="fill:${CYAN}">${esc(s.brg1.src)}</tspan></text>` +
    `<path d="M401 728H419M409 724L405 728L409 732" fill="none" stroke="${CYAN}"/>`);
  if (s.brg2) m += g("brg2-info",
    dist(574.5, s.brg2, "start") +
    `<path d="M500 728H503M513 726H503V730H513M511 724L515 728L511 732M515 728H519" fill="none" stroke="${CYAN}"/>` +
    `<text x="520" y="733"><tspan font-size="17.5" style="fill:${CYAN}">${esc(s.brg2.src)}</tspan><tspan dx="7" font-size="21.5">${esc(s.brg2.ident)}</tspan>` +
    `<tspan dx="10" font-size="21.5" style="fill:${MAG}">${s.brg2.brg === null ? blanks("___°") : deg3(s.brg2.brg)}</tspan></text>`);

  if (!s.ua) m += F.oat ? g("oat", t(2, 733, "OAT", 17.5) + failX(36, 713, 56, 24, false)) : s.oatX ? `<g transform="translate(${safeNum(s.oatX)} 0)">${oatBox(s.oat)}</g>` : oatBox(s.oat);
  if (!s.ua) m += F.xpdr ? g("xpdr", t(723, 733, "XPDR FAIL", 20, YELLOW) + failX(720, 713, 112, 24, false))
    : s.xpdr.entry != null ? xpdrEntry(s.xpdr.entry, s.xpdr.mode, s.xpdr.fill, s.xpdr.fms) : xpdrBox(s.xpdr.code, s.xpdr.mode, s.xpdr.fill);
  cut();
  if (!s.ua) m += timeBox(s.tmr, s.lcl);
  cut();
  m += s.popups.map(pfdPopup).join("");
  if (s.extra) m += s.extra;
  cut();
  m += navBar({ ...s.nav, pfd: true }) + comBar({ ...s.com, pfd: true }) +
    statusBar({ vertRef: s.selVs != null ? [String(Math.abs(s.selVs)), "FPM"] : null, vertDir: Math.sign(s.selVs ?? 0), ...s.status });
  cut();
  if (s.top) m += s.top;
  m += softkeyBar(s.softkeys, true);
  cut();
  return layers;
}
/** The PFD's screen markup (the caller supplies the <svg> and DEFS). */
export const drawPfd = (s: PfdDraw): string => pfdLayers(s).join("");

// HSI map layout (PDF 79, 158): a larger rose with the map inside and its ring shaded at the rim, a slim course needle,
// a deviation strip with the source and sensitivity above the heading box. shortcut: no bearing pointers in this layout.
function hsiMapLayout(s: PfdDraw) {
  // The map's rose (Figure 2-2): center (460, 641.5), radius 175.5.
  const RX = 460, MY = 641.5, MR = 175.5, HDG = s.hdg, CRS = s.cdi.crs, map = s.hsiMap!;
  const rot = (b: number) => `transform="rotate(${b - HDG} ${RX} ${MY})"`, ink = gpsInk(s.cdi.src), hollow = isNav2(s.cdi.src);
  const hdgFail = !!s.fail?.hdg;
  let m = g("hsi-map",
    `<defs><clipPath id="nxi-clip-hsimap"><circle cx="${RX}" cy="${MY}" r="${MR}"/></clipPath>` +
    `<radialGradient id="nxi-hsimap-ring" cx="${RX}" cy="${MY}" r="${MR}" gradientUnits="userSpaceOnUse"><stop offset=".8" stop-opacity="0"/><stop offset="1" stop-opacity=".75"/></radialGradient></defs>` +
    `<g clip-path="url(#nxi-clip-hsimap)"><circle cx="${RX}" cy="${MY}" r="${MR}" fill="#000000"/>${map.body ?? ""}</g>` +
    `<circle cx="${RX}" cy="${MY}" r="${MR}" fill="url(#nxi-hsimap-ring)"/>`);
  // Ticks 14.5 and 7 long. Labels upright (Figure 2-2), centered on radius 149.3, cardinals 22.5 and the rest 17, outlined;
  // fixed white triangles at 45 and 90 degrees just outside the ticks.
  let ticks = "", labels = "";
  for (let b = 0; b < 360; b += 5) ticks += ray(RX, MY, MR, MR - (b % 10 === 0 ? 14.5 : 7), b);
  for (let b = 0; b < 360; b += 30) {
    const card = ({ 0: "N", 90: "E", 180: "S", 270: "W" } as Record<number, string>)[b], [x, y] = pol(RX, MY, 149.3, b - HDG).split(" ").map(Number);
    labels += `<text x="${x}" y="${+(y + (card ? 7.75 : 6)).toFixed(2)}" font-size="${card ? 22.5 : 17}" text-anchor="middle" style="fill:#ffffff;stroke:#000000;stroke-width:2;paint-order:stroke">${card ?? b / 10}</text>`;
  }
  m += g("rose", `<path ${rot(0)} d="${ticks}" stroke="#ffffff" stroke-width="1.8"/>${hdgFail ? "" : labels}` +
    [-90, -45, 45, 90].map((b) => `<path transform="rotate(${b} ${RX} ${MY})" d="M${RX} ${MY - 163.5}L${RX + 5} ${MY - 174}H${RX - 5}Z" fill="#ffffff"/>`).join(""));
  // Bearing pointers (cyan, unfilled) and the inner ring while one is on; none on a heading failure.
  const b1 = s.brg1?.brg ?? null, b2 = s.brg2?.brg ?? null;
  if (s.brg1 || s.brg2) {
    let brg = "";
    const head = `M${RX - 16} ${MY - 132}L${RX} ${MY - 148}L${RX + 16} ${MY - 132}`;
    if (!hdgFail && b1 !== null) brg += `<path ${rot(b1)} d="M${RX} ${MY - 155}V${MY - 123}${head}M${RX} ${MY + 115}V${MY + 155}"/>`;
    if (!hdgFail && b2 !== null) brg += `<path ${rot(b2)} d="M${RX} ${MY - 155}V${MY - 148}${head}M${RX - 5} ${MY - 143}V${MY - 123}M${RX + 5} ${MY - 143}V${MY - 123}` +
      `M${RX - 5} ${MY + 115}V${MY + 147}H${RX + 5}V${MY + 115}M${RX} ${MY + 147}V${MY + 155}"/>`;
    m += g("bearing-pointers", `<circle cx="${RX}" cy="${MY}" r="82" fill="none" stroke="#ffffff"/><g fill="none" stroke="${CYAN}" stroke-width="2">${brg}</g>`);
  }
  // Course needle: only a head and a tail near the rim, clear of the map's middle.
  m += g("course-needle", `<g ${rot(hdgFail ? HDG : CRS)}>` +
    needle(`M${RX} ${MY - 159}L${RX + 11.5} ${MY - 147}H${RX + 2}V${MY - 127}H${RX - 2}V${MY - 147}H${RX - 11.5}Z`, ink, hollow, 1.5) +
    needle(`M${RX - 2} ${MY + 133}H${RX + 2}V${MY + 157}A2 2 0 0 1 ${RX - 2} ${MY + 157}Z`, ink, hollow, 1.5) + `</g>`);
  // The aircraft (Figure 2-2): twice the map symbol, its nose at the center, wings 60 across.
  m += g("map-aircraft", `<g transform="translate(${RX} ${MY - 1.5}) scale(2) translate(${-RX} ${1.5 - MY})">${mapAircraft(RX, MY - 1.5, 0, true)}</g>`);
  if (!hdgFail) m += g("track-bug",
    `<path ${rot(s.trk)} d="M${RX} ${MY - MR - 9}L${RX + 4} ${MY - MR}V${MY - MR + 2}L${RX} ${MY - MR + 11}L${RX - 4} ${MY - MR + 2}V${MY - MR}Z" fill="${MAG}" stroke="#000000"/>`);
  // Heading bug: 24 wide, posts 8 wide, outer edge 169 from center, notch point 160, inner edge 158.5.
  if (!hdgFail) m += g("heading-bug",
    `<path ${rot(s.selHdg)} d="M${RX} ${MY - 160}L${RX + 4} ${MY - 169}H${RX + 12}V${MY - 158.5}H${RX - 12}V${MY - 169}H${RX - 4}Z" fill="${CYAN}" stroke="#000000"/>`);
  const TURN = Math.max(-24, Math.min(24, s.turn));
  m += g("turn-rate",
    `<path d="${sector(RX, MY, MR, MR + 22.5, -22, 22)}" fill="#000000" fill-opacity=".3"/>` +
    `<path d="${[-18, -9, 9, 18].map((b) => ray(RX, MY, MR + 2.5, MR + 17.5, b)).join("")}" stroke="#ffffff" stroke-width="2"/>` +
    (TURN ? `<path d="${sector(RX, MY, MR, MR + 6, Math.min(0, TURN), Math.max(0, TURN))}" fill="${MAG}" stroke="#000000" stroke-width=".5"/>` : ""));
  m += g("lubber", `<path d="M${RX - 8} ${MY - 183.5}H${RX + 8}L${RX} ${MY - 162}Z" fill="#ffffff" stroke="#808080" stroke-width=".5"/>`);
  // Heading readout (Figure 2-2): as with the rose, 29 lower.
  m += g("heading-box",
    `<rect x="418.5" y="425.5" width="83" height="33" rx="3" fill="#000000" stroke="#ffffff"/>` + (hdgFail ? failX(418.5, 425.5, 83, 33) : t(RX, 453, deg3(HDG), 34.5, "#ffffff", "middle")));
  // Deviation strip above the heading box (Figure 2-2): x 371.5 to 548.5, y 396.5 to 420.5, dots 35.5 and 70.5 out; the
  // source box from 313.5 and the sensitivity box from 552.5, text 21.5; SUSP in its own box below.
  const SX = 460, box = (x: number, w: number, y = 397, h = 24) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5" fill="#000000" fill-opacity=".5"/>`;
  const dx = +(SX + (s.cdi.dev ?? 0) * 35.25 / 32).toFixed(1), tf = s.cdi.dev === null ? null : s.cdi.toFrom, loc = /^LOC/.test(s.cdi.src);
  const marker = tf === null ? "" : loc ? `<path d="M${dx} 399.5L${dx + 9} 408.5L${dx} 417.5L${dx - 9} 408.5Z" fill="${GREEN}" stroke="#000000"/>`
    : tf === "FROM" ? `<path d="M${dx} 420L${dx + 10} 400H${dx - 10}Z" fill="${ink}" stroke="#000000"/>` : `<path d="M${dx} 400L${dx + 10} 420H${dx - 10}Z" fill="${ink}" stroke="#000000"/>`;
  const susp = s.cdi.flag === "SUSP", noSignal = s.cdi.flag && !susp;
  m += g("cdi-strip",
    `<rect x="371.5" y="396.5" width="177" height="24" fill="#000000" fill-opacity=".5" stroke="#808080"/>` + `<path d="M${SX} 397.5V419.5" stroke="#808080"/>` +
    [-70.5, -35.5, 35.5, 70.5].map((d) => `<circle cx="${SX + d}" cy="408.5" r="3" fill="none" stroke="#ffffff"/>`).join("") +
    (noSignal ? t(SX, 415, s.cdi.flag!, 18, NEAR_WHITE, "middle") : marker) +
    box(313.5, 54) + t(340.5, 417, s.cdi.src, 21.5, ink, "middle") +
    (s.cdi.mode ? box(552.5, 87) + t(596, 417, s.cdi.mode, 21.5, ink, "middle") : "") +
    (susp ? box(646.5, 58, 424.5, 24) + t(675.5, 442.5, "SUSP", 18, ink, "middle") : ""));
  // HDG and CRS/DTK stay in this layout, as with the rose.
  if (!s.ua) m += g("hdg-crs", dataBox(275.5, 424, "HDG", deg3(s.selHdg)) + dataBox(552.5, 424, s.cdi.crsLabel ?? "CRS", deg3(CRS), ink));
  // Range (Figure 2-2): a box 17 tall from (328.5, 659.5), text 13.
  if (map.range) m += g("hsi-map-range", mapBox(328.5, 659.5, map.range[0], map.range[1], 13));
  return m;
}

// Extreme pitch chevron for the 10-degree band at pitch p (PDF 109): red, pointing at the horizon.
function pitchChevron(cx: number, hz: number, k: number, p: number) {
  const dir = Math.sign(p), [hw, arm, flat, deg] = dir > 0 ? [40, 23, 26, 9] : [30, 21, 18, 8.5], H = deg * k;
  const vi = H - (hw - arm) * H / (hw - flat / 2), tip = hz - (p + dir * 0.5) * k, Y = (v: number) => +(tip - dir * v).toFixed(1);
  return `<path d="M${cx - flat / 2} ${Y(0)}H${cx + flat / 2}L${cx + hw} ${Y(H)}H${cx + hw - arm}L${cx} ${Y(vi)}L${cx - hw + arm} ${Y(H)}H${cx - hw}Z" fill="${RED}" stroke="#000000"/>`;
}

// Vertical deviation scale left of the altitude tape (PDF 75 to 77): letter box on top (V VNAV, G glideslope or glidepath),
// dots 43.5 and 87 above and below the readout line, one marker.
function vdevScale(v: VdevDraw) {
  // Figure 2-2: letter box x 680 to 701, y 152 to 176; the scale under it, y 177 to 392; center line at y 284.5; dots 43.5
  // and 87 either side.
  const X = 680, C = 690.5, Y0 = 284.5, DOT = 43.5, baseInk = safeColor(v.ink, MAG), ink = v.warn ? YELLOW : baseInk;
  const y = +(Y0 - Math.max(-2.3, Math.min(2.3, v.dev ?? 0)) * DOT).toFixed(1), dia = (yy: number) => `M${C} ${yy - 10}L${C + 8} ${yy}L${C} ${yy + 10}L${C - 8} ${yy}Z`;
  const nogp = v.mark === "nogp";
  let m = `<rect x="${X}" y="152" width="21" height="24" fill="#000000" fill-opacity=".5"/>` + t(C, 172, v.letter, 22, baseInk, "middle") +
    `<rect x="${X}" y="177" width="21" height="215" fill="#000000" fill-opacity=".5"/>`;
  if (!nogp) m += `<path d="M${X} ${Y0}H${X + 21}" stroke="#808080"/>` + [-2, -1, 1, 2].map((d) => `<circle cx="${C}" cy="${Y0 + d * DOT}" r="3" fill="none" stroke="#ffffff"/>`).join("");
  // Deviation limit bars (PDF 76): outside the acceptable window, amber when exceeded.
  if (v.limits != null) m += `<path d="M${X + 2} 179V${Y0 - v.limits * DOT}M${X + 2} ${Y0 + v.limits * DOT}V390" stroke="${v.warn ? YELLOW : "#ffffff"}" stroke-width="3"/>`;
  const marks: Record<string, string> = {
    // A chevron 19 wide and 20 tall pointing left, arms 4 thick.
    chevron: `<path d="M${C - 9.5} ${y}L${C + 9.5} ${y - 10}V${y - 5.5}L${C - 1} ${y}L${C + 9.5} ${y + 5.5}V${y + 10}Z" fill="${ink}" stroke="#000000"/>`,
    diamond: `<path d="${dia(y)}" fill="${ink}" stroke="#000000" stroke-linejoin="round"/>`,
    preview: `<path d="${dia(y)}" fill="none" stroke="#808080" stroke-width="3"/>`,
    pentagon: `<path d="M${C - 9} ${y}L${C - 2} ${y - 8}H${C + 8}V${y + 8}H${C - 2}Z" fill="${ink}" stroke="#000000"/>`,
    nogp: t(C, 247.5, "NO", 20, "#b4b4b4", "middle") + t(C, 312.5, baseInk === GREEN ? "GS" : "GP", 20, "#b4b4b4", "middle"),
  };
  const mark = v.mark && Object.hasOwn(marks, v.mark) ? v.mark : "diamond";
  m += marks[mark];
  if (v.preview != null) { const yp = +(Y0 - Math.max(-2.3, Math.min(2.3, v.preview)) * DOT).toFixed(1);
    m += `<path d="${dia(yp)}" fill="none" stroke="#808080" stroke-width="3"/>`; }
  return g("vdev", m);
}
