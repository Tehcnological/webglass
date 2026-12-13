// The MFD's pages, DOM-free: ports of FG1000 Nasal/MFDPages/* (Copyright 2018 Stuart Buchanan), GPL-2.0-or-later. Each
// page keeps its state and takes the FMS knob, CRSR, ENT and CLR while its cursor is on; MfdController runs them, the
// profile (src/profiles/classic.ts) gives their softkeys and PAGE MENU options, and a skin draws each page's view (FG1000's
// in src/mfd/fg1000/). Pages FG1000 has no data for show their title, their softkeys, and NO DATA.
import { bearingDistance, nearest, routePoint } from "../nav.js";
import { mod } from "../page.js";
// Each page's title (<page>.nas, the second argument to MFDPage.new).
const TITLES = {
    NavigationMap: "MAP - NAVIGATION MAP", TrafficMap: "MAP - TRAFFIC MAP", Stormscope: "MAP - STORMSCOPE", WeatherDataLink: "MAP - WEATHER DATA LINK",
    TAWSB: "MAP - TAWS", AirportInfo: "WPT - AIRPORT INFORMATION", IntersectionInfo: "WPT - INTERSECTION INFORMATION", NDBInfo: "WPT - NDB INFORMATION",
    VORInfo: "WPT - VOR INFORMATION", UserWPTInfo: "WPT - USER WPT INFORMATION", TripPlanning: "AUX - TRIP PLANNING", Utility: "AUX - UTILITY",
    GPSStatus: "AUX - GPS STATUS", SystemSetup: "AUX - SYSTEM SETUP", XMRadio: "AUX - XM RADIO", SystemStatus: "AUX - SYSTEM STATUS", ActiveFlightPlanNarrow: "FPL - ACTIVE FLIGHT PLAN",
    FlightPlanCatalog: "FPL - FLIGHT PLAN CATALOG", StoredFlightPlan: "FPL - STORED FLIGHT PLAN", Checklist: "LST - CHECKLIST",
    NearestAirports: "NRST - NEAREST AIRPORTS", NearestIntersections: "NRST - NEAREST INTERSECTIONS", NearestNDB: "NRST - NEAREST NDB",
    NearestVOR: "NRST - NEAREST VOR", NearestUserWaypoints: "NRST - NEAREST USER WPTS", NearestFrequencies: "NRST - NEAREST FREQUENCIES",
    NearestAirspaces: "NRST - NEAREST AIRSPACES", DirectTo: "DIRECT TO", Procedures: "PROC - PROCEDURES",
    WaypointEntry: "FPL - ACTIVE FLIGHT PLAN", // a window over the flight plan page, which keeps its title
    MapSetup: "MAP - NAVIGATION MAP", // likewise over the navigation map
    FplTool: "FPL - ACTIVE FLIGHT PLAN", // over the flight plan page
};
export { clampSel, spellerView } from "../ui-model.js";
/** A page: its state and how it takes the knobs. The base is a page with no data (title, NO DATA). */
export class MfdPage {
    m;
    name;
    /** The FMS cursor is on the page (CRSR). */ crsr = false;
    /** Redrawn every second (a clock on the page). */ live = false;
    /** The navigation map behind the page: the whole map, or the map beside the page's data. */
    navMap = null;
    /** Pan mode moves over this page's own map (the flight plan page's), not the navigation map. */ pans = false;
    get s() {
        return this.m.s;
    }
    constructor(m, name) {
        this.m = m;
        this.name = name;
    }
    get title() {
        return TITLES[this.name] ?? this.name;
    }
    /** Shown or hidden; hidden, the cursor goes off. */
    show(on) {
        if (!on)
            this.crsr = false;
    }
    /** The FMS knob with the cursor on; false leaves the turn to the page menu. */
    fms(_outer, _d) {
        return false;
    }
    /** Whether the small FMS knob, turned clockwise now, would spell an identifier (keyboard typing goes there). */
    typing() {
        return false;
    }
    toggleCrsr() {
        this.crsr = !this.crsr;
    }
    ent() { }
    clr() { }
    /** The RANGE knob, if the page has its own ranges. */
    range(_d) {
        return false;
    }
    /** Where the navigation map centers, if not on the aircraft. */
    center() {
        return null;
    }
    /** The waypoint DIRECT TO starts with from this page (the one under the cursor). */
    selected() {
        return null;
    }
    /** WPT pages: shows waypoint `id` (pan mode's ENT), if this page has it. */
    showWaypoint(_id) {
        return false;
    }
    /** Where the navigation map draws the nearest airport line, if this page has one. */
    nearestLine() {
        return null;
    }
}
// NearestAirports and AirportInfo list an airport's frequencies sorted by label (ILS frequencies are labeled "ILS <rwy>").
export const freqList = (a) => [...(a?.freqs ?? [])].sort((x, y) => x.use.localeCompare(y.use)).map((f) => ({ FreqLabel: f.use, Freq: f.freq }));
/** The VOR nearest `p`, with `p`'s magnetic bearing and distance from it. */
export function radial(s, p) {
    const vor = nearest(s.points.filter((x) => x.type === "VOR"), p.lat, p.lon, 0, 1)[0]?.item;
    if (!vor)
        return null;
    const { brg, dist } = bearingDistance(vor.lat, vor.lon, p.lat, p.lon);
    return { vor, brg: mod(brg - (vor.magVar ?? s.magVar), 360), dist };
}
/** The airport nearest `p`, with its magnetic bearing and distance from `p`. */
export function nearAirport(s, p) {
    return nearest(s.airports, p.lat, p.lon, s.magVar, 1)[0] ?? null;
}
/** A flight plan entry resolved to a point. */
export const resolve = (s, r) => routePoint(r, s.points, s.airports);
