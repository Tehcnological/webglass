// FG1000's drawing of the FPL pages: Nasal/MFDPages/ActiveFlightPlanNarrow and WaypointEntry (Copyright 2018 Stuart
// Buchanan), ported to TypeScript under GPL-2.0-or-later, WAYPOINT ENTRY redrawn as the v13 trainer's window.
import { deg3 } from "../../page.js";
import { bearingDistance, latLon, planName } from "../../nav.js";
import { mapGroup } from "../../map.js";
import { holdRow } from "../../fpl-tools.js";
import { firstRow } from "../../ui-model.js";
import { ListView, drawIdEntry } from "../../ui.js";
import { MapPageDraw } from "./page.js";
import { dis, trainerWindow } from "./panel.js";
import { SubmenuDraw, waypointMap } from "./windows.js";
import { headAbove, procHeader } from "../fpl.js";
export const FPL_MAP = { x: 150, y: 56, w: 440, h: 687, cx: 370, cy: 399.5, px: 344.5 };
export class FlightPlanDraw extends MapPageDraw {
    rows = new ListView(this.p, ["Header", "Leg", "DTK", "DIS", "ALT"], 11, "Leg", false, { trough: "ScrollTrough", thumb: "ScrollThumb" });
    constructor(d, model, screen) {
        super(d, model, screen, FPL_MAP);
        // Pilot's Guide: the joystick pans this page's map too, with the navigation map's pointer and info bar.
        this.panWindow = { geom: FPL_MAP, layer: mapGroup(screen, this.before, FPL_MAP) };
    }
    draw() {
        const s = this.s;
        const v = this.model.view();
        // rowOf: each leg's row, counting the header rows.
        const rows = [], rowOf = [];
        const multi = v.legs.length > 1, here = Number.isFinite(s.lat) && Number.isFinite(s.lon);
        v.legs.forEach(({ point: p, entry, leg }, i) => {
            // Nav III Pilot's Guide Figure 5-76: a white header line over each procedure's fixes, in FG1000's Header column.
            if (headAbove(v.points, i))
                rows.push({ Header: procHeader(p), Leg: "", DTK: "", DIS: "", ALT: "" });
            rowOf[i] = rows.length;
            // A hold leg, under its fix: HOLD, its inbound course and its turns (our own row; see holdRow).
            // The From waypoint and those before it dash DTK and DIS (Nav III Figures 5-56, 5-86: ___° ____NM); the active
            // waypoint's DIS is from the aircraft (Figures 5-56 and 5-86 together: TOP 5.1NM on a 32.3 NM leg).
            const flown = multi && i < v.activeLeg, active = i === v.activeLeg && p && here ? bearingDistance(s.lat, s.lon, p.lat, p.lon).dist : null;
            rows.push(p?.hold ? { Header: "", ...holdRow(p.hold, "nm"), ALT: "" } : {
                Header: "",
                Leg: p ? p.id.slice(0, 7) : String(entry),
                DTK: flown ? "___°" : leg ? deg3(leg.brg - s.magVar) : "",
                DIS: flown ? "____NM" : active !== null ? dis(active) : leg ? dis(leg.dist) : "",
                ALT: p?.alt ? `${p.alt}ft` : "_____ft",
            });
        });
        rowOf[v.legs.length] = rows.length;
        rows.push({ Header: "", Leg: "_____", DTK: "", DIS: "", ALT: "" }); // the empty row after the last waypoint
        const sel = rowOf[v.sel] - (v.head ? 1 : 0);
        this.rows.draw(rows, v.crsr && !v.head, this.d.hl, { sel });
        const top = firstRow(sel, rows.length, 11);
        for (let i = 0; i < 11; i++) {
            this.p.show(`Arrow${i}`, v.legs.length > 1 && top + i === rowOf[v.activeLeg]);
            this.d.hl.set(this.p.el(`Header${i}`), v.crsr && v.head && top + i === sel);
        }
        this.p.text("Name", planName(v.points));
        const act = s.directFrom?.offRoute ?? v.points[v.activeLeg];
        this.p.text("ActiveWPTID", act?.id ?? "");
        this.p.text("ActiveWPTAlt", act?.alt ? `${act.alt}ft` : "");
        for (const id of ["VSTargetFPM", "VSRequiredFPM", "FlightPathAngle", "VerticalDeviation", "TimeToTOD"])
            this.p.text(id, "");
        this.p.show("WaypointWeather", false);
        this.drawOwnMap();
    }
}
export class WaypointEntryDraw extends MapPageDraw {
    sub = new SubmenuDraw(this.p);
    constructor(d, model, screen) {
        super(d, model, screen, waypointMap(screen, model.name));
        trainerWindow(this.root);
        // FG1000's four letter cells truncate fixes. Fit six, including user waypoints, with space for a W.
        const first = this.p.el("ID0");
        if (first) {
            const x = Number(first.getAttribute("x"));
            for (let i = 0; i < 6; i++) {
                const cell = i < 4 ? this.p.el("ID" + i) : first.cloneNode(false);
                if (i >= 4) {
                    cell.id = this.p.prefix + "ID" + i;
                    first.parentElement.append(cell);
                }
                cell.replaceChildren();
                cell.setAttribute("x", String(x + i * 17));
                cell.setAttribute("y", first.getAttribute("y"));
            }
        }
    }
    draw() {
        const v = this.model.view();
        const p = v.point;
        const s = this.s;
        const hl = this.d.hl;
        drawIdEntry(this.p, v.entry, p?.id ?? "______", v.crsr && !v.sub.open, hl);
        const apt = v.airport;
        const bd = v.leg;
        // displayDestination, with its blanks when there is no waypoint.
        this.p.text("Name", p ? (p.name ?? p.id).toUpperCase() : "___");
        // The source places City and Region at the same x, only five pixels apart vertically.
        const location = [apt?.city ?? p?.city, apt?.region ?? p?.region].filter(Boolean).join(", ");
        this.p.text("City", p ? location.toUpperCase() : "____________");
        this.p.show("Region", false);
        this.p.text("LocationBRG", bd ? deg3(bd.brg - s.magVar) : "___°");
        this.p.text("LocationDIS", bd ? dis(bd.dist) : "__._nm");
        this.p.text("LocationLat", p ? latLon(p.lat, "N", "S") : "_ __°__.__'");
        this.p.text("LocationLon", p ? latLon(p.lon, "E", "W") : "____°__.__'");
        this.g.style.display = p ? "inline" : "none";
        this.sub.draw(v.sub, hl);
        this.drawOwnMap();
    }
}
