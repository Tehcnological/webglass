// Browser-only integration checks. Run against a build by opening test/browser/ over HTTP.
// Real SVG layout, input listeners, rendered styles and focus are intentionally part of these assertions.
import { GlassMfd, GlassPfd } from "../../dist/glass-pfd.js";

export function check(value, message) {
  if (!value) throw new Error(message);
}

export function controls(svg) {
  const spot = i => svg.querySelector(`[data-spot="${i}"]`);
  const click = i => spot(i).dispatchEvent(new MouseEvent("click", { bubbles: true, button: 0 }));
  const key = (key, repeat = false) => svg.dispatchEvent(new KeyboardEvent("keydown", { key, repeat, bubbles: true, cancelable: true }));
  const turn = i => {
    for (const type of ["pointerdown", "pointerup"])
      spot(i).dispatchEvent(new PointerEvent(type, { pointerId: 1, pointerType: "mouse", isPrimary: true, bubbles: true, button: 0 }));
  };
  return { spot, click, key, turn };
}

function mapClip(svg, name) {
  // Compare the painted map's clipping rectangle with the artwork, in CSS pixels including every ancestor transform.
  const bg = svg.querySelector(`[id="${name}Map-bg"]`).getBoundingClientRect();
  const frame = svg.querySelector(`[id="${name}Group"] g[clip-path]`);
  const clip = frame.querySelector("clipPath rect");
  const transform = frame.getScreenCTM();
  const x = clip.x.baseVal.value, y = clip.y.baseVal.value;
  const a = new DOMPoint(x, y).matrixTransform(transform);
  const b = new DOMPoint(x + clip.width.baseVal.value, y + clip.height.baseVal.value).matrixTransform(transform);
  const error = Math.max(Math.abs(a.x - bg.left), Math.abs(a.y - bg.top), Math.abs(b.x - bg.right), Math.abs(b.y - bg.bottom));
  check(bg.width > 0 && error < 0.1, name + " map exceeds window by " + error + " CSS px");
}

const cases = {
  async "Classic ADC: invalid tapes stay blank through updates and recover independently"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0, vspeeds: { Vy: 100 } });
    try {
      const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      const visible = id => e(id).getBoundingClientRect().height > 0;
      const flags = { airspeed: "NoASI", altitude: "NoAlt", vsi: "NoVS" };
      const groups = {
        airspeed: ["SpeedTape", "SpeedLint1", "IAS-bg", "Speed110", "IAS-Vy", "Airspeed-Trend-Indicator", "TAS-text"],
        altitude: ["LintAlt", "AltLint00011", "IA-bg", "Alt11100", "Altitude-Trend-Indicator", "SelectedALT-bug"],
        vsi: ["VSI", "VSIText"],
      };
      const all = { airspeed: true, altitude: true, vsi: true };
      pfd.set({ ias: 100, tas: 110, alt: 3100, vsi: 500, iasTrend: 3, altTrend: 50,
        vspeedsOn: { Vy: true }, selectedAlt: 3220, minimums: 3000 });
      for (const failed of [{}, all, all, { altitude: true }, { airspeed: true }, { vsi: true }, {}]) {
        pfd.set({ failed, ias: 111, tas: 120, alt: 3120, vsi: -400 });
        for (const [name, ids] of Object.entries(groups)) {
          check(visible(flags[name]) === !!failed[name], "wrong flag for " + name);
          for (const id of ids) check(visible(id) === !failed[name], id + " disagrees with " + flags[name]);
        }
        check(visible("SelectedALT-text") && visible("BARO-text"), "selected altitude or baro disappeared");
      }
      check(e("VSIText").textContent === "-400" && e("TAS-text").textContent === "120KT", "stale data on recovery");
      pfd.set({ ias: NaN, alt: Infinity, vsi: NaN, pitch: NaN, fd: { pitch: 5, roll: 10 } });
      check(["NoASI", "NoAlt", "NoVS", "NoAttitude"].every(visible), "non-finite data missing flags");
      check(!visible("FlightDirector") && !visible("Horizon"), "invalid attitude still drives display");
      check(!pfd.svg.querySelector('[transform*="NaN"],[transform*="Infinity"]'), "non-finite SVG transform");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic PFD: glide sources, dot calibration, loss and declutter"(mount) {
    const pfd = new GlassPfd(mount, { startup: 0 });
    try {
      const e = id => pfd.svg.querySelector('[id="PFDInstruments' + id + '"]');
      const dot = id => e("VDI-scale").querySelector('[id="' + id + '"]');
      const mid = el => {
        const r = el.getBoundingClientRect();
        check(r.height > 0, "hidden " + el.id);
        return (r.top + r.bottom) / 2;
      };
      const diamond = e("GS-ILS");
      const route = ["FAF", "MAP"].map(role => ({ id: role, role, approach: "RNAV 36", type: "FIX", lat: 33, lon: -112 }));
      pfd.set({ cdiSource: "GPS", gpsMode: "LPV", route, activeLeg: 1, gs: 1 });
      check(getComputedStyle(diamond).fill === "rgb(255, 0, 255)", "GPS diamond is not magenta");
      for (const [gs, id] of [[1, "path5251-2"], [0.5, "path5251"], [-0.5, "path5251-2-0"], [-2, "path5251-3"]]) {
        pfd.set({ gs });
        // The FG1000 circles and rotated square have independently rounded centers. Measure in artwork units.
        const error = Math.abs(mid(diamond) - mid(dot(id))) / e("VDI-scale").getScreenCTM().d;
        check(error < 0.5, "vertical diamond misses dot by " + error);
      }
      pfd.set({ gpsMode: "LNAV" });
      check(!diamond.getBoundingClientRect().width && e("VDI").textContent.includes("NOGP"), "missed glidepath downgrade");
      pfd.set({ cdiSource: "NAV2", radios: { ...pfd.state.radios, nav2: { active: 109.3, standby: 113.5 } }, gs: 0 });
      check(getComputedStyle(diamond).fill === "rgb(0, 255, 0)", "ILS diamond stayed magenta");
      pfd.set({ roll: 70 });
      check(!e("VDI").getBoundingClientRect().width, "glideslope present during declutter");
      pfd.set({ roll: 0, gs: null });
      check(e("VDI").getBoundingClientRect().width && e("VDI").textContent.includes("NOGS"), "no GS on recovery");
    } finally {
      pfd.destroy();
    }
  },
  async "Classic bezel: repeated confirmation, lost lift, blur and teardown"(mount) {
    const events = [], plans = [];
    let destroyOnInput = false;
    const mfd = new GlassMfd(mount, {
      bezel: true,
      onChange(p) { if (p.route) plans.push(p.route); },
      onInput(i) { events.push(i.control); if (destroyOnInput) mfd.destroy(); },
    });
    const { svg } = mfd, { click, key, turn, spot } = controls(svg);
    const pointer = (index, type, id, pointerType = "touch") => spot(index).dispatchEvent(
      new PointerEvent("pointer" + type, { pointerType, pointerId: id, button: 0, bubbles: true }));
    try {
      mfd.set({ route: ["ABC", "DEF"], activeLeg: 1 });
      click(15); click(17); turn(62); // FPL, MENU, Delete Flight Plan
      key("Enter"); key("Enter", true);
      check(events.filter(k => k === "ENT").length === 1 && !plans.length, "auto-repeat confirmed delete");
      key("Escape");
      svg.addEventListener("pointerup", e => e.stopPropagation(), { once: true });
      pointer(19, "down", 3); pointer(19, "up", 3);
      pointer(17, "down", 4); pointer(17, "up", 4);
      check(events.slice(-2).join(",") === "ENT,MENU", "lost lift blocked next finger");
      events.length = 0;
      pointer(46, "down", 1, "mouse");
      window.dispatchEvent(new Event("blur"));
      destroyOnInput = true;
      pointer(46, "down", 1, "mouse");
      await new Promise(done => setTimeout(done, 450)); // past the first repeat
      key("Enter");
      check(events.join(",") === "HEADING,HEADING", "repeat or keyboard input after teardown");
      check(!svg.querySelector("[data-spot]") && !svg.hasAttribute("tabindex"), "retained idle controls or focus stop");
    } finally {
      mfd.destroy();
    }
  },
  "Classic FPL identifier, map, cursor and insertion"(mount) {
    const changes = [];
    const mfd = new GlassMfd(mount, { bezel: true, onChange: p => changes.push(p) });
    try {
      const { svg } = mfd, { click, key, turn } = controls(svg);
      const points = ["ABC", "WPONE", "KAAA", "FIXEE"].map((id, i) => ({ id, type: "FIX", lat: 33 + i / 20, lon: -112 }));
      mfd.set({ route: ["ABC", "WPONE", "KAAA"], points, activeLeg: 1, lat: 33.12, lon: -112.02 });
      click(15); click(20); turn(62); turn(64); // FPL, CRSR, next row, clockwise inner
      for (const ch of "FIXEE") key(ch);
      const cells = Array.from({ length: 6 }, (_, i) => svg.querySelector("#WaypointEntryID" + i));
      check(cells.map(c => c.textContent).join("") === "FIXEE_", "identifier is incomplete");
      const ink = cells.map(c => getComputedStyle(c).fill);
      check(ink.slice(0, 5).every(c => c !== "rgb(0, 0, 0)") && ink[5] === "rgb(0, 0, 0)", "cursor left black letters on black");
      mapClip(svg, "WaypointEntry");
      key("Enter");
      check(changes.at(-1).route.join(",") === "ABC,FIXEE,WPONE,KAAA" && changes.at(-1).activeLeg === 2, "wrong insertion or active index");
      click(14); // Direct-To has its own map position
      mapClip(svg, "DirectTo");
    } finally {
      mfd.destroy();
    }
  },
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
