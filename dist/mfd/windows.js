// The MFD's windows over its pages, DOM-free: FG1000 Nasal/MFDPages/DirectTo and its WaypointSubmenuGroup (Copyright
// 2018 Stuart Buchanan), ported to TypeScript under GPL-2.0-or-later; the PAGE MENU and PROC as the v13 trainer has them
// (FG1000 has neither).
import { bearingDistance, directPoint, directToPatch, findPoint, followRow, nearest, planRow } from "../nav.js";
import { clamp, mod } from "../page.js";
import { IdSpeller, ListCursor } from "../ui-model.js";
import { firstOption, stepMenu } from "../page-menu.js";
import { PROC_MENU, ProcFlow } from "../procedures.js";
import { userWaypoints } from "../user-wpt.js";
import { MfdPage, clampSel, spellerView } from "./page.js";
/** Adds a waypoint to the RECENT list. */
export const remember = (m, id) => (m.ui.recent = [id, ...m.ui.recent.filter((r) => r !== id)].slice(0, 20));
export const SHORTCUTS = ["FPL", "NRST", "RECENT", "USER", "AIRWAY"];
// The waypoint submenu of DIRECT TO and WAYPOINT ENTRY (WaypointSubmenuGroup), opened by turning the inner knob left on
// the identifier before typing. The inner knob picks the list, the outer moves into it and scrolls, ENT takes the
// waypoint, CLR closes it. USER lists the user waypoints (`points` of type WPT); AIRWAY is empty (not ported).
export class WaypointSubmenu {
    m;
    open = false;
    type = 0;
    onList = false;
    list = new ListCursor();
    constructor(m) {
        this.m = m;
    }
    show() {
        [this.open, this.onList, this.list.sel] = [true, false, 0];
    }
    close() {
        this.open = false;
    }
    items() {
        const s = this.m.s;
        switch (SHORTCUTS[this.type]) {
            case "FPL": return s.route.map((r) => (typeof r === "string" ? r : r.id));
            case "NRST": return nearest(s.airports, s.lat, s.lon, 0).map((n) => n.item.id);
            case "RECENT": return this.m.ui.recent;
            case "USER": return userWaypoints(s.points).map((p) => p.id);
        }
        return [];
    }
    fms(outer, d) {
        if (!outer)
            [this.type, this.onList, this.list.sel] = [clamp(this.type + d, 0, SHORTCUTS.length - 1), false, 0];
        else if (this.onList)
            this.list.move(d, this.items().length);
        else
            this.onList = true;
    }
    /** The waypoint under the cursor (the first in the list until the outer knob moves into it). */
    value() {
        return this.items()[this.list.sel] ?? null;
    }
    planRow() {
        return SHORTCUTS[this.type] === "FPL" ? this.list.sel : undefined;
    }
    /** Open or not; the list (index into SHORTCUTS), its waypoints, whether the cursor is in them and on which. */
    view() {
        if (!this.open)
            return { open: false };
        const items = this.items();
        return { open: true, type: this.type, onList: this.onList, items, sel: clampSel(this.list, items.length) };
    }
}
// DirectTo: the waypoint (the one selected on the page it was opened from, or the active one), its bearing and
// distance, then ACTIVATE?. ENT on ACTIVATE? flies direct from present position. The inner knob turned left before
// typing opens the waypoint submenu.
export class DirectToPage extends MfdPage {
    id = null;
    /** The flight plan row it came from, as the other display's edits move it. */
    row;
    onActivate = false;
    entry = new IdSpeller(5);
    sub = new WaypointSubmenu(this.m);
    open(id, row) {
        [this.id, this.row, this.crsr] = [id, row === undefined ? undefined : planRow(this.s.route, row), true];
        this.entry.cancel();
        this.sub.close();
        this.onActivate = !!this.point();
    }
    point() {
        if (this.entry.editing)
            return findPoint(this.s, this.entry.value.replaceAll("_", ""));
        const row = this.row && followRow(this.row, this.s.route);
        // The row was changed or removed: nothing to fly to, rather than another occurrence of the identifier.
        return row === null ? undefined : directPoint(this.s, this.id, row);
    }
    /** On ACTIVATE?, with a waypoint to activate. */
    get act() {
        return this.onActivate && !!this.point();
    }
    center() {
        return this.point() ?? null;
    }
    toggleCrsr() {
        this.crsr = true;
    }
    fms(outer, d) {
        if (this.sub.open)
            this.sub.fms(outer, d);
        else if (this.entry.editing) {
            if (outer)
                this.entry.outer(d);
            else
                this.entry.inner(d);
        }
        else if (outer)
            this.onActivate = d > 0 && !!this.point();
        else if (!this.act && d < 0)
            this.sub.show();
        else if (!this.act)
            this.entry.inner(d);
        return true;
    }
    typing() {
        return !this.sub.open && (this.entry.editing || !this.act);
    }
    pick(id, row) {
        if (!id || !directPoint(this.s, id, row))
            return;
        [this.id, this.row, this.onActivate] = [id, row === undefined ? undefined : planRow(this.s.route, row), true];
        remember(this.m, id);
    }
    ent() {
        if (this.sub.open) {
            this.pick(this.sub.value(), this.sub.planRow());
            return this.sub.close();
        }
        if (this.entry.editing) {
            if (this.point())
                this.pick(this.entry.ent());
            return;
        }
        if (!this.act)
            return void (this.onActivate = !!this.point());
        const p = this.point();
        this.m.change(directToPatch(this.s, p, this.row?.at)); // point() has just followed the row
        this.m.close();
    }
    clr() {
        if (this.sub.open)
            this.sub.close();
        else if (this.entry.editing)
            this.entry.cancel();
        else
            this.m.close();
    }
    /** The waypoint (null: none found) and the identifier asked for, its airport, magnetic course and distance (nm) from
     * the aircraft, the cursor (on ACTIVATE? or the identifier) and the submenu. */
    view() {
        const p = this.point();
        const s = this.s;
        const bd = p && bearingDistance(s.lat, s.lon, p.lat, p.lon);
        return {
            point: p, id: this.id, entry: spellerView(this.entry), crsr: this.crsr, onActivate: this.onActivate && !!p, sub: this.sub.view(),
            airport: p?.type === "APT" ? s.airports.find((a) => a.id === p.id) : undefined,
            crs: bd ? mod(bd.brg - s.magVar, 360) : null, dist: bd ? bd.dist : null,
        };
    }
}
// PROC: FG1000 has no procedures page. The PROCEDURES window over the page (v13 trainer), then, as the Pilot's Guide
// has it, SELECT APPROACH opens PROC - APPROACH LOADING: a page of its own, the approach previewed on its map beside
// WPT - APPROACH INFORMATION's boxes, with LOAD? and ACTIVATE? under them; SELECT ARRIVAL and SELECT DEPARTURE open
// PROC - ARRIVAL and DEPARTURE LOADING the same way, with LOAD? only. The flow is in procedures.ts, shared with the PFD.
export class ProceduresPage extends MfdPage {
    flow;
    constructor(m, name) {
        super(m, name);
        this.flow = new ProcFlow({ s: () => this.s, change: (patch) => this.m.change(patch), close: () => this.m.close() }, new IdSpeller(4));
    }
    /** The PROCEDURES menu, or NOT APPROVED FOR GPS asked from it: a window over the page, which stays drawn. */
    get windowed() {
        const f = this.flow;
        return (f.view === "ask" ? f.pending?.from ?? "select" : f.view) === "menu";
    }
    get title() {
        return this.windowed ? super.title : `PROC - ${{ APR: "APPROACH", SID: "DEPARTURE", STAR: "ARRIVAL" }[this.flow.kind]} LOADING`;
    }
    open() {
        this.flow.open();
        this.crsr = true;
    }
    /** LD APR: SELECT APPROACH on `name` at `airport`, at its transitions. */
    loadApproach(airport, name) {
        this.flow.loadApproach(airport, name);
        this.crsr = true;
    }
    toggleCrsr() {
        this.crsr = true;
    }
    typing() {
        return this.flow.typing();
    }
    fms(outer, d) {
        this.flow.fms(outer, d);
        return true;
    }
    ent() {
        this.flow.ent();
    }
    clr() {
        this.flow.clr();
    }
    /** The view (menu, ask or select) and the one NOT APPROVED FOR GPS shows over; the menu's items and cursor; the
     * question; and, on the loading page, its airport and `ProcFlow.loading`. */
    view() {
        const f = this.flow;
        // NOT APPROVED FOR GPS shows over the view it was asked from.
        const under = f.view === "ask" ? f.pending?.from ?? "select" : f.view;
        return {
            view: f.view, under, enabled: PROC_MENU.map((_, i) => f.enabled(i)), item: f.item, crsr: this.crsr, question: f.question(), yes: f.yes,
            airport: under === "select" ? this.s.airports.find((a) => a.id === f.airport) : undefined,
            loading: under === "select" ? f.loading(this.crsr) : null,
        };
    }
}
// MENU: the page's PAGE MENU, a window over the page (v13 trainer). Either FMS knob moves the cursor, skipping dim
// options; ENT carries out the option; CLR, MENU or pushing the FMS knob closes it.
export class PageMenuPage extends MfdPage {
    options = [];
    at = 0;
    base = "";
    /** The window the menu was opened over (DIRECT TO) and whether its cursor was on; CLR goes back to it as it was. */
    back = null;
    backCrsr = false;
    get title() {
        return this.base;
    }
    /** Shows `options` for the page titled `title`, the cursor on the first available option. */
    open(options, title, back = null) {
        [this.options, this.base, this.crsr, this.back, this.backCrsr] = [options, title, true, back, back?.crsr ?? false];
        this.at = firstOption(options.map((o) => !!o.act));
    }
    fms(_outer, d) {
        this.at = stepMenu(this.options.map((o) => !!o.act), this.at, d);
        return true;
    }
    ent() {
        const act = this.options[this.at]?.act;
        if (!act)
            return;
        this.m.close();
        act();
    }
    clr() {
        this.m.close();
        if (!this.back)
            return;
        this.m.open(this.back);
        this.back.crsr = this.backCrsr; // hiding it for the menu turned its cursor off
    }
    toggleCrsr() {
        this.m.close();
    }
    /** The options (those without an action are dim) and the one under the cursor. */
    view() {
        return { options: this.options.map((o) => ({ label: o.label, enabled: !!o.act })), at: this.at };
    }
}
