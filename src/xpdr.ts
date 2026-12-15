// The PFD's transponder softkeys and readout, as the G1000 trainer does them (README "Where it follows the G1000
// trainer"); FG1000's PFDInstrumentsController.setTransponderDigit and updateTransponder are the base. DOM-free, so it
// can be tested on its own.
import type { XpdrMode } from "./glass-pfd.js";

/** Code entry is dropped this long after the last digit (FG1000's transponderEditResetTimer is 45 s). */
export const XPDR_ENTRY_MS = 10000;
/** After a mode key or a new code the readout holds what was chosen this long, whatever the transponder reports. */
export const XPDR_HOLD_MS = 2000;
/** The transponder softkeys go back to the top this long after the last press (Nav III Pilot's Guide p.123). */
export const XPDR_IDLE_MS = 45000;
export const VFR_CODE = "1200";

/** The status text: OFF and TEST read STBY. White for STBY, OFF and TEST; green for ON, ALT and GND. */
export function xpdrModeText(mode: XpdrMode): { text: string; white: boolean } {
  const white = mode === "STBY" || mode === "OFF" || mode === "TEST";
  return { text: white ? "STBY" : mode, white };
}

/** IDENT is inoperative in standby (Pilot's Guide pp.125, 128), and so with the transponder off. */
export const identWorks = (mode: XpdrMode) => mode !== "STBY" && mode !== "OFF";

/** VFR toggles: to 1200, remembering the code, and back to the remembered code while 1200 is set. */
export function vfr(code: string, saved: string | null): { code: string; saved: string | null } {
  return code === VFR_CODE && saved !== null ? { code: saved, saved: null } : { code: VFR_CODE, saved: code === VFR_CODE ? saved : code };
}

/**
 * A digit or BKSP during code entry: `typed` grows until four digits make `code`; BKSP with nothing typed cancels the
 * entry (`typed` null, no `code`).
 */
export function xpdrKey(typed: string, d: string): { typed: string | null; code?: string } {
  if (d === "BKSP") return typed ? { typed: typed.slice(0, -1) } : { typed: null };
  const next = typed + d;
  return next.length === 4 ? { typed: null, code: next } : { typed: next };
}
