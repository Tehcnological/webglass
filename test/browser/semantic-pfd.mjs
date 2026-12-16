// Semantic PFD cases (verification/oracles/semantic/contracts/pfd.mjs), on both PFD profiles. Run through semantic-pfd.html.
import { GlassPfd } from "../../dist/glass-pfd.js";
import { NxiPfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as PFD from "../../verification/oracles/semantic/contracts/pfd.mjs";

const UNIT = { classic: GlassPfd, nxi: NxiPfd };
const open = async d => { await document.fonts.ready; d.set({}); };

export const cases = {};
for (const profile of ["classic", "nxi"])
  cases[`Semantic PFD: ${profile} tapes, rose and readouts read the scenario's airspeed, altitude, heading and selections; a failure flags only its instrument and recovery shows new values (generated scenarios)`] =
    mount => evaluate({ mount, create: m => new UNIT[profile](m, { bezel: false, startup: 0 }), profile, contract: PFD, page: "PFD", seeds: SEEDS(16, 500), make: PFD.scenario, open, shrinkKeys: [] });

// The PFD's Nearest Airports window, opened with its softkey through the bezel.
import { pressSoftkey } from "../../verification/oracles/semantic/harness.mjs";
import * as PNRST from "../../verification/oracles/semantic/contracts/pfd-nrst.mjs";
for (const profile of ["classic", "nxi"]) {
  const base = { create: m => new UNIT[profile](m, { bezel: true, startup: 0 }), profile, contract: PNRST, page: "PFD NRST", open: async d => { await open(d); pressSoftkey(d.svg, profile === "nxi" ? "Nearest" : "NRST"); } }; // NXi guide Figure 1-9: Nearest
  cases[`Semantic PFD: ${profile} Nearest Airports window lists the three nearest with bearing, distance, approach, frequency and longest runway (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(10, 2000), make: seed => PNRST.scenario(seed) });
  cases[`Semantic PFD: ${profile} Nearest Airports window with none in range says so`] =
    mount => evaluate({ ...base, mount, seeds: [11], make: seed => PNRST.scenario(seed, { count: 0 }) });
}

// The Timer/References window: speed references edited with the FMS knob and the window's menu, and their tags.
import * as TMR from "../../verification/oracles/semantic/contracts/pfd-tmr.mjs";
for (const profile of ["classic", "nxi"])
  cases[`Semantic PFD: ${profile} Timer/References speeds, flags, knob edits, menu and tape tags (generated scenarios)`] =
    mount => evaluate({ mount, create: (m, sc) => new UNIT[profile](m, { bezel: true, startup: 0, ...TMR.options(sc) }), profile, contract: TMR, page: "PFD TMR/REF",
      open: async d => { await open(d); pressSoftkey(d.svg, profile === "nxi" ? "Tmr/Ref" : "TMR/REF"); }, seeds: SEEDS(12, 3000), make: TMR.scenario, shrinkKeys: [] });

// Bearing pointers and their information windows.
import * as BRG from "../../verification/oracles/semantic/contracts/pfd-brg.mjs";
for (const profile of ["classic", "nxi"])
  cases[`Semantic PFD: ${profile} bearing pointers point to their stations, single and double line, with source, identifier and distance; NO DATA, ILS and off (generated scenarios)`] =
    mount => evaluate({ mount, create: m => new UNIT[profile](m, { bezel: false, startup: 0 }), profile, contract: BRG, page: "PFD BRG", seeds: SEEDS(14, 6000), make: BRG.scenario, open, shrinkKeys: [] });

export const verify = verifyCases(cases);
