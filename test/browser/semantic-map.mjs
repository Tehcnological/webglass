// Semantic MAP cases (verification/oracles/semantic/contracts/map.mjs), on both MFD profiles. Run through semantic-map.html.
import { GlassMfd } from "../../dist/glass-mfd.js";
import { GlassPfd } from "../../dist/glass-pfd.js";
import { NxiMfd, NxiPfd } from "../../dist/nxi/index.js";
import { evaluate, frame, pressSoftkey, SEEDS, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import * as MAP from "../../verification/oracles/semantic/contracts/map.mjs";

const MFD = { classic: GlassMfd, nxi: NxiMfd }, PFD = { classic: GlassPfd, nxi: NxiPfd };
// Page selection is not what this contract checks: the page is opened through the controller. Fonts the first
// drawing asks for are awaited (Firefox loads them only then).
const open = async d => { d.c.go("MapPageGroup", "NavigationMap"); await frame(); await document.fonts.ready; };
const page = "NavigationMap";

export const cases = {};
for (const profile of ["classic", "nxi"]) {
  const base = { create: m => new MFD[profile](m, { bezel: true, startup: 0 }), profile, contract: MAP, page, open, shrinkKeys: [] };
  MAP.ORIENTS[profile].forEach((orient, k) => {
    cases[`Semantic MAP: ${profile} ${orient}: every symbol at its bearing and distance at the range's scale, the aircraft icon, the annunciations and the flight plan legs (generated scenarios, date line and high latitude)`] =
      mount => evaluate({ ...base, mount, seeds: SEEDS(5, 100 + k * 50), make: seed => MAP.scenario(seed, profile, { orient, region: seed % 4 }) });
  });
  cases[`Semantic MAP: ${profile} RANGE knob steps the range and the symbols rescale; each class shows up to its default range (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(3, 400), make: seed => MAP.scenario(seed, profile, { kind: "ranges", range: [10, 15, 8][seed % 3] }) });
  // Classic 100 to 300 nm (VORs go above 150, airports above 250); NXi 30 to 150 nm (VORs above 50, airports above 100).
  cases[`Semantic MAP: ${profile} VORs and airports at large ranges, up to and past their default ranges (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(2, 450), make: seed => ({ ...MAP.scenario(seed, profile, { kind: "far", range: profile === "nxi" ? 30 : 100, types: ["VOR", "APT", "VOR", "APT", "VOR", "APT"] }), rangeSteps: profile === "nxi" ? [1, 1, 1, 1] : [1, 1, 1] }) });
  cases[`Semantic MAP: ${profile} RANGE runs from the guide's smallest to its largest range`] =
    mount => evaluate({ ...base, mount, seeds: [470], make: seed => MAP.scenario(seed, profile, { kind: "ends", range: 10, orient: "NORTH UP" }) });
  cases[`Semantic MAP: ${profile} declutter levels remove the classes in the guide's table, never the flight plan (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(3, 500), make: seed => MAP.scenario(seed, profile, { kind: "dcltr", range: 10, orient: "NORTH UP" }) });
  cases[`Semantic MAP: ${profile} direct-to course from its origin (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(3, 600), make: seed => MAP.scenario(seed, profile, { kind: "dto" }) });
  cases[`Semantic MAP: ${profile} Map Setup orientation offers each orientation and the map turns to it`] =
    mount => evaluate({ ...base, mount, seeds: [700], make: seed => ({ ...MAP.scenario(seed, profile, { orient: "NORTH UP", range: 10 }), kind: "menu" }) });
  cases[`Semantic MAP: ${profile} a route identifier missing from points draws nothing; the other legs show`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(2, 800), make: seed => MAP.scenario(seed, profile, { kind: "missing", orient: "NORTH UP" }) });
  cases[`Semantic MAP: ${profile} without a position the map says NO GPS POSITION and draws no symbols`] =
    mount => evaluate({ ...base, mount, seeds: [900], make: seed => MAP.scenario(seed, profile, { kind: "nopos" }) });
}

// The PFD inset map (Nav III p.137: a small version of the navigation map), opened with its softkeys.
const openInset = profile => async d => {
  await frame();
  await document.fonts.ready;
  for (const k of profile === "nxi" ? ["Map/HSI", "Layout", "Inset Map"] : ["INSET"]) { pressSoftkey(d.svg, k); await frame(); } // NXi Table 1-3
  await document.fonts.ready;
};
for (const profile of ["classic", "nxi"]) {
  const base = { create: m => new PFD[profile](m, { bezel: true, startup: 0 }), profile, contract: MAP, page: MAP.INSET, open: openInset(profile), shrinkKeys: [] };
  const opts = { range: 10, reach: 0.75, apart: 0.5, near: 0.35, types: ["VOR", "APT", "NDB", "FIX", "VOR", "APT"] };
  cases[`Semantic MAP: ${profile} PFD inset map: symbols at their bearing and distance, the aircraft icon, the range and the flight plan (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(3, 1000), make: seed => MAP.scenario(seed, profile, { ...opts, orient: "NORTH UP" }) });
  cases[`Semantic MAP: ${profile} PFD inset map follows the navigation map's orientation (generated scenarios)`] =
    mount => evaluate({ ...base, mount, seeds: SEEDS(2, 1100), make: seed => MAP.scenario(seed, profile, { ...opts, orient: "HDG UP" }) });
}

export const verify = verifyCases(cases);
