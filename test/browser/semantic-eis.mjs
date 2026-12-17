// Semantic EIS cases (verification/oracles/semantic/contracts/eis.mjs), on both profiles: the MFD's engine strip and
// its ENGINE, LEAN and SYSTEM pages, the reversionary PFD's strip, and invalid engine data. Pages are opened with the
// softkeys, as a pilot does. Run through semantic-eis.html.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { GlassPfd } from "../../dist/glass-pfd.js";
import { NxiMfd, NxiPfd } from "../../dist/nxi/index.js";
import { evaluate, frame, pressSoftkey, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as EIS from "../../verification/oracles/semantic/contracts/eis.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd }, PFD = { classic: GlassPfd, nxi: NxiPfd };
const mfd = profile => m => new MFD[profile](m, { bezel: true, startup: 0 });
const keys = (...labels) => async d => { await document.fonts.ready; for (const k of labels) { pressSoftkey(d.svg, k); await frame(); } };

export const cases = {};
for (const profile of ["classic", "nxi"]) {
  cases[`Semantic EIS: ${profile} ENGINE strip readouts, needles and pointers read the engine values, clamp at the scale ends, bands against POH Figure 2-3 and readout colors (generated scenarios)`] =
    mount => evaluate({ mount, create: mfd(profile), profile, contract: EIS, page: "ENGINE", seeds: SEEDS(6, 100), make: s => EIS.scenario(s), open: keys(), shrinkKeys: [] });
  cases[`Semantic EIS: ${profile} SYSTEM page readouts and colors (generated scenarios)`] =
    mount => evaluate({ mount, create: mfd(profile), profile, contract: EIS, page: "SYSTEM", seeds: SEEDS(4, 200), make: s => EIS.scenario(s, { kind: "system" }), open: keys("ENGINE", "SYSTEM"), shrinkKeys: [] });
  cases[`Semantic EIS: ${profile} LEAN page selected cylinder, its EGT and CHT readouts, CYL SLCT and the bar graphs (generated scenarios)`] =
    mount => evaluate({ mount, create: mfd(profile), profile, contract: EIS, page: "LEAN", seeds: SEEDS(5, 300), make: s => EIS.scenario(s, { kind: "lean" }), open: keys("ENGINE", "LEAN"), shrinkKeys: [] });
  cases[`Semantic EIS: ${profile} invalid (not finite) engine values: red X, no readout or pointer, the others unaffected, values back on recovery (generated scenarios)`] =
    mount => evaluate({ mount, create: mfd(profile), profile, contract: EIS, page: "ENGINE", seeds: SEEDS(4, 400), make: s => EIS.scenario(s, { kind: "fail", profile }), open: keys(), shrinkKeys: [] });
  cases[`Semantic EIS: ${profile} reversionary PFD engine strip reads the engine values as the MFD's does (generated scenarios)`] =
    mount => evaluate({ mount, create: m => new PFD[profile](m, { bezel: true, startup: 0 }), profile, contract: { ...EIS, state: EIS.pfdState }, page: "PFD REV", seeds: SEEDS(3, 500), make: s => EIS.scenario(s), open: keys(), shrinkKeys: [] });
}

export const verify = verifyCases(cases);
