// Mouse input on the bezel, as FG1000's GUI window takes it (Nasal/GUI.nas, Copyright 2018 Stuart Buchanan,
// GPL-2.0-or-later): the wheel turns a knob (with shift, the outer ring of a dual knob), a click pushes it or a
// button (with shift, a long press), and the twelve keys under the screen are softkeys 1 to 12.
// v13 trainer: a click on an arrow beside a knob turns it, and holding it keeps turning (FG1000 has the wheel only).
// Touch (this package's, not FG1000's): taps and holds act as clicks and holds; arrows get bigger hotspots (TOUCH_PAD)
// wherever any input is touch, so a touch-screen laptop's mouse sees a slightly bigger hover glow on them.
// Knob and button behavior: Nasal/MFDPages/Surround/SurroundController.nas.
import { clamp, mod } from "./page.js";
import type { Radios } from "./surround.js";
import type { AfcsKey } from "./afcs.js";
import { knobTouch } from "./knob-touch.js";

export type Control =
  | "NAV_VOL" | "NAV_ID" | "NAV_FREQ_TRANSFER" | "NAV_OUTER" | "NAV_INNER" | "NAV_TOGGLE" | "HEADING" | "HEADING_PRESS"
  | "ALT_OUTER" | "ALT_INNER" | "ALT_PRESS" | "COM_VOL" | "COM_VOL_TOGGLE" | "COM_FREQ_TRANSFER" | "COM_FREQ_TRANSFER_HOLD"
  | "COM_OUTER" | "COM_INNER" | "COM_TOGGLE" | "CRS" | "BARO" | "CRS_CENTER" | "RANGE" | "JOYSTICK_PRESS"
  | "JOYSTICK_HORIZONTAL" | "JOYSTICK_VERTICAL" | "DTO" | "FPL" | "CLR" | "CLR_HOLD" | "MENU" | "PROC" | "ENT"
  | "FMS_OUTER" | "FMS_INNER" | "FMS_CRSR" | "SOFTKEY" | "CHAR" | AfcsKey;

/** One bezel input: a knob turned (value +1 a detent clockwise, -1 counterclockwise; HDG and CRS 5 on a fast wheel spin), a push (1), a softkey (1 to 12), or a key typed on the computer keyboard (CHAR: its character code, 8 for Backspace). */
export interface Input { control: Control; value: number }

/** Values the knobs change on either unit. The MFD does not draw them but its knobs turn them, as on the real unit. */
export interface Knobs {
  /** Magnetic heading, degrees. */ heading: number;
  /** Degrees. */ headingBug: number;
  /** Selected course, degrees. */ course: number;
  /** Inches of mercury. */ baro: number;
  /** Feet. */ alt: number;
  /** Feet; null hides the selected altitude. */ selectedAlt: number | null;
  radios: Radios;
  /** NAV and COM volume, 0 to 1 (both radios of a kind share one, as in FG1000). */ navVolume: number;
  comVolume: number;
  /** NAV station identifier audio, switched by pushing the NAV volume knob. */ navIdent: boolean;
}

/**
 * A hotspot. `arrow`: it turns a knob or moves the joystick, repeating while held, drawn as an arrow here (`dir`, the
 * way it points in degrees, 0 right and 90 down; `size`, 1 for a large knob) or printed on the bezel. `also`: a
 * second input a click reports (the joystick's diagonals). `shiftClick`: what Shift+click does, and pressing and holding.
 */
export type Spot = {
  box: [number, number, number, number]; wheel?: Control; shiftWheel?: Control; click?: Control; shiftClick?: Control; value?: number;
  arrow?: "drawn" | "printed"; dir?: number; size?: number; also?: Input; /** A key drawn here, with this label. */ label?: string;
};

// v13 trainer: arrows beside each knob turn it a detent per click, the left ones counterclockwise; on a dual knob the
// upper pair turns the outer ring and the lower pair the inner knob. Here they sit in the top corners of the knob's
// box (its label is above it), the inner pair below the outer. The wheel works over them too.
const turn = (box: Spot["box"], k: Spot, click: Control, value: number, size: number): Spot =>
  ({ box, wheel: k.wheel, shiftWheel: k.shiftWheel, click, value, arrow: "drawn", dir: value < 0 ? 180 : 0, size });
function arrows(k: Spot): Spot[] {
  const [x1, y1, x2] = k.box;
  const pair = (l: Spot["box"], r: Spot["box"], click: Control, size: number) => [turn(l, k, click, -1, size), turn(r, k, click, 1, size)];
  if (x2 - x1 < 60) return pair([x1 - 10, y1 - 2, x1 + 4, y1 + 12], [x2 - 4, y1 - 2, x2 + 10, y1 + 12], k.wheel!, 0.6); // volume
  const outer = pair([x1, y1 - 4, x1 + 18, y1 + 14], [x2 - 18, y1 - 4, x2, y1 + 14], k.shiftWheel ?? k.wheel!, 1);
  if (!k.shiftWheel) return outer;
  return [...outer, ...pair([x1 - 6, y1 + 16, x1 + 12, y1 + 32], [x2 - 12, y1 + 16, x2 + 6, y1 + 32], k.wheel!, 0.65)];
}
// The joystick's diagonals, between its printed up, down, left and right.
const diagonal = (box: Spot["box"], h: number, v: number): Spot => ({
  box, click: "JOYSTICK_HORIZONTAL", value: h, also: { control: "JOYSTICK_VERTICAL", value: v },
  arrow: "drawn", dir: (Math.atan2(v, h) * 180) / Math.PI, size: 0.6,
});

// The RANGE cluster's boxes are placed on the fascia's knob and its printed arrows, - and +, not where GUI.nas puts them
// (the knob, up and down 6 px right of the art, left and right 8 px low; README, "Where it follows the G1000 trainer"),
// so the hover glow lands on what it lights. `range` takes edges relative to the knob's center.
const [RX, RY] = [1314, 526];
const range = (l: number, t: number, r: number, b: number): Spot["box"] => [RX + l, RY + t, RX + r, RY + b];

// GUI.nas WHEEL_HOT_SPOTS and CLICK_HOT_SPOTS merged per control, in bezel pixels (top left, bottom right).
export const SPOTS: Spot[] = [
  { box: [65, 45, 112, 90], wheel: "NAV_VOL", click: "NAV_ID" },
  { box: [100, 102, 150, 138], click: "NAV_FREQ_TRANSFER" },
  { box: [45, 168, 135, 250], wheel: "NAV_INNER", shiftWheel: "NAV_OUTER", click: "NAV_TOGGLE" },
  { box: [45, 338, 135, 411], wheel: "HEADING", click: "HEADING_PRESS" },
  // The ALT knob pushes too (FG1000 has no push); the push changes nothing.
  { box: [45, 800, 135, 880], wheel: "ALT_INNER", shiftWheel: "ALT_OUTER", click: "ALT_PRESS" },
  { box: [1290, 45, 1340, 90], wheel: "COM_VOL", click: "COM_VOL_TOGGLE" },
  { box: [1250, 100, 1300, 140], click: "COM_FREQ_TRANSFER", shiftClick: "COM_FREQ_TRANSFER_HOLD" },
  { box: [1275, 170, 1355, 245], wheel: "COM_INNER", shiftWheel: "COM_OUTER", click: "COM_TOGGLE" },
  { box: [1275, 331, 1355, 410], wheel: "CRS", shiftWheel: "BARO", click: "CRS_CENTER" },
  { box: range(-25, -25, 25, 25), wheel: "RANGE", click: "JOYSTICK_PRESS" },
  // Below the RANGE - and +. The printed left and right arrows are 41 and 44 px from the center.
  { box: range(-59, -12, -25, 12), click: "JOYSTICK_HORIZONTAL", value: -1, arrow: "printed" },
  { box: range(25, -12, 63, 12), click: "JOYSTICK_HORIZONTAL", value: 1, arrow: "printed" },
  { box: range(-25, -60, 25, -25), click: "JOYSTICK_VERTICAL", value: -1, arrow: "printed" },
  { box: range(-25, 25, 25, 60), click: "JOYSTICK_VERTICAL", value: 1, arrow: "printed" },
  { box: [1255, 620, 1305, 660], click: "DTO" },
  { box: [1255, 670, 1305, 710], click: "FPL" },
  { box: [1255, 720, 1305, 760], click: "CLR", shiftClick: "CLR_HOLD" },
  { box: [1325, 620, 1380, 660], click: "MENU" },
  { box: [1325, 670, 1380, 710], click: "PROC" },
  { box: [1325, 720, 1380, 760], click: "ENT" },
  { box: [1275, 800, 1355, 880], wheel: "FMS_INNER", shiftWheel: "FMS_OUTER", click: "FMS_CRSR" },
  // SOFTKEY_HOTSPOTS
  ...[205, 290, 375, 460, 545, 630, 715, 800, 885, 970, 1055, 1145].map(
    (x, i): Spot => ({ box: [x, 830, x + 60, 875], click: "SOFTKEY", value: i + 1 }),
  ),
  // RANGE turns on the - and + printed beside it.
  { box: range(-50, -32, -30, -12), wheel: "RANGE", click: "RANGE", value: -1, arrow: "printed" },
  { box: range(34, -32, 54, -12), wheel: "RANGE", click: "RANGE", value: 1, arrow: "printed" },
  // The lower diagonals reach up to the side arrows, so no gap below those is dead.
  diagonal(range(-58, -56, -26, -32), -1, -1),
  diagonal(range(26, -56, 58, -32), 1, -1),
  diagonal(range(-58, 12, -26, 58), -1, 1),
  diagonal(range(26, 12, 58, 58), 1, 1),
];
// After the knobs' own spots, so an arrow is on top of the knob it turns.
SPOTS.push(...SPOTS.filter((s) => s.wheel && s.wheel !== "RANGE" && !s.arrow).flatMap(arrows));

/**
 * The GFC 700's keys, on the MFD (v13 trainer; the GDU 1044B's left column): two columns of six between the HDG and ALT
 * knobs. FG1000's bezel is the GDU 1040's, without them, so they are drawn here as copies of its FPL key.
 */
export const AFCS_SPOTS: Spot[] = (
  [["AP", "FD"], ["HDG", "ALT"], ["NAV", "VNV"], ["APR", "BC"], ["VS", "NOSE_UP"], ["FLC", "NOSE_DN"]] as [AfcsKey, AfcsKey][]
).flatMap((row, i) => row.map((click, j): Spot => {
  // The FMS keys' size and spacing (69 x 52), as FG1000's GDU-1044B.png lays them out, centered on the HDG and ALT knobs'
  // column between PUSH HDG SYNC (to y 445) and the ALT label (from y 769).
  const [x, y] = [90 + (j - 0.5) * 69, 477 + i * 52];
  return { box: [x - 25, y - 20, x + 25, y + 20], click, label: click.replace("_", " ") };
})).sort((a, b) => a.box[0] - b.box[0]);

// On a touch screen each arrow's hotspot grows by up to this much a side (viewBox units), for a finger. This package's
// addition: FG1000 has the mouse wheel only.
export const TOUCH_PAD = 8;

/**
 * Each spot's box, arrows grown by up to `pad` a side. A side stops at any spot the arrow did not already overlap; facing
 * another arrow, which grows too, it stops halfway across the gap. Other spots keep their boxes.
 */
export function touchBoxes(spots: Spot[], pad: number): Spot["box"][] {
  const hit = (a: Spot["box"], b: Spot["box"]) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
  return spots.map((s) => {
    if (!s.arrow || !pad) return s.box;
    const [x1, y1, x2, y2] = s.box;
    const g: Spot["box"] = [x1 - pad, y1 - pad, x2 + pad, y2 + pad];
    for (const o of spots) {
      const [a1, b1, a2, b2] = o.box;
      // An arrow grows too: test against as far as it could reach.
      const reach: Spot["box"] = o.arrow ? [a1 - pad, b1 - pad, a2 + pad, b2 + pad] : o.box;
      if (o === s || hit(s.box, o.box) || !hit(g, reach)) continue;
      const edge = (mine: number, theirs: number) => (o.arrow ? (mine + theirs) / 2 : theirs);
      // Pull in the side facing it. For a diagonal neighbour: against an arrow, the axis with the wider gap, so both
      // arrows cut the same one; against anything else, whichever side gives up less.
      const cuts: [number, number][] = [];
      if (a2 <= x1) cuts.push([0, edge(x1, a2)]);
      if (a1 >= x2) cuts.push([2, edge(x2, a1)]);
      if (b2 <= y1) cuts.push([1, edge(y1, b2)]);
      if (b1 >= y2) cuts.push([3, edge(y2, b1)]);
      const wideX = Math.max(a1 - x2, x1 - a2) >= Math.max(b1 - y2, y1 - b2);
      const cost = (c: [number, number]) => (o.arrow ? +((c[0] % 2 === 0) !== wideX) : Math.abs(g[c[0]] - c[1]));
      const [side, at] = cuts.sort((p, q) => cost(p) - cost(q))[0];
      g[side] = side < 2 ? Math.max(g[side], at) : Math.min(g[side], at);
    }
    return g;
  });
}

const NS = "http://www.w3.org/2000/svg";
// fascia.svg draws the bezel 1 px right of and 132 px below GUI.nas's coordinates.
const DX = 1;
const DY = 132;
// One detent per 100 px of wheel travel: one notch of a mouse wheel; a trackpad needs a longer swipe.
const DETENT = 100;
// Holding an arrow turns again after REPEAT_DELAY ms, then every REPEAT_EVERY ms.
const REPEAT_DELAY = 350;
const REPEAT_EVERY = 90;
// Holding a key this long is a long press (COM transfer: 121.5; CLR on the MFD: navigation map), as on the real unit.
const HOLD = 2000;

/** Detents one wheel notch turns: HDG and CRS turn 5 when the wheel spins fast (`gap`, ms since the last notch), as a quick twist does. */
export function wheelStep(control: Control, gap: number): number {
  return (control === "HEADING" || control === "CRS") && gap < 100 ? 5 : 1;
}

/** Draws the GFC 700 keys as copies of the bezel's FPL key (fascia.svg's g13091). */
function drawKeys(svg: SVGSVGElement, before: Element) {
  const fpl = svg.querySelector("#g13091");
  if (!fpl) return;
  for (const s of AFCS_SPOTS) {
    const [x1, y1, x2, y2] = s.box;
    const g = svg.insertBefore(document.createElementNS(NS, "g"), before);
    // The FPL key's center in fascia.svg is (1281.7, 823.7).
    g.setAttribute("transform", `translate(${(x1 + x2) / 2 + DX - 1281.7} ${(y1 + y2) / 2 + DY - 823.7})`);
    const key = g.appendChild(fpl.cloneNode(true) as Element);
    for (const e of [key, ...key.querySelectorAll("[id]")]) e.removeAttribute("id");
    const text = key.querySelector("text")!;
    const span = text.querySelector("tspan")!;
    // Centered on the key (x in the text's own scaled units).
    for (const e of [text, span]) e.setAttribute("x", "177.35");
    text.setAttribute("text-anchor", "middle");
    const [top, word] = s.label!.split(" ");
    span.textContent = word ?? top;
    if (word) {
      // NOSE UP and NOSE DN: a small NOSE over the larger word, as GDU-1044B.png has them.
      const y = Number(span.getAttribute("y"));
      span.setAttribute("y", String(y + 2.5));
      const nose = text.insertBefore(span.cloneNode() as Element, span);
      nose.textContent = top;
      nose.setAttribute("y", String(y - 5.3));
      (nose as SVGElement).style.fontSize = "5.4px";
    }
  }
}

/**
 * Adds the hotspots to a display drawn with its bezel and reports each input; `afcs` adds the GFC 700 keys. Returns a
 * function that removes every listener it added, so a display kept after it reports nothing.
 */
export function bezelInput(svg: SVGSVGElement, onInput: (input: Input) => void, afcs = false): () => void {
  const spots = afcs ? [...SPOTS, ...AFCS_SPOTS] : SPOTS;
  const ac = new AbortController();
  const on = { signal: ac.signal };
  const touchAction = svg.style.touchAction;
  const tabIndex = svg.getAttribute("tabindex");
  const layer = svg.appendChild(document.createElementNS(NS, "g"));
  if (afcs) drawKeys(svg, layer);
  layer.setAttribute("fill", "transparent");
  layer.setAttribute("cursor", "pointer");
  // Touch: a press never scrolls, zooms, selects or brings up a callout; a held key stays a long press.
  layer.setAttribute("style", "touch-action:none;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none");
  // Touch and pen only: a mouse's right-click keeps the browser's menu (a plain MouseEvent has no pointerType).
  layer.addEventListener("contextmenu", (e) => {
    const type = (e as PointerEvent).pointerType;
    if (type && type !== "mouse") e.preventDefault();
  }, on);
  const touchy = typeof matchMedia === "function" && matchMedia("(any-pointer: coarse)").matches;
  const boxes = touchBoxes(spots, touchy ? TOUCH_PAD : 0);
  // For the mouse, a slight glow shows where an arrow is, and its drawn arrow brightens.
  layer.appendChild(document.createElementNS(NS, "style")).textContent =
    '[data-input="mouse"] .webglass-arrow:hover{fill:rgba(255,255,255,.14)}[data-input="mouse"] .webglass-arrow:hover+path{fill-opacity:1}';
  for (const [i, s] of spots.entries()) {
    const [x1, y1, x2, y2] = s.box;
    const [h1, v1, h2, v2] = boxes[i];
    const r = layer.appendChild(document.createElementNS(NS, "rect"));
    for (const [k, v] of Object.entries({ x: h1 + DX, y: v1 + DY, width: h2 - h1, height: v2 - v1, rx: s.arrow ? 3 : 0 })) r.setAttribute(k, String(v));
    r.dataset.spot = String(i);
    if (!s.arrow) continue;
    r.classList.add("webglass-arrow");
    if (s.arrow === "printed") continue;
    const a = (s.size ?? 1) * 6;
    const p = layer.appendChild(document.createElementNS(NS, "path"));
    p.setAttribute("d", `M${a} 0L${-a} ${-a * 0.8}L${-a} ${a * 0.8}Z`);
    p.setAttribute("transform", `translate(${(x1 + x2) / 2 + DX} ${(y1 + y2) / 2 + DY}) rotate(${s.dir ?? 0})`);
    p.setAttribute("fill", "#e6e6e6");
    p.setAttribute("fill-opacity", "0.6");
    p.setAttribute("pointer-events", "none");
  }
  // No data-spot is no spot (Number(null) would be 0, NAV's volume knob): a click can land on the layer itself.
  const spot = (e: Event): Spot | undefined => {
    const i = (e.target as Element).getAttribute?.("data-spot");
    return i == null ? undefined : spots[Number(i)];
  };
  const fire = (s: Spot, control: Control) => {
    onInput({ control, value: s.value ?? 1 });
    if (s.also && !ac.signal.aborted) onInput(s.also);
  };

  let travel = 0;
  let last = -Infinity;
  // The leftover travel and the fast-spin timing are one knob's, turned one way: another knob or a reversal starts afresh.
  let turning = "";
  layer.addEventListener("wheel", (e) => {
    const s = spot(e);
    const control = e.shiftKey ? s?.shiftWheel : s?.wheel;
    if (!control) return;
    e.preventDefault();
    // Some browsers turn shift+wheel into horizontal scrolling.
    const delta = (e.deltaY || e.deltaX) * (e.deltaMode === 1 ? 33 : 1);
    if (!delta) return;
    const way = control + (delta < 0 ? "+" : "-");
    if (way !== turning) (turning = way), (travel = 0), (last = -Infinity);
    travel += delta;
    while (Math.abs(travel) >= DETENT && !ac.signal.aborted) {
      const dir = travel < 0 ? 1 : -1; // wheel up turns clockwise
      travel += dir * DETENT;
      const step = wheelStep(control, e.timeStamp - last);
      last = e.timeStamp;
      onInput({ control, value: dir * step });
    }
  }, { passive: false, ...on });

  // Arrows turn on press and keep turning while held; other spots act on click, or for touch on lifting the finger
  // over the spot it went down on (a touch held past about half a second gets no click).
  let timer = 0;
  let held = false;
  let down: Spot | undefined;
  let tapped = false; // a touch acted on pointerup: skip the click that may follow
  // The pointer pressing the bezel: until it lifts, other pointers' presses, lifts and clicks do nothing here, as a second
  // finger waits while one holds a knob (knob-touch.ts).
  let owner: number | undefined;
  const stop = () => clearTimeout(timer);
  const end = (e: PointerEvent) => {
    if (e.pointerId !== owner) return;
    stop();
    owner = undefined;
    if (e.type === "pointercancel") down = undefined;
  };
  const other = (e: PointerEvent) => owner !== undefined && e.pointerId !== owner;
  // A display with its bezel is a control surface: a press on it never pans or zooms the page (and so never ends in a
  // pointercancel). Chrome reads touch-action on the svg root only, not on its children.
  svg.style.touchAction = "none";
  // Knobs by touch or pen: slides, taps and popouts (knob-touch.ts).
  const touch = knobTouch(svg, onInput, [DX, DY], 1407, spots, wheelStep);
  // Arrows light on hover only for the mouse; by touch or pen they are bezel art, their presses the knob's (knob-touch.ts).
  const mode = (e: PointerEvent) => {
    const m = e.pointerType === "mouse" ? "mouse" : "touch";
    if (layer.getAttribute("data-input") !== m) layer.setAttribute("data-input", m); // moves come dozens a second
  };
  layer.setAttribute("data-input", typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches ? "touch" : "mouse");
  svg.addEventListener("pointerdown", mode, on);
  svg.addEventListener("pointermove", mode, on);
  layer.addEventListener("pointerdown", (e) => {
    if (other(e)) return;
    const s = spot(e);
    down = undefined; // a press that is not the primary button's, or began off the bezel, lifts on no key
    tapped = false;
    if (e.button !== 0 || touch.swallowed()) return;
    held = false; // a long press released off the bezel never got its click: don't swallow this gesture's
    down = s;
    owner = e.pointerId;
    // A touch is captured by the spot it starts on; released, sliding off fires pointerout and stops an arrow.
    const t = e.target as Element;
    if (t.hasPointerCapture?.(e.pointerId)) t.releasePointerCapture(e.pointerId); // a pen or mouse is not captured: releasing it throws
    if (e.pointerType !== "mouse" && touch.down(e, s)) return void (down = undefined);
    if (s?.shiftClick && !s.arrow) {
      stop();
      const control = s.shiftClick;
      timer = window.setTimeout(() => ((held = true), fire(s, control)), HOLD);
      return;
    }
    if (!s?.arrow || !s.click) return;
    const control = s.click;
    stop();
    fire(s, control);
    const again = (wait: number) => {
      // The host may unmount the display from inside the input callback.
      if (owner === e.pointerId) timer = window.setTimeout(() => (fire(s, control), again(REPEAT_EVERY)), wait);
    };
    again(REPEAT_DELAY);
  }, on);
  layer.addEventListener("pointerout", (e) => e.pointerId === owner && stop(), on);
  // Capture the lift even when a host stops it bubbling. Keep the down spot for the layer to decide a tap.
  window.addEventListener("pointerup", end, { ...on, capture: true });
  window.addEventListener("pointercancel", end, { ...on, capture: true });
  window.addEventListener("blur", () => (stop(), (owner = down = undefined)), on);
  layer.addEventListener("pointerup", (e) => {
    const s = spot(e);
    if (other(e) || touch.swallowed()) return;
    if (e.pointerType === "mouse") return;
    tapped = true; // a touch's late click, if one comes, is never a press: this lift decided it
    const from = down;
    down = undefined;
    if (touch.up(e)) return;
    if (e.button !== 0 || !s || s !== from || s.arrow || held || !s.click) return;
    fire(s, s.click);
  }, on);
  layer.addEventListener("click", (e) => {
    const s = spot(e);
    if (owner !== undefined || touch.swallowed()) return; // another pointer's press is still down
    if (tapped) return void (tapped = false);
    if (!s || s.arrow) return;
    if (held) return void (held = false); // the long press already acted
    const control = e.shiftKey ? s.shiftClick : s.click;
    if (control) fire(s, control);
  }, on);
  // Keys go to the display last clicked (it takes focus).
  svg.setAttribute("tabindex", "0");
  svg.addEventListener("keydown", (e) => {
    const i = keyInput(e);
    if (!i) return;
    e.preventDefault();
    onInput(i);
  }, on);
  return () => {
    if (ac.signal.aborted) return;
    stop();
    owner = down = undefined;
    touch.destroy();
    ac.abort();
    layer.remove();
    svg.style.touchAction = touchAction;
    if (tabIndex === null) svg.removeAttribute("tabindex");
    else svg.setAttribute("tabindex", tabIndex);
  };
}

/** A key typed on a focused display: a letter or digit (upper case) or Backspace types into the identifier under the
 * cursor, Enter is ENT and Escape is CLR. Not on the real unit (NXi's keypad works the same way). A held Enter or Escape
 * acts once: its auto-repeat (`repeat`) would answer the next question too, as a key on the bezel acts once a press. */
export function keyInput(e: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey"> & { repeat?: boolean }): Input | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  if (e.repeat && (e.key === "Enter" || e.key === "Escape")) return null;
  if (/^[a-z0-9]$/i.test(e.key)) return { control: "CHAR", value: e.key.toUpperCase().charCodeAt(0) };
  const k: Record<string, Input> = { Backspace: { control: "CHAR", value: 8 }, Enter: { control: "ENT", value: 1 }, Escape: { control: "CLR", value: 1 } };
  return k[e.key] ?? null;
}

// NAV and COM bands in whole MHz (Constants.nas). Frequencies are worked in kHz to keep them exact.
const NAV = [108, 117];
const COM = [118, 136];

/**
 * The knob and button changes SurroundController makes, as a patch; null when the input does not change these values.
 * `toStation` is the magnetic bearing to the station of the NAV radio the CDI shows, if the host gives one.
 */
export function adjust({ control, value }: Input, k: Knobs, sel: { nav: 1 | 2; com: 1 | 2 }, toStation?: number | null): Partial<Knobs> | null {
  const d = value > 0 ? 1 : -1;
  switch (control) {
    // handleCRSCenter sets the selected NAV's course to the bearing to its station, which moves the CDI only when that
    // radio drives it.
    case "CRS_CENTER": return toStation == null ? null : { course: Math.round(mod(toStation, 360)) % 360 };
    // handleNavVol / handleComVol: 1% a detent. handleNavID switches the identifier audio.
    case "NAV_VOL": return { navVolume: clamp(Math.round(k.navVolume * 100) + d, 0, 100) / 100 };
    case "COM_VOL": return { comVolume: clamp(Math.round(k.comVolume * 100) + d, 0, 100) / 100 };
    case "NAV_ID": return { navIdent: !k.navIdent };
    case "HEADING": return { headingBug: mod(Math.round(k.headingBug) + Math.round(value), 360) }; // value: 5 on a fast spin
    case "HEADING_PRESS": return { headingBug: Math.round(mod(k.heading, 360)) % 360 };
    case "CRS": return { course: mod(Math.round(k.course) + Math.round(value), 360) };
    case "BARO": return { baro: Math.round(k.baro * 100 + d) / 100 };
    case "ALT_INNER":
    case "ALT_OUTER": {
      // The real unit always has one (start at the altitude) and keeps it on 100 ft steps, whatever the host set.
      const from = Math.round((k.selectedAlt ?? k.alt) / 100) * 100;
      return { selectedAlt: Math.max(0, from + d * (control === "ALT_INNER" ? 100 : 1000)) };
    }
  }
  const nav = `nav${sel.nav}` as const;
  const com = `com${sel.com}` as const;
  const radio = (key: typeof nav | typeof com, standby: number) => ({ radios: { ...k.radios, [key]: { ...k.radios[key], standby } } });
  const khz = (mhz: number) => Math.round(mhz * 1000);
  switch (control) {
    case "NAV_FREQ_TRANSFER": return { radios: { ...k.radios, [nav]: { ...k.radios[nav], active: k.radios[nav].standby, standby: k.radios[nav].active } } };
    case "COM_FREQ_TRANSFER": return { radios: { ...k.radios, [com]: { ...k.radios[com], active: k.radios[com].standby, standby: k.radios[com].active } } };
    // Nav III Fig 4-7: the tuning box, independent of COM MIC. v13 saves the old active in standby only once.
    case "COM_FREQ_TRANSFER_HOLD": {
      const r = k.radios[com];
      return { radios: { ...k.radios, [com]: { ...r, active: 121.5, standby: r.active === 121.5 ? r.standby : r.active } } };
    }
    case "NAV_OUTER": return radio(nav, outer(khz(k.radios[nav].standby), d, NAV) / 1000);
    case "COM_OUTER": return radio(com, outer(khz(k.radios[com].standby), d, COM) / 1000);
    // Inner knobs change only the kHz, wrapping without carrying into the MHz.
    // NAV steps 50 kHz, the VOR and ILS channel spacing (FG1000 uses 25). shortcut: COM steps 25 kHz, no 8.33 kHz channels.
    case "NAV_INNER": return radio(nav, inner(khz(k.radios[nav].standby), d * 50) / 1000);
    case "COM_INNER": return radio(com, inner(khz(k.radios[com].standby), d * 25) / 1000);
  }
  return null;
}

const outer = (f: number, d: number, [lo, hi]: number[]) => (lo + mod(Math.floor(f / 1000) + d - lo, hi - lo + 1)) * 1000 + (f % 1000);
const inner = (f: number, step: number) => Math.floor(f / 1000) * 1000 + mod((f % 1000) + step, 1000);
