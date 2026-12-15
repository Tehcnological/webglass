// Bezel input on a fake DOM that dispatches as a browser does (window capture, target, bubbling to the window) and
// honours listener signals: held keys, blur, other pointers, the wheel and teardown. node --test (after npm run build).
import { test } from "node:test";
import assert from "node:assert/strict";
import { SPOTS, bezelInput, keyInput } from "../dist/bezel.js";
import { GUARD_MS } from "../dist/knob-touch.js";

const listen = (list, t, f, o) => {
  const l = { t, f, capture: o === true || !!o?.capture, signal: o?.signal };
  list.push(l);
};
const call = (list, t, e, capture) => {
  for (const l of [...list]) if (l.t === t && !l.signal?.aborted && (capture === undefined || l.capture === capture)) l.f(e);
};
let win = [];
function el() {
  const on = [];
  return {
    children: [], dataset: {}, attrs: {}, style: {}, classList: { add() {} }, textContent: "", parent: null,
    appendChild(c) { c.parent = this; this.children.push(c); return c; },
    insertBefore(c) { return this.appendChild(c); },
    remove() { const p = this.parent; if (p) p.children.splice(p.children.indexOf(this), 1); this.parent = null; },
    contains(n) { for (; n; n = n.parent) if (n === this) return true; return false; },
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    getAttribute(k) { return k === "data-spot" ? this.dataset.spot ?? null : this.attrs[k] ?? null; },
    addEventListener(t, f, o) { listen(on, t, f, o); },
    fire(t, e) { call(on, t, e); },
    releasePointerCapture() {},
    getBoundingClientRect() { return { width: 1012 }; },
  };
}
globalThis.document = { createElementNS: () => el() };
globalThis.window = {
  addEventListener(t, f, o) { listen(win, t, f, o); },
  removeEventListener(t, f, o) { win = win.filter((l) => !(l.t === t && l.f === f && l.capture === (o === true || !!o?.capture))); },
  setTimeout: (...a) => setTimeout(...a),
};

let now = 0;
function bezel(keep = false) {
  if (!keep) win = [];
  const inputs = [];
  const svg = el();
  const destroy = bezelInput(svg, (i) => inputs.push(`${i.control} ${i.value}`));
  const layer = svg.children[0];
  const spot = (pred) => layer.children.find((c) => c.dataset.spot === String(SPOTS.findIndex(pred)));
  const key = (click) => spot((s) => s.click === click && !s.arrow);
  const arrow = (click, value) => spot((s) => s.arrow && s.click === click && s.value === value);
  // A pointer event: window capture, then the target and its ancestors, then the window.
  const ev = (target, type, extra = {}) => {
    now += extra.dt ?? 0;
    const e = { button: 0, buttons: type === "pointerup" ? 0 : 1, pointerId: 1, pointerType: "mouse", clientX: 0, clientY: 0, shiftKey: false, timeStamp: now, target, preventDefault() {}, ...extra };
    call(win, type, e, true);
    for (let n = target; n; n = n.parent) n.fire(type, e);
    call(win, type, e, false);
  };
  const wheel = (target, deltaY, dt = 500, shiftKey = false) => ev(target, "wheel", { deltaY, deltaX: 0, deltaMode: 0, dt, shiftKey });
  return { inputs, svg, layer, key, arrow, ev, wheel, destroy };
}
const blur = () => call(win, "blur", {}, false);

test("a held Enter or Escape acts once: its auto-repeat confirms nothing more", () => {
  const { inputs, svg } = bezel();
  const down = (key, repeat = false) => svg.fire("keydown", { key, repeat, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
  down("Enter"); down("Enter", true); down("Enter", true);
  down("Escape"); down("Escape", true);
  down("Backspace"); down("Backspace", true); // holding Backspace still clears back
  down("k"); down("k", true);
  assert.deepEqual(inputs, ["ENT 1", "CLR 1", "CHAR 8", "CHAR 8", "CHAR 75", "CHAR 75"]);
  assert.equal(keyInput({ key: "Enter", repeat: true, ctrlKey: false, metaKey: false, altKey: false }), null);
});

test("leaving the window stops a held arrow and a pending long press", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inputs, key, arrow, ev } = bezel();
  ev(arrow("HEADING", 1), "pointerdown");
  t.mock.timers.tick(350);
  blur();
  t.mock.timers.tick(2000);
  assert.deepEqual(inputs, ["HEADING 1", "HEADING 1"]);
  inputs.length = 0;
  ev(key("CLR"), "pointerdown", { pointerType: "touch", pointerId: 5 });
  blur();
  t.mock.timers.tick(2000);
  ev(key("CLR"), "pointerup", { pointerType: "touch", pointerId: 5 });
  assert.deepEqual(inputs, [], "no CLR_HOLD and no CLR: the press ended when the window lost focus");
});

test("a pointercancel anywhere ends the press it belongs to", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inputs, svg, key, ev } = bezel();
  ev(key("CLR"), "pointerdown", { pointerType: "touch", pointerId: 5 });
  ev(svg, "pointercancel", { pointerType: "touch", pointerId: 5 }); // the browser took it, off the layer
  t.mock.timers.tick(2000);
  assert.deepEqual(inputs, []);
});

test("another pointer neither ends, interrupts nor adds to a held press", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inputs, svg, key, arrow, ev } = bezel();
  const up = arrow("HEADING", 1);
  ev(up, "pointerdown");
  ev(svg, "pointerup", { pointerType: "touch", pointerId: 7 }); // a finger lifts elsewhere
  ev(key("ENT"), "pointerout", { pointerType: "touch", pointerId: 7 }); // and slides off a key
  ev(svg, "pointercancel", { pointerType: "touch", pointerId: 7 });
  t.mock.timers.tick(350);
  assert.deepEqual(inputs, ["HEADING 1", "HEADING 1"], "the arrow kept turning");
  ev(arrow("CRS", -1), "pointerdown", { pointerType: "pen", pointerId: 8 }); // a pen on another arrow
  t.mock.timers.tick(90);
  assert.deepEqual(inputs, ["HEADING 1", "HEADING 1", "HEADING 1"], "the pen neither stopped HDG nor turned CRS");
  ev(up, "pointerup");
  t.mock.timers.tick(1000);
  assert.equal(inputs.length, 3, "lifting the pointer that pressed stops it");
  inputs.length = 0;

  ev(key("CLR"), "pointerdown", { pointerType: "touch", pointerId: 5 });
  ev(key("ENT"), "pointerdown", { pointerType: "touch", pointerId: 6, dt: 100 });
  ev(key("ENT"), "pointerup", { pointerType: "touch", pointerId: 6, dt: 100 });
  ev(key("ENT"), "click", { pointerId: 6 });
  ev(key("MENU"), "click", { pointerType: "mouse", pointerId: 1 }); // the mouse while a finger holds CLR
  t.mock.timers.tick(2000);
  ev(key("CLR"), "pointerup", { pointerType: "touch", pointerId: 5 });
  assert.deepEqual(inputs, ["CLR_HOLD 1"], "the second finger and the mouse waited; CLR's long press still came");
  ev(key("ENT"), "pointerdown", { pointerType: "touch", pointerId: 9 });
  ev(key("ENT"), "pointerup", { pointerType: "touch", pointerId: 9 });
  assert.deepEqual(inputs, ["CLR_HOLD 1", "ENT 1"], "the next press works");
});

test("a press on one display and a lift on the other are each their own", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const a = bezel();
  const b = bezel(true);
  a.ev(a.arrow("HEADING", 1), "pointerdown");
  b.ev(b.key("ENT"), "pointerdown", { pointerType: "touch", pointerId: 4 });
  b.ev(b.key("ENT"), "pointerup", { pointerType: "touch", pointerId: 4 });
  t.mock.timers.tick(350);
  assert.deepEqual(a.inputs, ["HEADING 1", "HEADING 1"], "the PFD's arrow kept turning");
  assert.deepEqual(b.inputs, ["ENT 1"]);
  b.ev(b.key("CLR"), "pointerdown", { pointerType: "touch", pointerId: 4 });
  a.ev(a.svg, "pointerup"); // the mouse lifts
  t.mock.timers.tick(2000);
  b.ev(b.key("CLR"), "pointerup", { pointerType: "touch", pointerId: 4 });
  assert.deepEqual(b.inputs, ["ENT 1", "CLR_HOLD 1"], "the MFD's long press survived the PFD's lift");
});

test("the wheel's leftover travel and fast spin belong to one knob turned one way", () => {
  const { inputs, key, wheel } = bezel();
  const hdg = key("HEADING_PRESS"), crs = key("CRS_CENTER");
  wheel(hdg, -60);
  wheel(crs, -60, 500);
  assert.deepEqual(inputs, [], "half a notch on HDG and half on CRS turn neither");
  wheel(crs, -60, 500);
  assert.deepEqual(inputs, ["CRS 1"]);
  inputs.length = 0;
  wheel(hdg, -60, 500);
  wheel(hdg, 100, 500);
  assert.deepEqual(inputs, ["HEADING -1"], "a reversal starts afresh: no leftover up travel eats the down notch");
  inputs.length = 0;
  wheel(hdg, -100, 500);
  wheel(crs, -100, 20);
  wheel(hdg, 100, 20);
  assert.deepEqual(inputs, ["HEADING 1", "CRS 1", "HEADING -1"], "another knob, or a reversal, is not a fast spin");
  wheel(hdg, 100, 20);
  assert.deepEqual(inputs.at(-1), "HEADING -5", "a fast spin one way still speeds up");
  inputs.length = 0;
  const com = key("COM_TOGGLE");
  wheel(com, -60, 500);
  wheel(com, -60, 500, true); // shift: the outer ring
  assert.deepEqual(inputs, [], "the inner knob's half notch does not turn the outer ring");
});

test("after teardown a retained display reports nothing", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { inputs, svg, key, arrow, ev, wheel, destroy } = bezel();
  ev(key("ALT_PRESS"), "pointerdown", { pointerType: "touch" });
  ev(key("ALT_PRESS"), "pointerup", { pointerType: "touch", dt: 50 });
  const pop = svg.children.find((c) => c.attrs["data-webglass-pop"] !== undefined);
  assert.ok(pop, "a popout open");
  destroy();
  assert.equal(pop.parent, null, "the popout closed");
  assert.equal(svg.getAttribute("tabindex"), null);
  assert.equal(svg.children.length, 0, "removed the inactive hotspots");
  svg.fire("keydown", { key: "Enter", ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
  for (const s of [key("ENT"), arrow("HEADING", 1), key("CLR"), key("HEADING_PRESS")]) {
    ev(s, "pointerdown", { dt: GUARD_MS });
    ev(s, "pointerup");
    ev(s, "click");
    ev(s, "pointerdown", { pointerType: "touch", pointerId: 3 });
    ev(s, "pointermove", { pointerType: "touch", pointerId: 3, clientY: -100 });
    ev(s, "pointerup", { pointerType: "touch", pointerId: 3 });
    wheel(s, -300);
  }
  t.mock.timers.tick(5000);
  assert.deepEqual(inputs, []);
});
