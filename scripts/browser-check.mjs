// Runs the in-browser integration checks (test/browser/) in Playwright and fails closed: any FAIL row, page error,
// console error, missing result, or fewer checks than the policy floor fails the run.
//   node scripts/browser-check.mjs [--browser=chromium|firefox|webkit] [--policy=verification/policy.json] [--page=index.html]
// --page picks another runner page in test/browser/ (oracle.html: the independent oracle checks; classic-state.html: the Classic unchanged-state checks). Such a page sets
// #results data-total to its number of checks, which replaces the policy floor (that floor counts index.html).
import { readFile } from "node:fs/promises";
import * as pw from "@playwright/test";
import { serve } from "./serve.mjs";

const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const name = opt("browser") ?? "chromium";
const pageName = opt("page") ?? "index.html";
if (!/^[\w.-]+\.html$/.test(pageName)) throw new Error("--page must be an .html file in test/browser/");
const policy = JSON.parse(await readFile(opt("policy") ?? "verification/policy.json", "utf8"));
const server = await serve();
const browser = await pw[name].launch();
const page = await browser.newPage({ viewport: { width: 1700, height: 1000 } });
// As verification/harden.mjs does for node: core globals the checks compute with cannot be rewritten by page code.
await page.addInitScript(() => { for (const o of [Math, JSON, Reflect]) Object.freeze(o); });
const errors = [];
page.on("pageerror", e => errors.push(String(e)));
page.on("console", m => m.type() === "error" && errors.push(m.text()));
let text = "", status = "", total = null;
try {
  await page.goto(`${server.url}/test/browser/${pageName}`);
  await page.waitForFunction(() => document.querySelector("#results")?.dataset.status, null, { timeout: 300000 } /* the heavy pages (classic-state) need minutes in Linux WebKit */);
  text = await page.textContent("#results");
  status = await page.getAttribute("#results", "data-status");
  total = await page.getAttribute("#results", "data-total");
} catch (e) { errors.push(String(e)); }
await browser.close();
server.close();

const rows = text.split("\n").filter(l => /^(PASS|FAIL) /.test(l));
const problems = [...errors.map(e => "browser:error: " + e)];
const known = new Set(policy.known_browser_failures?.[name] ?? []);
for (const l of rows) {
  const check = l.slice(5);
  if (l.startsWith("FAIL ") && !known.has(check)) problems.push("browser:failed: " + check);
  if (l.startsWith("FAIL ") && known.has(check)) console.log("known baseline failure: " + check);
  if (l.startsWith("PASS ") && known.has(check)) console.log("::notice::listed as a known failure but passed, remove it from the policy: " + check);
}
if (status !== "passed" && status !== "failed") problems.push(`browser:status: ${status || "none"}`);
if (pageName === "index.html") {
  if (rows.length < policy.thresholds.browser_checks.min) problems.push(`browser:count: ${rows.length} checks ran, policy floor ${policy.thresholds.browser_checks.min}`);
} else if (!(Number(total) > 0) || rows.length !== Number(total)) problems.push(`browser:count: ${rows.length} checks ran, ${pageName} declares ${total ?? "none"}`);
console.log(text);
console.log(`${name}${pageName === "index.html" ? "" : " " + pageName}: ${rows.filter(l => l.startsWith("PASS")).length}/${rows.length} passed`);
for (const p of problems) console.log(p);
process.exitCode = problems.length ? 1 : 0;
