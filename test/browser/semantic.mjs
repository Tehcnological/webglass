// Semantic content checks: what each page communicates to a pilot, read from the rendered browser output and
// compared with expectations computed independently from the scenario (verification/oracles/semantic/README.md).
// One contract evaluates many generated scenarios on both profiles. Run with
//   node scripts/browser-check.mjs --browser=chromium --page=semantic.html
// A failure names the seed and the smallest failing scenario found, so it can be replayed exactly.
// Each workstream's cases live in a semantic-*.mjs module beside this one.
import { cases as nrst } from "./semantic-nrst.mjs";
import { cases as wpt } from "./semantic-wpt.mjs";
import { cases as aux } from "./semantic-aux.mjs";
import { cases as pfd } from "./semantic-pfd.mjs";

export const cases = { ...nrst, ...wpt, ...aux, ...pfd };

// ?grep=<text> runs only the cases whose names contain it (manual runs; the runner page always runs all).
const GREP = typeof location !== "undefined" ? new URLSearchParams(location.search).get("grep") : null;

export async function verify(root) {
  const results = [];
  for (const [test, fn] of Object.entries(cases)) {
    if (GREP && !test.includes(GREP)) continue;
    const mount = document.createElement("div");
    root.replaceChildren(mount);
    try {
      await fn(mount);
      results.push({ test });
    } catch (error) {
      results.push({ test, error: error.stack ?? String(error) });
    }
  }
  return results;
}
