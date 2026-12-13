// Shared identifier and selection lists from FG1000 WaypointEntry and WaypointSubmenuGroup
// (Copyright 2018 Stuart Buchanan), ported to TypeScript under GPL-2.0-or-later.
import { bearingDistance, directPoint, findPoint, followRow, insertWaypoint, nearest, planRow } from "./nav.js";
import { clamp } from "./page.js";
import { IdSpeller, ListCursor, clampSel, spellerView } from "./ui-model.js";
import { userWaypoints } from "./user-wpt.js";
/** Adds a waypoint to the RECENT list. */
export const remember = (ui, id) => (ui.recent = [id, ...ui.recent.filter((r) => r !== id)].slice(0, 20));
export const SHORTCUTS = ["FPL", "NRST", "RECENT", "USER", "AIRWAY"];
// The waypoint submenu of DIRECT TO and WAYPOINT ENTRY (WaypointSubmenuGroup), opened by turning the inner knob left on
// the identifier before typing. The inner knob picks the list, the outer moves into it and scrolls, ENT takes the
// waypoint, CLR closes it. USER lists the user waypoints (`points` of type WPT); AIRWAY is empty (not ported).
export class WaypointSubmenu {
    state;
    ui;
    open = false;
    type = 0;
    onList = false;
    list = new ListCursor();
    constructor(state, ui) {
        this.state = state;
        this.ui = ui;
    }
    show() {
        [this.open, this.onList, this.list.sel] = [true, false, 0];
    }
    close() {
        this.open = false;
    }
    items() {
        const s = this.state();
        switch (SHORTCUTS[this.type]) {
            case "FPL": return s.route.map((r) => (typeof r === "string" ? r : r.id));
            case "NRST": return nearest(s.airports, s.lat, s.lon, 0).map((n) => n.item.id);
            case "RECENT": return this.ui.recent;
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
/** Both neighbours must still enclose the insertion point when the pilot accepts the waypoint. */
export function insertionAt(route, at) {
    const before = at > 0 ? planRow(route, at - 1) : null;
    const after = at < route.length ? planRow(route, at) : null;
    return (s, point) => {
        const left = before ? followRow(before, s.route) : -1;
        const right = after ? followRow(after, s.route) : s.route.length;
        if (left === null || right !== left + 1)
            return null;
        return insertWaypoint(s, right, point);
    };
}
/** Nav III pp.196-197, 201-202. Clockwise opens a blank identifier, counterclockwise the waypoint lists. */
export class WaypointEntry {
    state;
    entry = new IdSpeller(6);
    sub;
    constructor(state, ui) {
        this.state = state;
        this.sub = new WaypointSubmenu(state, ui);
    }
    open(d) {
        this.entry.cancel();
        this.sub.close();
        if (d < 0 || IdSpeller.typed !== null)
            this.fms(false, d);
    }
    point() {
        const s = this.state();
        // A plan occurrence may have its own coordinates even when the database has the same identifier.
        if (this.sub.open)
            return directPoint(s, this.sub.value(), this.sub.planRow()) ?? null;
        const id = this.entry.value.replaceAll("_", "");
        return id ? findPoint(s, id) ?? null : null;
    }
    fms(outer, d) {
        if (this.sub.open)
            this.sub.fms(outer, d);
        else if (!this.entry.editing && !outer && d < 0)
            this.sub.show();
        else if (outer)
            this.entry.outer(d);
        else
            this.entry.inner(d);
    }
    typing() { return !this.sub.open; }
    /** True when CLR should close the window. */
    clr() {
        if (this.sub.open)
            this.sub.close();
        else if (this.entry.editing)
            this.entry.cancel();
        else
            return true;
        return false;
    }
    view() {
        const p = this.point(), s = this.state();
        return {
            point: p, entry: spellerView(this.entry), sub: this.sub.view(),
            airport: p?.type === "APT" ? s.airports.find((a) => a.id === p.id) : undefined,
            leg: p ? bearingDistance(s.lat, s.lon, p.lat, p.lon) : null,
        };
    }
}
