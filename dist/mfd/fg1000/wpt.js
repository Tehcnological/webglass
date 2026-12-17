// FG1000's drawing of the WPT pages: Nasal/MFDPages/AirportInfo, VORInfo, NDBInfo and IntersectionInfo (Copyright 2018
// Stuart Buchanan), ported to TypeScript under GPL-2.0-or-later; the airport's procedure views and WPT - USER WPT
// INFORMATION in the approach window's style (FG1000 has no such pages or SVGs).
import { mod } from "../../page.js";
import { latLon } from "../../nav.js";
import { mapGroup, rangeLabel } from "../../map.js";
import { firstRow } from "../../ui-model.js";
import { ListView, NS, drawIdEntry } from "../../ui.js";
import { MapPageDraw, PanelDraw } from "./page.js";
import { aprPanel, brg, cursorBoxes, dis, magVar, navFreq, panelText, sidePanel } from "./panel.js";
import { VOR_CLASS, ndbFreq } from "../../nav.js";
import { USER_FIELDS } from "../wpt.js";
// The map windows of pages with their own map (their <page>NavMap-bg, in screen pixels); FG1000 keeps the full map's
// scale, 689/2 px to the range.
export const INFO_MAP = { x: 150, y: 56, w: 550, h: 687, cx: 425, cy: 399.5, px: 344.5 };
export class NavInfoDraw extends MapPageDraw {
    constructor(d, model, screen) {
        super(d, model, screen, INFO_MAP);
    }
    draw() {
        const v = this.model.view();
        const p = v.point;
        const none = "_______";
        drawIdEntry(this.p, v.entry, p?.id ?? v.id ?? "#".repeat(v.type === "FIX" ? 5 : 3), v.crsr, this.d.hl);
        this.p.text("Type", p ? p.kind ?? v.type : none);
        this.p.text("Facility", p ? (p.name ?? "").toUpperCase() : none);
        this.p.text("NearestCity", p ? (p.city ?? "").toUpperCase() : none);
        this.p.text("Class", p ? (p.type === "VOR" ? VOR_CLASS[p.cls ?? ""] ?? p.cls ?? "" : p.cls ?? "") : none);
        this.p.text("Region", p ? p.region ?? "" : none);
        this.p.text("MagVar", magVar(p?.magVar));
        this.p.text("Lat", p ? latLon(p.lat, "N", "S") : "");
        this.p.text("Lon", p ? latLon(p.lon, "E", "W") : "");
        this.p.text("Freq", v.type === "VOR" ? navFreq(p?.freq) : ndbFreq(p?.freq));
        const apt = v.airport;
        this.p.text("AirportID", apt?.item.id ?? "____");
        this.p.text("AirportCRS", apt ? brg(apt.brg) : "");
        this.p.text("AirportDST", apt ? dis(apt.dist) : "");
        if (v.type === "FIX") {
            const r = v.radial;
            this.p.text("VORID", r?.vor.id ?? "");
            this.p.text("VORCRS", r ? brg(r.brg) : "");
            this.p.text("VORDST", r ? dis(r.dist) : "");
        }
        this.p.show("WaypointWeather", false);
        this.drawOwnMap();
    }
}
export class AirportInfoDraw extends MapPageDraw {
    freqs = new ListView(this.p, ["FreqLabel", "Freq"], 7, "Freq", false, { trough: "FreqScrollBar", thumb: "FreqScroll" });
    /** FG1000's boxes, and the approach window drawn in their place. */ info;
    panel;
    constructor(d, model, screen) {
        super(d, model, screen, INFO_MAP);
        const host = this.root.querySelector('[id="Background"]').parentElement;
        const map = this.g.parentNode;
        this.info = document.createElementNS(NS, "g");
        this.panel = document.createElementNS(NS, "g");
        for (const c of [...host.children])
            if (c !== map)
                this.info.appendChild(c);
        host.append(this.info, this.panel);
    }
    draw() {
        const v = this.model.view();
        const a = v.apt;
        this.info.style.display = v.info === "INFO" ? "inline" : "none";
        this.panel.style.display = v.info !== "INFO" ? "inline" : "none";
        if (v.info !== "INFO") {
            this.panel.innerHTML = aprPanel(v.apr, a?.use ?? "", (a?.name ?? "").toUpperCase());
            cursorBoxes(this.panel);
            this.drawOwnMap(v.preview);
            return;
        }
        const hl = this.d.hl;
        const none = "_______";
        drawIdEntry(this.p, v.entry, a?.id ?? v.id ?? "####", v.crsr && v.grp === "ID", hl);
        this.p.text("Usage", a ? a.use ?? "" : none);
        this.p.text("Name", a ? a.name.toUpperCase() : none);
        this.p.text("City", a ? (a.city ?? "").toUpperCase() : none);
        this.p.text("Region", a ? a.region ?? "" : none);
        this.p.text("Alt", a ? `${Math.round(a.elev)}ft` : "");
        this.p.text("Lat", a ? latLon(a.lat, "N", "S") : "");
        this.p.text("Lon", a ? latLon(a.lon, "E", "W") : "");
        this.p.text("Fuel", a?.fuel ?? "");
        this.p.text("TZ", ""); // no time zone data
        const r = a?.runways[v.rwy];
        this.p.text("Runway", r?.id ?? "");
        this.p.text("RwyDimensions", r ? `${r.length}ft x ${r.width}ft` : "");
        this.p.text("RwySurface", r?.surface ?? "");
        this.p.text("RwyLighting", r?.lights ?? "");
        this.p.show("RunwayLeft", v.rwy > 0);
        this.p.show("RunwayRight", !!a && v.rwy < a.runways.length - 1);
        hl.set(this.p.el("Runway"), v.crsr && v.grp === "RWY" && !!r);
        this.freqs.draw(v.freqs, v.crsr && v.grp === "FREQ", hl, { sel: v.freqSel });
        this.p.text("Zoom", rangeLabel(this.s.range));
        this.drawOwnMap();
    }
}
/** "N33°25.92'" as degrees and minutes, for the cursor's two stops. */
const degMin = (t) => [t.slice(0, t.indexOf("°") + 1), t.slice(t.indexOf("°") + 1)];
const USER_LIST_ROWS = 15;
// FG1000 has no USER WPT page or SVG, so it is drawn here in the approach window's style beside its own map, centered
// on the waypoint.
export class UserWptDraw extends PanelDraw {
    panel;
    mapG;
    drawn = "";
    constructor(d, model, screen, after) {
        super(d, model, screen, after);
        this.panel = this.g.appendChild(document.createElementNS(NS, "g"));
        this.mapG = mapGroup(screen, this.panel, INFO_MAP);
    }
    draw() {
        const s = this.s;
        const v = this.model.view();
        const p = v.point;
        const users = v.users;
        const on = (i) => v.crsr && v.at === i;
        const lat = p ? degMin(latLon(p.lat, "N", "S")) : ["___°", "__.__'"];
        const lon = p ? degMin(latLon(p.lon, "E", "W")) : ["____°", "__.__'"];
        const vor = v.radial;
        const apt = v.airport;
        const fromApt = v.fromAirport;
        const sel = v.at >= USER_FIELDS.length ? v.at - USER_FIELDS.length : Math.max(0, users.indexOf(p));
        const top = firstRow(sel, users.length, USER_LIST_ROWS);
        const list = users.slice(top, top + USER_LIST_ROWS).map((u, i) => ({
            // Identifier and comment (Nav III Figure 5-45).
            label: u.id, value: (u.name ?? "").toUpperCase(), color: "#ffffff",
            cur: on(USER_FIELDS.length + top + i) ? "label" : undefined,
        }));
        this.drawn = sidePanel(this.panel, [
            { title: "USER WAYPOINT", rows: [
                    { label: v.entry.editing ? v.entry.value : p?.id ?? "______", value: v.renaming ? "RENAME" : v.refused, color: "#ffffff", cur: on(0) ? "label" : undefined },
                    { label: (p?.name ?? "").toUpperCase() },
                ] },
            { title: "REFERENCE WAYPOINTS", rows: [
                    { label: vor ? vor.vor.id : "____", mid: vor ? brg(vor.brg) : "", value: vor ? dis(vor.dist) : "", color: "#ffffff" },
                    { label: apt ? apt.id : "____", mid: fromApt ? brg(mod(fromApt.brg - s.magVar, 360)) : "", value: fromApt ? dis(fromApt.dist) : "", color: "#ffffff" },
                ] },
            { title: "LOCATION", rows: [
                    { label: "LAT", mid: lat[0], value: lat[1], cur: on(1) ? "mid" : on(2) ? "value" : undefined },
                    { label: "LON", mid: lon[0], value: lon[1], cur: on(3) ? "mid" : on(4) ? "value" : undefined },
                ] },
            { title: "USER WAYPOINT LIST", rows: list.length ? list : [{ label: "NONE" }] },
        ], this.drawn, panelText(rangeLabel(s.range), 715, 80, "end", "#ffffff"));
        this.d.drawMap(this.mapG, INFO_MAP, p);
    }
}
