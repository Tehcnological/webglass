// The NXi PFD's draw state (NxiPfd.view) under failed and missing data: what the pilot can still read must be live and
// true. Built without a DOM: the view only needs the controller and the options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { NxiPfd } from "../dist/nxi/pfd.js";
import { drawPfd } from "../dist/nxi/pfd-draw.js";
import { PfdController } from "../dist/pfd-controller.js";
import { NXI } from "../dist/nxi/profile.js";

function nxi(patch, options = {}) {
  const p = Object.create(NxiPfd.prototype);
  p.options = options;
  p.c = new PfdController({ startup: 0, later: () => () => {} }, NXI);
  p.c.set(patch);
  return p;
}
const screen = (patch, options) => drawPfd(nxi(patch, options).view());

/** The markup of the named group, nested groups included; "" when it is not drawn. */
function part(markup, id) {
  const at = markup.indexOf(`<g data-nxi="${id}">`);
  if (at < 0) return "";
  let depth = 0;
  for (const m of markup.slice(at).matchAll(/<(\/?)g[\s>]/g)) {
    depth += m[1] ? -1 : 1;
    if (!depth) return markup.slice(at, at + m.index + 4);
  }
  return markup.slice(at);
}

test("a failed attitude holds the roll scale level and cannot declutter the display", () => {
  const m = screen({ pitch: 40, roll: 30, selectedAlt: 5000, failed: { attitude: true } });
  assert.doesNotMatch(part(m, "roll-scale"), /rotate/);
  // Not an unusual attitude: the selected altitude stays.
  assert.notEqual(part(m, "sel-alt"), "");
  const nan = screen({ pitch: NaN, roll: NaN });
  assert.match(nan, /data-nxi="att-fail"/);
  assert.doesNotMatch(nan, /NaN/);
});
