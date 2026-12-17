// The AUX pages' drawing. FG1000 has their titles and no SVG (Nasal/MFDPages/*, Copyright 2018 Stuart Buchanan,
// GPL-2.0-or-later); they are drawn here in the approach window's style, boxes down two columns of the whole page.
import { deg3 } from "../../page.js";
import { latLon, nmValue } from "../../nav.js";
import { SETUP_FIELDS, clockText, hms, setupValue, tripEte } from "../../aux-pages.js";
import { PanelDraw } from "./page.js";
import { cursorBoxes, dateText, greyBox, panelColumn, windowRect, PANEL_GREY } from "./panel.js";
import { TRIP_INPUTS } from "../aux-group.js";
class AuxDraw extends PanelDraw {
    paint(left, right) {
        this.g.innerHTML = windowRect(151, 54, 883, 688, PANEL_GREY) +
            panelColumn(160, 425, 75, left) + panelColumn(600, 425, 75, right);
        cursorBoxes(this.g);
    }
}
export class SystemSetupDraw extends AuxDraw {
    draw() {
        const v = this.model.view();
        const s = v.setup;
        const now = v.now;
        const field = (box) => SETUP_FIELDS.flatMap((f, i) => f.box === box ? [{ label: f.label, value: setupValue(s, i), cur: v.crsr && i === v.at ? "value" : undefined }] : []);
        this.paint([
            { title: "DATE / TIME", rows: [{ label: "DATE", value: dateText(now, s) }, { label: "TIME", value: clockText(now, s) }, ...field("DATE / TIME")] },
            greyBox("DISPLAY UNITS", [["NAV ANGLE", "MAGNETIC(°)"], ["DIS, SPD", "NAUTICAL(NM,KT)"], ["ALT, VS", "FEET(FT,FPM)"], ["TEMP", "CELSIUS(°C)"], ["FUEL", "GALLONS(GL,GL/HR)"], ["POSITION", "HDDD°MM.MM'"]]),
            greyBox("BARO TRANSITION ALERT", [["ALTITUDE", "18000FT"], ["LEVEL", "FL180"]]),
            greyBox("AIRSPACE ALERTS", [["ALT BUFFER", "200FT"], ["CLASS B/TMA", "ON"], ["CLASS C/TCA", "ON"], ["CLASS D", "ON"], ["RESTRICTED", "ON"], ["MOA (MILITARY)", "ON"], ["OTHER/ADIZ", "ON"]]),
        ], [
            greyBox("ARRIVAL ALERT", [["ALERT", "____"]]),
            greyBox("AUDIO ALERT", [["VOICE", "____"]]),
            greyBox("FLIGHT DIRECTOR", [["ACTIVE FORMAT", "SINGLE CUE"]]),
            { title: "MFD DATA BAR FIELDS", rows: field("MFD DATA BAR FIELDS") },
            { title: "PAGE NAVIGATION", rows: field("PAGE NAVIGATION") },
            { title: "GPS CDI", rows: [...field("GPS CDI"), { label: "SYSTEM CDI", value: "____", dim: true }] },
            greyBox("COM CONFIG", [["CHANNEL SPACING", "25.0 KHZ"]]),
            { title: "NEAREST AIRPORT", rows: field("NEAREST AIRPORT") },
        ]);
    }
}
export class UtilityDraw extends AuxDraw {
    draw() {
        const v = this.model.view();
        const now = v.now;
        const on = (f) => v.crsr && v.field === f;
        const cur = (f, where) => (on(f) ? where : undefined);
        this.paint([
            { title: "TIMERS", rows: [
                    { label: "GENERIC", mid: v.up ? "UP" : "DN", value: hms(v.timer), cur: cur("dir", "mid") ?? cur("time", "value") },
                    { label: v.action, cur: cur("action", "label") },
                    { label: "FLIGHT", mid: v.flightFrom, value: v.flight === null ? "__:__:__" : hms(v.flight), cur: cur("flight", "mid") },
                    // Hours and minutes (Nav III Figure 1-31).
                    { label: "DEPARTURE", mid: v.depFrom, value: v.departure === null ? "__:__" : clockText(v.departure, v.setup, false), cur: cur("departure", "mid") },
                ] },
            { title: "TRIP STATISTICS", rows: [
                    { label: "ODOMETER", value: `${v.odom.toFixed(1)}NM` }, { label: "TRIP ODOM", value: `${v.trip.toFixed(1)}NM` },
                    { label: "TRIP AVG GS", value: `${v.avgGs}KT` }, { label: "MAXIMUM GS", value: `${Math.round(v.maxGs)}KT` },
                ] },
        ], [{ title: "SCHEDULER", rows: v.reminders.flatMap((r, i) => {
                    const s = v.sched;
                    const on = (f) => v.crsr && !!s && s.i === i && s.f === f;
                    // While typing, the text up to the large knob's character, blanks as underscores.
                    const typed = on("text") && s.editing && s.editing.join("").slice(0, Math.max(s.pos + 1, s.editing.join("").trimEnd().length)).replace(/ /g, "_");
                    const setup = v.setup;
                    const time = r.type === "Event"
                        ? (r.at === null ? "__-___-__ __:__" : `${dateText(r.at, setup)} ${clockText(r.at, setup, false)}`)
                        : hms(r.due === null ? r.timer : Math.max(0, (r.due - now) / 1000));
                    return [
                        { label: typed || r.text || "____________________", cur: on("text") ? "label" : undefined },
                        { label: "", mid: r.type, value: time, cur: on("type") ? "mid" : on("time") ? "value" : undefined },
                    ];
                }) }]);
    }
}
export class TripPlanningDraw extends AuxDraw {
    draw() {
        const v = this.model.view();
        const setup = v.setup;
        const now = v.now;
        const inp = v.inputs;
        const hours = v.hours;
        const f = v.fuel;
        const sun = v.sun;
        const or = (x, fmt, none) => (x === null ? none : fmt(x));
        // HH:MM; 100 hours or more does not fit the field and is dashed.
        const hm = (h) => (Math.abs(h) >= 100 ? "__:__" : `${h < 0 ? "-" : ""}${hms(Math.abs(h) * 3600).slice(0, 5)}`);
        const clock = (ms) => clockText(ms, setup, false);
        const cur = (i) => (v.crsr && v.at === i ? "value" : undefined);
        // AUTO has no air data: calibrated airspeed and total air temperature are the pilot's to enter.
        const noAir = !v.manual;
        this.paint([
            { title: "FLIGHT PLAN", rows: [
                    { label: "LEG", value: v.leg === "REM" ? "REM" : String(v.leg).padStart(2, "0"), cur: cur(0) },
                    { label: "FROM", value: v.from ?? "____" }, { label: "TO", value: v.to ?? "____" },
                ] },
            { title: "INPUT DATA", rows: [
                    { label: "DEP TIME", value: clock(now) },
                    ...TRIP_INPUTS.map((t, i) => noAir && (t.key === "cas" || t.key === "tat")
                        ? { label: t.label, value: `____${t.unit}`, dim: true }
                        : { label: t.label, value: `${inp[t.key].toFixed(t.digits)}${t.unit}`, cur: cur(i + 1) }),
                ] },
        ], [
            { title: "TRIP STATISTICS", rows: [
                    { label: "DTK", value: or(v.dtk, deg3, "___°") }, { label: "DIS", value: or(v.dis, (x) => `${nmValue(x)}NM`, "___NM") },
                    { label: "ETE", value: or(hours, (h) => tripEte(h * 3600), "__:__") }, { label: "ETA", value: or(hours, (h) => clock(now + h * 3_600_000), "__:__") },
                    { label: "ESA", value: "____FT", dim: true },
                    { label: "SUNRISE", value: or(sun.rise, clock, "__:__") }, { label: "SUNSET", value: or(sun.set, clock, "__:__") },
                ] },
            { title: "FUEL STATISTICS", rows: [
                    { label: "EFFICIENCY", value: or(f.efficiency, (x) => `${x.toFixed(1)}NM/GL`, "__._NM/GL") },
                    { label: "TOTAL ENDUR", value: or(f.endurance, hm, "__:__") }, { label: "REM FUEL", value: or(f.remFuel, (x) => `${x.toFixed(1)}GL`, "__._GL") },
                    { label: "REM ENDUR", value: or(f.remEndurance, hm, "__:__") }, { label: "FUEL REQ", value: or(f.fuelReq, (x) => `${x.toFixed(1)}GL`, "__._GL") },
                    { label: "TOTAL RANGE", value: or(f.range, (x) => `${Math.round(x)}NM`, "___NM") },
                ] },
            { title: "OTHER STATISTICS", rows: [
                    { label: "DENSITY ALT", value: v.densityAlt === null ? "_____FT" : `${Math.round(v.densityAlt)}FT`, dim: noAir },
                    { label: "TRUE AIRSPEED", value: v.tas === null ? "___KT" : `${Math.round(v.tas)}KT`, dim: noAir },
                ] },
        ]);
    }
}
export class GpsStatusDraw extends AuxDraw {
    draw() {
        const s = this.s;
        const v = this.model.view();
        this.paint([
            { title: `GPS${v.rx} POSITION`, rows: [
                    { label: "SOLUTION", value: "3D NAV" }, { label: "POSITION", value: latLon(s.lat, "N", "S") }, { label: "", value: latLon(s.lon, "E", "W") },
                    { label: "TIME", value: clockText(v.now, { timeFormat: "UTC", offset: 0 }) }, { label: "ALTITUDE", value: Number.isFinite(s.alt) ? `${Math.round(s.alt)}FT` : "_____FT" },
                    { label: "GS", value: Number.isFinite(s.groundspeed) ? `${Math.round(s.groundspeed)}KT` : "___KT" }, { label: "TRK", value: deg3(s.track) },
                ] },
            greyBox("ACCURACY", [["EPU", "__._NM"], ["HDOP", "__._"], ["HFOM", "__._NM"], ["VFOM", "___FT"]]),
        ], [
            v.sbas
                ? greyBox("SBAS SELECTION", [["WAAS", "ON"], ["EGNOS", "OFF"], ["MSAS", "OFF"]])
                : greyBox("RAIM PREDICTION", [["WAYPOINT", v.raimWpt], ["TIME", "__:__"], ["DATE", "__-___-__"], ["AVAILABILITY", "COMPUTE RAIM?"]]),
        ]);
    }
}
const LRUS = ["GDC1", "GEA1", "GIA1", "GIA2", "GMA1", "GMU1", "GRS1", "GTX1", "MFD1", "PFD1"];
export class SystemStatusDraw extends AuxDraw {
    draw() {
        const v = this.model.view();
        // shortcut: Saira has no ✓, so the browser draws it from a system font; draw it as a path if that shows.
        this.paint([{ title: "LRU INFO", rows: LRUS.map((label) => ({ label, value: "✓", color: "#00ff00" })) }], [
            greyBox("AIRFRAME", [["AIRFRAME", "____"]]),
            greyBox(`${v.db} DATABASE`, [["BASEMAP", "____"], ["NAVIGATION", "____"], ["OBSTACLE", "____"], ["TERRAIN", "____"]]),
        ]);
    }
}
