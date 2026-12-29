// Closing browser checks for seeded-defect gaps B05, B11, B12, B38 and B44 (verification/defects/GAPS.md), B36 (rose
// labels on a heading failure, until now caught only by a source-text test), and the
// Classic halves of holdout-3 gaps H3-09 and H3-12 (HOLDOUT-3.md): what the Classic PFD draws, measured with getBBox
// and getScreenCTM in the root SVG's user units; and for blind holdout gap H09 (verification/defects/HOLDOUT-1.md),
// what a destroyed display leaves running. Run with
//   node scripts/browser-check.mjs --browser=chromium --page=gaps.html
import { GlassMfd, GlassPfd } from "../../dist/glass-pfd.js";
import { NxiMfd, NxiPfd } from "../../dist/nxi/index.js";
import { SPOTS } from "../../dist/bezel.js";
import { check, controls } from "./verify.mjs";

// The center of an element's own bounding box, in the root SVG's user units.
function center(svg, el) {
  const b = el.getBBox();
  check(b.width > 0 || b.height > 0, "empty " + el.id);
  const m = svg.getScreenCTM().inverse().multiply(el.getScreenCTM());
  return new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m);
}
const shown = el => el.getBoundingClientRect().width > 0;

// A Classic PFD with its bezel, and the softkey with a given label pressed through the bezel.
function classic(mount) {
  const pfd = new GlassPfd(mount, { startup: 0, bezel: true });
  const { click } = controls(pfd.svg);
  const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
  const softkey = label => {
    const i = [...Array(12).keys()].find(n => pfd.svg.querySelector('[id="SoftKey' + n + '"]')?.textContent.trim() === label);
    check(i !== undefined, "no softkey " + label);
    click(SPOTS.findIndex(s => s.click === "SOFTKEY" && s.value === i + 1));
  };
  return { pfd, e, softkey };
}

export const cases = {
  async "Classic PFD: the failed heading flag covers the heading box, its text centered inside"(mount) {
    const { pfd, e } = classic(mount);
    try {
      pfd.set({ failed: { heading: true } });
      await document.fonts.ready;
      const box = center(pfd.svg, e("HDG-bg")), flag = center(pfd.svg, e("NoHDG").querySelector("rect")), text = e("NoHDG").querySelector("text");
      check(Math.hypot(flag.x - box.x, flag.y - box.y) < 0.5, `flag at ${flag.x}, ${flag.y}, box at ${box.x}, ${box.y}`);
      check(Math.abs(center(pfd.svg, text).x - flag.x) < 1, "text off center");
      check(text.getBBox().width < e("NoHDG").querySelector("rect").getBBox().width, "text wider than its box");
    } finally {
      pfd.destroy();
    }
  },
  // Nav III Pilot's Guide p.53: PFD > ALT UNIT > METERS "to turn on metric altitude readouts"; Figure 2-8 shows the
  // reference (selected) altitude in meters in a box above it. 1 ft = 0.3048 m: 4321 ft is 1317 m, 5000 ft is 1524 m.
  // This checks the value given to the box. The box is an SVG rect, so the digits never render: candidate C1 in GAPS.md.
  async "Gaps B05: Classic METERS gives the meters box the selected altitude converted to meters"(mount) {
    const { pfd, e, softkey } = classic(mount);
    try {
      pfd.set({ alt: 3000, selectedAlt: 4321 });
      check(!shown(e("SelectedALT-meters")), "meters shown before METERS");
      softkey("PFD"); softkey("ALT UNIT"); softkey("METERS");
      check(shown(e("SelectedALT-meters")), "no meters box after METERS");
      const drawn = t => [...pfd.svg.querySelectorAll("text")].some(n => shown(n) && n.textContent.trim() === t);
      check(drawn("1317M"), "4321 ft not drawn as 1317M");
      pfd.set({ selectedAlt: 5000 });
      check(drawn("1524M"), "5000 ft not drawn as 1524M");
      check(center(pfd.svg, e("SelectedALT-meters")).y < center(pfd.svg, e("SelectedALT-text")).y, "meters box not above the selected altitude");
    } finally {
      pfd.destroy();
    }
  },

  // PHAK (FAA-H-8083-25C) p.8-18, Nav III Figure 2-7, IFH (FAA-H-8083-15B) Figure 6-32: in a right bank the horizon turns
  // counterclockwise about the aircraft symbol (its right end rises); in a left bank clockwise. Screen y grows downward,
  // so counterclockwise is a negative angle.
  async "Gaps B11: Classic horizon turns against the bank, counterclockwise for a right bank"(mount) {
    const { pfd, e } = classic(mount);
    try {
      const angle = () => {
        const m = pfd.svg.getScreenCTM().inverse().multiply(e("Horizon").getScreenCTM());
        return (Math.atan2(m.b, m.a) * 180) / Math.PI;
      };
      for (const roll of [20, -35, 5]) {
        pfd.set({ pitch: 3, roll });
        check(Math.abs(angle() + roll) < 1, `bank ${roll}: horizon at ${angle().toFixed(1)} deg, expected ${-roll}`);
      }
    } finally {
      pfd.destroy();
    }
  },

  // README (PfdState.cdiDots): "positive is course to the right". Nav III p.57: the course pointer and deviation bar turn
  // with the card, so the bar sits course - heading clockwise from the lubber line; "right" is across that course line.
  async "Gaps B12: Classic CDI bar deflects toward the course, both sides, on NAV1 and NAV2"(mount) {
    const { pfd, e } = classic(mount);
    try {
      const radios = { ...pfd.state.radios, nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" } };
      for (const [src, heading, course] of [["NAV1", 100, 130], ["NAV2", 250, 205]]) {
        const side = dots => {
          pfd.set({ radios, cdiSource: src, cdiValid: true, heading, course, cdiDots: dots });
          const c = center(pfd.svg, e("Rose")), bar = center(pfd.svg, e(src + "-CDI"));
          const t = ((course - heading) * Math.PI) / 180; // course-right, in screen axes
          return (bar.x - c.x) * Math.cos(t) + (bar.y - c.y) * Math.sin(t);
        };
        const zero = side(0), right = side(1.2), left = side(-0.8);
        check(Math.abs(zero) < 1, `${src}: centered bar ${zero.toFixed(2)} off center`);
        check(right > 5, `${src}: +1.2 dots drew the bar ${right.toFixed(1)} toward the right`);
        check(left < -5, `${src}: -0.8 dots drew the bar ${left.toFixed(1)} toward the right`);
        check(Math.abs(right / left + 1.5) < 0.05, `${src}: deflection not proportional, ${right.toFixed(1)} vs ${left.toFixed(1)}`);
      }
    } finally {
      pfd.destroy();
    }
  },

  // Nav III Pilot's Guide p.74, Figure 2-33: marker beacon annunciations on the PFD "to the left of the Selected Altitude";
  // outer O, middle M, inner I. README: the PFD shows marker beacons (`marker`: "", "O", "M", "I").
  async "Gaps B38: Classic marker beacon annunciator shows O, M and I by the selected altitude, and nothing without one"(mount) {
    const { pfd, e } = classic(mount);
    try {
      pfd.set({ selectedAlt: 3000, marker: "" });
      check(!shown(e("OMI")), "annunciator without a marker");
      for (const marker of ["O", "M", "I"]) {
        pfd.set({ marker });
        check(shown(e("OMI")), "no annunciator for " + marker);
        check(e("MarkerText").textContent.trim() === marker, `${marker} reads ${e("MarkerText").textContent}`);
        const omi = e("OMI").getBBox(), m = pfd.svg.getScreenCTM().inverse().multiply(e("OMI").getScreenCTM());
        const right = new DOMPoint(omi.x + omi.width, omi.y).matrixTransform(m).x;
        check(right <= center(pfd.svg, e("SelectedALT-text")).x, `${marker} is not left of the selected altitude`);
      }
      pfd.set({ marker: "" });
      check(!shown(e("OMI")), "annunciator stayed after the marker");
    } finally {
      pfd.destroy();
    }
  },

  // Nav III Pilot's Guide p.54: PFD > ALT UNIT > HPA shows the setting in hectopascals; p.19: 29.92 in Hg is 1013 hPa.
  // 1 inHg = 33.8639 hPa: 30.12 is 1020 hPa.
  async "Gaps B44: Classic HPA shows 29.92 IN as 1013HPA and 30.12 as 1020HPA"(mount) {
    const { pfd, e, softkey } = classic(mount);
    try {
      pfd.set({ baro: 29.92 });
      check(e("BARO-text").textContent.trim() === "29.92IN", "inches read " + e("BARO-text").textContent);
      softkey("PFD"); softkey("ALT UNIT"); softkey("HPA");
      check(e("BARO-text").textContent.trim() === "1013HPA", "29.92 read " + e("BARO-text").textContent);
      pfd.set({ baro: 30.12 });
      check(e("BARO-text").textContent.trim() === "1020HPA", "30.12 read " + e("BARO-text").textContent);
    } finally {
      pfd.destroy();
    }
  },
  // README / the displays' destroy(): "Stops the clock. Call when the display is removed"; PfdState.navVolume: "a change
  // shows on the radios for 2 seconds" (Classic, FG1000's Surround.nas volume timers). A removed display must leave
  // nothing behind: no pending timeout, interval or animation frame, no callback of its own that runs later, and no
  // listener still registered on the window, the document or a connected element (nxi-behavior-isolation.test.mjs:
  // "destroy() leaves no timer pending on either profile"). Each display is destroyed with its NAV and COM volumes just
  // changed (the 2 s timers running), its alignment running and its bezel on; then 2.5 s pass on the real clock.
  async "Gaps H09: destroy() leaves no timer, interval, frame or listener running, NAV and COM volume timers included, on the Classic and NXi PFD and MFD"(mount) {
    const w = window, ET = EventTarget.prototype;
    const orig = {
      setTimeout: w.setTimeout, clearTimeout: w.clearTimeout, setInterval: w.setInterval, clearInterval: w.clearInterval,
      raf: w.requestAnimationFrame, caf: w.cancelAnimationFrame, add: ET.addEventListener, remove: ET.removeEventListener,
    };
    let recording = false, unit = "", destroyed = new Set();
    const timers = new Map(), frames = new Map(), listeners = [], late = [];
    // Each callback registered while recording is tagged with its display, and noted if it runs after that display's destroy().
    const tag = (fn, what) => { const u = unit; return (...a) => { if (destroyed.has(u)) late.push(`${u}: ${what}`); return fn(...a); }; };
    const timer = (set, kind) => function (fn, ms, ...a) {
      if (!recording || typeof fn !== "function") return set.call(w, fn, ms, ...a);
      const what = `${kind} ${ms} ms`;
      const id = set.call(w, (...x) => { if (kind === "timeout") timers.delete(id); return tag(fn, what)(...x); }, ms, ...a);
      timers.set(id, `${unit}: ${what}`);
      return id;
    };
    const clear = (c) => function (id) { timers.delete(id); return c.call(w, id); };
    try {
      w.setTimeout = timer(orig.setTimeout, "timeout");
      w.setInterval = timer(orig.setInterval, "interval");
      w.clearTimeout = clear(orig.clearTimeout);
      w.clearInterval = clear(orig.clearInterval);
      w.requestAnimationFrame = function (fn) {
        if (!recording) return orig.raf.call(w, fn);
        const id = orig.raf.call(w, (t) => (frames.delete(id), tag(fn, "frame")(t)));
        frames.set(id, `${unit}: frame`);
        return id;
      };
      w.cancelAnimationFrame = function (id) { frames.delete(id); return orig.caf.call(w, id); };
      ET.addEventListener = function (type, fn, opt) {
        if (recording && fn) {
          const l = { unit, target: this, type, fn, capture: typeof opt === "boolean" ? opt : !!opt?.capture, live: true };
          listeners.push(l);
          opt?.signal?.aborted ? (l.live = false) : opt?.signal && orig.add.call(opt.signal, "abort", () => (l.live = false));
        }
        return orig.add.call(this, type, fn, opt);
      };
      ET.removeEventListener = function (type, fn, opt) {
        const capture = typeof opt === "boolean" ? opt : !!opt?.capture;
        for (const l of listeners) if (l.target === this && l.type === type && l.fn === fn && l.capture === capture) l.live = false;
        return orig.remove.call(this, type, fn, opt);
      };
      const make = {
        "Classic PFD": (m) => new GlassPfd(m, { startup: 45, bezel: true }),
        "Classic MFD": (m) => new GlassMfd(m, { bezel: true }),
        "NXi PFD": (m) => new NxiPfd(m, { startup: 45, bezel: true }),
        "NXi MFD": (m) => new NxiMfd(m, { bezel: true }),
      };
      for (const [name, build] of Object.entries(make)) {
        const m = mount.appendChild(document.createElement("div"));
        recording = true;
        unit = name;
        const d = build(m);
        d.set({ navVolume: 0.5, comVolume: 0.5 });
        d.set({ navVolume: 0.8, comVolume: 0.3 });
        if (name.startsWith("Classic")) {
          const vol = d.svg.querySelector('[id="SurroundNavVolume"]');
          check(vol && vol.getBoundingClientRect().width > 0, `${name}: the NAV volume did not show, so its timer never started`);
          check([...timers.values()].some((t) => t.startsWith(name) && t.endsWith("timeout 2000 ms")), `${name}: no 2 s volume timer`);
        }
        d.destroy();
        destroyed.add(name);
        recording = false;
        const leftTimers = [...timers.values()].filter((t) => t.startsWith(name + ":"));
        const leftFrames = [...frames.values()].filter((t) => t.startsWith(name + ":"));
        const leftListeners = listeners.filter((l) => l.unit === name && l.live && (l.target === w || l.target === document || l.target.isConnected))
          .map((l) => `${l.type} on ${l.target === w ? "window" : l.target === document ? "document" : l.target.nodeName}`);
        check(!leftTimers.length, `${name}: still pending after destroy(): ${leftTimers.join(", ")}`);
        check(!leftFrames.length, `${name}: animation frames pending after destroy(): ${leftFrames.length}`);
        check(!leftListeners.length, `${name}: listeners left after destroy(): ${leftListeners.join(", ")}`);
      }
      await new Promise((r) => orig.setTimeout.call(w, r, 2500));
      check(!late.length, `callbacks ran after destroy(): ${late.join(", ")}`);
    } finally {
      recording = false;
      Object.assign(w, { setTimeout: orig.setTimeout, clearTimeout: orig.clearTimeout, setInterval: orig.setInterval, clearInterval: orig.clearInterval, requestAnimationFrame: orig.raf, cancelAnimationFrame: orig.caf });
      ET.addEventListener = orig.add;
      ET.removeEventListener = orig.remove;
    }
  },
  // Blind holdout campaign 3 (verification/defects/HOLDOUT-3.md), the Classic halves; the NXi halves are node tests in
  // test/gaps-holdout-3.test.mjs.
  // H3-09. Nav III p.61: the DME Information Window "shows the DME label, tuning mode (NAV1, NAV2, or HOLD), frequency,
  // and distance". p.122: "NAV1 - Pairs the DME frequency from the selected NAV1 frequency. NAV2 - Pairs the DME frequency
  // from the selected NAV2 frequency", "only the VHF NAV frequency is shown", and the small FMS knob selects the mode in
  // the DME Tuning Window. So frequency and distance both come from the radio DME TUNING names, its active frequency.
  async "Gaps H3-09: Classic DME window shows the frequency and distance of the DME TUNING radio, NAV1 or NAV2"(mount) {
    const { pfd, e, softkey } = classic(mount);
    try {
      const { spot } = controls(pfd.svg);
      const inner = () => spot(SPOTS.findIndex(s => s.wheel === "FMS_INNER")).dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }));
      const radios = { nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" },
        com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122 } };
      pfd.set({ radios, bearings: { NAV1: { id: "ABC", bearing: 40, distance: 8.2 }, NAV2: { id: "XYZ", bearing: 200, distance: 23.4 } } });
      softkey("PFD"); softkey("DME"); softkey("BACK");
      check(shown(e("DME1")), "no DME window after PFD > DME");
      const read = () => ["SRC", "FREQ", "DST"].map(f => e("DME1-" + f + "-text").textContent.trim());
      const want = (src, freq, dst, why) => {
        const [s, f, d] = read();
        check(s === src && f === freq && d.replace(/\s/g, "") === dst, `${why}: window reads ${s} ${f} ${d}, expected ${src} ${freq} ${dst}`);
      };
      want("NAV1", "113.90", "8.2NM", "NAV1");
      softkey("DME"); // the DME Tuning Window
      inner();
      want("NAV2", "112.30", "23.4NM", "DME TUNING NAV2");
      pfd.set({ radios: { ...radios, nav2: { active: 115.6, standby: 112.3, id: "QRS" } } });
      want("NAV2", "115.60", "23.4NM", "NAV2 swapped to 115.60");
      inner();
      want("NAV1", "113.90", "8.2NM", "back to NAV1");
    } finally {
      pfd.destroy();
    }
  },

  // H3-12. Nav III p.41: the generic timer counts "from a specified time (HH:MM:SS)"; pp.50-51 (Figure 2-5): the PFD's
  // Timer/References window holds it. Past an hour the minutes run 00 to 59 again: 1 h 5 min reads 01:05:00, never
  // 01:65:00. The time is set with the small FMS knob (a minute a detent here) and counted on a fake Date.now.
  async "Gaps H3-12: Classic TMR/REF timer reads HH:MM:SS past an hour, set by the knob and counting up"(mount) {
    const real = Date.now;
    let now = real();
    Date.now = () => now;
    const pfd = new GlassPfd(mount, { startup: 0, bezel: true });
    try {
      const { spot, click } = controls(pfd.svg);
      const wheel = (control, n, shift = false) => spot(SPOTS.findIndex(s => s.wheel === control || s.shiftWheel === control))
        .dispatchEvent(new WheelEvent("wheel", { deltaY: -100 * n, shiftKey: shift, bubbles: true, cancelable: true }));
      const key = label => {
        const i = [...Array(12).keys()].find(n => pfd.svg.querySelector('[id="SoftKey' + n + '"]')?.textContent.trim() === label);
        check(i !== undefined, "no softkey " + label);
        click(SPOTS.findIndex(s => s.click === "SOFTKEY" && s.value === i + 1));
      };
      pfd.set({ time: 5 * 3600 + 17 * 60 + 33 }); // the clock reads 05:17:33, apart from every timer value below
      const texts = () => [...pfd.svg.querySelectorAll("text, tspan")].filter(shown).map(t => t.textContent.trim());
      key("TMR/REF");
      wheel("FMS_INNER", 65); // 65 minutes on the time field, where the window opens
      check(texts().includes("01:05:00"), "65 min reads " + texts().filter(t => /\d+:\d+:\d+/.test(t)));
      check(!texts().some(t => /:65:/.test(t)), "minutes not wrapped");
      wheel("FMS_INNER", -65);
      wheel("FMS_INNER", 2, true); // the large knob: dir, then START?
      click(SPOTS.findIndex(s => s.click === "ENT"));
      const start = now;
      for (const [sec, want] of [[3599, "00:59:59"], [3600, "01:00:00"], [3725, "01:02:05"], [7322, "02:02:02"], [36000 + 59 * 60 + 1, "10:59:01"]]) {
        now = start + sec * 1000;
        pfd.set({});
        check(texts().includes(want), `${sec} s: ${texts().filter(t => /\d+:\d+:\d+/.test(t))}, expected ${want}`);
      }
    } finally {
      Date.now = real;
      pfd.destroy();
    }
  },

  // Candidate defects C1 to C3 from verification/defects/GAPS.md, added unchanged once the display was fixed.
  async "Candidate C1: Classic METERS shows the selected and indicated altitude in meters"(mount) {
    const { pfd, softkey } = classic(mount);
    try {
      pfd.set({ alt: 4321, selectedAlt: 5000 });
      softkey("PFD"); softkey("ALT UNIT"); softkey("METERS");
      const texts = [...pfd.svg.querySelectorAll("text, tspan")].filter(shown).map(t => t.textContent.replace(/\s/g, ""));
      check(texts.includes("1524M") && texts.includes("1317M"), "metric readouts drawn: " + texts.filter(t => /^\d+M$/.test(t)));
    } finally { pfd.destroy(); }
  },
  async "Candidate C2: Classic STD BARO shows STD BARO in the barometric setting box"(mount) {
    const { pfd, e, softkey } = classic(mount);
    try {
      pfd.set({ baro: 30.12 });
      softkey("PFD"); softkey("STD BARO");
      check(e("BARO-text").textContent.trim() === "STD BARO", "baro box reads " + e("BARO-text").textContent.trim());
    } finally { pfd.destroy(); }
  },
  async "Candidate C3: Classic marker annunciator is blue for O, yellow for M, white for I"(mount) {
    const { pfd, e } = classic(mount);
    try {
      const fills = () => [e("OMI"), ...e("OMI").querySelectorAll("*")].map(n => getComputedStyle(n).fill).filter(f => f !== "none");
      const hue = { O: ([r, g, b]) => b > 150 && r < 100, M: ([r, g, b]) => r > 150 && g > 150 && b < 100, I: ([r, g, b]) => r > 200 && g > 200 && b > 200 };
      for (const m of ["O", "M", "I"]) {
        pfd.set({ marker: m });
        check(fills().some(f => hue[m](f.match(/\d+/g).map(Number))), m + " fills: " + fills().join(" "));
      }
    } finally { pfd.destroy(); }
  },

  // IFH (FAA-H-8083-15B) Figure 7-73 and the G1000 Pilot's Guide's AHRS failure: with heading invalid the compass rose
  // keeps its graduations but loses its cardinal and numeric labels, so it cannot be read as a heading. B36 was caught
  // only by a source-text test (attitude-heading-failure.test.mjs); this checks what is drawn. It finds the rose by what a
  // pilot sees, not by element ids: the visible N, 3, 6, E ... 33 texts, which sit on one circle, and the visible
  // non-text shape spanning that circle (the graduations).
  async "Gaps B36: Classic heading failure removes the compass rose's labels, keeping its graduations"(mount) {
    mount.style.flex = "0 0 900px"; // the whole display inside the viewport, so every label can be hit-tested
    const pfd = new GlassPfd(mount, { startup: 0 });
    try {
      const LABELS = new Set(["N", "3", "6", "E", "12", "15", "S", "21", "24", "W", "30", "33"]);
      // Drawn and not clipped away: the browser's own hit test at its center finds it (a clipped pitch ladder label that
      // overlaps the rose's box does not count).
      const visible = n => {
        const r = n.getBoundingClientRect();
        if (!(r.width > 0 && r.height > 0) || n.checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) === false) return false;
        return n instanceof SVGTextElement ? document.elementsFromPoint(r.x + r.width / 2, r.y + r.height / 2).some(h => h === n || n.contains(h)) : true;
      };
      const mid = n => { const r = n.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; };
      const labels = () => [...pfd.svg.querySelectorAll("text")].filter(n => LABELS.has(n.textContent.trim()) && visible(n));
      pfd.set({ heading: 0, failed: {} });
      // The rose's center: an N opposite an S and an E opposite a W whose midpoints coincide. Other texts that happen to
      // read "3" or "N" elsewhere on the display are not on that circle.
      const of = t => labels().filter(n => n.textContent.trim() === t).map(mid);
      let cx, cy, r;
      for (const n of of("N")) for (const s of of("S")) for (const e of of("E")) for (const w of of("W")) {
        const a = { x: (n.x + s.x) / 2, y: (n.y + s.y) / 2 }, b = { x: (e.x + w.x) / 2, y: (e.y + w.y) / 2 };
        const rr = (Math.hypot(n.x - s.x, n.y - s.y) + Math.hypot(e.x - w.x, e.y - w.y)) / 4;
        if (Math.hypot(a.x - b.x, a.y - b.y) < 0.1 * rr) [cx, cy, r] = [(a.x + b.x) / 2, (a.y + b.y) / 2, rr];
      }
      check(r > 0, "no compass rose (N, E, S and W on one circle) with a valid heading");
      const radius = p => Math.hypot(p.x - cx, p.y - cy);
      const onRose = p => Math.abs(radius(p) - r) < 0.15 * r;
      const before = labels().filter(n => onRose(mid(n)));
      check(new Set(before.map(n => n.textContent.trim())).size === 12, "rose labels with a valid heading: " + before.map(n => n.textContent.trim()));
      const graduations = () => [...pfd.svg.querySelectorAll("path, line, polyline, polygon, circle, g")].some(n => {
        if (!visible(n) || n.querySelector?.("text")) return false;
        const m = mid(n);
        return Math.hypot(m.x - cx, m.y - cy) < 0.2 * r && m.w > 1.6 * r && m.h > 1.6 * r;
      });
      check(graduations(), "no graduated ring around the rose labels with a valid heading");
      pfd.set({ failed: { heading: true } });
      const after = labels().filter(n => onRose(mid(n)));
      check(after.length === 0, "rose labels still drawn with heading failed: " + after.map(n => n.textContent.trim()));
      check(graduations(), "graduations removed with the labels");
      pfd.set({ failed: {} });
      check(labels().filter(n => onRose(mid(n))).length === 12, "rose labels not restored when heading recovers");
      // An attitude failure alone leaves heading valid (IFH Figure 7-73 removes heading only with the AHRS's heading), so
      // the heading readout above the rose and the rose's labels stay. Closes B36 subsumption variant V6
      // (verification/defects/b36-subsumption.json): the readout hidden on the wrong failure.
      const readout = () => [...pfd.svg.querySelectorAll("text")].filter(n => /^\d{3}°?$/.test(n.textContent.trim()) && visible(n))
        .filter(n => { const m = mid(n); return Math.abs(m.x - cx) < 0.25 * r && m.y < cy; }).map(n => n.textContent.trim());
      const valid = readout();
      check(valid.length === 1, "one heading readout above the rose with a valid heading: " + valid);
      pfd.set({ failed: { attitude: true } });
      check(readout().join() === valid.join(), `heading readout with attitude failed alone: ${readout()}, expected ${valid}`);
      check(labels().filter(n => onRose(mid(n))).length === 12, "rose labels removed by an attitude failure alone");
    } finally { pfd.destroy(); }
  },

  // Structural oracle, source routing (verification/defects/STRUCTURAL-WEAKNESSES.md): every pairing of the DME TUNING
  // source with each radio's failure flag, with distinct values per radio, so following the wrong radio's data or the
  // wrong radio's failure is visible. Nav III p.61 (the DME window shows the selected radio's frequency and distance),
  // p.122 (DME TUNING pairs the DME with NAV1 or NAV2). A failed receiver's data is not shown, as the HSI already treats
  // it ("Classic HSI: ... receiver failures have distinct indications"). The other radio's failure must change nothing.
  async "Structural: Classic DME window follows the DME TUNING radio's own distance and failure, never the other radio's"(mount) {
    const { pfd, e, softkey } = classic(mount);
    try {
      const { spot } = controls(pfd.svg);
      const inner = () => spot(SPOTS.findIndex(s => s.wheel === "FMS_INNER")).dispatchEvent(new WheelEvent("wheel", { deltaY: -100, bubbles: true, cancelable: true }));
      const radios = { nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" },
        com1: { active: 118.1, standby: 119.1 }, com2: { active: 121.5, standby: 122 } };
      const DIST = { NAV1: "8.2", NAV2: "23.4" }, FREQ = { NAV1: "113.90", NAV2: "112.30" };
      pfd.set({ radios, bearings: { NAV1: { id: "ABC", bearing: 40, distance: 8.2 }, NAV2: { id: "XYZ", bearing: 200, distance: 23.4 } } });
      softkey("PFD"); softkey("DME"); softkey("BACK");
      const read = f => e("DME1-" + f + "-text").textContent.replace(/\s/g, "");
      for (const src of ["NAV1", "NAV2"]) {
        if (src === "NAV2") { softkey("DME"); inner(); }
        check(read("SRC") === src, `source reads ${read("SRC")}, expected ${src}`);
        for (const failed of [{}, { nav1: true }, { nav2: true }]) {
          pfd.set({ failed });
          const own = !!failed[src.toLowerCase()], other = src === "NAV1" ? "NAV2" : "NAV1", dst = read("DST");
          const what = `${src} with ${Object.keys(failed)[0] ?? "nothing"} failed: distance reads ${dst}`;
          check(read("FREQ") === FREQ[src], `${src}: frequency reads ${read("FREQ")}`);
          check(!dst.includes(DIST[other]), what + `, the other radio's distance`);
          check(own ? !dst.includes(DIST[src]) : dst === DIST[src] + "NM", what);
        }
        pfd.set({ failed: {} });
      }
    } finally { pfd.destroy(); }
  },

  // Structural oracle, drawn geometry (verification/defects/STRUCTURAL-WEAKNESSES.md): a bearing pointer points at the
  // station. On the HSI the lubber line is straight up and relative bearing grows clockwise, so the pointer's drawn angle
  // turns clockwise by exactly the relative bearing (bearing minus heading). The angle is the browser's own: the pointer's
  // full screen transform, rose rotation included. The id only locates the pointer. With the station dead ahead it is
  // upright (taller than wide); abeam, it lies across (wider than tall).
  async "Structural: Classic BRG1 and BRG2 pointers turn clockwise by the station's relative bearing"(mount) {
    const { pfd, e } = classic(mount);
    try {
      const radios = { ...pfd.state.radios, nav1: { active: 113.9, standby: 110.1, id: "ABC" }, nav2: { active: 112.3, standby: 108.2, id: "XYZ" } };
      const angle = el => { const m = pfd.svg.getScreenCTM().inverse().multiply(el.getScreenCTM()); return Math.atan2(m.b, m.a) * 180 / Math.PI; };
      const diff = (a, b) => ((a - b + 540) % 360) - 180;
      for (const [brg, src] of [["BRG1", "NAV1"], ["BRG2", "NAV2"]]) for (const heading of [30, 200]) {
        const at = rel => {
          pfd.set({ heading, radios, brg1: "NAV1", brg2: "NAV2", bearings: { [src]: { id: src === "NAV1" ? "ABC" : "XYZ", bearing: (heading + rel) % 360, distance: 12 } } });
          const el = e(brg + "-pointer");
          check(el.getBoundingClientRect().width > 0, `${brg} pointer not drawn`);
          return { a: angle(el), box: el.getBoundingClientRect() };
        };
        const ahead = at(0);
        check(ahead.box.height > ahead.box.width, `${brg} heading ${heading}: station ahead, pointer not upright`);
        const abeam = at(90);
        check(abeam.box.width > abeam.box.height, `${brg} heading ${heading}: station abeam, pointer not across`);
        for (const rel of [45, 90, 135, 225, 300]) {
          const turn = diff(at(rel).a, ahead.a);
          check(Math.abs(diff(turn, rel)) < 2, `${brg} heading ${heading}, relative bearing ${rel}: pointer turned ${turn.toFixed(1)}, expected ${rel} clockwise`);
        }
      }
    } finally { pfd.destroy(); }
  },

  // Structural oracle, page coverage (verification/mutation/BROWSER.md: no browser check visited most Classic MFD pages,
  // so about 1,500 mutants in their drawing code had no coverage at all). Every page of every group is opened with one
  // data set, and checked against properties computed here from that data:
  // - each page's title starts with its group's name (MAP, WPT, AUX, FPL, LST, NRST: the Pilot's Guide's page groups)
  //   and no two pages share a title;
  // - the NRST lists are the injected airports, VORs, NDBs, intersections and user waypoints in order of distance from
  //   the aircraft (spherical distance computed here), nearest at the top (Nav III, NRST pages);
  // - the active flight plan lists the plan's waypoints in order, top to bottom;
  // - NEAREST FREQUENCIES shows the injected center and weather frequencies.
  // Pages are opened through the controller: paging with the FMS knobs is checked by the node tests.
  async "Structural: every Classic MFD page opens with its group's title, NRST lists by distance and the plan in order"(mount) {
    const m = new GlassMfd(mount, { bezel: true, startup: 0 });
    try {
      const frame = () => new Promise(r => requestAnimationFrame(() => r()));
      const HERE = { lat: 33.42, lon: -112.02 };
      const at = [[33.80, -111.70], [33.10, -111.50], [33.30, -112.60], [33.95, -112.08], [33.55, -112.20]];
      const L = "ABCDE";
      const pts = at.flatMap(([lat, lon], i) => [{ id: "VQ" + L[i], type: "VOR", lat, lon, freq: "113.90" }, { id: "NQ" + L[i], type: "NDB", lat, lon, freq: "338" },
        { id: "FQ" + L[i] + "X", type: "FIX", lat, lon }, { id: "UQ" + L[i], type: "WPT", lat, lon }]);
      const apts = at.map(([lat, lon], i) => ({ id: "KQ" + L[i], name: "FIELD " + L[i], lat, lon, elev: 1234, city: "TOWN", runways: [{ id: "09-27", length: 6000, width: 100, surface: "ASPHALT" }], freqs: [], approaches: [] }));
      const stations = at.slice(0, 2).flatMap(([lat, lon], i) => [{ type: "ARTCC", id: "Z" + i, name: "CENTER", lat, lon, freq: "133.650" }, { type: "WX", id: "W" + i, name: "ATIS", lat, lon, freq: "126.025" }]);
      const ROUTE = ["KQA", "VQB", "FQCX", "KQD"];
      m.set({ points: pts, airports: apts, stations, ...HERE, magVar: 0, route: [...ROUTE], activeLeg: 1, directFrom: null, vtf: false });
      const dist = ([lat, lon]) => { const r = Math.PI / 180; return Math.acos(Math.min(1, Math.sin(HERE.lat * r) * Math.sin(lat * r) + Math.cos(HERE.lat * r) * Math.cos(lat * r) * Math.cos((lon - HERE.lon) * r))); };
      const byDistance = [...at.keys()].sort((a, b) => dist(at[a]) - dist(at[b])).map(i => L[i]);
      // Visible texts, top to bottom then left to right.
      const texts = () => [...m.svg.querySelectorAll("text")].map(n => ({ n, r: n.getBoundingClientRect() })).filter(x => x.r.width > 0 && x.n.textContent.trim())
        .sort((a, b) => a.r.y - b.r.y || a.r.x - b.r.x).map(x => x.n.textContent.trim());
      const order = (t, ids) => t.filter(x => ids.includes(x)).filter((x, i, a) => a.indexOf(x) === i);
      const PREFIX = { MapPageGroup: "MAP", WPTPageGroup: "WPT", AuxPageGroup: "AUX", FPLPageGroup: "FPL", LstPageGroup: "LST", NrstPageGroup: "NRST" };
      const NRST = { NearestAirports: "KQ", NearestVOR: "VQ", NearestNDB: "NQ", NearestUserWaypoints: "UQ" };
      const titles = new Map();
      for (const g of m.c.profile.groups) for (const page of g.pages) {
        m.c.go(g.group, page);
        await frame();
        const t = texts(), title = t.find(x => x.startsWith(PREFIX[g.group] + " - "));
        check(title, `${page}: no title starting ${PREFIX[g.group]} - `);
        check(!titles.has(title), `${page} has ${titles.get(title)}'s title ${title}`);
        titles.set(title, page);
        if (NRST[page]) {
          const want = byDistance.map(c => NRST[page] + c), got = order(t, want);
          check(got.join() === want.join(), `${page} lists ${got}, expected nearest first ${want}`);
        }
        if (page === "NearestIntersections") {
          const want = byDistance.map(c => "FQ" + c + "X"), got = order(t, want);
          check(got.join() === want.join(), `${page} lists ${got}, expected nearest first ${want}`);
        }
        if (page === "ActiveFlightPlanNarrow") {
          const got = order(t, ROUTE);
          check(got.join() === ROUTE.join(), `active flight plan lists ${got}, expected ${ROUTE}`);
        }
        if (page === "NearestFrequencies") for (const f of ["133.650", "126.025"]) check(t.includes(f), `${page} lacks ${f}`);
      }
      check(titles.size === m.c.profile.groups.reduce((a, g) => a + g.pages.length, 0), "a page was not visited");
    } finally { m.destroy(); }
  },

  // Structural oracle, magnetic variation (verification/defects/STRUCTURAL-WEAKNESSES.md): the Classic MFD's active flight
  // plan page, drawn by the DOM code test/magvar-surfaces.test.mjs cannot reach. PHAK chapter 16: magnetic = true minus
  // east variation; the DTK column is each leg's magnetic desired track (as test/magvar-surfaces.test.mjs states). Expected values come from the
  // spherical initial course computed here. Every unflown leg (the active one included) shows its DTK, and no leg shows
  // the course with the variation added.
  async "Structural: Classic MFD flight plan page draws each unflown leg's DTK as true minus east variation"(mount) {
    const wrap = d => ((d % 360) + 360) % 360;
    const course = (a, b) => {
      const r = Math.PI / 180, [p1, p2, dl] = [a.lat * r, b.lat * r, (b.lon - a.lon) * r];
      return wrap(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / r);
    };
    const shownDeg = d => String(Math.round(wrap(d)) % 360 || 360).padStart(3, "0") + "°";
    const P = (id, lat, lon) => ({ id, type: "FIX", lat, lon });
    const points = [P("AAAAA", 33.0, -112.0), P("BBBBB", 33.62, -111.71), P("CCCCC", 33.31, -110.95), P("DDDDD", 32.55, -111.33), P("EEEEE", 32.71, -112.57), P("FFFFF", 33.40, -112.43)];
    const m = new GlassMfd(mount, { bezel: true });
    const { click } = controls(m.svg);
    try {
      let opened = false;
      for (const magVar of [12.2, -9.3, 17.2]) {
        m.set({ points, airports: [], lat: 33.5, lon: -111.3, magVar, route: points.map(p => p.id), activeLeg: 2, directFrom: null, vtf: false });
        if (!opened) { click(SPOTS.findIndex(s => s.click === "FPL")); opened = true; }
        // A leg's row: the visible texts level with its waypoint's identifier (the plan's table, wherever it is drawn).
        const visible = [...m.svg.querySelectorAll("text")].filter(n => n.getBoundingClientRect().width > 0);
        const row = id => {
          const name = visible.find(n => n.textContent.trim() === id);
          check(name, `${id} not in the flight plan`);
          const r = name.getBoundingClientRect(), y = r.y + r.height / 2;
          return visible.filter(n => { const q = n.getBoundingClientRect(); return Math.abs(q.y + q.height / 2 - y) < r.height / 2 && q.x > r.x; }).map(n => n.textContent.trim());
        };
        for (let i = 2; i < points.length; i++) {
          const c = course(points[i - 1], points[i]), want = shownDeg(c - magVar), wrong = shownDeg(c + magVar), texts = row(points[i].id);
          check(texts.includes(want), `${points[i].id} row ${texts} lacks DTK ${want} with variation ${magVar}`);
          check(!texts.includes(wrong), `${points[i].id} row shows ${wrong}, the variation added, with variation ${magVar}`);
        }
      }
    } finally { m.destroy(); }
  }
};

export async function verify(root) {
  const results = [];
  for (const [test, fn] of Object.entries(cases)) {
    const mount = document.createElement("div");
    root.replaceChildren(mount);
    try {
      await fn(mount);
      results.push({ test });
    } catch (error) {
      results.push({ test, error: error.stack ?? String(error) });
    }
  }
  return results;
}
