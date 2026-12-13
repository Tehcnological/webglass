// The FPL page group's pages, DOM-free: FG1000 Nasal/MFDPages/ActiveFlightPlanNarrow and WaypointEntry (Copyright 2018
// Stuart Buchanan), ported to TypeScript under GPL-2.0-or-later, and the flight plan's tool window (v13 trainer and
// Pilot's Guide; FG1000 has none).
import { bearingDistance } from "../nav.js";
import { FplTool, activateLegConfirm, removeConfirm } from "../fpl-tools.js";
import { IdSpeller, ListCursor } from "../ui-model.js";
import { MfdPage, clampSel, resolve } from "./page.js";
import { WaypointEntry, insertionAt, remember } from "../waypoint-entry.js";
// ActiveFlightPlanNarrow: the legs with desired track, distance and altitude; the arrow marks the active leg. With the
// cursor on, the outer knob moves it and the inner knob opens WAYPOINT ENTRY before the selected waypoint (Guide p.201).
// The trainer asks first: Activate Leg (PAGE MENU, and ENT on a leg here, our shortcut; FG1000's ENT does nothing) opens
// ACTIVATE LEG, and CLR asks Remove <IDENT>? (Remove Holding Pattern? on a hold).
export class FlightPlanPage extends MfdPage {
    // Pilot's Guide: the joystick pans this page's map too, with the navigation map's pointer and info bar.
    pans = true;
    rows = new ListCursor();
    legs() {
        return this.s.route.map((r) => resolve(this.s, r));
    }
    /** The row under the cursor, null with the cursor off. */
    get sel() {
        return this.crsr ? this.rows.sel : null;
    }
    selected() {
        return this.crsr ? this.legs()[this.rows.sel]?.id ?? null : null;
    }
    typing() {
        return this.crsr;
    }
    fms(outer, d) {
        if (outer)
            this.rows.move(d, this.s.route.length + 1);
        else {
            const at = Math.min(this.rows.sel, this.s.route.length);
            const insert = insertionAt(this.s.route, at);
            const entry = this.m.windows.waypointEntry;
            this.m.open(entry);
            entry.open((p) => {
                const result = insert(this.s, p);
                if (!result)
                    return;
                this.m.change(result.patch, () => {
                    this.rows.sel = result.next;
                    remember(this.m.ui, p.id);
                });
            }, d);
        }
        return true;
    }
    /** Asks `c` in the tool window. */
    ask(c) {
        if (c)
            this.m.open(this.m.windows.fplTool.ask(c));
    }
    ent() {
        if (this.crsr)
            this.ask(activateLegConfirm(this.s, this.rows.sel));
    }
    // A fix's hold goes with it (deleteEntry).
    clr() {
        if (this.crsr)
            this.ask(removeConfirm(this.s, this.rows.sel));
    }
    /** Each leg: its point (undefined: not found) and the leg into it from the one before (true bearing, nm); the active
     * leg, the row under the cursor (the empty row after the last is one) and the cursor. */
    view() {
        const s = this.s;
        const points = this.legs();
        const legs = points.map((p, i) => {
            const prev = points[i - 1];
            return { point: p, entry: s.route[i], leg: prev && p ? bearingDistance(prev.lat, prev.lon, p.lat, p.lon) : null };
        });
        return { legs, points, activeLeg: s.activeLeg, sel: clampSel(this.rows, legs.length + 1), crsr: this.crsr };
    }
}
// WaypointEntry: the window FPL opens over itself to add a waypoint. The FMS knobs type an identifier (or the submenu
// picks one). Preview the matching fix as it is entered. ENT accepts it, CLR cancels (Guide p.202).
export class WaypointEntryPage extends MfdPage {
    editor = new WaypointEntry(() => this.s, this.m.ui);
    done = () => { };
    open(done, d) {
        [this.done, this.crsr] = [done, true];
        this.editor.open(d);
    }
    center() { return this.editor.point(); }
    toggleCrsr() { } // handleCRSR: no effect
    fms(outer, d) {
        this.editor.fms(outer, d);
        return true;
    }
    typing() { return this.editor.typing(); }
    ent() {
        const p = this.center();
        if (!p)
            return;
        this.m.close(); // the edit itself can open a warning
        this.done(p);
    }
    clr() { if (this.editor.clr())
        this.m.close(); }
    view() { return { ...this.editor.view(), crsr: this.crsr }; }
}
/** The window Closest Point of FPL, Parallel Track and Create ATK Offset Waypoint open over the flight plan; its rows
 * come from `FplTool`. */
export class FplToolPage extends MfdPage {
    tool = new FplTool(new IdSpeller(5));
    open(name, sel) {
        this.tool.open(name, this.s, sel);
        this.crsr = true;
        return this;
    }
    /** The flight plan's question (ACTIVATE LEG, Remove ...?, Delete or Invert), in this window. */
    ask(c) {
        this.tool.ask(c);
        this.crsr = true;
        return this;
    }
    typing() {
        return this.tool.typing();
    }
    fms(outer, d) {
        this.tool.fms(this.s, outer, d);
        return true;
    }
    ent() {
        const r = this.tool.ent(this.s);
        if (r.close)
            this.m.close();
        if (r.patch)
            this.m.change(r.patch);
    }
    // Pilot's Guide: the FMS knob or CLR cancels (CLR first cancels an identifier being spelled).
    clr() {
        if (this.tool.clr())
            this.m.close();
    }
    toggleCrsr() {
        this.m.close();
    }
    view() {
        return { rows: this.tool.rows(this.s) };
    }
}
