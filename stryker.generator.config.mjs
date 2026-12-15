// StrykerJS configuration for the SVG generator (scripts/build-svg.mjs). Scope: verification/mutation/scope.json.
// The generator runs at build time, so the tap runner cannot activate its mutants. The command runner can: it sets the
// active mutant in the environment of one shell command that regenerates src/svg, compiles and runs the whole suite.
// Concurrency 1, because every mutant writes src/svg and dist in the one shared sandbox.
/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  mutate: ["scripts/build-svg.mjs"],
  testRunner: "command",
  commandRunner: { command: "node scripts/build-svg.mjs && npx tsc && node --test test/*.test.mjs" },
  coverageAnalysis: "off",
  ignoreStatic: false,
  concurrency: 1,
  timeoutMS: 60000,
  timeoutFactor: 2,
  incrementalFile: process.env.MUTATION_INCREMENTAL_FILE ?? "verification/mutation/reports/stryker-generator-incremental.json",
  reporters: ["json", "progress", "clear-text"],
  jsonReporter: { fileName: process.env.MUTATION_REPORT ?? "verification/mutation/reports/mutation-generator.json" },
  clearTextReporter: { allowColor: false, logTests: false, reportScoreTable: true },
  ignorePatterns: ["verification/mutation/reports", "bench/results", ".claude"],
  tempDirName: ".stryker-tmp",
  cleanTempDir: true,
};
