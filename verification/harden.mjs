// Preloaded into every test process by verification/run.mjs (--import). Freezes the assertion modules and the core
// globals tests compute with, so no code in a test file can neuter them at run time (PR #49 review round 2, C2):
// an attempt throws in the module's strict mode and fails that test.
import assert from "node:assert";
import strict from "node:assert/strict";
for (const o of [assert, strict, assert.strict, Math, JSON, Reflect]) Object.freeze(o);
