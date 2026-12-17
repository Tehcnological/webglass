// StrykerJS configuration for the browser mutation run: the same mutants as stryker.config.mjs, tested by the real-browser
// checks in Chromium through verification/mutation/browser-runner.mjs. verification/mutation/campaign.mjs runs it on the
// mutants the node run left undetected and merges the two reports. Notes: verification/mutation/BROWSER.md.
import base from "./stryker.config.mjs";

const { tap, ...rest } = base;

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  ...rest,
  plugins: ["@stryker-mutator/*", "./verification/mutation/browser-runner.mjs"],
  testRunner: "webglass-browser",
  coverageAnalysis: "perTest",
  // The dry run is every browser check once (about 95 s on an idle machine, several minutes under load).
  dryRunTimeoutMinutes: 30,
  webglassBrowser: { dryRunTimeoutMs: 30 * 60000 },
  // One Chromium per worker; campaign.mjs passes --concurrency from free memory.
  concurrency: 4,
  // Per mutant: a fresh page per check module (about 0.2 s each) on top of the covering cases' own time.
  timeoutMS: 20000,
  timeoutFactor: 2,
  incrementalFile: process.env.MUTATION_INCREMENTAL_FILE ?? "verification/mutation/reports/stryker-incremental-browser.json",
  jsonReporter: { fileName: process.env.MUTATION_REPORT ?? "verification/mutation/reports/mutation-browser.json" },
};
