// Stryker's buildCommand (it runs without a shell, so no &&). In the sandbox: tsc compiles the instrumented src/ into
// dist/, then the pristine src/ is copied back from the project root, so the few tests that read source text (xpdr, alerts, display-ids, bezel-touch,
// knob-touch, attitude-heading-failure) see the real source rather than Stryker's instrumentation. Mutants stay
// active through dist/, which is what every test imports. Limitation (TOOLING.md): a source-text assertion can
// therefore never kill a mutant, which can only lower the score.
import { execFileSync } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, resolve } from "node:path";

const sandbox = process.cwd();
const root = resolve(sandbox, "../..");
if (!basename(sandbox).startsWith("sandbox-") || basename(dirname(sandbox)) !== ".stryker-tmp" || !existsSync(resolve(root, "stryker.config.mjs"))) {
  console.error(`sandbox-build: ${sandbox} is not a Stryker sandbox under .stryker-tmp; refusing to copy.`);
  process.exit(1);
}
execFileSync(process.execPath, [createRequire(import.meta.url).resolve("typescript/bin/tsc"), "-p", "tsconfig.json"], { stdio: "inherit" });
cpSync(resolve(root, "src"), resolve(sandbox, "src"), { recursive: true, filter: (f) => !f.includes(".stryker-tmp") });
