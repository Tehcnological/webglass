// The NXi PFD replaces only the screen layers a change touches, as the NXi MFD does (mfdLayers). NxiPfd is built on a
// minimal fake DOM whose screen layer records which of its groups were rewritten.
import { test } from "node:test";
import assert from "node:assert/strict";

function layer() {
  const L = {
    children: [], writes: [],
    get childElementCount() { return this.children.length; },
    set innerHTML(v) {
      L.writes.push("all");
      L.children = (v.match(/<g><\/g>/g) ?? []).map((_, i) => ({ set innerHTML(m) { L.writes.push(i); this.markup = m; }, querySelectorAll: () => [] }));
    },
    querySelectorAll: () => [],
  };
  return L;
}
function el() {
  return {
    children: [], style: { setProperty() {} }, classList: { add() {} }, attrs: {}, innerHTML: "",
    appendChild(c) { this.children.push(c); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    querySelector() { return el(); },
    querySelectorAll() { return []; },
    insertAdjacentHTML() {},
    lastElementChild: layer(),
  };
}
globalThis.document = { createElementNS: () => el() };
const { NxiPfd } = await import("../dist/nxi/pfd.js");
const { pfdLayers, drawPfd } = await import("../dist/nxi/pfd-draw.js");

test("an airspeed-only update rewrites the airspeed layer and leaves the others in place", () => {
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    pfd.set({ time: 43200, ias: 100 });
    const L = pfd.layer;
    const n = L.children.length, ias = L.children.findIndex((c) => c.markup.includes('data-nxi="ias-tape"'));
    assert.ok(n > 5 && ias >= 0);
    L.writes.length = 0;
    pfd.set({ ias: 101 });
    assert.deepEqual(L.writes, [ias]);
    assert.equal(L.children.length, n);
    L.writes.length = 0;
    pfd.set({ ias: 101 });
    assert.deepEqual(L.writes, [], "an unchanged frame writes nothing");
  } finally {
    pfd.destroy();
  }
});

test("the layers joined are the whole screen, in drawing order", () => {
  const pfd = new NxiPfd(el(), { startup: 0 });
  try {
    pfd.set({ time: 43200, pitch: 3, roll: 10, ias: 110, alt: 4500, heading: 200, alerts: ["GPS fail"] });
    const v = pfd.view();
    assert.equal(pfdLayers(v).join(""), drawPfd(v));
  } finally {
    pfd.destroy();
  }
});
