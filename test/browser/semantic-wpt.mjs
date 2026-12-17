// Semantic WPT cases (verification/oracles/semantic/contracts/wpt.mjs), on both MFD profiles. Run through semantic-wpt.html.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { NxiMfd } from "../../dist/nxi/index.js";
import { evaluate, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as WPT from "../../verification/oracles/semantic/contracts/wpt.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd };
// Navigation is not what these contracts check, so pages are opened through the controller's page selection.
const open = page => d => d.c.go("WPTPageGroup", page);
const shrinkKeys = ["users", "fixes", "ndbs", "vors", "airports"];

export const cases = {};
for (const profile of ["classic", "nxi"]) for (const [page, spec] of Object.entries(WPT.PAGES)) {
  const base = { create: mount => new MFD[profile](mount, { bezel: true, startup: 0 }), profile, contract: WPT, page, open: open(page), shrinkKeys };
  // Every second seed at a set place: the date line, then high latitude.
  const place = seed => [undefined, "dateline", undefined, "polar"][((seed - 2000) / 7919) % 4];
  cases[`Semantic WPT: ${profile} ${page} shows the waypoint's information as the guides list it, and another waypoint's after entering its identifier (generated scenarios, some at the date line and high latitude)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(8, 2000), make: seed => WPT.scenario(seed, spec.kind, { place: place(seed) }) });
  if (spec.kind === "APT") cases[`Semantic WPT: ${profile} ${page} opens on the flight plan's destination`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(2, 4000), make: seed => WPT.scenario(seed, spec.kind, { plan: true }) });
}

export const verify = verifyCases(cases);
