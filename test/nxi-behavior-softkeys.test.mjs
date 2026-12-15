// NXi PFD softkey levels against the NXi Pilot's Guide (190-02257-00): each sublevel's Back returns to the previous level
// (p.21), the transponder's Back steps Code to Mode to the top (p.116).
import { test } from "node:test";
import assert from "node:assert/strict";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI, PARENTS } from "../dist/nxi/profile.js";

function make(t) {
  const pfd = new PfdController({ startup: 0, now: () => 0, later: () => () => {} }, NXI);
  t.after(() => pfd.destroy());
  pfd.set({});
  const S = (n) => pfd.input({ control: "SOFTKEY", value: n });
  const at = (label) => S(pfd.softkeys().findIndex((k) => k.label === label) + 1);
  return { pfd, S, at };
}

test("NXi reversionary engine levels go back one level, as on the classic unit", (t) => {
  const { pfd, at } = make(t);
  pfd.set({ reversionary: true });
  at("Engine");
  assert.equal(pfd.ui.menu, "engine");
  at("Lean");
  assert.equal(pfd.ui.menu, "lean");
  at("Back");
  assert.equal(pfd.ui.menu, "engine");
  at("System");
  at("GAL REM");
  assert.equal(pfd.ui.menu, "galrem");
  at("Back");
  assert.equal(pfd.ui.menu, "system");
  at("Back");
  assert.equal(pfd.ui.menu, "engine");
  at("Back");
  assert.equal(pfd.ui.menu, "top");
});

test("every NXi sublevel's Back goes to the level that opened it", (t) => {
  const { pfd, at } = make(t);
  for (const [menu, parent] of Object.entries(PARENTS)) {
    if (menu === "code") continue; // Back cancels the entry: xpdr (below)
    pfd.go(menu);
    at("Back");
    assert.equal(pfd.ui.menu, parent, menu);
  }
  pfd.go("top");
  at("XPDR"); at("Code");
  assert.equal(pfd.ui.menu, "code");
  at("Back");
  assert.equal(pfd.ui.menu, "xpdr");
  at("Back");
  assert.equal(pfd.ui.menu, "top");
});
