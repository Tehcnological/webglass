// Browser-side harness for semantic contracts: run a contract over generated scenarios on a display, minimize a
// failing scenario, and report its seed. Displays are passed in (the harness does not import the code under test).
import { legibleTexts } from "./observe.mjs";
import { report } from "./compare.mjs";
import { shrink } from "./scenario.mjs";

// Hit testing sees only what is inside the browser window: a display taller than the window is narrowed to fit.
export function fit(mount, svg) {
  const r = svg.getBoundingClientRect();
  if (r.bottom <= innerHeight || r.height <= 0) return;
  mount.style.flex = "none";
  mount.style.width = Math.floor(r.width * Math.max(100, innerHeight - r.top - 2) / r.height) + "px";
}

export const frame = () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
export const SEEDS = (n, base = 1000) => Array.from({ length: n }, (_, i) => base + i * 7919);
// ?survey runs every seed and reports each distinct failing assertion and field once, with a count.
export const SURVEY = typeof location !== "undefined" && new URLSearchParams(location.search).has("survey");

// evaluate({ mount, create, contract, page, seeds, make, open, shrinkKeys })
//   create(mount, scenario) -> display with set(), input(), svg and destroy(); a new one per scenario, so nothing carries
//     over between generated scenarios (leave-and-return and stale data get their own cases)
//   make(seed) -> scenario; contract.state(scenario) -> set() patch; open(display, scenario) opens the page
//   contract.check(texts, scenario, page, profile, R, selected) and optional contract.walk(scenario, seed, profile, page)
export async function evaluate({ mount, create, profile, contract, page, seeds, make, open, shrinkKeys = ["items"], observe = legibleTexts }) {
  const run = async (sc, seed) => {
    const d = create(mount, sc);
    fit(mount, d.svg);
    try {
      d.set(contract.state(sc, profile));
      await open(d, sc);
      await frame();
      const R = report(contract, profile, page);
      contract.check(observe(d.svg), sc, page, profile, R, 0, d);
      for (const step of contract.walk?.(sc, seed, profile, page) ?? []) {
        if (R.errors.length) break;
        if (step.softkey) pressSoftkey(d.svg, step.softkey);
        for (const i of step.inputs ?? []) d.input(i);
        if (step.set) d.set(step.set);
        await frame();
        const n = R.errors.length;
        contract.check(observe(d.svg), step.scenario ?? sc, page, profile, R, step.selected ?? 0, d, step);
        for (const e of R.errors.slice(n)) e.m += ` (after ${step.what})`;
      }
      return R;
    } finally { d.destroy(); }
  };
  const survey = new Map(), findings = new Set();
  for (const seed of seeds) {
    const sc = make(seed);
    const R = await run(sc, seed);
    for (const f of R.findingsSeen) findings.add(f);
    if (!R.errors.length) continue;
    if (SURVEY) {
      for (const e of R.errors) { const k = e.id + ":" + (e.field ?? ""); if (!survey.has(k)) survey.set(k, { n: 0, seed, m: e.m }); survey.get(k).n++; }
      continue;
    }
    const small = shrinkKeys.length ? await shrink(sc, shrinkKeys, async s => (await run(s, seed)).errors.length > 0) : sc;
    const Rs = small === sc ? R : await run(small, seed);
    (Rs.errors.length ? Rs : R).done(`(${profile} ${page} seed ${seed}; minimized scenario ${JSON.stringify(Rs.errors.length ? small : sc)})`);
  }
  if (survey.size) throw new Error([...survey.values()].map(v => `${v.n}x seed ${v.seed}: ${v.m}`).join("\n"));
  return findings; // the recorded findings (unresolved discrepancies) this case relied on
}

// Press the bezel softkey under a label, as a pilot does: find the label on the screen's softkey row and click the
// bezel button straight below it. The button is the bezel's hotspot nearest under the label.
export function pressSoftkey(svg, label) {
  const view = svg.getBoundingClientRect();
  const t = legibleTexts(svg).filter(x => x.text.toUpperCase() === label.toUpperCase()).sort((a, b) => b.cy - a.cy)[0];
  if (!t) throw new Error(`no softkey labeled ${label}`);
  const cx = view.left + t.cx, bottom = view.top + t.y + t.h;
  const spot = [...svg.querySelectorAll("[data-spot]")].map(el => ({ el, r: el.getBoundingClientRect() }))
    .filter(s => s.r.top >= bottom - 2 && s.r.left - 4 <= cx && s.r.right + 4 >= cx && s.r.height < 120)
    .sort((a, b) => a.r.top - b.r.top)[0];
  if (!spot) throw new Error(`no bezel button under softkey ${label}`);
  spot.el.dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
}

// A case module's verify(root): each case on a new mount, every failure reported. ?grep=<text> (manual runs) runs only
// the cases whose names contain it. The cases object is read when verify runs, so a runner may wrap its entries first.
export function verifyCases(cases) {
  const grep = typeof location !== "undefined" ? new URLSearchParams(location.search).get("grep") : null;
  return async root => {
    await document.fonts.ready; // the first observation must not see a fallback font's metrics
    const results = [];
    for (const [test, fn] of Object.entries(cases)) {
      if (grep && !test.includes(grep)) continue;
      const mount = document.createElement("div");
      root.replaceChildren(mount);
      try { const f = await fn(mount); results.push({ test, findings: f instanceof Set ? [...f].sort() : [] }); } catch (error) { results.push({ test, error: String(error) + "\n" + (error?.stack ?? "") }); } // Firefox and WebKit leave the message out of the stack
    }
    return results;
  };
}
