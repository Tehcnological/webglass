// Runs the in-browser integration checks (test/browser/) in Playwright and fails closed: any FAIL row, page error,
// console error, missing result, or fewer checks than the policy floor fails the run. An UNSUPPORTED row (the engine
// lacks a platform feature the check needs) passes only if the policy lists that feature for this engine.
//   node scripts/browser-check.mjs [--browser=chromium|firefox|webkit] [--policy=verification/policy.json] [--page=index.html]
// --page picks another runner page in test/browser/ (oracle.html: the independent oracle checks; classic-state.html: the Classic unchanged-state checks; gaps.html: the gap checks). Such a page sets
// #results data-total to its number of checks, which replaces the policy floor (that floor counts index.html).
// --query=<word> loads the page with ?<word>.
import { readFile } from "node:fs/promises";
import * as pw from "@playwright/test";
import { serve } from "./serve.mjs";

const args = process.argv.slice(2), opt = n => args.find(a => a.startsWith(`--${n}=`))?.split("=")[1];
const name = opt("browser") ?? "chromium";
const pageName = opt("page") ?? "index.html";
if (!/^[\w.-]+\.html$/.test(pageName)) throw new Error("--page must be an .html file in test/browser/");
// --query=<name> runs the page with ?<name> (a page's optional case set, such as semantic-aux.html's invalid-input cases).
const query = opt("query");
if (query !== undefined && !/^\w+$/.test(query)) throw new Error("--query must be a word");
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
  await page.goto(`${server.url}/test/browser/${pageName}${query ? "?" + query : ""}`);
  await page.waitForFunction(() => document.querySelector("#results")?.dataset.status, null, { timeout: 300000 } /* the heavy pages (classic-state) need minutes in Linux WebKit */);
  text = await page.textContent("#results");
  status = await page.getAttribute("#results", "data-status");
  total = await page.getAttribute("#results", "data-total");
} catch (e) { errors.push(String(e)); }
await browser.close();
server.close();

const rows = text.split("\n").filter(l => /^(PASS|FAIL|UNSUPPORTED) /.test(l));
const problems = [...errors.map(e => "browser:error: " + e)];
const allowed = new Set(policy.unsupported_capabilities?.[name] ?? []), used = new Set();
for (const l of rows) {
  if (l.startsWith("FAIL ")) problems.push("browser:failed: " + l.slice(5));
  if (l.startsWith("UNSUPPORTED ")) {
    const [check, feature] = l.slice(12).split(" :: ");
    if (allowed.has(feature)) { used.add(feature); console.log(`unsupported in ${name}, allowed by policy: ${feature}: ${check}`); }
    else problems.push(`browser:unsupported: ${check} needs ${feature}, which the policy does not list for ${name}`);
  }
}
for (const f of allowed) if (!used.has(f)) console.log(`::notice::${name} now supports ${f}; remove it from unsupported_capabilities`);
if (status !== "passed" && status !== "failed") problems.push(`browser:status: ${status || "none"}`);
if (pageName === "index.html") {
  if (rows.length < policy.thresholds.browser_checks.min) problems.push(`browser:count: ${rows.length} checks ran, policy floor ${policy.thresholds.browser_checks.min}`);
} else if (!(Number(total) > 0) || rows.length !== Number(total)) problems.push(`browser:count: ${rows.length} checks ran, ${pageName} declares ${total ?? "none"}`);
console.log(text);
console.log(`${name}${pageName === "index.html" ? "" : " " + pageName}${query ? "?" + query : ""}: ${rows.filter(l => l.startsWith("PASS")).length}/${rows.length} passed, ${rows.filter(l => l.startsWith("UNSUPPORTED")).length} unsupported`);
for (const p of problems) console.log(p);
process.exitCode = problems.length ? 1 : 0;
