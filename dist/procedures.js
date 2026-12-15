// PROC: the PROCEDURES menu, SELECT APPROACH and NOT APPROVED FOR GPS, as the v13 trainer has them, and SELECT ARRIVAL
// and SELECT DEPARTURE as the Pilot's Guide steps through them. FG1000 has no procedures page. DOM-free, so the MFD
// page and the PFD window share it and the tests can run it.
import { clamp } from "./page.js";
import { approachPatch, cancelParallel, gpsApproved, isParallel, loadedApproach, missedPatch, nearest, procedurePatch, procedurePoints, procKind, routePoint, sameEntry, vtfPatch } from "./nav.js";
import { minView, ROLE, stepBaro, toggleBaro } from "./apr-info.js";
export const PROC_MENU = ["ACTIVATE VECTOR-TO-FINAL", "ACTIVATE APPROACH", "ACTIVATE MISSED APPROACH", "SELECT APPROACH", "SELECT ARRIVAL", "SELECT DEPARTURE"];
const SELECT_APPROACH = 3;
/** The SELECT items' procedure lists. */
const SELECT = { 3: "APR", 4: "STAR", 5: "SID" };
// The cursor's stops in order (Pilot's Guide): an approach's transition, then minimums; a departure's runway, then its
// transition; an arrival's transition, then its runway. Departures and arrivals have no ACTIVATE?.
const ORDER = {
    APR: ["APT", "APR", "TRANS", "MIN", "MINALT", "LOAD", "ACTIVATE"],
    SID: ["APT", "APR", "RWY", "TRANS", "LOAD"],
    STAR: ["APT", "APR", "TRANS", "RWY", "LOAD"],
};
export class ProcFlow {
    h;
    entry;
    airport = null;
    view = "menu";
    item = SELECT_APPROACH;
    /** The procedures SELECT lists: approaches, arrivals (STAR) or departures (SID). */
    kind = "APR";
    yes = true;
    /** The activation NOT APPROVED FOR GPS asks about, and the view NO goes back to. */
    pending = null;
    grp = "APR";
    /** The selected procedure, transition and runway. */
    apr = 0;
    trans = 0;
    rwy = 0;
    /** BARO minimums, feet; null is off. Loading the approach sets the PFD's (Pilot's Guide). */
    baro = null;
    constructor(h, entry = noSpeller) {
        this.h = h;
        this.entry = entry;
    }
    // The flight plan's airports: the first is the departure airport, the last the destination.
    planAirports() {
        const s = this.h.s();
        return s.route.map((r) => routePoint(r, s.points, s.airports)).filter((p) => p?.type === "APT");
    }
    /** Opens on the PROCEDURES menu. SELECT APPROACH and SELECT ARRIVAL open on the destination (the last airport in the
     * flight plan), SELECT DEPARTURE on the departure airport (the first); either, else the nearest. */
    open() {
        const s = this.h.s();
        const apts = this.planAirports();
        this.airport = apts[apts.length - 1]?.id ?? nearest(s.airports, s.lat, s.lon, 0, 1)[0]?.item.id ?? null;
        [this.view, this.kind, this.grp, this.apr, this.trans, this.rwy, this.pending, this.baro] = ["menu", "APR", "APR", 0, 0, 0, null, s.minimums ?? null];
        // The trainer opens on the most relevant ACTIVATE item: MISSED, then APPROACH, then VECTOR-TO-FINAL, else SELECT APPROACH.
        this.item = [2, 1, 0].find((i) => this.enabled(i)) ?? SELECT_APPROACH;
        this.entry.cancel();
    }
    /** LD APR (Nearest Airports): SELECT APPROACH on `name` at `airport`, at its transitions (LOAD? with only one).
     * False when there is no procedure data for it. */
    loadApproach(airport, name) {
        this.kind = "APR";
        const i = this.h.s().procedures.filter((p) => p.airport === airport && !p.kind).findIndex((p) => p.name === name);
        if (i < 0)
            return false;
        [this.airport, this.view, this.apr, this.trans, this.rwy, this.pending, this.baro] = [airport, "select", i, 0, 0, null, this.h.s().minimums ?? null];
        this.entry.cancel();
        this.grp = this.transitions().length > 1 ? "TRANS" : "MIN";
        return true;
    }
    procs() {
        return this.h.s().procedures.filter((p) => p.airport === this.airport && procKind(p) === this.kind);
    }
    transitions() {
        const p = this.procs()[this.apr];
        return p ? Object.keys(p.transitions) : [];
    }
    /** A departure's or arrival's runway transitions. */
    runways() {
        return Object.keys(this.procs()[this.apr]?.runways ?? {});
    }
    points() {
        const p = this.procs()[this.apr];
        return p ? procedurePoints(p, this.transitions()[this.trans], this.runways()[this.rwy]) : [];
    }
    loaded() {
        return loadedApproach(this.h.s().route);
    }
    /** The ACTIVATE items need a loaded approach. ACTIVATE MISSED APPROACH (the trainer) needs it active, an approach leg
     * flying, and no missed approach already in progress; and it needs missed approach legs to go to. */
    enabled(i) {
        const a = this.loaded();
        if (i === 2) {
            const s = this.h.s();
            // A hold or a manually inserted leg after the first missed fix need not carry a role.
            const missed = missedPatch(s.route, null);
            return !!a && !!missed && s.activeLeg >= a.start && s.activeLeg < missed.activeLeg;
        }
        return i >= SELECT_APPROACH || a !== null;
    }
    // v13 trainer: loading or activating an approach the GPS may not fly asks NOT APPROVED FOR GPS first, YES selected.
    confirm(name, act, load = false) {
        if (gpsApproved(name))
            return act();
        this.pending = { act, from: this.view === "menu" ? "menu" : "select", load };
        [this.view, this.yes] = ["ask", true];
    }
    /** NOT APPROVED FOR GPS's question: the trainer asks it on LOAD? too. */
    question() {
        return this.pending?.load ? "Load approach?" : "Activate approach?";
    }
    /** Whether the small knob would spell the airport (keyboard typing goes there). */
    typing() {
        return this.view === "select" && (this.entry.editing || this.grp === "APT");
    }
    // The large knob's stops, as ENT's: a transition or runway only when there is a choice, the minimum altitude only with minimums on.
    order() {
        return ORDER[this.kind].filter((g) => (g !== "TRANS" || this.transitions().length > 1) && (g !== "RWY" || this.runways().length > 1) &&
            (g !== "MINALT" || this.baro !== null));
    }
    fms(outer, d) {
        if (this.view === "menu") {
            for (let i = this.item + d; i >= 0 && i < PROC_MENU.length; i += d) {
                if (this.enabled(i)) {
                    this.item = i;
                    break;
                }
            }
            return;
        }
        if (this.view === "ask") {
            this.yes = !this.yes;
            return;
        }
        const order = this.order();
        if (this.entry.editing) {
            if (outer)
                this.entry.outer(d);
            else
                this.entry.inner(d);
        }
        else if (outer)
            this.grp = order[clamp(order.indexOf(this.grp) + (d > 0 ? 1 : -1), 0, order.length - 1)];
        else if (this.grp === "APT")
            this.entry.inner(d);
        else if (this.grp === "APR")
            [this.apr, this.trans, this.rwy] = [clamp(this.apr + d, 0, Math.max(0, this.procs().length - 1)), 0, 0];
        else if (this.grp === "TRANS")
            this.trans = clamp(this.trans + d, 0, Math.max(0, this.transitions().length - 1));
        else if (this.grp === "RWY")
            this.rwy = clamp(this.rwy + d, 0, Math.max(0, this.runways().length - 1));
        else if (this.grp === "MIN")
            this.baro = toggleBaro(this.baro, this.h.s().airports.find((a) => a.id === this.airport)?.elev ?? 0);
        else if (this.grp === "MINALT" && this.baro !== null)
            this.baro = stepBaro(this.baro, d);
        else if (this.kind === "APR")
            this.grp = d > 0 ? "ACTIVATE" : "LOAD";
    }
    ent() {
        if (this.view === "menu")
            return this.menuItem();
        if (this.view === "ask") {
            const pending = this.pending;
            this.view = pending?.from ?? "select";
            this.pending = null;
            if (this.yes)
                pending?.act();
            return;
        }
        const p = this.procs()[this.apr];
        if (this.entry.editing) {
            const v = this.entry.ent();
            if (v)
                [this.airport, this.apr, this.trans, this.rwy, this.grp] = [v, 0, 0, 0, "APR"];
        }
        else if ((this.grp === "ACTIVATE" || this.grp === "LOAD") && p && !p.kind) {
            const act = this.grp === "ACTIVATE";
            this.confirm(p.name, () => {
                if (sameEntry(this.procs()[this.apr], p))
                    this.load(act);
            }, !act);
        }
        else if (this.grp === "LOAD" || this.grp === "ACTIVATE")
            this.load(this.grp === "ACTIVATE");
        else {
            const order = this.order();
            this.grp = order[order.indexOf(this.grp) + 1] ?? "LOAD";
        }
    }
    clr() {
        if (this.view === "ask")
            [this.view, this.pending] = [this.pending?.from ?? "select", null]; // as NO
        else if (this.entry.editing)
            this.entry.cancel();
        else if (this.view === "select")
            this.view = "menu";
        else
            this.h.close();
    }
    /** SELECT APPROACH, SELECT ARRIVAL or SELECT DEPARTURE: the menu's items, and the loading page's APR, STAR and DP
     * softkeys. A departure opens on the plan's departure airport, the others on its destination. */
    select(kind) {
        const apts = this.planAirports();
        if (kind === "SID" && apts[0])
            this.airport = apts[0].id;
        else if (kind !== "SID" && apts.length)
            this.airport = apts[apts.length - 1].id;
        [this.view, this.kind, this.grp, this.apr, this.trans, this.rwy] = ["select", kind, "APR", 0, 0, 0];
        this.entry.cancel();
    }
    // ACTIVATE VECTOR-TO-FINAL, ACTIVATE APPROACH and ACTIVATE MISSED APPROACH act on the approach already loaded.
    menuItem() {
        const kind = SELECT[this.item];
        if (kind)
            return this.select(kind);
        const a = this.loaded();
        if (!a || !this.enabled(this.item))
            return;
        const item = this.item;
        if (item === 2)
            this.activate(item);
        else
            this.confirm(a.name, () => {
                // An approval for one approach does not authorize an approach loaded on the other display meanwhile.
                const now = this.loaded();
                if (now && sameEntry(now.pts, a.pts))
                    this.activate(item);
            });
    }
    // Worked out from the state when it is carried out, after NOT APPROVED FOR GPS: the host may have changed the route.
    activate(item) {
        const a = this.loaded();
        if (!a || !this.enabled(item))
            return;
        const s = this.h.s();
        const here = { lat: s.lat, lon: s.lon };
        // Activating an approach ends Parallel Track just as loading it does (Nav III p.219).
        const plan = s.route.some(isParallel) ? { route: cancelParallel(s.route) } : {};
        if (item === 0)
            this.h.change({ ...plan, ...vtfPatch(a.start, a.pts, here) });
        else if (item === 1)
            this.h.change({ ...plan, activeLeg: a.start, directFrom: here, vtf: false });
        // As for SUSP, sequence to the first missed approach fix.
        else
            this.h.change({ ...plan, ...missedPatch(s.route, null) });
        this.h.close();
    }
    // Adds the approach after the en route waypoints (replacing an approach loaded before), as the G1000 does. ACTIVATE
    // with the VECTORS transition is vector-to-final: the final approach fix is active, its leg on the final course.
    // A departure goes after its airport, an arrival before the approach (see procedurePatch).
    load(activate) {
        const p = this.procs()[this.apr];
        if (!p)
            return;
        const s = this.h.s();
        const pts = this.points();
        if (!pts.length)
            return; // an incomplete database entry cannot supply an active waypoint
        if (p.kind) {
            this.h.close(); // apply after closing so a full-plan warning stays up
            this.h.change(procedurePatch(s.route, s.activeLeg, p, pts));
            return;
        }
        const name = this.transitions()[this.trans];
        const patch = approachPatch(s.route, pts, !activate ? "load" : name === "VECTORS" ? "vectors" : "activate", { lat: s.lat, lon: s.lon }, s.activeLeg);
        this.h.close();
        this.h.change({ ...patch, minimums: this.baro }); // the page opened on the PFD's minimums: OFF here turns them off
    }
    /** What the loading page draws (as WPT - APPROACH INFORMATION's boxes); `crsr` is the FMS cursor being on.
     * `points`: the procedure from the selected runway or transition on, to preview on the map. */
    loading(crsr) {
        const on = (g) => crsr && this.view === "select" && this.grp === g;
        const procs = this.procs();
        const points = this.points();
        return {
            kind: this.kind,
            apt: this.entry.editing ? this.entry.value : this.airport ?? "____",
            aptCur: on("APT") || this.entry.editing,
            approaches: procs.length ? procs.map((x, i) => ({ label: x.name, cur: on("APR") && i === this.apr })) : [{ label: "NONE", cur: false, dim: true }],
            transitions: this.transitions().map((label, i) => ({ label, cur: on("TRANS") && i === this.trans, sel: i === this.trans })),
            runways: this.runways().map((label, i) => ({ label, cur: on("RWY") && i === this.rwy, sel: i === this.rwy })),
            min: minView(this.baro, on("MIN"), on("MINALT")),
            sequence: points.map((x) => ({ label: x.id, role: ROLE[x.role ?? ""] ?? "", cur: false })),
            load: on("LOAD"),
            activate: on("ACTIVATE"),
            points,
        };
    }
}
const noSpeller = { editing: false, value: "", inner() { }, outer: () => false, ent: () => null, cancel() { } };
