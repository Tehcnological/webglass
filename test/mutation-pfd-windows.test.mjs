// Mutation survivors in src/pfd-controller.ts's window keys (MENU, FMS push, FPL). Sources: README "MENU" (on the PFD
// MENU opens the PFD SETUP MENU, or with the flight plan window open its PAGE MENU, or in the DIRECT TO window that
// window's menu; "CLR, MENU again or pushing the FMS knob closes it"), and the Nav III Pilot's Guide pp.201, 214, 222 on
// the PFD flight plan window's cursor, as pfd-controller.ts cites them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";

const P = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
const points = [P("ABC", 32.6, -111.9), P("DEF", 32.4, -111.5)];
const airports = [{ id: "KTUS", name: "TUCSON", lat: 32.12, lon: -110.94, runways: [], frequencies: [], approaches: [] }];
const pfd = (state = {}) => {
  const p = new PfdController({ startup: 0 });
  p.set({ points, airports, lat: 33, lon: -112, heading: 90, magVar: 0, directFrom: null, vtf: false, susp: false, route: ["ABC", "DEF", "KTUS"], activeLeg: 1, ...state });
  const k = (control, value = 1) => p.input({ control, value });
  return { p, k, w: () => p.ui.window };
};

test("MENU opens the PFD SETUP MENU; MENU again or the FMS push closes it (README MENU)", () => {
  const { k, w } = pfd();
  k("MENU");
  assert.equal(w(), "SETUP");
  k("MENU");
  assert.equal(w(), null);
  k("MENU");
  k("FMS_CRSR");
  assert.equal(w(), null, "the push closes it");
});

test("with the flight plan window open MENU opens its PAGE MENU; MENU again or the FMS push closes it (README MENU)", () => {
  const { p, k, w } = pfd();
  k("FPL");
  k("MENU");
  assert.equal(w(), "MENU");
  assert.equal(p.ui.menuOf, "FPL");
  k("MENU");
  assert.equal(w(), null);
  k("MENU");
  k("FMS_CRSR");
  assert.equal(w(), null);
  assert.equal(p.ui.fpl, true, "the flight plan window stays");
});

test("in the DIRECT TO window MENU opens its menu, and MENU again goes back to DIRECT TO (README MENU; Pilot's Guide Direct-To)", () => {
  const { p, k, w } = pfd();
  k("DTO");
  assert.equal(w(), "DTO");
  k("MENU");
  assert.equal(w(), "MENU");
  assert.equal(p.ui.menuOf, "DTO");
  k("MENU");
  assert.equal(w(), "DTO");
});

test("FPL closes the flight plan window's own PAGE MENU, but not the DIRECT TO window (pfd-controller.ts FPL; README MENU)", () => {
  const a = pfd();
  a.k("FPL");
  a.k("MENU");
  a.k("FPL");
  assert.equal(a.p.ui.fpl, false);
  assert.equal(a.w(), null, "the plan's PAGE MENU goes with it");
  const b = pfd();
  b.k("FPL");
  b.k("DTO");
  assert.equal(b.w(), "DTO");
  b.k("FPL");
  assert.equal(b.p.ui.fpl, false);
  assert.equal(b.w(), "DTO", "DIRECT TO is not the plan's window");
  const c = pfd();
  c.k("MENU"); // SETUP, no plan window
  c.k("FPL");
  assert.equal(c.p.ui.fpl, true);
  assert.equal(c.w(), "SETUP", "opening the plan leaves another window alone");
});

test("the FMS push toggles the PFD flight plan cursor only with the window open (Nav III Pilot's Guide pp.214, 222)", () => {
  const { p, k } = pfd();
  k("FMS_CRSR");
  assert.equal(p.ui.fplCrsr, false, "no window, no cursor");
  k("FPL");
  assert.equal(p.ui.fplCrsr, true, "p.201: the cursor starts on, no push needed");
  k("FMS_CRSR");
  assert.equal(p.ui.fplCrsr, false);
  k("FMS_CRSR");
  assert.equal(p.ui.fplCrsr, true);
});
