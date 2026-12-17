// AHRS failure (IFH Figure 7-73; G1000 Pilot's Guide: "all attitude presentations are removed from the PFD and replaced
// with a large red X"): the attitude area goes black behind the red X, keeping the roll scale and aircraft symbol, and the
// heading readout and the rose's labels go, leaving the HDG flag and the rose's ticks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import PFD from "../dist/svg/pfd.js";

const src = readFileSync(new URL("../src/glass-pfd.ts", import.meta.url), "utf8");

/** The markup of the group with this id, nested groups and all. */
const group = (id) => {
  const start = PFD.search(new RegExp(`<g\\s[^>]*id="PFDInstruments${id}"`));
  assert.ok(start >= 0, id);
  const tags = /<g[\s>]|<\/g>/g;
  tags.lastIndex = start;
  for (let depth = 0, m; (m = tags.exec(PFD)); ) if ((depth += m[0] === "</g>" ? -1 : 1) === 0) return PFD.slice(start, tags.lastIndex);
  assert.fail(`${id} is not closed`);
};

test("an attitude failure hides the horizon: sky, ground and pitch ladder, not the roll scale", () => {
  assert.match(src, /this\.p\.show\("Horizon", !failed\.attitude\)/);
  const horizon = group("Horizon");
  assert.match(horizon, /id="PFDInstrumentsSkyAndGround"/);
  assert.match(horizon, /id="PFDInstrumentsPitchScale"/);
  assert.doesNotMatch(horizon, /id="PFDInstruments(BankPoint|RollPointer|aircraftSymbol|NoAttitude)"/);
});

// The heading failure's behavior (readout and labels gone, ticks kept) is checked on the rendered display by the browser
// case "Gaps B36" and SEM-PFD FAIL-HDG, which replaced the source-text pins here (verification/defects/B36-REPLACEMENT.md).
// This test keeps the art: the labels are text and the ticks paths, which is what the behavior relies on.
test("the rose's labels are text and its ticks paths, and the heading readout exists", () => {
  const marks = group("Marks");
  const labels = [...marks.matchAll(/<text[\s\S]*?<\/text>/g)].map((t) => t[0].replace(/<[^>]*>/g, "").trim());
  assert.deepEqual(labels, ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"]);
  assert.match(marks, /<path/, "the ticks are paths, which stay");
  assert.match(PFD, /id="PFDInstrumentsHDG-text"/);
});
