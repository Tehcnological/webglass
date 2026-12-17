// The classic G1000's profiles (the MFD's below). The PFD's softkeys and windows, as FG1000 and the v13 trainer have
// them: PFDInstruments.topMenu, insetMenu, PFDMenu, windMenu, transponderMenu and codeMenu (FG1000
// Nasal/MFDPages/PFDInstruments/PFDInstruments.nas, Copyright 2018 Stuart Buchanan), ported to TypeScript under
// GPL-2.0-or-later. FG1000 leaves SYN VIS, HSI FRMT, ALT UNIT, OBS, TMR/REF and ALERTS as TODO; they follow the real unit here.
import { alertsKey } from "../alerts.js";
import { engineBack, engineKeys } from "../eis.js";
import { DCLTR, declutterOption, mapUp } from "../map.js";
import { cancelDirectTo, resumePatch } from "../nav.js";
import { nextBrg } from "../radio.js";
import { BLANK as blank, dimKey, key as k } from "../ui-model.js";
import { panStart } from "../pan.js";
import { FPL_TOOLS, MENU_QUESTIONS, activateLegConfirm, holdLabel, toolEnabled } from "../fpl-tools.js";
import { airportInfoMenu, destination, fplMenu, gpsStatusMenu, nearestFreqMenu, nearestVorMenu, removeProcConfirm, tripMenu } from "../page-menu.js";
import { moveUser } from "../user-wpt.js";
// The last softkey. The Classic surround flashes ADVISORY until acknowledged.
function alerts(c) {
    const u = c.ui;
    const a = alertsKey(c.alertList(), u.alertsSeen);
    return k(a.label, () => c.openWindow("ALERTS"), u.window === "ALERTS" || a.unread);
}
const back = (c, to) => k("BACK", () => c.go(to));
const toggle = (set, name) => k(name, () => (set[name] = !set[name]), set[name]);
function engine(c) {
    const m = c.ui.menu;
    return [...engineKeys(m, (to) => () => c.go(to), c.engine), back(c, engineBack(m)), alerts(c)]; // reached only from ENGINE
}
export const CLASSIC = {
    maxWaypoints: 99,
    windows: ["TMR/REF", "NRST", "ALERTS", "DME", "SETUP", "MENU", "DTO", "PROC", "TOOL", "ENTRY"],
    // Pilot's Guide p.201: the flight plan window's cursor, drawn by glass-pfd.ts.
    fplCursor: true,
    menus: {
        top(c) {
            const s = c.state;
            const u = c.ui;
            const cdi = ["GPS", "NAV1", "NAV2"];
            // Pilot's Guide: in an unusual attitude the removed items' softkeys are disabled. The top level shows, dimmed where
            // they are; the submenu comes back as the attitude recovers.
            const off = (key) => (c.ua ? dimKey(key.label) : key);
            // v13 trainer: OBS is dim with no flight plan (FG1000 always offers it); while on, it stays so it can be turned off.
            // Pilot's Guide (FG1000 has no SUSP): suspended at the missed approach point or a hold the key reads SUSP, lit, and
            // sequences onto the missed approach from the MAP, or the leg after the hold (`resumePatch`).
            return [
                s.reversionary ? k("ENGINE", () => c.go("engine")) : blank,
                off(k("INSET", () => { u.inset = true; c.go("inset"); })), blank, off(k("PFD", () => c.go("pfd"))),
                s.susp ? k("SUSP", () => { const p = resumePatch(s); if (p)
                    c.change(p); }, true)
                    : s.route.length || s.obs ? k("OBS", () => c.change({ obs: !s.obs }), s.obs) : dimKey("OBS"),
                // PFDInstrumentsController.incrCDISource: GPS, NAV1, NAV2.
                k("CDI", () => c.change({ cdiSource: cdi[(cdi.indexOf(s.cdiSource) + 1) % 3] })),
                k("DME", () => c.openWindow("DME"), u.window === "DME"), off(k("XPDR", () => c.go("xpdr"))), off(k("IDENT", () => c.ident())),
                off(k("TMR/REF", () => c.openWindow("TMR/REF"), u.window === "TMR/REF")),
                off(k("NRST", () => c.openWindow("NRST"), u.window === "NRST")), alerts(c),
            ];
        },
        inset(c) {
            const u = c.ui;
            // v13 trainer layout (FG1000: OFF, DCLTR, -, TRAFFIC, TOPO, TERRAIN). Keys for data WebGlass has no source for are dim;
            // DCLTR stays working although the trainer dims it.
            return [
                k("OFF", () => { u.inset = false; c.go("top"); }), k(DCLTR[u.dcltr], () => (u.dcltr = (u.dcltr + 1) % 4)), dimKey("WX LGND"),
                toggle(u.layers, "TRAFFIC"), dimKey("TOPO"), dimKey("TERRAIN"), blank, dimKey("PRECIP"), blank, dimKey("METAR"), back(c, "top"), alerts(c),
            ];
        },
        pfd(c) {
            const s = c.state;
            const u = c.ui;
            return [
                k("SYN VIS", () => c.go("synvis")), k("DFLTS", () => c.defaults()), k("WIND", () => c.go("wind")),
                k("DME", () => (u.dme = !u.dme), u.dme), // v13 trainer: the DME window (FG1000 has the artwork, no key)
                k("BRG1", () => c.change({ brg1: nextBrg(1, s.brg1) }), s.brg1 !== "OFF"), k("HSI FRMT", () => c.go("hsi")),
                k("BRG2", () => c.change({ brg2: nextBrg(2, s.brg2) }), s.brg2 !== "OFF"), blank, k("ALT UNIT", () => c.go("altunit")),
                k("STD BARO", () => { u.stdBaro = true; c.change({ baro: 29.92 }); }), back(c, "top"), alerts(c),
            ];
        },
        wind(c) {
            const u = c.ui;
            const opt = (label, n) => k(label, () => (u.wind = n), u.wind === n);
            return [blank, blank, opt("OPTN1", 1), opt("OPTN2", 2), opt("OPTN3", 3), opt("OFF", 0), blank, blank, blank, blank, back(c, "pfd"), alerts(c)];
        },
        // shortcut: no terrain data, so these switch only the setting (onInput reports the key); draw synthetic vision once there is a terrain source.
        synvis: (c) => [toggle(c.ui.synvis, "PATHWAY"), toggle(c.ui.synvis, "SYN TERR"), toggle(c.ui.synvis, "HRZN HDG"), toggle(c.ui.synvis, "APTSIGNS"),
            blank, blank, blank, blank, blank, blank, back(c, "pfd"), alerts(c)],
        // shortcut: only the 360° HSI is drawn; ARC HSI needs its own artwork.
        hsi: (c) => [blank, blank, blank, blank, blank, k("360 HSI", undefined, true), blank, blank, blank, blank, back(c, "pfd"), alerts(c)],
        altunit(c) {
            const u = c.ui;
            return [blank, blank, blank, blank, blank, k("METERS", () => (u.meters = !u.meters), u.meters), blank,
                k("IN", () => (u.hpa = false), !u.hpa), k("HPA", () => (u.hpa = true), u.hpa), blank, back(c, "pfd"), alerts(c)];
        },
        xpdr(c) {
            const mode = (m) => k(m, () => c.xpdrSet({ mode: m }), c.state.xpdr.mode === m);
            return [blank, blank, mode("STBY"), mode("ON"), mode("ALT"), mode("GND"), k("VFR", () => c.xpdrVfr()), k("CODE", () => c.xpdrCode()),
                k("IDENT", () => c.ident()), blank, back(c, "top"), alerts(c)];
        },
        code: (c) => [...[0, 1, 2, 3, 4, 5, 6, 7].map((d) => k(String(d), () => c.xpdrDigit(String(d)))),
            k("IDENT", () => c.ident()), k("BKSP", () => c.xpdrDigit("BKSP")), k("BACK", () => c.xpdrCancel()), alerts(c)],
        engine, lean: engine, system: engine, galrem: engine,
    },
};
// The classic G1000 MFD: Surround.PAGE_GROUPS, EIS.engineMenu, NavigationMap.mapMenu and the pages' softkeys (FG1000
// Nasal/MFDPages/*, Copyright 2018 Stuart Buchanan, ported under GPL-2.0-or-later), with the v13 trainer's slots and
// PAGE MENUs. FG1000 has no PAGE MENUs; theirs follow the trainer and the Pilot's Guide.
// Most pages start with ENGINE and MAP (EIS.engineMenu, NavigationMap.mapMenu).
function top(c, extra = {}) {
    const keys = Array(12).fill(blank);
    keys[0] = k("ENGINE", () => (c.ui.menu = "engine"));
    keys[2] = k("MAP", () => (c.ui.menu = "map"));
    for (const [i, v] of Object.entries(extra))
        keys[Number(i)] = v;
    return keys;
}
// v13 trainer layouts: BACK in the eleventh slot, and dim keys for data WebGlass has no source for.
function mfdEngine(c) {
    const u = c.ui;
    const to = (m) => () => (u.menu = m);
    const m = u.menu;
    return [...engineKeys(m, to, c.engine), k("BACK", to(engineBack(m)))];
}
export const CLASSIC_MFD = {
    maxWaypoints: 99,
    groups: [
        { group: "MapPageGroup", label: "MapPageGroupLabel", pages: ["NavigationMap", "TrafficMap", "Stormscope", "WeatherDataLink", "TAWSB"] },
        { group: "WPTPageGroup", label: "WPTGroupLabel", pages: ["AirportInfo", "IntersectionInfo", "NDBInfo", "VORInfo", "UserWPTInfo"] },
        // System Setup after GPS Status, as the Pilot's Guide orders them (FG1000 has no System Setup).
        { group: "AuxPageGroup", label: "AuxGroupLabel", pages: ["TripPlanning", "Utility", "GPSStatus", "SystemSetup", "XMRadio", "SystemStatus"] },
        { group: "FPLPageGroup", label: "FPLGroupLabel", pages: ["ActiveFlightPlanNarrow", "FlightPlanCatalog", "StoredFlightPlan"] },
        { group: "LstPageGroup", label: "LstGroupLabel", pages: ["Checklist"] },
        { group: "NrstPageGroup", label: "NrstGroupLabel", pages: ["NearestAirports", "NearestIntersections", "NearestNDB", "NearestVOR", "NearestUserWaypoints", "NearestFrequencies", "NearestAirspaces"] },
    ],
    menus: {
        engine: mfdEngine, lean: mfdEngine, system: mfdEngine, galrem: mfdEngine,
        map(c) {
            const u = c.ui;
            // shortcut: no traffic data; TRAFFIC switches only its setting.
            const airways = ["AIRWAYS", "AIRWY ON", "AIRWY LO", "AIRWY HI"];
            return [toggle(u.layers, "TRAFFIC"), toggle(u.layers, "PROFILE"), dimKey("TOPO"), dimKey("TERRAIN"),
                k(airways[u.airways], () => (u.airways = (u.airways + 1) % 4), u.airways > 0), blank, dimKey("PRECIP"), blank, dimKey("METAR"),
                dimKey("LEGEND"), k("BACK", () => (u.menu = "top"))];
        },
    },
    keys: (c) => top(c),
    pageKeys: {
        NavigationMap(_p, c) {
            const u = c.ui;
            // v13 trainer slots: DCLTR tenth, SHW CHRT (dim, no charts) eleventh, CHKLIST twelfth (FG1000: ninth and eleventh).
            return top(c, {
                9: k(DCLTR[u.dcltr], () => (u.dcltr = (u.dcltr + 1) % 4)), 10: dimKey("SHW CHRT"),
                11: k("CHKLIST", () => c.go("LstPageGroup", "Checklist")),
            });
        },
        TrafficMap(p, c) {
            if (p.menu === "alt") {
                const a = (m) => k(m, () => (p.alt = m), p.alt === m);
                return [blank, blank, blank, blank, a("ABOVE"), a("NORMAL"), a("BELOW"), a("UNREST"), k("BACK", () => (p.menu = "top")), blank, blank, blank];
            }
            return top(c, {
                4: k("STANDBY", () => (p.op = false), !p.op), 5: k("OPERATE", () => (p.op = true), p.op), 6: k("TEST"), 7: k("FLT ID"),
                8: k("ALT MODE", () => (p.menu = "alt")),
            });
        },
        NearestAirports(p, c) {
            const g = (label, grp) => k(label, () => p.select(grp), p.crsr && p.grp === grp);
            const ld = p.loadApr();
            return top(c, { 4: g("APT", "APT"), 5: g("RNWY", "RNWY"), 6: g("FREQ", "FREQ"), 7: g("APR", "APR"), 8: ld ? k("LD APR", ld) : dimKey("LD APR") });
        },
        NearestVOR(p, c) {
            const g = (label, grp) => k(label, () => p.select(grp), p.crsr && p.grp === grp);
            return top(c, { 4: g("VOR", "LIST"), 5: g("FREQ", "FREQ") });
        },
        NearestFrequencies(p, c) {
            const g = (grp) => k(grp, () => p.select(grp), p.crsr && p.grp === grp);
            return top(c, { 5: g("ARTCC"), 6: g("FSS"), 7: g("WX") });
        },
        AirportInfo(p, c) {
            const view = (label, v) => (v === "APR" || p.has(v) ? k(label, () => p.setView(v), p.info === v) : dimKey(label));
            return top(c, {
                4: k("INFO-1", () => p.setView("INFO"), p.info === "INFO"), 5: view("DP", "SID"), 6: view("STAR", "STAR"),
                7: view("APR", "APR"), 8: dimKey("WX"),
            });
        },
        Checklist(p, c) {
            const keys = Array(12).fill(blank);
            keys[0] = k("SYSTEM", () => (c.ui.menu = "system"));
            keys[5] = k(p.checked ? "UNCHECK" : "CHECK", () => p.toggle());
            keys[10] = k("EXIT", () => c.go("MapPageGroup", "NavigationMap"));
            keys[11] = k("EMERGCY", () => p.emergency());
            return keys;
        },
        TripPlanning: (p, c) => top(c, {
            4: k("AUTO", () => p.mode(false), !p.manual), 5: k("MANUAL", () => p.mode(true), p.manual),
            7: k("FPL", undefined, true), 8: dimKey("WPTS"),
        }),
        GPSStatus: (p, c) => top(c, {
            4: k("GPS1", () => (p.rx = 1), p.rx === 1), 5: k("GPS2", () => (p.rx = 2), p.rx === 2),
            7: k("RAIM", () => (p.sbas = false), !p.sbas), 8: k("SBAS", () => (p.sbas = true), p.sbas),
        }),
        SystemStatus: (p, c) => top(c, { 7: k(`${p.db} DB`, () => (p.db = p.db === "MFD1" ? "PFD1" : "MFD1")), 8: dimKey("ANN TEST") }),
        // The loading pages' softkeys (Pilot's Guide): DP, STAR and APR switch between them, GO BACK leaves. shortcut: their
        // slots are assumed (the airport page's for DP, STAR and APR, the eleventh for GO BACK); check them against the trainer.
        Procedures(p, c) {
            const f = p.flow;
            if (p.windowed)
                return top(c);
            const sel = (label, kind) => k(label, () => f.select(kind), f.kind === kind);
            return top(c, { 5: sel("DP", "SID"), 6: sel("STAR", "STAR"), 7: sel("APR", "APR"), 10: k("GO BACK", () => c.close()) });
        },
    },
    pageMenus: {
        // v13 trainer's options; Map Setup, Declutter and Measure Bearing/Distance work here (no charts or profile view).
        NavigationMap(_p, c) {
            const u = c.ui;
            const s = c.state;
            // Pilot's Guide: the measure pointer starts on the aircraft; while measuring the option reads Stop Measuring.
            const measure = u.pan?.from
                ? { label: "Stop Measuring", act: () => (u.pan = null) }
                : { label: "Measure Bearing/Distance", act: () => (u.pan = { ...panStart(s, mapUp(s)), from: { lat: s.lat, lon: s.lon } }) };
            const profile = { label: u.layers.PROFILE ? "Hide Profile View" : "Show Profile View", act: () => (u.layers.PROFILE = !u.layers.PROFILE) };
            return [
                { label: "Map Setup", act: () => c.open(c.windows.mapSetup.open()) }, { label: declutterOption(u.dcltr), act: () => (u.dcltr = (u.dcltr + 1) % 4) },
                measure, { label: "Show Chart" }, profile,
            ];
        },
        NearestAirports(p) {
            const w = (label, grp) => ({ label, act: () => p.select(grp) });
            return [w("Select Airport Window", "APT"), w("Select Runway Window", "RNWY"), w("Select Frequency Window", "FREQ"), w("Select Approach Window", "APR"), { label: "Load Approach", act: p.loadApr() }];
        },
        // Pilot's Guide: only the nearest VOR page has a menu (the NDB and intersection pages have no window softkeys).
        NearestVOR: (p) => nearestVorMenu((w) => p.select(w)),
        NearestFrequencies: (p) => nearestFreqMenu((grp) => p.select(grp)),
        // View Destination Airport shows the flight plan's last airport on the INFO view.
        AirportInfo(p, c) {
            const show = (v) => (p.has(v) ? () => p.setView(v) : undefined);
            return airportInfoMenu(destination(c.state.route, c.state.airports), { airport: (id) => p.showWaypoint(id), approach: () => p.setView("APR"), departure: show("SID"), arrival: show("STAR") });
        },
        // PAGE MENU (v13 trainer's options): Invert, Delete and Remove Departure, Arrival and Approach work here (each asks
        // first; the Remove questions list the procedure, Pilot's Guide), and Closest Point of FPL, Parallel Track, Create ATK
        // Offset Waypoint and Hold At Waypoint (on the waypoint under the cursor) and Hold At Present Position open their
        // windows; the rest are dim. On a hold, or a fix with one after it, the trainer's Edit Hold takes Hold At Waypoint's
        // place and opens the hold window on it.
        ActiveFlightPlanNarrow(p, c) {
            // Each option's change is worked out again from the state when ENT carries it out (the host may have moved on).
            const now = (label) => fplMenu(c.state.route, c.state.activeLeg).find((o) => o.label === label)?.patch;
            const sel = p.sel;
            return fplMenu(c.state.route, c.state.activeLeg).map(({ label, patch }) => label === "Activate Leg" ? {
                label,
                act: sel !== null && activateLegConfirm(c.state, sel) ? () => p.ent() : undefined,
            } : removeProcConfirm(label, c.state) ? {
                label,
                // Asked again at ENT: the other display may have removed or replaced the procedure since the menu opened.
                act: () => p.ask(removeProcConfirm(label, c.state)),
            } : MENU_QUESTIONS[label] ? {
                label,
                act: patch && (() => p.ask({ title: "", lines: MENU_QUESTIONS[label], yes: "YES", no: "NO", patch: () => now(label) ?? null })),
            } : FPL_TOOLS.includes(label) ? {
                label: label === "Hold At Waypoint" ? holdLabel(c.state.route, sel) : label,
                act: toolEnabled(label, c.state, sel) ? () => c.open(c.windows.fplTool.open(label, sel ?? 0)) : undefined,
            } : {
                label,
                act: patch && (() => {
                    const q = now(label);
                    if (q)
                        c.change(q);
                }),
            });
        },
        // Pilot's Guide: the Direct-to window's one option. Worked out again when ENT carries it out.
        DirectTo(_p, c) {
            const act = () => {
                const q = cancelDirectTo(c.state);
                if (q)
                    c.change(q);
            };
            return [{ label: "Cancel Direct-To NAV", act: cancelDirectTo(c.state) ? act : undefined }];
        },
        Utility(p) {
            const r = (label, what) => ({ label, act: () => p.reset(what) });
            return [
                r("Reset Flight Timer", "flight"), r("Reset Departure Time", "departure"), r("Reset Trip ODOM/AVG GS", "trip"),
                r("Reset Odometer", "odom"), r("Reset Maximum Speed", "max"), r("Reset All", "all"),
            ];
        },
        TripPlanning: (p) => tripMenu((manual) => p.mode(manual)),
        // Set WPT to Present Position (Pilot's Guide) adds a user waypoint to `points` for RAIM PREDICTION.
        GPSStatus: (p, c) => gpsStatusMenu(() => c.state, (q) => p.setWpt(q)),
        // v13 trainer's options. Waypoint Setup (temporary waypoints and their auto-delete) is not ported: grey.
        UserWPTInfo(p, c) {
            const q = p.point();
            const del = (ids) => () => p.remove(ids());
            return [
                { label: "Create New User Waypoint", act: () => p.naming(false) },
                { label: "Delete User Waypoint", act: q && del(() => [q.id]) },
                { label: "Rename User Waypoint", act: q && (() => p.naming(true)) },
                { label: "Delete All User Waypoints", act: q && del(() => p.users().map((x) => x.id)) },
                { label: "Waypoint Setup" },
                { label: "Use Present Position", act: q && (() => {
                        const patch = moveUser(c.state, q.id, c.state); // null if the host removed it while the menu was open
                        if (patch)
                            c.change(patch);
                    }) },
            ];
        },
    },
};
