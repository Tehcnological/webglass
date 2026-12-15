// Closing browser checks for seeded-defect gaps B05, B11, B12, B38 and B44 (verification/defects/GAPS.md): what the
// Classic PFD draws, measured with getBBox and getScreenCTM in the root SVG's user units. Run with
//   node scripts/browser-check.mjs --browser=chromium --page=gaps.html
import { GlassPfd } from "../../dist/glass-pfd.js";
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
