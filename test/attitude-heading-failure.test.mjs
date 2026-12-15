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

test("a heading failure hides the heading readout and the rose's labels, not its ticks", () => {
  assert.match(src, /this\.p\.show\("HDG-text", !failed\.heading\)/);
  assert.match(src, /for \(const t of this\.roseLabels\) setStyle\(t, "display", failed\.heading \? "none" : "inline"\)/);
  assert.match(src, /this\.roseLabels = \[\.\.\.this\.p\.el\("Marks"\)!\.querySelectorAll<SVGElement>\("text"\)\]/);
  const marks = group("Marks");
  const labels = [...marks.matchAll(/<text[\s\S]*?<\/text>/g)].map((t) => t[0].replace(/<[^>]*>/g, "").trim());
  assert.deepEqual(labels, ["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"]);
  assert.match(marks, /<path/, "the ticks are paths, which stay");
  assert.match(PFD, /id="PFDInstrumentsHDG-text"/);
});
