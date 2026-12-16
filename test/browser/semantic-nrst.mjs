// Semantic NRST cases (verification/oracles/semantic/contracts/nrst.mjs), on both MFD profiles. Run through semantic-nrst.html.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { NxiMfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as NRST from "../../verification/oracles/semantic/contracts/nrst.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd };
// Navigation is not what these contracts check, so pages are opened through the controller's page selection.
const open = page => d => d.c.go("NrstPageGroup", page);

export const cases = {};
for (const profile of ["classic", "nxi"]) for (const [page, spec] of Object.entries(NRST.PAGES)) {
  const base = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: NRST, page, open: open(page) };
  cases[`Semantic NRST: ${profile} ${page} lists the nearest within 200 nm with magnetic bearing and distance, and the highlighted entry's information (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(12), make: seed => NRST.scenario(seed, spec.kind) });
  cases[`Semantic NRST: ${profile} ${page} with none in range says so`] =
    mount => evaluate({ ...base, mount, seeds: [7], make: seed => NRST.scenario(seed, spec.kind, { count: 0 }) });
}
for (const profile of ["classic", "nxi"]) {
  const page = NRST.FREQ_PAGE.page;
  cases[`Semantic NRST: ${profile} ${page} shows the nearest ARTCC and FSS with bearing, distance and frequency, and weather stations nearest first (generated scenarios)`] =
    mount => evaluate({ create: m => new MFD[profile](m, { bezel: true, startup: 0 }), profile, contract: NRST, page, open: open(page), mount, seeds: SEEDS(12), make: seed => NRST.scenario(seed, "STN"), shrinkKeys: ["stations"] });
}

export const verify = verifyCases(cases);
