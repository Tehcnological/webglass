// Semantic FPL cases (verification/oracles/semantic/contracts/fpl.mjs), on both profiles: the MFD's Active Flight
// Plan page (narrow; the NXi's wide and cumulative views) and the PFD's flight plan window. Run through semantic-fpl.html.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { GlassPfd } from "../../dist/glass-pfd.js";
import { NxiMfd, NxiPfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, verifyCases, frame, pressSoftkey } from "../../verification/oracles/semantic/harness.mjs";
import * as FPL from "../../verification/oracles/semantic/contracts/fpl.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd };
const PFD = { classic: GlassPfd, nxi: NxiPfd };
// The FPL key opens the page (MFD) or the window (PFD). The views come from the VIEW softkeys; a display without
// them stays on the narrow page, which the contract reports (a finding on the classic unit).
const fpl = async d => { d.input({ control: "FPL", value: 1 }); await frame(); };
const view = key => async d => {
  await fpl(d);
  try { pressSoftkey(d.svg, "View"); await frame(); pressSoftkey(d.svg, key); await frame(); } catch { /* no VIEW softkey */ }
};
const OPEN = { MFD: fpl, WIDE: view("Wide"), CUM: view("CUM"), PFD: fpl };
// A contract whose walk is one kind of control sequence (cursor, change, dto, offdto) or none.
const walking = kind => ({ ...FPL, walk: kind ? (sc, seed, profile, page) => FPL.walk(sc, seed, profile, page, kind) : undefined });
const place = (seed, base) => [undefined, "dateline", undefined, "polar"][((seed - base) / 7919) % 4];

export const cases = {};
for (const profile of ["classic", "nxi"]) {
  const run = (page, kind, seeds, make) => mount => evaluate({
    mount, profile, page, seeds, make, contract: walking(kind), open: OPEN[page], shrinkKeys: [],
    create: m => new (page === "PFD" ? PFD : MFD)[profile](m, { bezel: true, startup: 0 }),
  });
  const P = `Semantic FPL: ${profile}`;
  cases[`${P} MFD lists the plan in order with the active leg bracket, DTK and DIS per leg, dashes before it, and follows the cursor, sequencing and edits (generated plans, some at the date line and high latitude)`] =
    run("MFD", "cursor", SEEDS(3, 3000), seed => FPL.scenario(seed, { place: place(seed, 3000) }));
  cases[`${P} MFD shows procedure headers, fix roles and altitude constraints (generated plans with departures, arrivals and approaches)`] =
    run("MFD", null, SEEDS(3, 5000), seed => FPL.scenario(seed, { proc: true }));
  cases[`${P} MFD shows a hold as a HOLD row with its course`] =
    run("MFD", null, SEEDS(2, 19000), seed => FPL.scenario(seed, { hold: true, n: 4 + (seed % 7) }));
  cases[`${P} MFD keeps From, To and Next in view on long plans, the active leg first, last or between`] =
    run("MFD", null, SEEDS(2, 7000), seed => FPL.scenario(seed, { n: 16 + (seed % 10), active: [0, "last", undefined][seed % 3], hold: false }));
  cases[`${P} MFD after a Direct-To to a plan waypoint`] =
    run("MFD", "dto", SEEDS(2, 9000), seed => FPL.scenario(seed, { simple: true, n: 3 + (seed % 6), active: 1 }));
  cases[`${P} MFD after a Direct-To off the plan`] =
    run("MFD", "offdto", SEEDS(2, 11000), seed => FPL.scenario(seed, { simple: true, n: 2 + (seed % 5), active: 1 }));
  cases[`${P} MFD with no plan, and with a route identifier missing from the points`] = async mount => {
    await run("MFD", null, [21], seed => ({ ...FPL.scenario(seed, { n: 3 }), route: [], activeLeg: -1 }))(mount);
    await run("MFD", null, SEEDS(2, 23000), seed => FPL.scenario(seed, { simple: true, n: 5, missing: true }))(mount);
  };
  cases[`${P} MFD wide view: ETE, ETA, bearing and fuel remaining per waypoint, and no times at zero groundspeed`] = async mount => {
    await run("WIDE", null, SEEDS(2, 13000), seed => FPL.scenario(seed, { fuel: true, simple: seed % 2 === 0, n: 2 + (seed % 7) }))(mount);
    await run("WIDE", null, SEEDS(1, 14000), seed => FPL.scenario(seed, { fuel: true, simple: true, gs: 0, n: 4, active: 1 }))(mount);
  };
  cases[`${P} MFD cumulative distance view`] =
    run("CUM", null, SEEDS(2, 15000), seed => FPL.scenario(seed, { simple: true, n: 3 + (seed % 8) }));
  cases[`${P} PFD flight plan window (generated plans, with and without procedures)`] =
    run("PFD", "change", [17000, 40757], seed => FPL.scenario(seed, seed % 2 ? { proc: true } : {}));
}

export const verify = verifyCases(cases);
