// The NXi PFD's Alerts key and window (Pilot's Guide 190-02257-00 pp.39, 58, 447): host callbacks and the flashing
// Message label. NxiPfd is built on a minimal fake DOM.
import { test } from "node:test";
import assert from "node:assert/strict";

function el() {
  const e = {
    children: [], style: { setProperty() {} }, classList: { add() {} }, attrs: {}, innerHTML: "",
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector() { return el(); },
    querySelectorAll() { return []; },
    insertAdjacentHTML() {},
  };
  // The screen layer: one group per drawing layer.
  e.lastElementChild = {
    children: [], get childElementCount() { return this.children.length; }, querySelectorAll: () => [],
    set innerHTML(v) { this.children = (v.match(/<g><\/g>/g) ?? []).map(() => ({ innerHTML: "", querySelectorAll: () => [] })); },
  };
  return e;
}
globalThis.document = { createElementNS: () => el() };
const { NxiPfd } = await import("../dist/nxi/pfd.js");

test("closing Alerts reports the acknowledged host messages, as GlassPfd does", () => {
  const closed = [];
  const pfd = new NxiPfd(el(), { startup: 0, onAlertsClosed: (m) => closed.push(...m) });
  try {
    pfd.set({ alerts: ["GPS fail"] });
    pfd.input({ control: "SOFTKEY", value: 12 });
    pfd.input({ control: "SOFTKEY", value: 12 });
    assert.deepEqual(closed, ["GPS fail"]);
  } finally {
    pfd.destroy();
  }
});

test("the Message label flashes until pressed (pp.39, 58, 447); Alerts does not", () => {
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    pfd.set({ alerts: ["GPS fail"] });
    const key = () => pfd.view().softkeys[11];
    assert.equal(key().label, "Message");
    assert.equal(key().flash, true);
    pfd.input({ control: "SOFTKEY", value: 12 });
    assert.equal(key().label, "Alerts");
    assert.ok(!key().flash);
  } finally {
    pfd.destroy();
  }
});

test("a flashing softkey's label carries the flash class", async () => {
  const { softkeyBar, keyRow, FLASH } = await import("../dist/nxi/kit.js");
  assert.match(softkeyBar(keyRow({ label: "Message", flash: true }), true), new RegExp(`class="${FLASH}">Message<`));
  assert.doesNotMatch(softkeyBar(keyRow("Alerts"), true), new RegExp(FLASH));
});

test("alert text wraps to the NXi window's width, whole words, nothing cut off", async () => {
  const { fontW } = await import("../dist/nxi/kit.js");
  const msg = "MANUAL MODE - WWWWWWWW MMMMMMMM WWWWWWWW MMMMMMMM WWW";
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    pfd.set({ alerts: [msg] });
    pfd.input({ control: "SOFTKEY", value: 12 });
    const lines = [...pfd.view().popups[0].body.matchAll(/>([^<>]+)<\/text>/g)].map((m) => m[1]);
    assert.equal(lines.join(" "), msg);
    for (const l of lines) assert.ok(fontW(l, 16) <= 294, l);
  } finally {
    pfd.destroy();
  }
});
