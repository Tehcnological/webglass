// Stryker's buildCommand (it runs without a shell, so no &&). In the sandbox, tsc compiles the instrumented src/ into
// dist/. Then the pristine src/ and vue/ are copied back from the project root, so the tests that read source text
// (xpdr, alerts, display-ids, bezel-touch, knob-touch, attitude-heading-failure, toy-fly) see the real source rather
// than Stryker's instrumentation. Mutants stay active through dist/, which every test imports. Limitation
// (TOOLING.md): a source-text assertion can never kill a mutant, which can only lower the score.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, resolve } from "node:path";

const sandbox = process.cwd();
const root = resolve(sandbox, "../..");
if (!basename(sandbox).startsWith("sandbox-") || !basename(dirname(sandbox)).startsWith(".stryker-tmp") || !existsSync(resolve(root, "stryker.config.mjs"))) {
  console.error(`sandbox-build: ${sandbox} is not a Stryker sandbox under .stryker-tmp*; refusing to copy.`);
  process.exit(1);
}
execFileSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { stdio: "inherit" });
for (const dir of ["src", "vue"]) cpSync(resolve(root, dir), resolve(sandbox, dir), { recursive: true });
