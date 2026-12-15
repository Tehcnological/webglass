// Records the Classic unchanged-state regression pins and idle mutation counts (test/browser/classic-state.mjs) into
// test/fixtures/classic-state-baseline.json, one entry per browser engine. Writes only with --record; without it,
// measures and reports whether the fixture still matches. Run after a build, on the code the pins should describe.
//   node scripts/classic-state-baseline.mjs [--record] [--browser=chromium|firefox|webkit]
import { readFile, writeFile } from "node:fs/promises";
import { isDeepStrictEqual } from "node:util";
import * as pw from "@playwright/test";
import { serve } from "./serve.mjs";

const FIXTURE = "test/fixtures/classic-state-baseline.json";
const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const name = opt("browser") ?? "chromium", record = args.includes("--record");
const server = await serve();
const browser = await pw[name].launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 1000 } });
await page.addInitScript(() => { for (const o of [Math, JSON, Reflect]) Object.freeze(o); });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => m.type() === "error" && errors.push(m.text()));
let got;
try {
  await page.goto(`${server.url}/test/browser/classic-state.html?record`);
  await page.waitForFunction(() => document.querySelector("#results")?.dataset.status, null, { timeout: 300000 });
  const text = await page.textContent("#results");
  got = await page.evaluate(() => window.classicState);
  // Record mode skips the pin comparisons; the invariants still run, and a failing one makes the recording suspect.
  if (/^FAIL /m.test(text)) errors.push("checks failed while recording:\n" + text);
} catch (e) { errors.push(String(e)); }
await browser.close();
server.close();
if (errors.length || !got) {
  console.log(errors.join("\n"));
  process.exit(1);
}
// One line per step, so a re-recording diffs step by step.
const format = (all) => "{\n" + Object.entries(all).map(([k, v]) => `"${k}": ` + (typeof v === "string" ? JSON.stringify(v) :
  "{\n" + Object.entries(v).map(([d, steps]) => ` "${d}": ` + (Array.isArray(steps) ? "[\n" + steps.map((x) => "  " + JSON.stringify(x)).join(",\n") + "\n ]" : JSON.stringify(steps))).join(",\n") + "\n}")).join(",\n") + "\n}\n";
const all = JSON.parse(await readFile(FIXTURE, "utf8").catch(() => "{}"));
const same = isDeepStrictEqual(all[got.engine], got.recorded);
if (record) {
  all._comment = "Regression pins for test/browser/classic-state.mjs, recorded from the code as it was by scripts/classic-state-baseline.mjs --record. Not a specification: re-record only for an intended rendering change.";
  all[got.engine] = got.recorded;
  await writeFile(FIXTURE, format(all));
  console.log(`${got.engine}: ${same ? "unchanged" : "recorded"} (${FIXTURE})`);
} else {
  console.log(`${got.engine}: ${same ? "fixture matches" : "fixture differs (run with --record to replace it)"}`);
  process.exitCode = same ? 0 : 1;
}
