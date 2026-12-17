// Closing tests for blind holdout campaign 3's gaps (verification/defects/HOLDOUT-3.md): H3-02, the scheduler's CLR then
// another message; H3-03, EMERGCY from NEXT CHECKLIST; H3-05, the NXi engine strip's band edges; H3-08, the PFD inset
// map's pan mode across off and on; H3-09, the NXi DME window's frequency source; H3-12, the NXi timer past an hour;
// H3-13, CIFP "between" altitude constraints; H3-15, the traffic map's softkeys after leaving and returning. The Classic
// halves of H3-09 and H3-12 are drawn by GlassPfd, which needs a DOM: they are browser cases in test/browser/gaps.mjs.
//
// Sources: the Garmin G1000 Pilot's Guide for Cessna Nav III, 190-00498-08 Rev. A ("Nav III"), and the G1000 NXi
// Pilot's Guide for Cessna Nav III, 190-02177-00 Rev. A ("NXi"), printed page numbers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Scheduler } from "../dist/scheduler.js";
import { MfdController } from "../dist/mfd-controller.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI_MFD } from "../dist/nxi/mfd-profile.js";
import { NXI } from "../dist/nxi/profile.js";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";
import { GAUGES_172S, bandInk, eisStrip } from "../dist/nxi/mfd-draw.js";
import { parseCifp, near } from "../dist/navdata.js";

const PROFILES = [["Classic", undefined], ["NXi", NXI_MFD]];

function clock() {
  let t = 0;
  const q = [];
  return {
    now: () => t,
    later: (sec, fn) => {
      const e = { at: t + sec * 1000, fn };
      q.push(e);
      return () => (e.fn = null);
    },
    run(ms) {
      t += ms;
      for (const e of q.filter((e) => e.fn && e.at <= t).sort((a, b) => a.at - b.at)) {
        const fn = e.fn;
        e.fn = null;
        fn();
      }
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// H3-02. Nav III p.574, "Entering a scheduler message": ENT keeps the text, ENT again (or the large FMS knob) moves the
// cursor on to the next field. p.575, "Deleting a scheduler message": with the name field of the message to delete
// highlighted, CLR clears its text, CLR again restores it, and ENT "while the message line is cleared" clears its time.
// The clearing belongs to the line that was cleared: on another message, ENT moves on and CLR clears that message's own
// text (and restores its own), whatever was cleared on a line the cursor has left.
const T0 = Date.UTC(2026, 10, 8, 20, 0);
const MIN = 60_000;
const CHARS = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Two messages: 0 "AB" one-time in 30 min, 1 "CD" periodic every 20 min. */
function twoMessages() {
  const s = new Scheduler();
  const type = (i, text) => {
    s.cursor(i, "text");
    for (const [k, c] of [...text].entries()) {
      if (k > 0) s.outer(1);
      for (let n = 0; n < CHARS.indexOf(c); n++) s.inner(1, T0);
    }
    s.ent(T0);
  };
  type(0, "AB");
  s.cursor(0, "time");
  s.inner(30, T0);
  type(1, "CD");
  s.cursor(1, "type");
  s.inner(1, T0);
  s.cursor(1, "time");
  s.inner(20, T0);
  return s;
}

test("H3-02 scheduler: CLR on one message, then ENT on another moves on and leaves that message whole", () => {
  for (const move of ["large FMS knob", "cursor"]) {
    const s = twoMessages();
    const before = structuredClone(s.items[1]);
    s.cursor(0, "text");
    s.clr();
    assert.equal(s.items[0].text, "", `${move}: CLR clears message 0's text`);
    if (move === "cursor") s.cursor(1, "text");
    else for (let n = 0; n < 3; n++) s.outer(1); // text, type, time of message 0, then message 1's text
    assert.deepEqual([s.i, s.f], [1, "text"], move);
    s.ent(T0);
    assert.deepEqual(s.items[1], before, `${move}: ENT on message 1 must not clear it`);
    assert.deepEqual([s.i, s.f], [1, "type"], `${move}: ENT goes on to the type field`);
    assert.deepEqual(s.tick(T0 + 20 * MIN), ["CD"], `${move}: message 1 still comes due`);
    assert.deepEqual(s.tick(T0 + 40 * MIN), ["CD"], `${move}: and again, periodic`);
  }
});

test("H3-02 scheduler: CLR on another message clears and restores that message's own text", () => {
  const s = twoMessages();
  s.cursor(0, "text");
  s.clr();
  s.cursor(1, "text");
  s.clr();
  assert.equal(s.items[1].text, "", "CLR clears message 1's text, not restores message 0's into it");
  s.clr();
  assert.equal(s.items[1].text, "CD", "CLR again restores message 1's own text");
  s.clr();
  s.ent(T0); // the cleared line's ENT clears message 1's time, its own
  assert.deepEqual(s.items[1], { text: "", type: "One-time", timer: 0, at: null, due: null });
  assert.equal(s.items[0].type, "One-time");
  assert.equal(s.items[0].timer, 30 * 60, "message 0's time untouched");
});

test("H3-02 AUX - UTILITY: CLR then ENT on another message, through the MFD's keys, on both profiles", () => {
  for (const [name, profile] of PROFILES) {
    const c = new MfdController({ now: () => T0, later: () => () => {} }, profile);
    c.go("AuxPageGroup", "Utility");
    const page = c.current;
    const K = (control, value = 1) => c.input({ control, value });
    page.sched.items[0].text = "AB";
    page.sched.items[1] = { text: "CD", type: "Periodic", timer: 1200, at: null, due: T0 + 20 * MIN };
    const before = structuredClone(page.sched.items[1]);
    K("FMS_CRSR");
    for (let n = 0; n < 20 && !page.view().sched; n++) K("FMS_OUTER");
    assert.deepEqual(page.view().sched && [page.view().sched.i, page.view().sched.f], [0, "text"], name);
    K("CLR");
    assert.equal(page.view().reminders[0].text, "", `${name}: CLR clears message 0`);
    for (let n = 0; n < 3; n++) K("FMS_OUTER");
    assert.deepEqual([page.view().sched.i, page.view().sched.f], [1, "text"], name);
    K("ENT");
    assert.deepEqual(page.sched.items[1], before, `${name}: ENT on message 1 leaves it`);
    assert.equal(page.view().sched.f, "type", `${name}: ENT moves on`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-03. Nav III pp.576-578: ENT on the last item puts the cursor on GO TO NEXT CHECKLIST? (ENT there advances to the
// next checklist). "Accessing emergency procedures" (p.577): press EMERGCY, then "Press the ENT Key or CHECK Softkey to
// check the selected emergency checklist item ... The next line item is automatically highlighted". So EMERGCY opens
// the emergency checklist with its first item selected, wherever the cursor was. The NXi shares the page (its key reads
// Emergency, mfd-profile.ts), so both profiles are run.
const items = (n) => Array.from({ length: n }, (_, i) => ({ name: `ITEM ${i}`, value: "SET" }));
const CHECKLISTS = [
  { group: "NORMAL", name: "Before Start", items: items(2) },
  { group: "NORMAL", name: "Takeoff", items: items(2) },
  { group: "EMERGENCY", name: "Engine Fire", items: items(3) },
  { group: "EMERGENCY", name: "Ditching", items: items(2) },
];

function checklistPage(profile) {
  const c = new MfdController({ later: () => () => {} }, profile);
  c.set({ checklists: CHECKLISTS });
  c.go("LstPageGroup", "Checklist");
  const K = (control, value = 1) => c.input({ control, value });
  K("FMS_CRSR");
  return { c, K, view: () => c.current.view() };
}

test("H3-03 checklist: EMERGCY with the cursor on NEXT CHECKLIST opens the emergency checklist on its first item", () => {
  for (const [name, profile] of PROFILES) for (const reach of ["ENT", "FMS knob"]) {
    const { c, K, view } = checklistPage(profile);
    if (reach === "ENT") { K("ENT"); K("ENT"); } // checks both items, then the cursor goes to NEXT
    else { K("FMS_INNER"); K("FMS_INNER"); } // scrolls past the last item to NEXT
    assert.equal(view().next, true, `${name} ${reach}: on GO TO NEXT CHECKLIST?`);
    K("SOFTKEY", 12); // EMERGCY (Classic), Emergency (NXi)
    let v = view();
    assert.equal(v.list.name, "Engine Fire", `${name} ${reach}`);
    assert.deepEqual([v.sel, v.next], [0, false], `${name} ${reach}: the cursor is on the first item, not NEXT`);
    assert.match(c.softkeys()[5].label, /^check$/i, `${name} ${reach}: CHECK, not UNCHECK`);
    K("ENT");
    v = view();
    assert.equal(v.list.name, "Engine Fire", `${name} ${reach}: ENT checks the item, it does not go to the next checklist`);
    assert.deepEqual([v.ticks, v.sel, v.next], [[true, false, false], 1, false], `${name} ${reach}: item 0 checked, item 1 next`);
    K("ENT"); K("ENT");
    assert.deepEqual([view().list.name, view().next], ["Engine Fire", true], `${name} ${reach}: the last ENT offers the next checklist`);
    K("ENT");
    assert.deepEqual([view().list.name, view().sel, view().next], ["Ditching", 0, false], `${name} ${reach}: then ENT goes to it`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-05. NXi p.71: "Green bands on the instruments indicate normal ranges of operation; amber and red bands indicate
// caution and warning, respectively. White or uncolored bands indicate areas outside of normal operation". A reading
// takes its band's color. The bands are the 172S markings src/nxi/mfd-draw.ts documents (GAUGES_172S), each closed at
// both ends, so a reading exactly at a band's top is still in that band: 5.0 gal reads yellow (the yellow arc runs 2 to
// 5), 20 psi red (red 0 to 20), full tanks green and 2700 RPM green (the green arc ends at the red line). Past a band's
// top it takes the next band, or white where none is marked. Every band edge, both sides, is listed here as a literal,
// not read back from the table, so a changed band is caught as well as a changed comparison.
const G = "#00ff00", Y = "#ffff00", R = "#ff0000", W = "#ffffff";
const EDGES = {
  rpm: [[0, W], [2099.9, W], [2100, G], [2400, G], [2700, G]],
  egt: [[1100, W], [1400, W], [1700, W]],
  ffl: [[0, G], [6, G], [12, G], [12.1, W], [20, W]],
  oilPsi: [[0, R], [10, R], [20, R], [20.1, Y], [35, Y], [50, Y], [50.1, G], [70, G], [90, G], [90.1, Y], [115, Y]],
  oilF: [[75, W], [99.9, W], [100, G], [200, G], [245, G], [245.1, R], [250, R]],
  amps: [[0, G], [30, G], [55, G], [55.1, R], [60, R]],
  volts: [[20, R], [24, R], [24.1, G], [28, G], [32, G], [32.1, R], [34, R]],
  battAmps: [[-40, G], [0, G], [40, G]],
  fuel: [[0, R], [1, R], [2, R], [2.1, Y], [4, Y], [5, Y], [5.1, G], [15, G], [26, G]],
};

test("H3-05 NXi engine strip: every band edge, both sides, takes the right color", () => {
  assert.deepEqual(Object.keys(EDGES).sort(), Object.keys(GAUGES_172S).sort(), "every gauge is covered");
  for (const [gauge, cases] of Object.entries(EDGES))
    for (const [v, ink] of cases) assert.equal(bandInk(v, GAUGES_172S[gauge].bands), ink, `${gauge} ${v}`);
});

// The readout's fill, found by its font size and text (dial 30, bar 15, text row 16, fuel 18).
function readout(svg, size, text) {
  const m = [...svg.matchAll(/<text [^>]*font-size="(\d+)" style="fill:([^"]+)"[^>]*>([^<]*)<\/text>/g)].filter((x) => x[1] === String(size) && x[3] === text);
  assert.equal(m.length, 1, `one ${size} px readout ${text}`);
  return m[0][2];
}

test("H3-05 NXi engine strip: the drawn readouts at the band tops, and just past them", () => {
  const strip = (e) => eisStrip({ rpm: 2400, egt: 1400, fuelFlow: 8, oilPsi: 70, oilF: 200, amps: 30, volts: 28, battAmps: 5, fuel: [15, 15], ...e });
  let s = strip({ rpm: 2700, fuelFlow: 12, oilPsi: 20, oilF: 245, amps: 55, volts: 24, fuel: [5, 26] });
  assert.equal(readout(s, 30, "2700"), G, "2700 RPM");
  assert.equal(readout(s, 15, "12.0"), G, "12 GPH");
  assert.equal(readout(s, 15, "20.0"), R, "20 psi"); // oil pressure to a tenth (NXi Figure 3-3: 72.6; SEM-E2)
  assert.equal(readout(s, 15, "245"), G, "245 F");
  assert.equal(readout(s, 15, "55"), G, "55 A");
  assert.equal(readout(s, 16, "24.0"), R, "24 V");
  assert.equal(readout(s, 18, "5"), Y, "5 gal left");
  assert.equal(readout(s, 18, "26"), G, "26 gal right, full");
  s = strip({ oilPsi: 50, volts: 32, fuel: [2, 0] });
  assert.equal(readout(s, 15, "50.0"), Y, "50 psi");
  assert.equal(readout(s, 16, "32.0"), G, "32 V");
  assert.equal(readout(s, 18, "2"), R, "2 gal");
  assert.equal(readout(s, 18, "0"), R, "0 gal");
  s = strip({ fuelFlow: 12.4, oilPsi: 90.4, volts: 32.4, fuel: [5.4, 2.4] });
  assert.equal(readout(s, 15, "12.4"), W, "12.4 GPH, past the green");
  assert.equal(readout(s, 15, "90.4"), Y, "90.4 psi, past the green");
  assert.equal(readout(s, 16, "32.4"), R, "32.4 V");
  assert.equal(readout(s, 18, "5"), G, "5.4 gal");
  assert.equal(readout(s, 18, "2"), Y, "2.4 gal");
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-08. Nav III p.137 and NXi p.119: the inset map is a small version of the navigation map, removed with OFF (Classic)
// or Map Off (NXi). Nav III p.146 and NXi p.126: the joystick push shows the map pointer; pushed again it removes it and
// "recenter[s] the map on the aircraft's current position". README, Joystick push: pan mode ends on a second push, a
// page change, or 60 s without input. Removing the inset removes the map pan mode works on, so it ends pan mode: the
// inset comes back centered on the aircraft, with no pointer, even within the 60 s.
const HERE = { lat: 33.43, lon: -112.01 };

function pfdWith(profile) {
  const c = clock();
  const pfd = new PfdController({ startup: 0, now: c.now, later: c.later }, profile);
  pfd.set(HERE);
  const S = (n) => pfd.input({ control: "SOFTKEY", value: n });
  const K = (control, value = 1) => pfd.input({ control, value });
  return { pfd, c, S, K };
}

const INSET = {
  // [what, turn the inset on, turn it off]
  Classic: [[undefined, (S) => S(2), (S) => S(1)]], // INSET; OFF
  NXi: [
    [NXI, (S, pfd) => { pfd.go("top"); S(2); S(1); S(2); }, (S) => S(1)], // Map/HSI, Layout, Inset Map; Map Off
    [NXI, (S, pfd) => { pfd.go("top"); S(2); S(1); S(2); }, (S) => S(3)], // ... HSI Map takes the inset's place
  ],
};

test("H3-08 PFD inset map: off and on again while panning reopens it centered on the aircraft, not panned", () => {
  for (const [name, ways] of Object.entries(INSET)) for (const [profile, on, off] of ways) {
    const { pfd, c, S, K } = pfdWith(profile);
    on(S, pfd);
    assert.equal(pfd.insetView().on, true, name);
    K("JOYSTICK_PRESS");
    K("JOYSTICK_HORIZONTAL", 3);
    K("JOYSTICK_VERTICAL", -2);
    const panned = pfd.insetView().pan;
    assert.ok(panned && (panned.x !== 0 || panned.y !== 0), `${name}: the pointer moved`);
    c.run(10_000);
    assert.ok(pfd.insetView().pan, `${name}: still panning with the inset on (the control)`);
    off(S, pfd);
    assert.equal(pfd.insetView().on, false, name);
    c.run(10_000); // 20 s in all: within pan mode's minute
    const moved = { lat: 33.5, lon: -111.9 };
    pfd.set(moved);
    on(S, pfd);
    const v = pfd.insetView();
    assert.equal(v.on, true, name);
    assert.equal(v.pan, null, `${name}: reopened panned`);
    assert.equal(v.info, null, `${name}: no pointer info bar`);
    K("JOYSTICK_HORIZONTAL", 2);
    assert.equal(pfd.insetView().pan, null, `${name}: the joystick does not move a pointer that is gone`);
    K("JOYSTICK_PRESS");
    const p = pfd.insetView().pan;
    assert.deepEqual([p.x, p.y, p.center.lat, p.center.lon], [0, 0, moved.lat, moved.lon], `${name}: a new pan starts on the aircraft`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-09 (NXi). NXi p.56: the DME Information Window shows "the DME label, tuning mode (NAV1, NAV2, or HOLD), frequency,
// and distance". NXi p.106: "NAV1 - Pairs the DME frequency from the selected NAV1 frequency. NAV2 - Pairs the DME
// frequency from the selected NAV2 frequency", and "only the VHF NAV frequency is shown". So the frequency is the
// active frequency of the radio DME TUNING names, as the distance is. The Classic half is a browser case.
const RADIOS = {
  nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" },
  com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122 },
};

function nxiScreen() {
  const c = clock();
  const p = Object.create(NxiPfd.prototype);
  p.options = {};
  p.c = new PfdController({ startup: 0, now: c.now, later: c.later }, NXI);
  const S = (n) => p.c.input({ control: "SOFTKEY", value: n });
  const K = (control, value = 1) => p.c.input({ control, value });
  return { pfd: p.c, c, S, K, svg: () => drawPfd(p.view()) };
}

/** The DME window's drawn source, frequency and distance. */
function dmeWindow(svg) {
  const g = svg.match(/<g data-nxi="dme">(.*?)<\/g>/s);
  assert.ok(g, "the DME window is drawn");
  return [...g[1].matchAll(/>([^<>]+)</g)].map((m) => m[1]).join(" ");
}

test("H3-09 NXi DME window: the frequency follows DME TUNING, NAV1 or NAV2, and that radio's active frequency", () => {
  const { pfd, S, K, svg } = nxiScreen();
  pfd.set({ radios: RADIOS, bearings: { NAV1: { id: "ABC", bearing: 40, distance: 8.2 }, NAV2: { id: "XYZ", bearing: 200, distance: 23.4 } } });
  S(4); S(3); pfd.go("top"); // PFD Opt > DME shows the window
  let w = dmeWindow(svg());
  assert.match(w, /NAV1/);
  assert.match(w, /113\.90/);
  assert.match(w, /8\.2/);
  assert.doesNotMatch(w, /112\.30|23\.4/);
  S(7); // DME: the tuning window
  K("FMS_INNER"); // NAV2
  assert.equal(pfd.ui.dmeSource, "NAV2");
  w = dmeWindow(svg());
  assert.match(w, /NAV2/);
  assert.match(w, /112\.30/, "NAV2's frequency");
  assert.match(w, /23\.4/, "NAV2's distance");
  assert.doesNotMatch(w, /113\.90|8\.2/, "nothing of NAV1's");
  assert.doesNotMatch(w, /108\.20/, "the active frequency, not the standby");
  pfd.set({ radios: { ...RADIOS, nav2: { active: 115.6, standby: 112.3, id: "QRS" } } }); // NAV2 swapped
  assert.match(dmeWindow(svg()), /115\.60/, "follows NAV2's new active frequency");
  K("FMS_INNER"); // back to NAV1
  w = dmeWindow(svg());
  assert.match(w, /NAV1/);
  assert.match(w, /113\.90/);
  assert.doesNotMatch(w, /115\.60/);
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-12 (NXi). NXi p.64: the generic timer's field is HH:MM:SS (and Nav III p.41: the timer counts "from a specified time
// (HH:MM:SS)"). Past an hour the minutes run 00 to 59 again: 1 h 5 min reads 1:05:00, never 0:65:00 or 1:65:00. Hours are
// accepted with or without a leading zero; minutes and seconds are two digits. Both the Tmr/Ref window and the timer box
// are checked. The Classic half is a browser case.
const HMS = (h, m, s) => new RegExp(`>0?${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}<`, "g");
// The LCL clock under the timer reads the fake clock as local time: on a UTC machine it reads 00:59:59 too, so it is dropped.
const noLcl = (out) => out.replace(/(>LCL<\/text>\s*<text[^>]*>)[^<]*/, "$1");

test("H3-12 NXi timer: past an hour the minutes wrap, set by the knob and counting up", () => {
  const { pfd, c, S, K, svg } = nxiScreen();
  S(10); // Tmr/Ref
  assert.equal(pfd.windowView().kind, "TMR/REF");
  for (let n = 0; n < 9 && pfd.windowView().field !== "time"; n++) K("FMS_OUTER");
  for (let n = 0; n < 65; n++) K("FMS_INNER"); // 65 minutes
  assert.equal(pfd.timerValue(), 65 * 60);
  let out = noLcl(svg());
  assert.equal(out.match(HMS(1, 5, 0))?.length, 2, "window and timer box read 1:05:00");
  assert.doesNotMatch(out, />0?[01]:65:00</);
  for (let n = 0; n < 65; n++) K("FMS_INNER", -1); // back to zero
  for (let n = 0; n < 9 && pfd.windowView().field !== "action"; n++) K("FMS_OUTER");
  K("ENT"); // START?, counting up
  for (const [sec, h, m, s] of [[3599, 0, 59, 59], [3600, 1, 0, 0], [3725, 1, 2, 5], [7322, 2, 2, 2], [36000 + 59 * 60 + 1, 10, 59, 1]]) {
    c.run(sec * 1000 - c.now());
    assert.equal(noLcl(svg()).match(HMS(h, m, s))?.length, 2, `${sec} s reads ${h}:${m}:${s}`);
  }
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-13. The FAA CIFP is ARINC 424-18 (parseCifp's header). Its Altitude Description (5.29, column 83) "B" is "At or above
// to at or below": Altitude (1), columns 85 to 89, holds the upper altitude (at or below) and Altitude (2), columns 90 to
// 94, the lower (at or above), as on a chart's window of 5000 over 3000. ProcLeg.alt (src/nav.ts) carries one altitude
// with "+" at or above, "-" at or below, "" at; for a window the parser gives its floor, Altitude (2) with "+". So 5000
// over 3000 is "3000+", never "5000+" (the upper altitude as a floor) or "5000" / "5000-". The others are read from
// Altitude (1): "+", "-", and blank for at.
// The KPHX ILS RWY 08 records in navdata.test.mjs, with JAMIL's constraint given in each form.
const FIXES = `
SUSAP KPHXK2CILIKE K20    R     N33262696W112170867                       E0097     NAR           ILIKE                    878052605
SUSAP KPHXK2CJAMIL K20    C     N33262719W112125126                       E0097     NAR           JAMIL                    878072605
SUSAP KPHXK2CWAZUP K20    C     N33262727W112083386                       E0097     NAR           WAZUP                    878732605`;
const IF = "SUSAP KPHXK2FI08   I      010ILIKEK2PC0E  I    IF ISYQK2      25810149        PI  J 050000300018000                 0 NS   887272201";
const JAMIL = "SUSAP KPHXK2FI08   I      011JAMILK2PC0E       CF ISYQK2      2581011307800036PI  + 04000                           0 NS   887282201";
const FAF = "SUSAP KPHXK2FI08   I      020WAZUPK2PC0E  F    CF ISYQK2      2581007707800036PI  H 0300003000            PXR   K2D 0 NS   887292201";
/** JAMIL's record with column 83 `desc`, Altitude (1) `a1` and Altitude (2) `a2` (5 columns each). */
const jamil = (desc, a1, a2) => JAMIL.slice(0, 82) + desc + JAMIL[83] + a1.padEnd(5) + a2.padEnd(5) + JAMIL.slice(94);

test("H3-13 CIFP: a 'between' (B) constraint gives its floor, Altitude (2), as at or above", () => {
  assert.equal(jamil("+", "04000", "").length, JAMIL.length);
  assert.equal(jamil("+", "04000", ""), JAMIL, "the splice rebuilds the published record");
  for (const [desc, a1, a2, want] of [
    ["B", "05000", "03000", "3000+"],
    ["B", "04000", "03500", "3500+"],
    ["B", "FL190", "12000", "12000+"],
    ["B", "FL230", "FL190", "19000+"],
    ["+", "04000", "", "4000+"],
    ["-", "06000", "", "6000-"],
    [" ", "04000", "", "4000"],
  ]) {
    const [[, , , legs]] = parseCifp([FIXES, IF, jamil(desc, a1, a2), FAF].join("\n"));
    assert.deepEqual(legs.map((l) => [l[0], l[4]]), [["ILIKE", "5000"], ["JAMIL", want], ["WAZUP", "3000"]], `${desc} ${a1} ${a2}`);
  }
});

test("H3-13 CIFP: the B floor reaches the procedure the units load", () => {
  const [p] = parseCifp([FIXES, IF, jamil("B", "05000", "03000"), FAF].join("\n"));
  const nasr = { cycle: "2026-10-29", navaids: [], fixes: [], stations: [], airports: [["PHX", "KPHX", "PHOENIX SKY HARBOR INTL", 33.43, -112.01, [], 1135, [], "PHOENIX", "AZ", ""]], airways: [], airspace: [] };
  const out = near(nasr, { cycle: "2611", procedures: [p] }, 33.43, -112.01, 40);
  const proc = out.procedures.find((x) => x.airport === "KPHX");
  assert.ok(proc, "the approach is kept");
  assert.equal(proc.legs.find((l) => l.fix === "JAMIL").alt, "3000+");
});

// ---------------------------------------------------------------------------------------------------------------------
// H3-15. Nav III p.416 ("Displaying traffic on the Traffic Map Page": select the page with the FMS knobs, then press the
// OPERATE Softkey) and p.417 (ALT MODE shows ABOVE, NORMAL, BELOW, UNREST; BACK returns to the Traffic Page's keys);
// NXi p.318 the same with ALT Mode and Back. Arriving on the Traffic Map Page shows its own keys, OPERATE among them,
// however it was left: leaving with ALT MODE up and coming back shows the page's top keys, not ALT MODE's.
const TOP = { Classic: ["STANDBY", "OPERATE", "ALT MODE"], NXi: ["Standby", "Operate", "ALT Mode"] };
const ALT = { Classic: ["ABOVE", "NORMAL", "BELOW", "UNREST"], NXi: ["Above", "Normal", "Below", "Unrest"] };

test("H3-15 traffic map: leaving with ALT MODE up and returning shows the page's top softkeys", () => {
  for (const [name, profile] of PROFILES) for (const leave of ["next page", "another group", "go"]) {
    const c = new MfdController({ later: () => () => {} }, profile);
    const K = (control, value = 1) => c.input({ control, value });
    const labels = () => c.softkeys().map((k) => k.label);
    c.go("MapPageGroup", "TrafficMap");
    assert.equal(c.current.name, "TrafficMap");
    for (const l of TOP[name]) assert.ok(labels().includes(l), `${name}: ${l} on arrival`);
    c.softkeys().find((k) => k.label === TOP[name][2]).act();
    for (const l of ALT[name]) assert.ok(labels().includes(l), `${name}: ALT MODE shows ${l}`);
    c.softkeys().find((k) => k.label === ALT[name][0]).act(); // ABOVE
    if (leave === "next page") { K("FMS_INNER", 1); c.go("MapPageGroup", "TrafficMap"); }
    else if (leave === "another group") { c.go("AuxPageGroup", "Utility"); K("FMS_OUTER", -1); c.go("MapPageGroup", "TrafficMap"); }
    else { c.go("MapPageGroup", "NavigationMap"); c.go("MapPageGroup", "TrafficMap"); }
    assert.equal(c.current.name, "TrafficMap", `${name} ${leave}`);
    const back = labels();
    for (const l of TOP[name]) assert.ok(back.includes(l), `${name} ${leave}: ${l} on returning (got ${back})`);
    for (const l of ALT[name]) assert.ok(!back.includes(l), `${name} ${leave}: ${l} gone on returning`);
  }
});
