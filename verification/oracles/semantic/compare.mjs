// Comparison and reporting. A check collects every mismatch instead of stopping at the first, tags each with the
// contract assertion (and field) it breaks, and honors the contract's findings: a display that disagrees with a
// source in a known, documented way. A finding either waives one field of one assertion on named profiles and
// pages (the field is missing or different, and nothing else is accepted in its place), or accepts one exact
// alternative form. Every other mismatch fails.

export function report(contract, profile, page) {
  const errs = [], seen = new Set();
  const ids = new Set(contract.assertions.map(a => a.id));
  const applies = (f, id, field) => f.assertion === id && (!f.field || f.field === field) && (!f.profiles || f.profiles.includes(profile)) && (!f.pages || f.pages.includes(page));
  const R = {
    // Fail assertion `id` (field `field`) with message `m`, unless a finding waives exactly that.
    fail(id, m, field) {
      if (!ids.has(id)) { errs.push({ id: "unknown", field, m: `[unknown assertion ${id}] ${m}` }); return false; }
      const f = (contract.FINDINGS ?? []).find(f => f.waive && applies(f, id, field));
      if (f) { seen.add(f.id); return false; }
      errs.push({ id, field, m: `[${id}${field ? ":" + field : ""}] ${m}` });
      return false;
    },
    check(id, ok, m, field) { return ok ? true : R.fail(id, m, field); },
    // A value in the wrong form: passes when `ok`, or when a finding for this assertion accepts the alternative:
    // `alt` is the shown text, tested by the finding's accept(text), or for a finding with accept: true, whether
    // the shown value matches the finding's documented alternative exactly.
    form(id, ok, alt, m, field) {
      if (ok) return true;
      const f = (contract.FINDINGS ?? []).find(f => f.accept && applies(f, id, field) && (typeof f.accept === "function" ? f.accept(alt) : alt === true));
      if (f) { seen.add(f.id); return true; }
      return R.fail(id, m, field);
    },
    errors: errs,
    findingsSeen: seen,
    done(context = "") {
      if (errs.length) throw new Error(`${errs.length} mismatch(es)${context ? " " + context : ""}: ` + errs.slice(0, 12).map(e => e.m).join(" | ") + (errs.length > 12 ? ` | ... ${errs.length - 12} more` : ""));
    },
  };
  return R;
}
