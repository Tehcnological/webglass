// The cursor box: moving it off a row leaves the row's own color alone.
import { test } from "node:test";
import assert from "node:assert/strict";

const el = () => ({
  style: {},
  attrs: {},
  setAttribute(k, v) { this.attrs[k] = v; },
  getAttribute(k) { return this.attrs[k] ?? null; },
  querySelector: () => null,
  before() {},
  getBBox: () => ({ x: 0, y: 0, width: 10, height: 10 }),
});
globalThis.document = { createElementNS: () => el() };
const { Highlighter } = await import("../dist/ui.js");

test("a row recolored while highlighted keeps its color when the cursor leaves", () => {
  const hl = new Highlighter();
  const row = el();
  hl.set(row, true);
  assert.equal(row.style.fill, "#000000");
  row.style.fill = "#00ffff"; // the page redraws the row's text in its own color, as PageMenuPage.draw does
  hl.set(row, false);
  assert.equal(row.style.fill, "#00ffff");
});

test("a row left black by the cursor goes back to its template color", () => {
  const hl = new Highlighter();
  const row = el();
  hl.set(row, true);
  hl.set(row, false);
  assert.equal(row.style.fill, "");
});

test("an identifier drawn with its own inline ink stays visible after moving the cursor", () => {
  const hl = new Highlighter();
  const cell = el();
  cell.style.fill = "rgb(128, 255, 255)";
  hl.set(cell, true);
  hl.set(cell, true); // another draw under the stationary cursor
  hl.set(cell, false);
  assert.equal(cell.style.fill, "rgb(128, 255, 255)");
});

test("a span runs the cursor box across the row instead of hugging the text", () => {
  const boxes = [];
  globalThis.document = { createElementNS: () => { const b = el(); boxes.push(b); return b; } };
  const hl = new Highlighter();
  hl.set(el(), true, { x: 738, w: 283 });
  hl.set(el(), true);
  assert.deepEqual([boxes[0].attrs.x, boxes[0].attrs.width], ["738", "283"]);
  assert.deepEqual([boxes[1].attrs.x, boxes[1].attrs.width], ["-2", "14"]);
});
