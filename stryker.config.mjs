// StrykerJS configuration for the main mutation run. Scope and criticality: verification/mutation/scope.json.
// Tooling notes and measurements: verification/mutation/TOOLING.md.
// The generator (scripts/build-svg.mjs) has its own config: stryker.generator.config.mjs.
import { readFileSync } from "node:fs";

/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  // MUTATION_MUTATE_FILE: a JSON array of mutate patterns with ranges, written by verification/mutation/sample.mjs.
  mutate: process.env.MUTATION_MUTATE_FILE
    ? JSON.parse(readFileSync(process.env.MUTATION_MUTATE_FILE, "utf8"))
    : ["src/**/*.ts", "vue/**/*.vue", "vue/**/*.ts"],
  testRunner: "tap",
  tap: {
    testFiles: ["test/*.test.mjs"],
    // Node 26 prints the spec reporter even when stdout is a pipe; the tap runner needs TAP.
    nodeArgs: ["--test-reporter=tap"],
  },
  // Tests import ../dist, so the instrumented src/ is compiled in the sandbox before the dry run.
  buildCommand: "node verification/mutation/sandbox-build.mjs",
  checkers: [],
  // Per test file: the tap runner runs each file in its own process and records which mutants it reached.
  coverageAnalysis: "perTest",
  ignoreStatic: false,
  concurrency: 15,
  timeoutMS: 10000,
  timeoutFactor: 2,
  // Incremental mode is opt-in (npm run mutation:incremental, or --incremental). It reuses results for mutants whose
  // code and covering tests did not change since the file was written.
  incrementalFile: process.env.MUTATION_INCREMENTAL_FILE ?? "verification/mutation/reports/stryker-incremental.json",
  reporters: ["json", "progress", "clear-text"],
  jsonReporter: { fileName: process.env.MUTATION_REPORT ?? "verification/mutation/reports/mutation.json" },
  clearTextReporter: { allowColor: false, logTests: false, reportScoreTable: true },
  ignorePatterns: ["verification/mutation/reports", "bench/results", ".claude"],
  tempDirName: ".stryker-tmp",
  cleanTempDir: true,
};
