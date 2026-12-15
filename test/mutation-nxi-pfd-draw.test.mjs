// Mutation survivors in src/nxi/pfd-draw.ts (BASELINE.md #10 to #14 and the other instruments' directions). Sources:
// the G1000 NXi Pilot's Guide (190-03296-00) Figure 2-1, whose measurements pfd-draw.ts records in its comments (attitude
// center 460,285; 10 degrees of pitch 67.5 px and 20 degrees 139.5; the VSI frame y 131.5 to 437 about 284.5; the rose
// center 460,581.5), and the FAA Instrument Flying Handbook (FAA-H-8083-15B) chapters 5 and 7 for which way each
// indication moves. SVG y grows downward and rotate() turns clockwise.
import { test } from "node:test";
import assert from "node:assert/strict";
import { drawPfd } from "../dist/nxi/pfd-draw.js";
import { keyRow } from "../dist/nxi/kit.js";

const PFD = {
  pitch: 0, roll: 0, slip: 0, fd: null, ias: 100, iasTrend: 0, refIas: null, tas: 105, vspeeds: [],
  bands: [], alt: 3500, selAlt: null, baro: "29.92", baroUnit: "IN", mins: null,
  vs: 0, selVs: null, hdg: 0, selHdg: 0, trk: 0, turn: 0, cdi: { src: "GPS", mode: "ENR", crs: 0, dev: 0, toFrom: "TO" },
  brg1: null, brg2: null,
  nav: { stby: ["114.80", "116.60"], act: ["113.30", "110.60"] }, com: { act: ["120.700", "121.500"], stby: ["118.400", "126.025"] },
  status: { dtk: "", dis: "", brg: "", gs: "", lat: "", latArm: "", ap: "", vert: "", vertArm: "" },
  oat: 15, xpdr: { code: "1200", mode: "ALT", fill: "#00ff00" }, tmr: "0:00:00", lcl: "14:32:07",
  softkeys: keyRow("Map/HSI", "PFD Opt"), popups: [],
};
const draw = (patch) => drawPfd({ ...PFD, ...patch });
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ""}: ${a} vs ${b}`);
const num = (m, re, msg) => {
  const x = m.match(re);
  assert.ok(x, `${msg ?? re} not found`);
  return Number(x[1]);
};
// A tape label: t() writes <text x=".." y=".." ...>label</text>.
const labelY = (m, x, label) => {
  const r = m.match(new RegExp(`<text x="${x}" y="([-\\d.]+)"[^>]*>${label}</text>`));
  return r ? Number(r[1]) : null;
};

test("attitude: the horizon banks opposite the aircraft (IFH ch.5, attitude indicator; NXi Figure 2-1)", () => {
  assert.match(draw({ roll: 20 }), /rotate\(-20 460 285\)/, "right bank: sky turned counterclockwise");
  assert.match(draw({ roll: -15 }), /rotate\(15 460 285\)/, "left bank: clockwise");
  assert.doesNotMatch(draw({ roll: 0 }), /rotate\(-?0 460 285\)/, "wings level: no rotation");
});

test("attitude: nose up puts the horizon below the aircraft symbol, 67.5 px for 10 degrees (NXi Figure 2-1)", () => {
  const sky = (m) => num(m, /<rect width="\d+" height="([\d.]+)" fill="url\(#nxi-sky\)"/, "sky");
  near(sky(draw({ pitch: 0 })), 285, 0.01, "level: horizon through the symbol");
  near(sky(draw({ pitch: 10 })), 285 + 67.5, 0.5, "10 up");
  near(sky(draw({ pitch: -10 })), 285 - 67.5, 0.5, "10 down");
  near(sky(draw({ pitch: 20 })), 285 + 139.5, 0.5, "20 up");
});

test("pitch ladder: the 10 and 20 degree rungs 67.5 and 139.5 px above the symbol in level flight, and they come down to it as the nose rises (NXi Figure 2-1)", () => {
  // The 10s are 109 long about x 460: they start at 405.5.
  const rung = (m, label) => {
    const ys = [...m.matchAll(/<path d="M405\.5 ([-\d.]+)h109"/g)].map((x) => Number(x[1]));
    return ys;
  };
  const level = rung(draw({ pitch: 0 }));
  assert.ok(level.some((y) => Math.abs(y - (285 - 67.5)) < 0.5), `10 up at 217.5: ${level}`);
  assert.ok(level.some((y) => Math.abs(y - (285 + 67.5)) < 0.5), `10 down at 352.5: ${level}`);
  assert.ok(level.some((y) => Math.abs(y - (285 - 139.5)) < 0.5), `20 up at 145.5: ${level}`);
  const up = rung(draw({ pitch: 10 }));
  assert.ok(up.some((y) => Math.abs(y - 285) < 0.01), `pitch 10: the 10 degree rung on the symbol: ${up}`);
  // The 5 degree rungs (55 long) sit between.
  const five = [...draw({ pitch: 0 }).matchAll(/<path d="M432\.5 ([-\d.]+)h55"/g)].map((x) => Number(x[1]));
  assert.ok(five.some((y) => Math.abs(y - (285 - 383 * Math.tan(Math.PI / 36))) < 0.5), `5 up: ${five}`);
});

test("flight director: a climb command sits above the symbol, a right bank command turns clockwise (NXi Pilot's Guide, flight director; PfdDraw.fd doc)", () => {
  const m = draw({ fd: { pitch: 5, roll: 10 } });
  const dy = num(m, /<g transform="translate\(0 ([-\d.]+)\)/, "fd");
  near(dy, -383 * Math.tan(5 * Math.PI / 180), 0.05, "5 degrees up");
  assert.match(m, /translate\(0 [-\d.]+\) rotate\(10 460 285\)/);
  assert.ok(num(draw({ fd: { pitch: -5 } }), /<g transform="translate\(0 ([-\d.]+)\)/) > 0, "descent command below");
  assert.doesNotMatch(draw({ fd: null }), /data-nxi="flight-director"/);
});

test("airspeed tape: higher speeds above the pointer, the current speed at the pointer (IFH ch.7, airspeed tape; NXi Figure 2-1)", () => {
  const m = draw({ ias: 100 });
  const y110 = labelY(m, 214, 110), y90 = labelY(m, 214, 90), y120 = labelY(m, 214, 120);
  assert.ok(y110 !== null && y90 !== null && y120 !== null, "labels 90, 110 and 120 drawn around 100 kt");
  assert.ok(y120 < y110 && y110 < 285 && y90 > 285, `${y120} ${y110} ${y90}`);
  assert.ok(y120 > 115, "inside the tape (from y 115)");
  near((y110 + y90) / 2 - 9, 285, 1, "100 kt (between them) at the readout");
  // The 5 kt minor tick at the pointer for 105 kt is 7 px wide; at 100 kt it is a major tick (16 px): ticks are 'M223 y' or 'M230 y'.
  const tickAt = (mm, x) => [...mm.matchAll(new RegExp(`<path d="M${x} ([\\d.]+)H239"`, "g"))].map((r) => Number(r[1]));
  assert.ok(tickAt(m, 223).some((y) => Math.abs(y - 285) <= 1), "a major tick at the pointer for a speed of tens");
  assert.ok(tickAt(draw({ ias: 105 }), 230).some((y) => Math.abs(y - 285) <= 1), "a minor tick at the pointer for 105");
});

test("airspeed trend vector: up from the pointer when accelerating, down when slowing (NXi Pilot's Guide, airspeed trend vector)", () => {
  const rect = (m) => m.match(/<rect x="241" y="([\d.]+)" width="6" height="([\d.]+)"/);
  const acc = rect(draw({ iasTrend: 10 }));
  assert.ok(Number(acc[1]) < 285 && Math.abs(Number(acc[1]) + Number(acc[2]) - 285) < 0.01, "ends at the pointer, above it");
  const dec = rect(draw({ iasTrend: -10 }));
  assert.equal(Number(dec[1]), 285, "starts at the pointer, below it");
  assert.equal(Number(acc[2]), Number(dec[2]), "same length either way");
  const far = rect(draw({ iasTrend: 100 }));
  assert.equal(Number(far[1]), 115, "stops at the tape's top");
});

test("altitude tape: higher altitudes above the pointer (IFH ch.7, altimeter tape; NXi Figure 2-1)", () => {
  const m = draw({ alt: 3500 });
  const y36 = labelY(m, 773, 36), y34 = labelY(m, 773, 34), y37 = labelY(m, 773, 37);
  assert.ok(y36 !== null && y34 !== null && y37 !== null, "hundreds labels around 3500");
  assert.ok(y37 < y36 && y36 < 285 && y34 > 285, `${y37} ${y36} ${y34}`);
  near((y36 + y34) / 2 - 7.5, 284.5, 1, "3500 at the readout");
});

test("altitude trend vector: up when climbing, down when descending (NXi Pilot's Guide, altitude trend vector)", () => {
  const rect = (m) => m.match(/<rect x="704" y="([-\d.]+)" width="4" height="([\d.]+)"/);
  const up = rect(draw({ vs: 600 }));
  near(Number(up[1]) + Number(up[2]), 284.5, 0.01, "climb: ends at the pointer");
  assert.ok(Number(up[1]) < 284.5);
  const down = rect(draw({ vs: -600 }));
  near(Number(down[1]), 284.5, 0.01, "descent: starts at the pointer");
  assert.equal(up[2], down[2]);
});

test("selected altitude bug parks at the tape's end, above for a higher altitude (NXi Pilot's Guide, selected altitude bug)", () => {
  // notchR(705, cy, 12, 27, ...) starts at M705 cy-13.5.
  const bug = (m) => num(m, /<path d="M705 ([-\d.]+)H717V/, "bug") + 13.5;
  const hi = bug(draw({ selAlt: 9000 })), lo = bug(draw({ selAlt: 0 })), on = bug(draw({ selAlt: 3500 }));
  near(on, 284.5, 0.01, "at the current altitude: the pointer");
  assert.ok(hi < on && lo > on);
  near(on - hi, lo - on, 0.01, "both park 300 ft away");
  near(bug(draw({ selAlt: 3600 })), on - (on - hi) / 3, 0.01, "100 ft is a third of the way to the end");
});

test("VSI pointer: up for a climb, the 2000 fpm marks inside the frame, stopped just past 2000 (NXi Figure 2-1; vsi.ts)", () => {
  const ptr = (m) => num(m, /<path d="M810 ([-\d.]+)L826/, "pointer") + 1;
  const zero = ptr(draw({ vs: 0 }));
  near(zero, 284.5, 0.01, "level: the zero mark");
  const up = ptr(draw({ vs: 1000 })), down = ptr(draw({ vs: -1000 }));
  assert.ok(up < zero && down > zero, "climb up, descent down");
  near(zero - up, down - zero, 0.01);
  const top = ptr(draw({ vs: 2250 })), bottom = ptr(draw({ vs: -2250 }));
  assert.ok(top > 131.5 && bottom < 437, `the stops inside the frame y 131.5 to 437: ${top} ${bottom}`);
  assert.ok(zero - top > 130, "the scale fills the frame");
  assert.equal(ptr(draw({ vs: 4000 })), top, "stops");
  assert.equal(ptr(draw({ vs: -4000 })), bottom);
  assert.match(draw({ vs: 1000 }), />1000</, "readout");
});

test("HSI: the rose turns so the heading is under the lubber line; bug, course and bearing pointers turn with it (IFH ch.7, HSI)", () => {
  const m = draw({ hdg: 30, selHdg: 60, cdi: { ...PFD.cdi, crs: 125 }, trk: 40, brg1: { src: "NAV1", ident: "PXR", brg: 200, dis: "12" } });
  assert.match(m, /data-nxi="rose"><g transform="rotate\(-30 460 581\.5\)"/, "rose: heading 030 at the top");
  assert.match(m, /data-nxi="heading-bug"><path transform="rotate\(30 460 581\.5\)"/, "bug 060 is 30 right");
  assert.match(m, /data-nxi="course-pointer"><g transform="rotate\(95 460 581\.5\)"/, "course 125 is 95 right");
  assert.match(m, /data-nxi="track-bug"><path transform="rotate\(10 460 581\.5\)"/, "track 040 is 10 right");
  assert.match(m, /<path transform="rotate\(170 460 581\.5\)" d="M460 466\.5/, "bearing 200 is 170 right");
});

test("HSI: the deviation bar moves right with a positive deviation (PfdDraw.cdi.dev doc: pixels right of the pointer)", () => {
  const bar = (m) => num(m, /data-nxi="cdi"><path d="M([\d.]+) /, "cdi bar");
  near(bar(draw({})), 458, 0.01, "centered: 4 wide about 460");
  near(bar(draw({ cdi: { ...PFD.cdi, dev: 32 } })), 490, 0.01, "one dot right");
  near(bar(draw({ cdi: { ...PFD.cdi, dev: -64 } })), 394, 0.01, "two dots left");
  assert.doesNotMatch(draw({ cdi: { ...PFD.cdi, dev: null } }), /data-nxi="cdi"/, "no valid deviation, no bar");
});

test("HSI: TO points toward the course head, FROM toward the tail (IFH ch.7, TO/FROM indicator)", () => {
  assert.match(draw({}), /<path d="M460 510\.5L470 521\.5H450Z"/, "TO: 71 above center");
  assert.match(draw({ cdi: { ...PFD.cdi, toFrom: "FROM" } }), /<path d="M460 652\.5L470 641\.5H450Z"/, "FROM: 71 below center");
});

// --- Second batch: colors and states the Pilot's Guide specifies ---

const grp = (m, name) => {
  const i = m.indexOf(`<g data-nxi="${name}">`);
  if (i < 0) return null;
  let depth = 0;
  for (const x of m.slice(i).matchAll(/<(\/?)g\b[^>]*?(\/?)>/g)) {
    if (x[2]) continue;
    depth += x[1] ? -1 : 1;
    if (!depth) return m.slice(i, i + x.index + x[0].length);
  }
  return null;
};

test("marker beacons: outer cyan (blue), middle yellow (amber), inner white (AIM 1-1-9; NXi Pilot's Guide, marker beacon annunciations)", () => {
  assert.match(grp(draw({ marker: "O" }), "marker"), /fill="#00ffff" class="nxi-mkOb"/);
  assert.match(grp(draw({ marker: "M" }), "marker"), /fill="#ffff00" class="nxi-mkMb"/);
  assert.match(grp(draw({ marker: "I" }), "marker"), /fill="#ffffff" class="nxi-mkIb"/);
  assert.match(grp(draw({ marker: "O" }), "marker"), />O<\/text>/);
  assert.equal(grp(draw({ marker: null }), "marker"), null);
});

test("course needle: GPS (FMS) magenta, VOR and LOC green; NAV2 hollow (NXi Pilot's Guide, HSI course pointer colors)", () => {
  const cp = (src) => grp(draw({ cdi: { ...PFD.cdi, src } }), "course-pointer");
  assert.match(cp("GPS"), /fill="#ff00ff"/);
  assert.match(cp("FMS"), /fill="#ff00ff"/);
  assert.match(cp("VOR1"), /fill="#00ff00"/);
  assert.doesNotMatch(cp("VOR1"), /fill="#ff00ff"/);
  assert.match(cp("LOC2"), /fill="none" stroke="#00ff00"/, "hollow");
  assert.match(cp("VOR2"), /fill="none" stroke="#00ff00"/);
  assert.doesNotMatch(cp("VOR1"), /fill="none" stroke="#00ff00"/, "NAV1 solid");
  // The CRS readout takes the source's color too.
  assert.match(grp(draw({ cdi: { ...PFD.cdi, src: "LOC1", crs: 90 } }), "hdg-crs"), /fill:#00ff00[^>]*>090°/);
});

test("selected altitude alerting: black on cyan within 1000 ft, yellow on a deviation, cyan otherwise (NXi Pilot's Guide p.105)", () => {
  assert.match(grp(draw({ selAlt: 4000, selAltAlert: "inverse" }), "sel-alt"), /fill="#00ffff" stroke="#606060"/);
  assert.match(grp(draw({ selAlt: 4000, selAltAlert: "yellow" }), "sel-alt"), /style="fill:#ffff00"/);
  const plain = grp(draw({ selAlt: 4000 }), "sel-alt");
  assert.match(plain, /fill="#000000" stroke="#606060"/);
  assert.match(plain, /style="fill:#00ffff"/);
  assert.match(grp(draw({ selAlt: null }), "sel-alt"), />----</, "dashes with none");
  assert.equal(grp(draw({ selAlt: 4000, ua: true }), "sel-alt"), null, "unusual attitude declutters it");
});

test("airspeed: the pointer red at VNE (NXi Pilot's Guide p.48); MAXSPD flashes yellow in the reference box", () => {
  assert.match(grp(draw({ overspeed: true }), "ias-tape"), /fill="#ff0000" stroke="#ffffff"/);
  assert.doesNotMatch(grp(draw({}), "ias-tape"), /fill="#ff0000"/);
  const ref = grp(draw({ maxspd: true }), "ref-speed");
  assert.match(ref, /style="fill:#ffff00"[^>]*class="nxi-flash">MAXSPD</);
  assert.match(grp(draw({ refIas: 90 }), "ref-speed"), />90</);
  assert.equal(grp(draw({ refIas: 90, fail: { ias: true } }), "ref-speed"), null, "failed airspeed blanks it");
});

test("bearing pointers: a source with no station shows dashes and no needle (NXi Pilot's Guide p.61, 75)", () => {
  const m = draw({ brg1: { src: "NAV1", ident: "113.90", brg: null }, brg2: { src: "GPS", ident: "KPHX", brg: 45, dis: "12.0" } });
  assert.match(grp(m, "brg1-info"), /<tspan letter-spacing="3">___<\/tspan>°/);
  assert.match(grp(m, "brg2-info"), />045°</);
  assert.match(grp(m, "brg2-info"), />12\.0</);
  const ptrs = grp(m, "bearing-pointers");
  assert.equal((ptrs.match(/<path transform/g) ?? []).length, 1, "only BRG2's needle");
  assert.match(grp(draw({ brg1: { src: "NAV1", ident: "X", brg: 10, noData: true } }), "brg1-info"), /NO DATA/);
});

test("heading failure: the heading box flagged, bug and track gone, pointers off (IFH Figs. 7-73, 7-74, as pfd-draw.ts cites)", () => {
  const m = draw({ fail: { hdg: true }, brg1: { src: "NAV1", ident: "PXR", brg: 126 } });
  assert.match(grp(m, "heading-box"), /fill="#ff0000"/);
  assert.equal(grp(m, "heading-bug"), null);
  assert.equal(grp(m, "track-bug"), null);
  assert.doesNotMatch(grp(m, "bearing-pointers"), /<path transform/);
  assert.equal(grp(m, "cdi"), null, "no deviation bar");
});

test("turn rate indicator: right turns right of the lubber, stopping at 24 degrees (NXi Pilot's Guide, turn rate indicator)", () => {
  const trend = (turn) => grp(draw({ turn }), "turn-rate").match(/<path d="([^"]+)" fill="#ff00ff"/);
  assert.equal(trend(0), null);
  // sector() starts at radius 149.5 on the first angle: 0 for a right turn, so the start is straight up.
  assert.match(trend(10)[1], /^M460 432A/);
  assert.match(trend(-10)[1], /A149\.5 149\.5 0 0 1 460 432L/, "left turn ends at the top");
  assert.equal(trend(30)[1], trend(24)[1], "stops at 24");
  assert.equal(trend(-30)[1], trend(-24)[1]);
});
