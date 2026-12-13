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
  e.lastElementChild = { innerHTML: "", querySelectorAll: () => [] };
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
