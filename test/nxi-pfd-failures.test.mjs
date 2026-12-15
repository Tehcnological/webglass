// The NXi PFD's draw state (NxiPfd.view) under failed and missing data: what the pilot can still read must be live and
// true. Built without a DOM: the view only needs the controller and the options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI, nxiUi } from "../dist/nxi/profile.js";

function nxi(patch, options = {}) {
  const p = Object.create(NxiPfd.prototype);
  p.options = options;
  p.c = new PfdController({ startup: 0, later: () => () => {} }, NXI);
  p.c.set(patch);
  return p;
}
const screen = (patch, options) => drawPfd(nxi(patch, options).view());

/** The markup of the named group, nested groups included; "" when it is not drawn. */
function part(markup, id) {
  const at = markup.indexOf(`<g data-nxi="${id}">`);
  if (at < 0) return "";
  let depth = 0;
  for (const m of markup.slice(at).matchAll(/<(\/?)g[\s>]/g)) {
    depth += m[1] ? -1 : 1;
    if (!depth) return markup.slice(at, at + m.index + 4);
  }
  return markup.slice(at);
}

test("a failed attitude holds the roll scale level and cannot declutter the display", () => {
  const m = screen({ pitch: 40, roll: 30, selectedAlt: 5000, failed: { attitude: true } });
  assert.doesNotMatch(part(m, "roll-scale"), /rotate/);
  // Not an unusual attitude: the selected altitude stays.
  assert.notEqual(part(m, "sel-alt"), "");
  const nan = screen({ pitch: NaN, roll: NaN });
  assert.match(nan, /data-nxi="att-fail"/);
  assert.doesNotMatch(nan, /NaN/);
});

const field = (text = "", color = "white") => ({ text, color, flash: false });
const AFCS = {
  lateralActive: field("ROL", "green"), lateralArmed: field(), status: field(), verticalActive: field("VS", "green"), verticalArmed: field(),
  verticalReference: field("500FPM", "green"), alert: field(), airspeedRef: 100, maxspd: false,
};

test("failed air data blanks TAS, the speed reference and the VSI bugs; each recovers to the latest value", () => {
  const ias = screen({ ias: 95, tas: 123, afcs: AFCS, failed: { airspeed: true } });
  assert.doesNotMatch(part(ias, "tas-box"), />123</);
  assert.equal(part(ias, "ref-speed"), "");
  assert.equal(part(ias, "ref-bug"), "");
  const max = screen({ ias: 95, afcs: { ...AFCS, airspeedRef: null, maxspd: true }, failed: { airspeed: true } });
  assert.doesNotMatch(max, /MAXSPD/);
  assert.doesNotMatch(screen({ ias: 95, tas: NaN }), /NaN/);
  const vsi = screen({ vsi: -700, afcs: AFCS, failed: { vsi: true } });
  assert.equal(part(vsi, "sel-vs-bug"), "");
  // The selected values stay: the VS reference and the selected altitude.
  assert.match(part(vsi, "sel-vs"), />500</);
  assert.notEqual(part(screen({ selectedAlt: 4000, failed: { altitude: true } }), "sel-alt"), "");
  // Valid again: the latest values, not the ones from before the failure.
  const p = nxi({ ias: 95, tas: 123, afcs: AFCS, failed: { airspeed: true, vsi: true } });
  p.c.set({ ias: 101, tas: 131, vsi: -700, failed: {} });
  const back = drawPfd(p.view());
  assert.match(part(back, "tas-box"), />131</);
  assert.notEqual(part(back, "ref-speed"), "");
  assert.notEqual(part(back, "sel-vs-bug"), "");
});

test("invalid course deviation, or a failed receiver, removes the CDI and TO/FROM; the course pointer stays", () => {
  for (const patch of [{ cdiValid: false }, { failed: { nav1: true } }, { cdiDots: NaN }]) {
    const p = nxi({ cdiSource: "NAV1", course: 40, cdiDots: 1.5, ...patch });
    const v = p.view();
    assert.equal(v.cdi.dev, null);
    assert.equal(v.cdi.toFrom, null);
    const m = drawPfd(v);
    assert.equal(part(m, "cdi"), "");
    assert.match(part(m, "course-pointer"), /rotate\(40 /);
    assert.doesNotMatch(m, /NaN/);
    // The HSI map layout: no deviation marker either.
    assert.doesNotMatch(drawPfd({ ...v, hsiMap: { body: "" } }), /NaN|408\.5Z" fill="#00ff00"/);
  }
  // Valid: the deviation bar, 32 a dot.
  assert.match(part(screen({ cdiSource: "NAV1", cdiDots: 1 }), "cdi"), /M490 /);
});

test("a failed heading leaves the rose, course pointer and map unturned, and drops the turn trend and wind", () => {
  const patch = { heading: 90, course: 30, turnRate: 3, wind: { direction: 270, speed: 20 }, cdiSource: "NAV1", failed: { heading: true } };
  const p = nxi(patch);
  p.c.ui.wind = 1;
  const m = drawPfd(p.view());
  assert.match(part(m, "rose"), /rotate\(0 /);
  assert.match(part(m, "course-pointer"), /rotate\(0 /);
  // IFH Figs. 7-73, 7-74: no deviation bar or TO/FROM, the dots kept.
  assert.equal(part(m, "cdi"), "");
  assert.equal((part(m, "course-pointer").match(/<path/g) ?? []).length, 2, "head and tail only");
  assert.equal((part(m, "course-pointer").match(/<circle/g) ?? []).length, 4);
  const ok = drawPfd(nxi({ ...patch, failed: {} }).view());
  assert.notEqual(part(ok, "cdi"), "");
  assert.equal((part(ok, "course-pointer").match(/<path/g) ?? []).length, 4, "with the deviation bar and TO/FROM");
  assert.doesNotMatch(part(m, "turn-rate"), /#ff00ff/);
  assert.equal(part(m, "wind"), "");
  assert.match(m, /NO WIND DATA/);
  nxiUi(p.c).layout = "hsi";
  const v = p.view();
  assert.equal(v.hsiMap.body, "");
  assert.match(part(drawPfd(v), "course-needle"), /rotate\(0 /);
  assert.doesNotMatch(drawPfd(nxi({ ...patch, heading: NaN, failed: {} }).view()), /NaN/);
});

test("bearing pointers follow the guide: none on an ILS frequency, NO DATA with no station, none from a failed receiver", () => {
  const radios = (nav1) => ({ nav1: { active: nav1, standby: 113.9, id: "" }, nav2: { active: 116.6, standby: 110.3, id: "" }, com1: { active: 120.7, standby: 118 }, com2: { active: 121.5, standby: 126 } });
  const ils = nxi({ brg1: "NAV1", radios: radios(110.3), bearings: { NAV1: { id: "IPHX", bearing: 80, distance: 4 } } }).view();
  assert.equal(ils.brg1, null);
  const none = nxi({ brg1: "NAV1", radios: radios(113.3), bearings: {} }).view();
  assert.equal(none.brg1.brg, null);
  assert.equal(none.brg1.ident, "113.30"); // the frequency until the station is in range (PDF 75)
  assert.match(part(drawPfd(none), "brg1-info"), /NO DATA/);
  const failed = nxi({ brg1: "NAV1", radios: radios(113.3), bearings: { NAV1: { id: "PXR", bearing: 80, distance: 4 } }, failed: { nav1: true }, dme: true });
  assert.equal(failed.view().brg1.brg, null);
  failed.c.ui.dme = true;
  assert.match(part(drawPfd(failed.view()), "dme"), /-\.--/);
  const ok = drawPfd(nxi({ brg1: "NAV1", radios: radios(113.3), bearings: { NAV1: { id: "PXR", bearing: 80, distance: 4 } } }).view());
  assert.match(part(ok, "brg1-info"), />PXR</);
  assert.doesNotMatch(ok, /NO DATA/);
});

test("vertical deviation: magenta glidepath on GPS, green glideslope on a localizer, NO GS without a slope, nothing on a VOR", () => {
  const radios = (nav1) => ({ nav1: { active: nav1, standby: 113.9, id: "" }, nav2: { active: 116.6, standby: 110.3, id: "" }, com1: { active: 120.7, standby: 118 }, com2: { active: 121.5, standby: 126 } });
  const gp = nxi({ cdiSource: "GPS", gpsMode: "LPV", gs: 0.5, route: ["KAAA", "ABC"], activeLeg: 1 }).view().vdev;
  assert.equal(gp.ink, "#ff00ff");
  assert.equal(gp.dev, 1); // +1 is two dots
  assert.equal(nxi({ cdiSource: "GPS", gpsMode: "ENR", gs: 0.5, route: ["KAAA", "ABC"], activeLeg: 1 }).view().vdev, null);
  assert.equal(nxi({ cdiSource: "NAV1", radios: radios(113.3), gs: 0.5 }).view().vdev, null);
  const gs = nxi({ cdiSource: "NAV1", radios: radios(110.3), gs: -0.25 }).view().vdev;
  assert.equal(gs.ink, "#00ff00");
  assert.equal(gs.dev, -0.5);
  const nogs = nxi({ cdiSource: "NAV1", radios: radios(110.3), gs: null }).view();
  assert.equal(nogs.vdev.mark, "nogp");
  assert.match(part(drawPfd(nogs), "vdev"), />NO<.*>GS</);
  assert.equal(nxi({ cdiSource: "NAV1", radios: radios(110.3), gs: 0.5, failed: { nav1: true } }).view().vdev, null);
});

test("the airspeed trend vector stays on the tape", () => {
  for (const iasTrend of [80, -80]) {
    const r = /<rect x="241" y="([\d.]+)" width="6" height="([\d.]+)"/.exec(part(screen({ ias: 100, iasTrend }), "ias-tape"));
    assert.ok(+r[1] >= 115 && +r[1] + +r[2] <= 454, r[0]);
  }
});

test("the airspeed pointer turns red at VNE (Pilot's Guide p.48), the vne option first", () => {
  const box = (m) => /<path d="M159\.5 264\.5[^"]*" fill="([^"]+)"/.exec(part(m, "ias-tape"))[1];
  assert.equal(box(screen({ ias: 162 })), "#000000");
  assert.equal(box(screen({ ias: 163 })), "#ff0000");
  assert.equal(box(screen({ ias: 150 }, { vne: 150 })), "#ff0000");
});

test("GPS crosstrack error shows under the aircraft symbol past two dots (Pilot's Guide p.60)", () => {
  const m = screen({ cdiSource: "GPS", cdiDots: -2.4, xtk: 3.314 });
  assert.match(part(m, "hsi-aircraft"), /XTK 3\.31<\/tspan><tspan[^>]*>NM/);
  assert.doesNotMatch(screen({ cdiSource: "GPS", cdiDots: 1.9, xtk: 0.5 }), /XTK/);
  assert.doesNotMatch(screen({ cdiSource: "GPS", cdiDots: 2.4, xtk: 3, cdiValid: false }), /XTK/);
  assert.doesNotMatch(screen({ cdiSource: "NAV1", cdiDots: 2.4, xtk: 3 }), /XTK/);
});

test("PFD questions answer OK or Cancel, as the guide's (pp.203-206) and the NXi MFD's", () => {
  const p = nxi({});
  const { body } = p.windowPopup({ kind: "TOOL", rows: [{ label: "", title: true }, { label: "Delete flight plan?" }, { label: "YES", cur: true }, { label: "NO" }] });
  assert.match(body, />OK</);
  assert.match(body, />Cancel</);
  assert.doesNotMatch(body, />(YES|NO)</);
});
