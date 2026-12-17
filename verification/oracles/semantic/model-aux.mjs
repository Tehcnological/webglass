// Independent expectations for the AUX pages: solar events, the standard atmosphere, and the time and number forms
// the Garmin guides print. Computed from the scenario alone; nothing here comes from the code under test.
//
// Sources: NOAA Global Monitoring Laboratory, "General Solar Position Calculations" (sunrise and sunset, zenith
// 90.833 degrees); PHAK FAA-H-8083-25C pp.8-7 (pressure and density altitude), 8-9 (true airspeed: "CAS corrected for
// altitude and nonstandard temperature"), Figure 11-4 (density altitude chart); the 1976 U.S. Standard Atmosphere
// troposphere (the ISA the PHAK's standard temperature and pressure refer to).

const RAD = Math.PI / 180;

// ---- Sunrise and sunset (NOAA) ----
// UTC minutes after midnight of the given UTC date for sunrise and sunset at (lat, lon east positive), or null when
// the sun does not rise or set that day. Accurate to about a minute between 60 S and 60 N.
export function sunEvents(lat, lon, date) {
  const y = date.getUTCFullYear(), start = Date.UTC(y, 0, 1);
  const doy = Math.floor((Date.UTC(y, date.getUTCMonth(), date.getUTCDate()) - start) / 86400000) + 1;
  const days = (Date.UTC(y + 1, 0, 1) - start) / 86400000;
  const g = 2 * Math.PI / days * (doy - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const c = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(decl)) - Math.tan(lat * RAD) * Math.tan(decl);
  if (c < -1 || c > 1) return null;
  const ha = Math.acos(c) / RAD;
  return { rise: 720 - 4 * (lon + ha) - eqtime, set: 720 - 4 * (lon - ha) - eqtime };
}

// ---- Standard atmosphere ----
const L = 6.8755856e-6; // per foot, troposphere lapse term
export const isaTempC = paFt => 15 - 0.0019812 * paFt;
export const pressureRatio = paFt => (1 - L * paFt) ** 5.2558797;
// Pressure altitude from indicated altitude and the altimeter setting: PHAK p.8-7's rule (1,000 ft per inch) and
// the exact standard-atmosphere offset. Both are returned; a display may use either.
export const pressureAltitudes = (indFt, baroIn) => [indFt + (29.92 - baroIn) * 1000, indFt + (1 - (baroIn / 29.92126) ** 0.190263) / L];
// Density altitude: exact (standard atmosphere density) and the PHAK rule of thumb (120 ft per degree from standard).
export function densityAltitudes(paFt, oatC) {
  const sigma = pressureRatio(paFt) * 288.15 / (oatC + 273.15);
  return [(1 - sigma ** 0.234969) / L, paFt + 120 * (oatC - isaTempC(paFt))];
}
// True airspeed from calibrated airspeed: incompressible (CAS over root sigma) and compressible (impact pressure).
const A0 = 661.4786; // speed of sound at sea level, knots
export function trueAirspeeds(casKt, paFt, oatC) {
  const T = oatC + 273.15, dr = pressureRatio(paFt), sigma = dr * 288.15 / T;
  const qc = (1 + 0.2 * (casKt / A0) ** 2) ** 3.5 - 1;
  const mach = Math.sqrt(5 * ((qc / dr + 1) ** (2 / 7) - 1));
  return [casKt / Math.sqrt(sigma), mach * A0 * Math.sqrt(T / 288.15)];
}
// Static air temperature from total air temperature at a true airspeed (full ram recovery).
export const staticFromTotal = (tatC, tasKt) => tatC - (tasKt * 0.514444) ** 2 / 2009.4;

// ---- Bands: the range of a value over input uncertainty ----
// f is monotonic in each input; each input is [lo, hi]. Evaluates every corner and returns [min, max].
export function band(f, ...inputs) {
  let lo = Infinity, hi = -Infinity;
  const n = inputs.length;
  for (let m = 0; m < 1 << n; m++) {
    const v = f(...inputs.map((r, i) => r[(m >> i) & 1]));
    if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  }
  return lo <= hi ? [lo, hi] : null;
}
// A displayed number's interval: the value read, plus or minus half its last digit.
export const shownRange = (v, decimals = 0) => [v - 0.5 * 10 ** -decimals, v + 0.5 * 10 ** -decimals];

// ---- Text forms ----
// A dashed field: dashes or underscores and no digits (units and separators may remain).
export const dashed = s => /[_\-]/.test(s) && !/\d/.test(s);

// A number with an optional unit: "13.3NM/GL", "507NM", "-15.6GL", "120kts". Returns { value, decimals, unit }.
export function quantity(s) {
  const m = /^(-?\d+(?:\.(\d+))?)\s*([A-Za-z°/]*)$/.exec(s.replace(/,/g, ""));
  return m ? { value: +m[1], decimals: (m[2] || "").length, unit: m[3] } : null;
}

// A duration: "04:17", "1:43", "27:39", "4+59", "-01:43". Returns the two numbers and the separator.
export function duration(s) {
  const m = /^(-?)(\d{1,3})([:+])(\d{2})$/.exec(s);
  return m ? { sign: m[1] ? -1 : 1, a: +m[2], b: +m[4], sep: m[3], padA: m[2].length >= 2 } : null;
}

// A time of day: "02:37pm", "14:37", "20:46LCL", "10:05UTC", "01:20:58pm", "20:18:48UTC".
export function timeOfDay(s) {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(am|pm|lcl|utc)?$/i.exec(s);
  if (!m) return null;
  let h = +m[1];
  const suffix = (m[4] || "").toUpperCase();
  if (suffix === "AM" || suffix === "PM") { if (h < 1 || h > 12) return null; h = (h % 12) + (suffix === "PM" ? 12 : 0); }
  else if (h > 23) return null;
  return { minutes: h * 60 + +m[2] + (m[3] ? +m[3] / 60 : 0), seconds: m[3] !== undefined, suffix, hours2: m[1].length === 2 };
}

// Difference of two times of day in minutes, wrapped to [-720, 720).
export const dayDiff = (a, b) => ((a - b) % 1440 + 2160) % 1440 - 720;

// Date as the guides print it: "16-DEC-26" (Nav III Figure 1-29: 01-APR-05).
const MON = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const dateText = d => `${String(d.getUTCDate()).padStart(2, "0")}-${MON[d.getUTCMonth()]}-${String(d.getUTCFullYear() % 100).padStart(2, "0")}`;
