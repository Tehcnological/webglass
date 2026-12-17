// Semantic radio cases (verification/oracles/semantic/contracts/radios.mjs): the NAV and COM boxes on all four displays.
// Run through semantic-radios.html.
import { GlassPfd } from "../../dist/glass-pfd.js";
import { GlassMfd } from "../../dist/glass-mfd.js";
import { NxiPfd, NxiMfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as RAD from "../../verification/oracles/semantic/contracts/radios.mjs";

const UNITS = { "classic PFD": GlassPfd, "classic MFD": GlassMfd, "nxi PFD": NxiPfd, "nxi MFD": NxiMfd };
export const cases = {};
for (const [name, Unit] of Object.entries(UNITS)) {
  const [profile, unit] = name.split(" ");
  cases[`Semantic radios: ${name} NAV and COM boxes show each radio's frequencies, colors and tuning box; transfer, knobs and push act on the tuned radio${unit === "PFD" ? "; a failed radio is crossed out" : ""} (generated scenarios)`] =
    mount => evaluate({ mount, create: m => new Unit(m, { bezel: true, startup: 0 }), profile, contract: RAD, page: name, seeds: SEEDS(8, 5000), make: seed => RAD.scenario(seed, { unit }), open: async d => { d.set({}); }, shrinkKeys: [] });
}
export const verify = verifyCases(cases);
