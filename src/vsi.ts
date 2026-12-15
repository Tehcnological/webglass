// The vertical speed indicator. v13 trainer: the scale reads 1 and 2 (thousands of fpm) where FG1000's reads 2 and 4,
// so the pointer moves twice as far per fpm and stops just past 2000 fpm (2250, as the MSFS G1000 NXi does).
// The readout rounds to 50 fpm (NXi) and shows when the rate is greater than 100 fpm (Nav III p.55, NXi p.51), so 101 to
// 124 fpm reads "100", as the guides illustrate; exactly 100 shows nothing. The trainer cannot climb to check.
import { clamp } from "./page.js";

/** The pointer's offset in the PFD's px, up negative. */
export function vsiPointer(vs: number): number {
  return clamp(vs, -2250, 2250) * -0.0693 || 0;
}

/** The digits in the pointer, or "" near level flight. */
export function vsiText(vs: number): string {
  return !Number.isFinite(vs) || Math.abs(vs) <= 100 ? "" : String(Math.sign(vs) * Math.round(Math.abs(vs) / 50) * 50);
}
