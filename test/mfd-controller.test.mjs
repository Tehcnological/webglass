// MfdController without a display: the page groups with the FMS knob, a page's softkeys, the PAGE MENU, DIRECT TO and
// a NRST page's cursor, on a clock run by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MfdController } from "../dist/mfd-controller.js";
import { CLASSIC_MFD } from "../dist/profiles/classic.js";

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

const points = [
  { id: "KAAA", type: "APT", lat: 33.4, lon: -112 }, { id: "KBBB", type: "APT", lat: 33.6, lon: -112 },
  { id: "ABC", type: "VOR", lat: 33.5, lon: -111.85 },
];
const airports = [
  { id: "KAAA", name: "Demo Field", lat: 33.4, lon: -112, elev: 1200, runways: [], freqs: [], approaches: ["ILS RWY 36"] },
  { id: "KBBB", name: "Other Field", lat: 33.6, lon: -112, elev: 1500, runways: [], freqs: [], approaches: [] },
];

function make() {
  const c = clock();
  const changes = [];
  let draws = 0;
  const mfd = new MfdController({ now: c.now, later: c.later, onChange: (p) => changes.push(p), draw: () => draws++ });
  mfd.set({ points, airports, route: ["ABC", "KAAA"], activeLeg: 1, lat: 33.42, lon: -112.02 });
  const S = (n) => mfd.input({ control: "SOFTKEY", value: n });
  const K = (control, value = 1) => mfd.input({ control, value });
  const labels = () => mfd.softkeys().map((k) => k.label);
  const names = () => [mfd.profile.groups[mfd.ui.shown[0]].group, mfd.current.name];
  return { mfd, c, changes, S, K, labels, names, draws: () => draws };
}

test("page tuning ignores a duplicate active frequency and invalid values", () => {
  const sent = [];
  const m = new MfdController({ onChange: p => sent.push(p) });
  m.input({ control: "COM_TOGGLE", value: 1 });
  const r = m.state.radios;
  for (const f of [NaN, Infinity, -Infinity, r.com2.active]) m.tune(f);
  assert.equal(sent.length, 0);
  assert.equal(m.state.radios.com2.standby, r.com2.standby);
  m.tune(125.4);
  assert.deepEqual(m.state.radios.com2, { active: r.com2.active, standby: 125.4 });
  assert.equal(m.state.radios.com1, r.com1);
  m.destroy();
});

test("page groups: the FMS knob shows the page group window, steps it, and loads the page half a second later", () => {
  const { mfd, c, K, names, draws } = make();
  assert.deepEqual(names(), ["MapPageGroup", "NavigationMap"]);
  const before = draws();
  K("FMS_OUTER"); // the first click only shows the window
  assert.equal(mfd.pageGroupView().visible, true);
  assert.ok(draws() > before, "the window is drawn");
  assert.deepEqual([mfd.ui.group, mfd.ui.page], [0, 0]);
  K("FMS_OUTER");
  K("FMS_INNER");
  K("FMS_INNER");
  assert.deepEqual([mfd.ui.group, mfd.ui.page], [1, 2]);
  assert.deepEqual(names(), ["MapPageGroup", "NavigationMap"], "not loaded yet");
  c.run(500);
  assert.deepEqual(names(), ["WPTPageGroup", "NDBInfo"]);
  assert.equal(mfd.pageGroupView().visible, true, "the window stays a while");
  c.run(3000);
  assert.equal(mfd.pageGroupView().visible, false);
  K("FMS_OUTER", -1); // shows the window again
  K("FMS_OUTER", -1);
  K("FMS_OUTER", -1); // wraps to the last group
  K("FMS_INNER", -1); // and its last page
  c.run(500);
  assert.deepEqual(names(), ["NrstPageGroup", "NearestAirspaces"]);
  K("CLR_HOLD");
  assert.deepEqual(names(), ["MapPageGroup", "NavigationMap"]);
});

test("softkeys: ENGINE and MAP on the navigation map, MAP's menu and BACK, DCLTR, the profile's slots", () => {
  const { mfd, S, labels } = make();
  assert.deepEqual(labels(), ["ENGINE", "", "MAP", "", "", "", "", "", "", "DCLTR", "SHW CHRT", "CHKLIST"]);
  assert.equal(mfd.softkeys()[10].dim, true);
  S(10);
  assert.equal(mfd.ui.dcltr, 1);
  assert.equal(labels()[9], "DCLTR-1");
  S(3); // MAP
  assert.equal(mfd.ui.menu, "map");
  assert.equal(labels()[1], "PROFILE");
  S(2);
  assert.equal(mfd.ui.layers.PROFILE, true);
  assert.equal(mfd.softkeys()[1].lit, true);
  S(11); // BACK
  assert.equal(mfd.ui.menu, "top");
  S(1); // ENGINE
  assert.deepEqual(labels().slice(0, 3), ["ENGINE", "LEAN", "SYSTEM"]);
  S(11);
  S(12); // CHKLIST
  assert.equal(mfd.current.name, "Checklist");
  assert.deepEqual(labels(), ["SYSTEM", "", "", "", "", "CHECK", "", "", "", "", "EXIT", "EMERGCY"]);
  assert.equal(CLASSIC_MFD.groups.length, 6);
});

test("PAGE MENU: MENU opens it over the page, the FMS knob moves its cursor, ENT carries out the option, MENU closes it", () => {
  const { mfd, K } = make();
  K("MENU");
  const menu = mfd.windows.pageMenu;
  assert.equal(mfd.window, menu);
  assert.equal(mfd.base.name, "NavigationMap", "the map stays under the window");
  assert.equal(menu.title, "MAP - NAVIGATION MAP");
  let v = menu.view();
  assert.deepEqual(v.options.map((o) => o.label), ["Map Setup", "Declutter", "Measure Bearing/Distance", "Show Chart", "Show Profile View"]);
  assert.equal(v.options[3].enabled, false);
  assert.equal(v.at, 0);
  K("FMS_INNER");
  assert.equal(menu.view().at, 1);
  K("ENT"); // Declutter
  assert.equal(mfd.ui.dcltr, 1);
  assert.equal(mfd.window, null);
  K("MENU");
  K("FMS_INNER");
  K("FMS_INNER");
  K("FMS_INNER"); // skips the dim Show Chart
  assert.equal(menu.view().at, 4);
  K("MENU");
  assert.equal(mfd.window, null);
  K("MENU");
  K("ENT"); // Map Setup opens its window
  assert.equal(mfd.window, mfd.windows.mapSetup);
  K("FMS_CRSR");
  assert.equal(mfd.window, null);
});

test("DIRECT TO: opens on the active waypoint, ENT flies direct and reports it; CLR closes", () => {
  const { mfd, K, changes } = make();
  K("DTO");
  const dto = mfd.windows.directTo;
  assert.equal(mfd.window, dto);
  let v = dto.view();
  assert.equal(v.point.id, "KAAA");
  assert.equal(v.onActivate, true);
  assert.equal(v.airport.name, "Demo Field");
  assert.ok(v.dist > 0 && v.crs !== null);
  K("ENT");
  assert.equal(mfd.window, null);
  assert.deepEqual(changes.at(-1), { activeLeg: 1, directFrom: { lat: 33.42, lon: -112.02 }, vtf: false, susp: false });
  K("DTO");
  K("FMS_OUTER", -1); // back to the identifier
  for (const c of "ABC") mfd.input({ control: "CHAR", value: c.charCodeAt(0) });
  v = dto.view();
  assert.equal(v.entry.editing, true);
  assert.equal(v.entry.value, "ABC__");
  K("ENT");
  assert.equal(dto.view().point.id, "ABC");
  K("CLR");
  assert.equal(mfd.window, null);
});

test("NRST - NEAREST AIRPORTS: CRSR, the FMS knob moves the cursor, the view and DIRECT TO follow it", () => {
  const { mfd, K, labels } = make();
  mfd.go("NrstPageGroup", "NearestAirports");
  const page = mfd.current;
  assert.equal(page.name, "NearestAirports");
  assert.equal(mfd.base, page);
  assert.equal(page.navMap, "partial");
  let v = page.view();
  assert.deepEqual(v.list.map((n) => n.item.id), ["KAAA", "KBBB"]);
  assert.equal(v.sel, 0);
  assert.equal(v.crsr, false);
  assert.deepEqual(labels().slice(4, 9), ["APT", "RNWY", "FREQ", "APR", "LD APR"]);
  K("FMS_CRSR");
  assert.equal(page.view().crsr, true);
  assert.equal(mfd.softkeys()[4].lit, true, "APT is lit with the cursor on it");
  K("FMS_INNER");
  v = page.view();
  assert.equal(v.sel, 1);
  assert.equal(v.apt.id, "KBBB");
  K("FMS_INNER"); // stops at the end
  assert.equal(page.view().sel, 1);
  K("FMS_OUTER", -1);
  assert.equal(page.view().apt.id, "KAAA");
  K("DTO");
  assert.equal(mfd.windows.directTo.view().point.id, "KAAA");
  K("CLR");
  K("FMS_CRSR");
  assert.equal(page.view().crsr, false);
  K("FMS_INNER"); // with the cursor off, the knob goes to the page group window
  assert.equal(mfd.pageGroupView().visible, true);
});

// The page group window loads its page half a second after the last turn. A window opened in that half second
// opens over the selected page and the late load cannot close it.
for (const key of ["DTO", "MENU", "PROC"]) {
  test(`page groups: ${key} in the half second before the page loads opens over the selected page and stays open`, () => {
    const { mfd, c, K, names } = make();
    K("FMS_OUTER");
    K("FMS_OUTER"); // WPTPageGroup, AirportInfo
    K(key);
    const w = mfd.window;
    assert.ok(w, `${key} opened a window`);
    assert.deepEqual([mfd.profile.groups[mfd.ui.shown[0]].group, mfd.groupPage.name], ["WPTPageGroup", "AirportInfo"]);
    assert.equal(mfd.pageGroupView().visible, false);
    c.run(500);
    assert.equal(mfd.window, w, `${key} is still open`);
    c.run(3000);
    assert.equal(mfd.window, w);
    assert.equal(names()[0], "WPTPageGroup");
  });
}

test("page groups: typing in DIRECT TO is not cut off by the page group window's pending load", () => {
  const { mfd, c, K } = make();
  K("FMS_INNER");
  K("FMS_INNER"); // MapPageGroup, TrafficMap
  K("DTO");
  K("FMS_OUTER", -1);
  mfd.input({ control: "CHAR", value: "A".charCodeAt(0) });
  c.run(500);
  assert.equal(mfd.window, mfd.windows.directTo);
  mfd.input({ control: "CHAR", value: "B".charCodeAt(0) });
  const v = mfd.windows.directTo.view();
  assert.equal(v.entry.editing, true);
  assert.equal(v.entry.value, "AB___");
});

test("page groups: CLR held and FPL in the half second before the page loads are not undone by it", () => {
  const { mfd, c, K, names } = make();
  K("FMS_OUTER");
  K("FMS_OUTER"); // WPTPageGroup, AirportInfo
  K("CLR_HOLD");
  K("DTO");
  c.run(500);
  assert.deepEqual(names(), ["MapPageGroup", "DirectTo"], "the navigation map with DIRECT TO over it");
  K("CLR");
  K("FMS_OUTER");
  K("FMS_OUTER");
  K("FPL"); // the WPT page was selected, so FPL again goes back to it
  assert.deepEqual(names(), ["FPLPageGroup", "ActiveFlightPlanNarrow"]);
  c.run(500);
  assert.deepEqual(names(), ["FPLPageGroup", "ActiveFlightPlanNarrow"]);
  K("FPL");
  assert.deepEqual(names(), ["WPTPageGroup", "AirportInfo"]);
});

test("PAGE MENU over DIRECT TO: MENU again closes the menu back to DIRECT TO, as CLR does", () => {
  const { mfd, K } = make();
  K("DTO");
  K("MENU");
  assert.equal(mfd.window, mfd.windows.pageMenu);
  K("MENU");
  assert.equal(mfd.window, mfd.windows.directTo);
  K("MENU");
  K("CLR");
  assert.equal(mfd.window, mfd.windows.directTo);
});

test("during page selection a softkey acts on its visible label and a radio change does not load a page", () => {
  const { mfd, c, K, S, labels, names } = make();
  K("FMS_OUTER");
  K("FMS_OUTER");
  K("COM_INNER");
  assert.equal(labels()[9], "DCLTR");
  S(10);
  c.run(3500);
  assert.deepEqual(names(), ["MapPageGroup", "NavigationMap"]);
  assert.equal(labels()[9], "DCLTR-1");
  assert.deepEqual([mfd.ui.group, mfd.ui.page, mfd.pageGroupView().visible], [0, 0, false]);
});
