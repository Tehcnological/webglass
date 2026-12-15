// node:test reporter for verification/run.mjs: one JSON line per finished test or suite, with its file, so the runner can
// account for every test per file (a test hidden in one file cannot be stood in for by a same-named test in another) and
// see skips and todos on suites as well as tests.
export default async function* reporter(source) {
  for await (const event of source) {
    if (event.type !== "test:pass" && event.type !== "test:fail") continue;
    const d = event.data;
    yield JSON.stringify({
      result: event.type === "test:pass" ? "pass" : "fail",
      file: d.file ?? null, name: d.name, nesting: d.nesting, type: d.details?.type ?? "test",
      skip: d.skip !== undefined && d.skip !== false, todo: d.todo !== undefined && d.todo !== false,
      error: event.type === "test:fail" ? String(d.details?.error?.message ?? d.details?.error ?? "").slice(0, 500) : undefined,
    }) + "\n";
  }
}
