# Startup-failure (RuntimeError) mutants, Round 3

Campaign `campaign-6f0f125b7c0043b4` (commit b9b767d). The node phase reports 8 mutants as RuntimeError: the test process for the file Stryker names exits before reporting, so Stryker records neither a kill nor a survival. Earlier reports said 7 because the Round 2 merge counted one of them (bezel.ts:123) as scored once the browser phase ran it cleanly; the node phase itself has always had 8 (BASELINE.md).

## Reproduction

Each mutant was applied as a plain source edit at b9b767d (`startup-failures.json`, generated from the node reports' exact spans), then:

1. `tsc` (the project's own type check);
2. JavaScript emitted despite the type errors (Stryker's instrumented code runs without type checking);
3. the test file Stryker named, run with `node --test`.

| Id | Mutant | Type check | Named test file, type errors ignored |
| --- | --- | --- | --- |
| RE1 | `src/bezel.ts:54:16 ArrowFunction -> () => undefined` | error TS2322: Type 'undefined' is not assignable to type 'Spot[]' | `test/xpdr-ident.test.mjs` exits 1: TypeError: outer is not iterable |
| RE2 | `src/bezel.ts:61:18 ArrowFunction -> () => undefined` | error TS2322 (the function's return is not a Spot) | `test/xpdr-ident.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading 'wheel') |
| RE3 | `src/bezel.ts:99:5 ArrowFunction -> () => undefined` | error TS2322: Type 'undefined' is not assignable to type 'Spot' | `test/xpdr-ident.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading 'wheel') |
| RE4 | `src/bezel.ts:123:10 ObjectLiteral -> {}` | error TS2741: Property 'box' is missing in type '{}' but required in type 'Spot' | `test/xpdr-ident.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading '0') |
| RE5 | `src/map-setup.ts:33:3 ObjectLiteral -> {}` | error TS2739: Type '{}' is missing name and rows | `test/unusual-attitude.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading 'length') |
| RE6 | `src/map-setup.ts:47:3 ObjectLiteral -> {}` | error TS2739: Type '{}' is missing name and rows | `test/unusual-attitude.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading 'length') |
| RE7 | `src/map-setup.ts:55:3 ObjectLiteral -> {}` | error TS2739: Type '{}' is missing name and rows | `test/unusual-attitude.test.mjs` exits 1: TypeError: Cannot read properties of undefined (reading 'length') |
| RE8 | `src/nxi/mfd-profile.ts:38:105 ArrowFunction -> () => undefined` | error TS2769: No overload matches this call | `test/nxi-mfd-visual.test.mjs` exits 1: TypeError: Iterator value undefined is not an entry object |

The defect runner (`verification/defects/run.mjs --gates unit`) reports all 8 as "does not build", the same verdict: a build failure is never counted as a detection there.

## Dispositions

Each one separately, with the same outcome for each because each has the same evidence:

| Id | Disposition |
| --- | --- |
| RE1 to RE8 | **Invalid program.** The type checker rejects the mutant, and without types it throws at module load, before any assertion runs. It is not a survivor (no test could pass it) and it is not counted as a kill (nothing was asserted). Excluded from both the raw and the adjusted denominator, as StrykerJS excludes runtime and compile errors. Not an infrastructure failure: the crash is the mutant's own, reproduced outside Stryker. |

Sensitivity, so the exclusion cannot move a conclusion: the campaign report gives the overall and critical scores with these 8 counted as killed and as survived, beside the score that excludes them. If the browser phase runs any of them cleanly (as Round 2's did for RE4), the merged report scores it with its browser status and this table says so.
