// PfdController without a display: softkey paths, XPDR code entry, DIRECT TO, CLR's order and the profile, on a clock
// run by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { CLASSIC } from "../dist/profiles/classic.js";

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

function make(profile) {
  const c = clock();
  const changes = [];
  const pfd = new PfdController({ startup: 0, now: c.now, later: c.later, onChange: (p) => changes.push(p) }, profile);
  pfd.set({});
  const S = (n) => pfd.input({ control: "SOFTKEY", value: n });
  const K = (control, value = 1) => pfd.input({ control, value });
  const labels = () => pfd.softkeys().map((k) => k.label);
  return { pfd, c, changes, S, K, labels };
}

const points = [{ id: "KAAA", type: "APT", lat: 33.4, lon: -112 }, { id: "ABC", type: "VOR", lat: 33.5, lon: -111.85 }];
const airports = [{ id: "KAAA", name: "Demo Field", lat: 33.4, lon: -112, elev: 1200, runways: [], freqs: [] }];

test("a second PFD can restart IDENT, even if it is removed before the 18 s ends", () => {
  const c = clock();
  const primary = new PfdController({ startup: 0, now: c.now, later: c.later });
  const backup = new PfdController({ startup: 0, now: c.now, later: c.later, onChange: (p) => primary.set(p) });
  primary.ident();
  c.run(5000);
  backup.set({ xpdr: { ...primary.state.xpdr } });
  backup.ident();
  backup.destroy();
  c.run(13001);
  assert.equal(primary.xpdrView().mode, "IDNT");
  c.run(4999);
  assert.deepEqual(primary.state.xpdr, { mode: "ALT", code: "1200", ident: false });
});

test("joining a shared IDENT uses its remaining time, even across code edits and host echoes", () => {
  const { pfd, c, changes } = make();
  const backup = new PfdController({ startup: 0, now: c.now, later: c.later });
  backup.ident();
  const saved = { ...backup.state.xpdr };
  backup.destroy();
  c.run(9000);
  pfd.set({ xpdr: { ...saved } });
  c.run(4000);
  pfd.xpdrSet({ code: "5172" });
  pfd.set({ xpdr: { ...pfd.state.xpdr } });
  c.run(4999);
  assert.equal(pfd.xpdrView().mode, "IDNT");
  c.run(1);
  assert.equal(pfd.state.xpdr.ident, false);
  assert.equal(changes.at(-1).xpdr.code, "5172");
  pfd.set({ xpdr: saved });
  assert.equal(pfd.state.xpdr.ident, false, "a late mount never revives an expired IDNT");
});

test("closing ALERTS tells the scheduler only about acknowledged host messages", () => {
  for (const exit of [{control:"SOFTKEY", value:12}, {control:"CLR", value:1}, {control:"DTO", value:1}]) {
    const closed = [];
    const c = new PfdController({ startup: 0, onAlertsClosed: messages => {
      closed.push(messages);
      c.set({ alerts: [] }); // synchronous host update
    } });
    const press = () => c.input({ control: "SOFTKEY", value: 12 });
    c.ui.timerExpired = true;
    c.set({ alerts: ["OIL", "OIL", "FUEL"] });
    press();
    c.set({ alerts: ["OIL", "FUEL", "CHECK"] });
    assert.deepEqual(closed, []);
    if (exit.control === "SOFTKEY") press(); // acknowledge the new one first
    c.input(exit);
    assert.deepEqual(closed, [exit.control === "SOFTKEY" ? ["OIL", "FUEL", "CHECK"] : ["OIL", "FUEL"]]);
    assert.equal(c.alertList().length, 1, "the timer's message stays on the PFD");
    c.set({});
    assert.equal(closed.length, 1);
  }
});

test("a stopped timer can select DN while it is still zero", () => {
  const { pfd, S, K } = make();
  S(10); K("FMS_OUTER"); K("FMS_INNER");
  assert.equal(pfd.windowView().up, false, "enter the direction first");
  K("FMS_OUTER", -1);
  for (let i = 0; i < 5; i++) K("FMS_INNER");
  assert.equal(pfd.windowView().time, 300);
  assert.equal(pfd.windowView().up, false);
});

test("missing numeric sensor data fails only its own instrument and recovers with the aircraft", () => {
  const pfd = new PfdController({ startup: 0 });
  for (const [field, flag] of Object.entries({ pitch: "attitude", roll: "attitude", ias: "airspeed", alt: "altitude", vsi: "vsi", heading: "heading" })) {
    pfd.set({ [field]: NaN });
    assert.deepEqual(pfd.failed(), { [flag]: true });
    pfd.set({ [field]: 0 });
    assert.deepEqual(pfd.failed(), {});
  }
  pfd.set({ failed: { attitude: true }, pitch: 70 });
  assert.equal(pfd.ua, false, "a flagged attitude cannot trigger unusual attitude declutter");
  pfd.set({ failed: {} });
  assert.equal(pfd.ua, true);
  pfd.destroy();
});

test("softkeys: the top menu, PFD and back, INSET and OFF, WIND's options", () => {
  const { pfd, S, labels } = make();
  assert.deepEqual(labels(), ["", "INSET", "", "PFD", "OBS", "CDI", "DME", "XPDR", "IDENT", "TMR/REF", "NRST", "ALERTS"]);
  assert.equal(pfd.softkeys()[4].dim, true, "OBS is dim with no flight plan");
  S(4);
  assert.equal(pfd.ui.menu, "pfd");
  assert.equal(labels()[0], "SYN VIS");
  S(3); // WIND
  S(4); // OPTN2
  assert.equal(pfd.ui.wind, 2);
  assert.equal(pfd.softkeys()[3].lit, true);
  S(11); // back to PFD
  S(11); // back to the top
  assert.equal(pfd.ui.menu, "top");
  S(2); // INSET
  assert.equal(pfd.ui.inset, true);
  assert.equal(pfd.insetView().on, true);
  S(1); // OFF
  assert.deepEqual([pfd.ui.inset, pfd.ui.menu], [false, "top"]);
});

test("softkeys: CDI cycles and reports; a window key lights while its window is open", () => {
  const { pfd, S, changes } = make();
  S(6);
  assert.deepEqual(changes.at(-1), { cdiSource: "NAV2" });
  S(11); // NRST
  assert.equal(pfd.ui.window, "NRST");
  assert.equal(pfd.softkeys()[10].lit, true);
  assert.equal(pfd.windowView().kind, "NRST");
  S(11);
  assert.equal(pfd.ui.window, null);
});

test("XPDR: CODE takes four digits, sets the code and goes back to the top menu; the readout holds 2 s", () => {
  const { pfd, S, c, changes } = make();
  S(8); // XPDR
  S(3); // STBY
  assert.deepEqual(changes.at(-1), { xpdr: { mode: "STBY", code: "1200", ident: false } });
  S(8); // CODE
  assert.equal(pfd.ui.menu, "code");
  S(5); // 4
  S(6); // 5
  assert.deepEqual(pfd.xpdrView(), { mode: "STBY", white: true, code: "45  " });
  S(3); // 2
  S(2); // 1
  assert.equal(pfd.ui.menu, "top");
  assert.equal(pfd.state.xpdr.code, "4521");
  assert.equal(pfd.xpdrView().code, "4521");
  pfd.set({ xpdr: { ...pfd.state.xpdr, code: "7000" } }); // the host's code, held off for 2 s
  assert.equal(pfd.xpdrView().code, "4521");
  c.run(2001);
  assert.equal(pfd.xpdrView().code, "7000");
});

test("XPDR: BKSP on nothing and BACK cancel; entry times out 10 s after the last key; IDENT for 18 s", () => {
  const { pfd, S, c } = make();
  S(8);
  S(8); // CODE
  S(10); // BKSP with nothing typed
  assert.deepEqual([pfd.ui.menu, pfd.ui.xpdrEdit], ["xpdr", null]);
  S(8);
  S(2); // 1
  c.run(10000);
  assert.equal(pfd.tick(), false);
  c.run(1);
  assert.equal(pfd.tick(), true);
  assert.deepEqual([pfd.ui.menu, pfd.ui.xpdrEdit], ["top", null]);
  S(9); // IDENT
  assert.equal(pfd.xpdrView().mode, "IDNT");
  c.run(18000);
  assert.equal(pfd.state.xpdr.ident, false);
});

test("DTO: opens on the active waypoint; ENT to ACTIVATE?, ENT flies direct", () => {
  const { pfd, K, changes } = make();
  pfd.set({ points, airports, route: ["ABC", "KAAA"], activeLeg: 1, lat: 33.42, lon: -112.02 });
  K("DTO");
  const v = pfd.windowView();
  assert.equal(v.kind, "DTO");
  assert.equal(v.id, "KAAA");
  assert.equal(v.act, true);
  assert.ok(v.dis > 0 && v.crs !== null);
  K("ENT");
  assert.equal(pfd.ui.window, null);
  assert.ok(changes.at(-1).directFrom, "a direct-to from the aircraft");
});

test("DTO: an identifier spelled on the keyboard, ENT takes it, ENT again activates", () => {
  const { pfd, K } = make();
  pfd.set({ points, airports });
  K("DTO");
  assert.equal(pfd.windowView().id, null);
  for (const ch of "KAAA") K("CHAR", ch.charCodeAt(0));
  assert.equal(pfd.windowView().id, "KAAA_");
  K("ENT");
  assert.deepEqual(pfd.ui.dto, { id: "KAAA", act: true });
  K("ENT");
  assert.equal(pfd.ui.window, null);
  assert.equal(pfd.state.directFrom !== null, true);
});

test("CLR: the open window answers first, then XPDR code entry, then the window closes", () => {
  const { pfd, S, K } = make();
  pfd.set({ points, airports });
  S(8);
  S(8); // CODE
  S(2); // 1
  K("DTO");
  K("CHAR", "K".charCodeAt(0)); // spelling in DIRECT TO
  K("CLR");
  assert.equal(pfd.ui.window, "DTO", "the spelling is cancelled, the window stays");
  assert.equal(pfd.ui.xpdrEdit, "1", "code entry untouched");
  K("CLR");
  assert.deepEqual([pfd.ui.window, pfd.ui.xpdrEdit, pfd.ui.menu], ["DTO", null, "xpdr"]);
  K("CLR");
  assert.equal(pfd.ui.window, null);
});

test("CLR: NRST's airport information goes back to the list, then the window closes", () => {
  const { pfd, S, K } = make();
  pfd.set({ airports, lat: 33.42, lon: -112.02 });
  S(11);
  K("ENT");
  assert.equal(pfd.windowView().info, true);
  K("CLR");
  assert.deepEqual([pfd.ui.window, pfd.ui.nrstInfo], ["NRST", false]);
  K("CLR");
  assert.equal(pfd.ui.window, null);
});

test("unusual attitude: the top menu with its map and window keys dim; windows other than ALERTS and DME hide", () => {
  const { pfd, S } = make();
  S(10); // TMR/REF
  S(4); // PFD menu
  pfd.set({ pitch: 40 });
  assert.equal(pfd.ua, true);
  assert.deepEqual(pfd.softkeys().filter((k) => k.dim).map((k) => k.label), ["INSET", "PFD", "OBS", "XPDR", "IDENT", "TMR/REF", "NRST"]);
  assert.equal(pfd.windowView(), null);
  pfd.set({ pitch: 0 });
  assert.equal(pfd.ui.menu, "pfd", "the submenu comes back");
  assert.equal(pfd.windowView().kind, "TMR/REF");
});

test("a profile: its own menus, and no window it does not list", () => {
  const own = {
    windows: CLASSIC.windows.filter((w) => w !== "PROC" && w !== "SETUP"),
    menus: { ...CLASSIC.menus, top: (c) => [{ label: "ONE", act: () => c.openWindow("PROC") }, { label: "TWO", act: () => c.openWindow("NRST") }] },
  };
  const { pfd, S, K, labels } = make(own);
  assert.deepEqual(labels(), ["ONE", "TWO"]);
  S(1);
  K("PROC");
  K("MENU");
  assert.equal(pfd.ui.window, null);
  S(2);
  assert.equal(pfd.ui.window, "NRST");
});

test("start-up: attitude and heading invalid until the AHRS aligns, reported once", () => {
  const c = clock();
  const changes = [];
  const pfd = new PfdController({ startup: 45, now: c.now, later: c.later, onChange: (p) => changes.push(p) });
  assert.deepEqual(pfd.failed(), { attitude: true, heading: true, airspeed: true, altitude: true, vsi: true });
  c.run(5000);
  assert.deepEqual(pfd.failed(), { attitude: true, heading: true });
  c.run(40000);
  assert.equal(pfd.aligning, false);
  assert.deepEqual(changes, [{ aligning: false }]);
});

// Pilot's Guide p.57-58: the generic timer. Fields in TMR_FIELDS order: time, dir, action.
function tmr() {
  const m = make();
  m.S(10); // TMR/REF
  const view = () => m.pfd.windowView();
  const field = (to) => { while (view().field !== to) m.K("FMS_OUTER"); };
  return { ...m, view, field };
}

test("TMR/REF: a countdown stopped short of zero reads RESET?, which returns it to its starting time", () => {
  const { K, c, view, field } = tmr();
  field("time"); for (let i = 0; i < 5; i++) K("FMS_INNER"); // 5 minutes
  field("dir"); K("FMS_INNER"); // DN
  field("action");
  assert.deepEqual([view().time, view().up, view().action], [300, false, "START?"]);
  K("ENT");
  c.run(60_000);
  assert.equal(view().action, "STOP?");
  K("ENT");
  assert.deepEqual([view().time, view().up, view().action], [240, false, "RESET?"]);
  K("ENT");
  assert.deepEqual([view().time, view().up, view().action], [300, false, "START?"], "reset, not resumed");
});

test("TMR/REF: counting up, STOP? reads RESET?, which zeroes it; a starting time counts up from there", () => {
  const { K, c, view, field } = tmr();
  field("action");
  K("ENT");
  c.run(65_000);
  K("ENT");
  assert.deepEqual([view().time, view().action], [65, "RESET?"]);
  K("ENT");
  assert.deepEqual([view().time, view().action], [0, "START?"]);
  field("time"); K("FMS_INNER"); // 1 minute, UP
  field("action");
  assert.equal(view().action, "START?");
  K("ENT");
  c.run(10_000);
  assert.equal(view().time, 70);
});

test("TMR/REF: a late tick keeps the time counted up past zero; stopped then, it resets to zero", () => {
  const { pfd, K, c, view, field } = tmr();
  field("time"); K("FMS_INNER"); // 1 minute
  field("dir"); K("FMS_INNER"); // DN
  field("action");
  K("ENT");
  c.run(90_000);
  assert.deepEqual([view().time, view().up], [30, true], "before the tick");
  assert.equal(pfd.tick(), true);
  assert.deepEqual([view().time, view().up], [30, true]);
  assert.ok(pfd.alertList().some((a) => a.startsWith("TIMER EXPIRD")));
  c.run(5_000);
  K("ENT");
  assert.deepEqual([view().time, view().action], [35, "RESET?"]);
  K("ENT");
  assert.deepEqual([view().time, view().action], [0, "START?"], "it was counting up");
});

test("ALERTS: messages arriving while the window is open stay unread until the key is pressed, which keeps it open", () => {
  const { pfd, K, S, c, labels, field } = tmr();
  const key = () => pfd.softkeys()[11];
  pfd.set({ alerts: ["A"] });
  assert.equal(labels()[11], "ADVISORY");
  S(12);
  assert.deepEqual([pfd.ui.window, labels()[11]], ["ALERTS", "ALERTS"], "opening acknowledges");
  pfd.set({ alerts: ["A", "B"] });
  assert.deepEqual([pfd.ui.window, labels()[11]], ["ALERTS", "ADVISORY"]);
  S(12);
  assert.deepEqual([pfd.ui.window, labels()[11]], ["ALERTS", "ALERTS"], "acknowledged, the window stays");
  assert.equal(key().lit, true);
  S(12);
  assert.deepEqual([pfd.ui.window, labels()[11]], [null, "ALERTS"], "a second press closes it");
  // TIMER EXPIRD while the window is open: a countdown from one minute.
  S(10); field("time"); K("FMS_INNER"); field("dir"); K("FMS_INNER"); field("action"); K("ENT");
  S(12);
  assert.equal(pfd.ui.window, "ALERTS");
  c.run(61_000);
  pfd.tick();
  assert.deepEqual([pfd.ui.window, labels()[11]], ["ALERTS", "ADVISORY"]);
  S(12);
  assert.deepEqual([pfd.ui.window, labels()[11]], ["ALERTS", "ALERTS"]);
});

test("ALERTS: the same text posted again, so it shows twice, is unread", () => {
  const { pfd, S, labels } = make();
  pfd.set({ alerts: ["A"] });
  S(12);
  S(12);
  pfd.set({ alerts: ["A", "A"] });
  assert.equal(labels()[11], "ADVISORY");
  S(12);
  assert.equal(labels()[11], "ALERTS");
  pfd.set({ alerts: ["A"] });
  assert.equal(labels()[11], "ALERTS"); // a redraw, which forgets the copy removed
  pfd.set({ alerts: ["A", "A"] });
  assert.equal(labels()[11], "ADVISORY", "one copy removed is forgotten");
});
