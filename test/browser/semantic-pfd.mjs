// Semantic PFD cases (verification/oracles/semantic/contracts/pfd.mjs), on both PFD profiles. Run through semantic.html.
import { GlassPfd } from "../../dist/glass-pfd.js";
import { NxiPfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS } from "../../verification/oracles/semantic/harness.mjs";
import * as PFD from "../../verification/oracles/semantic/contracts/pfd.mjs";

const UNIT = { classic: GlassPfd, nxi: NxiPfd };
const open = async d => { await document.fonts.ready; d.set({}); };

export const cases = {};
for (const profile of ["classic", "nxi"])
  cases[`Semantic PFD: ${profile} tapes, rose and readouts read the scenario's airspeed, altitude, heading and selections; a failure flags only its instrument and recovery shows new values (generated scenarios)`] =
    mount => evaluate({ mount, create: m => new UNIT[profile](m, { bezel: false, startup: 0 }), profile, contract: PFD, page: "PFD", seeds: SEEDS(24, 500), make: PFD.scenario, open, shrinkKeys: [] });
