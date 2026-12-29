// Mutation survivors in src/ui-model.ts. Sources: FG1000's GroupElement and DataEntryElement (Nasal/canvas/PFD,
// ported here) as the module header names them, and the Pilot's Guide's identifier entry (the small FMS knob turns the
// character, the large knob moves along the field, ENT accepts). The list window checks are invariants any scrolling
// list must keep: the selected row is shown and the window stays inside the list.
import { test } from "node:test";
import assert from "node:assert/strict";
import { clampSel, firstRow, IdSpeller, ListCursor } from "../dist/ui-model.js";

test("list window: shows the selected row, stays in the list, scrolls forward only, ends on the last page (GroupElement.displayGroup)", () => {
  for (const [len, size] of [[3, 5], [5, 5], [6, 5], [12, 5], [12, 6], [30, 7]]) {
    let prev = 0;
    for (let sel = 0; sel < len; sel++) {
      const f = firstRow(sel, len, size);
      assert.ok(f >= 0 && f <= Math.max(0, len - size), `in the list: len ${len} size ${size} sel ${sel} first ${f}`);
      assert.ok(sel >= f && sel < f + size, `selected shown: len ${len} size ${size} sel ${sel} first ${f}`);
      assert.ok(f >= prev, "moves forward with the selection");
      prev = f;
    }
    assert.equal(firstRow(0, len, size), 0);
    assert.equal(firstRow(len - 1, len, size), Math.max(0, len - size), "the last page at the end");
  }
  // Away from the ends the selection sits near the middle (within one row).
  const f = firstRow(15, 30, 7);
  assert.ok(Math.abs(15 - f - 3) <= 1, `centered: first ${f}`);
});

test("list cursor: one row per detent, clamped, reporting whether it moved (GroupElement)", () => {
  const c = new ListCursor();
  assert.equal(c.move(-1, 5), false);
  assert.equal(c.sel, 0);
  assert.equal(c.move(3, 5), true);
  assert.equal(c.sel, 1, "one row whatever the turn");
  c.sel = 4;
  assert.equal(c.move(1, 5), false);
  assert.equal(c.sel, 4);
  assert.equal(c.move(-2, 5), true);
  assert.equal(c.sel, 3);
  assert.equal(c.move(1, 0), true, "an empty list holds row 0");
  assert.equal(c.sel, 0);
  const s = { sel: 9 };
  assert.equal(clampSel(s, 4), 3);
  assert.equal(clampSel({ sel: -2 }, 4), 0);
  assert.equal(clampSel({ sel: 2 }, 0), 0);
});

test("identifier entry: the small knob turns A..Z, 0..9 from blank either way, the large knob moves within the field, ENT returns the letters (Pilot's Guide; DataEntryElement)", () => {
  const e = new IdSpeller(5);
  assert.equal(e.outer(1), false, "the large knob does nothing before entry starts");
  e.inner(1);
  assert.equal(e.value, "A____");
  e.inner(-1);
  assert.equal(e.value, "9____", "back past A wraps to 9");
  e.inner(1);
  assert.equal(e.value, "A____");
  assert.equal(e.outer(1), true);
  e.inner(-1);
  assert.equal(e.value, "A9___", "from blank, backwards starts at 9");
  e.outer(-5);
  assert.equal(e.cursor, 0, "one position per detent... and not before the start");
  for (let k = 0; k < 9; k++) e.outer(1);
  assert.equal(e.cursor, 4, "not past the end");
  assert.equal(e.ent(), "A9");
  assert.equal(e.editing, false);
  const blank = new IdSpeller(3);
  blank.inner(1);
  blank.cancel();
  assert.equal(blank.value, "");
  assert.equal(new IdSpeller(3).ent(), null, "nothing typed");
});

// Backspace reaches the speller as the CHAR input's character code 8 (pfd-controller.ts and mfd-controller.ts CHAR:
// String.fromCharCode(i.value)); src/ui-model.ts compares with that control character. Its doc comment says "".
const BS = String.fromCharCode(8);

test("keyboard entry: a typed key goes in at the cursor and moves on; Backspace blanks and steps back (ui-model.ts IdSpeller.typed)", () => {
  const e = new IdSpeller(4);
  for (const k of ["K", "P", "H", "X", "Z"]) {
    IdSpeller.typed = k;
    e.inner(1);
  }
  assert.equal(e.value, "KPHZ", "the last key stays on the last position");
  IdSpeller.typed = BS;
  e.inner(1);
  assert.equal(e.value, "KPH_");
  IdSpeller.typed = BS;
  e.inner(1);
  assert.equal(e.value, "KP__", "on a blank: back one, then blank it");
  assert.equal(e.cursor, 2);
  const f = new IdSpeller(3);
  IdSpeller.typed = BS;
  f.inner(1);
  assert.equal(f.value, "___");
  assert.equal(f.cursor, 0, "not before the start");
  assert.equal(IdSpeller.typed, null, "the key is taken once");
});
