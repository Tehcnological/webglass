// Semantic AFCS cases (verification/oracles/semantic/contracts/afcs.mjs): the GFC 700 annunciations, mode transitions
// and flight director command bars on both PFD profiles. The host-owned Afcs (README Autopilot) is driven through its
// keys over time and its output passed to the PFD, as a host does; only the rendered PFD is checked. Flashing is read
// over real time, since the display flashes on its own clock. Run through semantic-afcs.html.
import { GlassPfd, Afcs } from "../../dist/glass-pfd.js";
import { NxiPfd } from "../../dist/nxi/index.js";
import { fit, frame, SEEDS, SURVEY, verifyCases } from "../../verification/oracles/semantic/harness.mjs";
import { legibleTexts, observeShapes } from "../../verification/oracles/semantic/observe.mjs";
import { report } from "../../verification/oracles/semantic/compare.mjs";
import * as AF from "../../verification/oracles/semantic/contracts/afcs.mjs";

const UNIT = { classic: GlassPfd, nxi: NxiPfd };
const PAGE = "PFD AFCS";

async function run(mount, profile, sc) {
  const d = new UNIT[profile](mount, { bezel: false, startup: 0 });
  fit(mount, d.svg);
  const R = report(AF, profile, PAGE);
  try {
    const afcs = new Afcs({ maxSpeed: 200, pft: 0 }); // pft 0: no preflight test; 200 kt keeps MAXSPD out (README)
    const st = structuredClone(sc.init);
    let t = 1000;
    afcs.update(st, t);
    d.set(st);
    await frame();
    for (const step of sc.steps) {
      t += step.dt;
      if (step.patch) Object.assign(st, structuredClone(step.patch));
      for (const k of step.keys ?? []) afcs.press(k, t);
      if (step.cws !== undefined) afcs.cws(step.cws);
      const out = afcs.update({ ...st, faults: step.faults ?? {} }, t);
      d.set({ ...st, fd: out.fd, afcs: out.display });
      await frame();
      const { width: W, height: H } = d.svg.getBoundingClientRect(), shapes = observeShapes(d.svg);
      const samples = [legibleTexts(d.svg)], t0 = performance.now();
      // Flashing: read until every flashing field was seen shown and not shown (at most 2.5 s); steady: 1.15 s.
      if (step.sample) while (performance.now() - t0 < (step.sample === "flash" ? 2500 : 1150) && !(step.sample === "flash" && AF.flashDone(samples, shapes, sc, step, W, H))) { await frame(); samples.push(legibleTexts(d.svg)); }
      const n = R.errors.length;
      AF.check({ samples, shapes, svg: d.svg, W, H, span: Math.round(performance.now() - t0) }, sc, step, profile, R, d, out);
      if (R.errors.length > n) break;
    }
    return R;
  } finally { d.destroy(); }
}

async function evaluate(mount, profile, family, seeds) {
  const survey = new Map(), findings = new Set();
  for (const [i, seed] of seeds.entries()) {
    const sc = AF.scenario(seed, family, i), R = await run(mount, profile, sc);
    for (const f of R.findingsSeen) findings.add(f);
    if (!R.errors.length) continue;
    if (SURVEY) { for (const e of R.errors) { const k = e.id + ":" + (e.field ?? ""); if (!survey.has(k)) survey.set(k, { n: 0, seed, m: e.m }); survey.get(k).n++; } continue; }
    R.done(`(${profile} ${family} seed ${seed}; scenario ${JSON.stringify({ init: sc.init, steps: sc.steps.map(s => ({ what: s.what, keys: s.keys, patch: s.patch })) })})`);
  }
  if (survey.size) throw new Error([...survey.values()].map(v => `${v.n}x seed ${v.seed}: ${v.m}`).join("\n"));
  return findings;
}

const FAMILIES = {
  keys: ["flight director activation (Table 7-1), mode keys pressed again revert to ROL/PIT, FD key off and disabled with the autopilot, references and NOSE UP/DN", AF.FIRST_KEYS.length, 7000],
  capture: ["selected altitude capture: ALTS armed, ALTS and ALT flashing green with the selected altitude as reference, steady after 10 s, ALT knob during capture", 2, 7100],
  nav: ["navigation mode armed beyond one dot and captured inside it (flashing green 10 s), signal loss reverting to wings-level roll hold with a flashing yellow annunciation", 2, 7200],
  ap: ["autopilot engaged green, CWS white, manual disconnect flashing yellow 5 s and cancelled by AP DISC, automatic disconnect flashing red until acknowledged", 1, 7300],
  bars: ["command bars on the aircraft symbol at the commanded pitch and bank read on the pitch ladder (hold references, NOSE UP/DN, HDG), removed with FD off, unusual attitude and failed attitude", 5, 7400],
};
export const cases = {};
for (const profile of ["classic", "nxi"])
  for (const [family, [text, n, base]] of Object.entries(FAMILIES))
    cases[`Semantic AFCS: ${profile} ${text} (generated scenarios)`] = mount => evaluate(mount, profile, family, SEEDS(n, base));
export const verify = verifyCases(cases);
