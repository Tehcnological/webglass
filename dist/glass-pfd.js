// Glass PFD for the browser: a TypeScript port of the display logic in FlightGear's FG1000
// (Aircraft/Instruments-3d/FG1000/Nasal/MFDPages/PFDInstruments/PFDInstruments.nas, Copyright 2018 Stuart Buchanan),
// driving the same SVG. GPL-2.0-or-later, like the original. The behavior is PfdController's (pfd-controller.ts); this
// is FG1000's drawing of it.
import PFD from "./svg/pfd.js";
import SURROUND from "./svg/surround-pfd.js";
import NRST from "./svg/nrst-pfd.js";
import NRST_INFO from "./svg/nrst-info-pfd.js";
import FPL from "./svg/fpl-pfd.js";
import EIS from "./svg/eis.js";
import { EisStrip, reversionaryLayout } from "./eis.js";
import { buildDisplay } from "./display.js";
import { Page, clamp, deg3, matrixAttr, mod, ownMatrix, pad, setAttr, setStyle, steady } from "./page.js";
import { Surround } from "./surround.js";
import { bezelInput } from "./bezel.js";
import { drawMap, mapGroup, rangeLabel } from "./map.js";
import { MIN_BLANK, minView } from "./apr-info.js";
import { panMarkup } from "./pan.js";
import { bestApproach, latLon, nrstFreq } from "./nav.js";
import { bearingInfo, cdiLabel, dmeText } from "./radio.js";
import { CYAN, Highlighter, ListView, NS, esc, firstRow, screenBox } from "./ui.js";
import { SHORTCUTS } from "./waypoint-entry.js";
import { vsiPointer, vsiText } from "./vsi.js";
import { unusualAttitude } from "./unusual-attitude.js";
import { PfdController } from "./pfd-controller.js";
export { unusualAttitude };
export { GlassMfd } from "./glass-mfd.js";
export { activeWaypoint, gpsApproved, sequenceLeg, sequencePatch, vtfLeg } from "./nav.js";
export { GpsCdi, GPS_MESSAGES, CDI_SCALE, CDI_PHASE_ANN, approachWidth, cdiDots, terminal } from "./gps-cdi.js";
export { DisplayBackup, displayModes } from "./display-backup.js";
export { Afcs, AFCS_KEYS, PFT_S, toyFly } from "./afcs.js";
export { AHRS_ALIGN_S, ADC_START_S, Startup } from "./pfd-controller.js";
// Pitch of the original tape markings in SVG units per knot and per foot.
const IAS_STEP = 5.711;
const ALT_STEP = 57.375 / 100;
const TAPE_HALF = 170;
const tapeOffset = (delta, step) => clamp(delta * step, -TAPE_HALF, TAPE_HALF);
const VSPEEDS = ["Vglide", "Vr", "Vx", "Vy"];
const FONT = `font-family="'Liberation Sans',Arial,sans-serif" font-size="18"`;
// FG1000's failure flags, in its Failures group, by the instrument they cover.
const FAILURES = [["attitude", "NoAttitude"], ["airspeed", "NoASI"], ["altitude", "NoAlt"], ["vsi", "NoVS"], ["heading", "NoHDG"]];
// What the PFD removes in an unusual attitude (Pilot's Guide), held hidden through Page.hidden: what set() otherwise
// always shows, and what its updaters show as they decide. The inset map and the windows are kept closed by their
// updaters. Traffic, the VNV target altitude and an MDA/DH readout are not drawn here, so not listed.
const UA_ALWAYS = ["OAT", "XPDR-TIME", "SelectedHDG", "SelectedCRS", "BARO", "VDI"];
const UA_HIDDEN = new Set([...UA_ALWAYS, "SelectedALT", "SelectedALT-bug", "SelectedALT-meters", "WindData", "GS-ILS", "GS-type"]);
/** The autopilot annunciations in the header. */
const AFCS = ["APLateralArmed", "APLateralActive", "APVerticalArmed", "APVerticalActive", "APVerticalReference", "APStatus"];
const AFCS_HIDDEN = new Set(AFCS.map((id) => `Header${id}`));
const AFCS_FIELDS = [
    ["lateralArmed", "APLateralArmed"], ["lateralActive", "APLateralActive"], ["verticalArmed", "APVerticalArmed"],
    ["verticalActive", "APVerticalActive"], ["verticalReference", "APVerticalReference"], ["status", "APStatus"],
];
const AFCS_COLORS = { white: "#ffffff", green: "#00ff00", yellow: "#ffff00", red: "#ff0000" };
// Parts of the FG1000 PFD this port does not drive. L_NoGPS: the v13 trainer's PFD shows a GPS failure only as an alert.
const HIDDEN = ["L_NoGPS", "GSPD", "PFD-Multilines", "Annunciation", "SelectedALT-meters", "SelectedSPD-bug", "SelectedSPD-bg", "SelectedSPD-text", "SelectedSPD-symbol"];
// Tape clipping, as "rect(top, right, bottom, left)" in screen coordinates.
const CLIPS = {
    SpeedLint1: [252, 226, 318, 204],
    SpeedTape: [115, 239, 455, 156],
    LintAlt: [115, 808, 455, 704],
    AltLint00011: [252, 804, 318, 771],
};
const MAGENTA = "#ff00ff";
/** Cessna 172S, KIAS. */
export const SPEEDS_172S = { vso: 40, vs1: 48, vfe: 85, vno: 129, vne: 163 };
let ladderCount = 0;
/** The heading box sits on the turn rate band (Pilot's Guide: the band is directly above the card); FG1000 has it
 * 17.2 px lower, over the band's top. */
const HDG_LIFT = 17.2;
/** The pitch ladder's window on the screen: a circle about the aircraft symbol (459, 282.8), wide enough for the 20°
 * labels whole (their far corners are 166.5 out) and inside the roll scale (187), cut flat at the heading box's top.
 * The roll pointer and slip/skid bar draw over it. */
const LADDER = { cx: 459, cy: 282.8, r: 167, bottom: 400.5 - HDG_LIFT };
// The turn rate band above the compass card: its center and the radii it spans (FG1000's band art).
const TURN = { cx: 459.5, cy: 586.5, r0: 145, r1: 170.5 };
/** A point on the turn rate band, `t` radians right of the lubber line, `r` from the card's center. */
const turnAt = (t, r) => `${TURN.cx + r * Math.sin(t)} ${TURN.cy - r * Math.cos(t)}`;
/** The turn rate trend vector for a rate in deg/s: an arc to the heading 6 seconds ahead, clamped to the band, and
 * the arrowhead the Pilot's Guide shows past 4 deg/s, where the prediction is no longer valid. */
export function turnVector(rate) {
    const a = (clamp(rate * 6, -24, 24) * Math.PI) / 180;
    if (Math.abs(a) < 0.005)
        return { arc: "", arrow: "" };
    const r = (TURN.r0 + TURN.r1) / 2;
    const at = (t, rr = r) => turnAt(t, rr);
    const arrow = Math.abs(rate) > 4;
    const end = arrow ? a - Math.sign(a) * (10 / r) : a; // the arrowhead takes the last 10 px
    return {
        arc: `M ${at(0)} A ${r} ${r} 0 0 ${a > 0 ? 1 : 0} ${at(end)}`,
        arrow: arrow ? `M ${at(end, r - 7)} L ${at(a)} L ${at(end, r + 7)} Z` : "",
    };
}
const INSET_PAN_FONT = 12;
const GREEN = "#00ff00";
/** The PFD: `PfdController`'s behavior, drawn in FG1000's SVG. */
export class GlassPfd {
    options;
    svg;
    c;
    eis;
    eisBack;
    strip;
    /** Where reversionary mode moves OAT and the inset map. */ rev;
    p;
    surround;
    /** Releases the bezel's input handlers and gestures. */ unbezel = () => { };
    nrst;
    fpl;
    fplRows;
    turnTrend;
    turnArrow;
    /** The pitch ladder's window shape, and the fixed matrices updateAI uses to keep it still on the screen: from the
     * horizon's coordinates to the ladder's, and from the screen to the horizon's parent. */
    ladder;
    minBug;
    labeledAltitude;
    vsiLabels;
    noGlide;
    inset;
    insetGeom;
    /** Pan mode's pointer and info bar, over the inset map. */ panLayer;
    win;
    winBox;
    popupPen;
    clock;
    /** The AHRS alignment box, over FG1000's attitude red X. */ alignBox;
    /** FG1000's ATTITUDE FAIL text, which the alignment box replaces. */ alignText;
    /** The compass rose's N, 3, 6 ... 33, which a heading failure blanks. */ roseLabels;
    /** The AFCS status alert box above the airspeed tape (PFT, AFCS, PTCH, ROLL, PTRM, RTRM, YTRM). */ alertBox;
    /** METERS: the selected altitude's text in the art's empty box, and the indicated altitude's box. */ selMeters;
    altMeters;
    /** VS mode's reference: the box above the VSI and the bug on its scale. */ vsBox;
    vsBug;
    /** The heading the lubber line box shows. */ hdgShown = null;
    get state() {
        return this.c.state;
    }
    get ui() {
        return this.c.ui;
    }
    get ua() {
        return this.c.ua;
    }
    /** The container must be visible: layout is measured once here. */
    constructor(container, options = {}) {
        this.options = options;
        const { svg, screen, tag } = buildDisplay(container, [PFD, EIS, SURROUND, NRST, NRST_INFO, FPL], "Primary flight display", options);
        this.svg = svg;
        this.p = new Page(screen, "PFDInstruments");
        this.surround = new Surround(screen);
        this.nrst = new Page(screen, "NearestAirportsPFD");
        this.fpl = new Page(screen, "PFDInstrumentsFlightPlan");
        this.fpl.show("Group", true); // measured for the scroll bar, then hidden until FPL
        // The cursor highlights the selected identifier; the arrow, drawn apart, marks the active waypoint.
        this.fplRows = new ListView(this.fpl, ["ID", "Type", "DTK", "DIS"], 5, "ID", false, { trough: "ScrollTrough", thumb: "ScrollThumb" });
        // The inset map fills its frame (PFD-Map-bg); its range is the frame's half width.
        const frame = screenBox(screen, this.p.el("PFD-Map-bg"));
        const half = Math.min(frame.width, frame.height) / 2;
        this.insetGeom = { x: frame.x, y: frame.y, w: frame.width, h: frame.height, cx: frame.x + frame.width / 2, cy: frame.y + frame.height / 2, px: half };
        const g = this.insetGeom;
        this.c = new PfdController({
            draw: () => this.draw(), onChange: (patch) => this.options.onChange?.(patch), onInput: (i) => this.options.onInput?.(i),
            alertFits: line => this.popupWidth(line, 16) <= this.winBox.width - 22,
            onAlertsClosed: options.onAlertsClosed,
            startup: options.startup, inset: { w: g.w, h: g.h, px: g.px, bar: INSET_PAN_FONT * 2.7 },
        });
        // Both go over the frame's black fill, before the same node, so the pan layer lands above the map.
        const above = this.p.el("PFD-Map-Display").nextElementSibling;
        this.inset = mapGroup(screen, above, this.insetGeom);
        this.panLayer = mapGroup(screen, above, this.insetGeom);
        // TMR/REF and ALERTS open where FG1000 puts the NRST window.
        this.winBox = screenBox(screen, this.nrst.el("Group"));
        this.win = screen.appendChild(document.createElementNS(NS, "g"));
        // v13 trainer: the VSI scale reads 1 and 2 (thousand fpm) where FG1000's reads 2 and 4 (see vsi.ts).
        for (const [id, t] of [["text4659", "1"], ["text4659-6", "1"], ["text4659-7", "2"], ["text4659-7-9", "2"]]) {
            const e = screen.querySelector(`[id="${id}"]`);
            const label = e?.querySelector("tspan") ?? e;
            if (label)
                label.textContent = t;
        }
        this.vsiLabels = [...this.p.el("LindBG").querySelectorAll("text")];
        // IFH Fig. 7-74: only stationary, unnumbered ticks remain behind failed tapes. The original ticks
        // move with the numerals, so put these in the flag itself. The TAS field has its own small cross.
        for (const [flag, x, dy, dir] of [["NoASI", 239, 28.555, -1], ["NoAlt", 705, 11.475, 1]]) {
            const path = document.createElementNS(NS, "path");
            const ticks = Math.floor(170 / dy);
            let d = "";
            for (let i = -ticks; i <= ticks; i++) {
                const major = i % (dir < 0 ? 2 : 5) === 0;
                d += `M${x} ${284.5 + dy * i}h${dir * (major ? 15 : 8)}`;
            }
            path.setAttribute("d", d);
            path.setAttribute("stroke", "#ccc");
            this.p.el(flag).prepend(path);
        }
        const tasCross = document.createElementNS(NS, "path");
        tasCross.setAttribute("d", "M154 455L239 479M154 479L239 455");
        tasCross.setAttribute("stroke", "#ff0000");
        tasCross.setAttribute("stroke-width", "2");
        this.p.el("NoASI").append(tasCross);
        // FG1000 puts the VDI center line in the tape background. It belongs with the scale when hidden.
        const center = this.p.el("LindBG").querySelector('[id="path5301"]');
        if (center)
            this.p.el("VDI-scale").append(center);
        // GIA data failure on the coupled NAV receiver (Nav III Pilot's Guide p.594).
        const cross = document.createElementNS(NS, "path");
        cross.id = "PFDInstrumentsCDI-failure";
        cross.setAttribute("d", "M386 580L533 593M386 593L533 580");
        cross.setAttribute("stroke", "#ff0000");
        cross.setAttribute("stroke-width", "2.5");
        this.p.el("CDI").append(cross);
        // The NO GS / NO GP flag replaces the diamond, between the inner dots.
        this.noGlide = this.p.el("VDI").appendChild(document.createElementNS(NS, "g"));
        this.noGlide.setAttribute("fill", "#ffff00");
        this.noGlide.innerHTML = '<rect x="680" y="265" width="22" height="39" fill="#000"/>' +
            '<text text-anchor="middle" font-family="Liberation Sans,Arial,sans-serif" font-size="14" x="691" y="281">NO<tspan x="691" y="297">GS</tspan></text>';
        // Minimums bug: the selected altitude bug, in cyan.
        const bug = this.p.el("SelectedALT-bug");
        this.minBug = bug.cloneNode(true);
        for (const e of [this.minBug, ...this.minBug.querySelectorAll("*")]) {
            e.removeAttribute("id");
            e.style.fill = "#00ffff";
        }
        bug.parentNode.parentNode.appendChild(this.minBug); // outside SelectedALT, which hides with no selected altitude
        this.clock = setInterval(() => this.tick(), 1000);
        for (const id of HIDDEN)
            this.p.show(id, false);
        // FG1000 raises the failure flags with a z-index; in SVG they come first, so move them over the instruments.
        const flags = this.p.el("Failures");
        flags?.parentNode?.appendChild(flags);
        const typo = screen.querySelector('[id="tspan6977"]'); // FG1000 spells it ATTIUDE
        if (typo)
            typo.textContent = "ATTITUDE FAIL";
        // AHRS alignment (Pilot's Guide): the red X with AHRS ALIGN and a keep wings level line in yellow. FG1000 has no
        // alignment annunciation, so this box is our own, drawn where its ATTITUDE FAIL text is.
        this.alignText = screen.querySelector('[id="text6974"]');
        this.roseLabels = [...this.p.el("Marks").querySelectorAll("text")];
        this.alignBox = this.p.el("NoAttitude").appendChild(document.createElementNS(NS, "g"));
        this.alignBox.innerHTML = `<rect x="364.5" y="200" width="190" height="56" fill="#000000"/>` +
            `<text x="459.5" y="222" text-anchor="middle" ${FONT} fill="#ffcf00">AHRS ALIGN:</text>` +
            `<text x="459.5" y="246" text-anchor="middle" ${FONT} fill="#ffcf00">Keep Wings Level</text>`;
        for (const [id, r] of Object.entries(CLIPS))
            this.p.clip(id, r);
        this.ladderWindow();
        // The failure flag sits over the heading box, so it goes up with it. FG1000 starts its text at the box's left edge,
        // for a narrower font: centered here.
        for (const id of ["HDG", "NoHDG"])
            this.p.el(id)?.setAttribute("transform", `translate(0 ${-HDG_LIFT})`);
        const flag = this.p.el("NoHDG")?.querySelector("tspan");
        flag?.setAttribute("x", "460");
        flag?.style.setProperty("text-anchor", "middle");
        this.speedStrip(options.speedRanges ?? SPEEDS_172S, tag);
        // Color the whole ones drum at once when the six-second trend crosses VNE.
        for (const t of this.p.el("SpeedLint1").querySelectorAll("tspan"))
            t.style.removeProperty("fill");
        // Reversionary mode: the engine strip on a black backing over the horizon, OAT and the inset map moved for it.
        this.eis = new Page(screen, "EIS");
        const strip = screenBox(screen, this.eis.el("Group"));
        this.eisBack = document.createElementNS(NS, "rect");
        for (const [a, v] of [["x", 0], ["y", strip.y], ["width", strip.x + strip.width], ["height", strip.height], ["fill", "#000000"]])
            this.eisBack.setAttribute(a, String(v));
        this.eis.el("Group").parentNode.insertBefore(this.eisBack, this.eis.el("Group"));
        this.strip = new EisStrip(this.eis, this.c.engine);
        this.rev = reversionaryLayout(screenBox(screen, this.p.el("TAS")), screenBox(screen, this.p.el("OAT")), frame);
        // Autopilot annunciations start blank, as Surround.new() leaves them.
        for (const id of AFCS)
            this.surround.p.text(`Header${id}`, "");
        // AFCS status alerts (Pilot's Guide: above the airspeed tape). FG1000 has no art for them, so this box is our own, in
        // the AFCS status box's style, over the airspeed reference box.
        const spd = this.p.el("SelectedSPD-bg");
        this.alertBox = spd.parentNode.appendChild(document.createElementNS(NS, "g"));
        this.alertBox.innerHTML = `<rect x="153.4" y="61" width="86.1" height="26" fill="#000000" stroke="#ffffff" stroke-width="1.09"/>` +
            `<text x="196.4" y="82" text-anchor="middle" font-size="21.3"></text>`;
        // METERS (Nav III p.53, Fig. 2-8): the selected and the indicated altitude in meters. The art has an empty box for the
        // selected altitude and none for the indicated one; the second box sits above the altitude readout, as the NXi's does.
        const inParent = (el) => {
            const host = el.parentNode, m = host.getCTM().inverse().multiply(el.getCTM()), b = el.getBBox();
            const a = new DOMPoint(b.x, b.y).matrixTransform(m), c = new DOMPoint(b.x + b.width, b.y + b.height).matrixTransform(m);
            return { host, x: Math.min(a.x, c.x), y: Math.min(a.y, c.y), w: Math.abs(c.x - a.x), h: Math.abs(c.y - a.y) };
        };
        const sel = inParent(this.p.el("SelectedALT-meters"));
        this.selMeters = sel.host.appendChild(document.createElementNS(NS, "text"));
        for (const [k, v] of Object.entries({ x: sel.x + sel.w / 2, y: sel.y + sel.h - 5, "text-anchor": "middle", "font-size": 18, fill: CYAN }))
            this.selMeters.setAttribute(k, String(v));
        const ia = inParent(this.p.el("IA-bg"));
        this.altMeters = ia.host.appendChild(document.createElementNS(NS, "g"));
        this.altMeters.innerHTML = `<rect x="${ia.x}" y="${ia.y - 27}" width="${ia.w}" height="25" fill="#000000" stroke="#ffffff"/>` +
            `<text x="${ia.x + ia.w / 2}" y="${ia.y - 8}" text-anchor="middle" font-size="18" fill="#ffffff"></text>`;
        // VS reference (Nav III p.448): the selected vertical speed above the VSI and a cyan bug on its scale. FG1000 has no
        // art for either, so they are drawn here, at the pointer's 0 fpm position, in the pointer's parent's coordinates.
        const ptr = this.p.el("VSI"), host = ptr.parentNode;
        const toHost = host.getCTM().inverse().multiply(ptr.getCTM()), pb = ptr.getBBox();
        const a = new DOMPoint(pb.x, pb.y).matrixTransform(toHost), b = new DOMPoint(pb.x + pb.width, pb.y + pb.height).matrixTransform(toHost);
        const zeroY = (a.y + b.y) / 2, left = Math.min(a.x, b.x), mid = (a.x + b.x) / 2, top = zeroY + vsiPointer(2250) - 30;
        this.vsBug = host.appendChild(document.createElementNS(NS, "path"));
        for (const [k, v] of Object.entries({ d: `M${left} ${zeroY - 8}h10v4l-6 4l6 4v4h-10Z`, fill: CYAN, stroke: "#000000", "stroke-width": "1" }))
            this.vsBug.setAttribute(k, v);
        this.vsBox = host.appendChild(document.createElementNS(NS, "g"));
        this.vsBox.innerHTML = `<rect x="${mid - 34}" y="${top - 22}" width="68" height="26" fill="#000000" stroke="#ffffff" stroke-width="1.09"/>` +
            `<text x="${mid}" y="${top - 2}" text-anchor="middle" font-size="20" fill="${CYAN}"></text>`;
        // Flashing AFCS annunciations (FG1000 draws none).
        svg.appendChild(document.createElementNS(NS, "style")).textContent =
            ".webglass-flash{animation:webglass-flash 1s steps(1) infinite}@keyframes webglass-flash{50%{visibility:hidden}}";
        if (options.bezel)
            this.unbezel = bezelInput(svg, (i) => this.input(i), options.afcsKeys ?? false);
        // FG1000 draws the turn rate scale but never drives it; the trend vector is drawn here.
        const scale = this.p.el("turnrate-indicator");
        this.turnTrend = scale.parentNode.insertBefore(document.createElementNS(NS, "path"), scale.nextSibling);
        for (const [k, v] of Object.entries({ fill: "none", stroke: MAGENTA, "stroke-width": "5" }))
            this.turnTrend.setAttribute(k, v);
        this.turnArrow = scale.parentNode.insertBefore(document.createElementNS(NS, "path"), this.turnTrend.nextSibling);
        this.turnArrow.setAttribute("fill", MAGENTA);
        // Pilot's Guide: ticks each side of the lubber line at half-standard and standard rate (9° and 18° in 6 s). FG1000
        // draws the band only.
        const ticks = [-18, -9, 9, 18].map((deg) => `M ${turnAt((deg * Math.PI) / 180, TURN.r0)} L ${turnAt((deg * Math.PI) / 180, TURN.r1)}`);
        const tickPath = scale.parentNode.insertBefore(document.createElementNS(NS, "path"), this.turnTrend); // the trend vector over the ticks
        for (const [k, v] of Object.entries({ d: ticks.join(" "), stroke: "#ffffff", "stroke-width": "2" }))
            tickPath.setAttribute(k, v);
        this.set({});
    }
    // Turn rate trend vector: the heading 6 seconds ahead, along the arc above the compass rose, through the ticks.
    // The scale spans about 24° each side, so standard rate (3°/s) reaches 18°.
    updateTurnRate(rate) {
        const v = turnVector(rate);
        setAttr(this.turnTrend, "d", v.arc);
        setAttr(this.turnArrow, "d", v.arrow);
    }
    /** True while the AHRS aligns at power-up: attitude is invalid, so a host holds the autopilot off (`failed.attitude`
     * to `Afcs.update`). `onChange` reports `aligning: false` when it ends. */
    get aligning() {
        return this.c.aligning;
    }
    /** Stops the clock. Call when the display is removed. */
    destroy() {
        clearInterval(this.clock);
        this.c.destroy();
        this.surround.destroy();
        this.unbezel();
    }
    input(i) {
        this.c.input(i);
    }
    tick() {
        if (this.c.tick())
            return;
        this.updateXpdr();
        if (this.ui.window === "TMR/REF")
            this.drawWindow(this.c.windowView());
    }
    /** Merge new values into the state and redraw. */
    set(patch) {
        this.c.set(patch);
    }
    /** Everything, from the controller's state and view. */
    draw() {
        const s = this.state;
        // Unusual attitude declutter, undone as the attitude recovers.
        this.p.hidden = this.ua ? UA_HIDDEN : new Set();
        this.surround.p.hidden = this.ua ? AFCS_HIDDEN : new Set();
        // VDI is shown or hidden below from the glide view; showing it here first would flip it on every draw.
        for (const id of UA_ALWAYS)
            if (id !== "VDI")
                this.p.show(id, true);
        for (const id of AFCS)
            this.surround.p.show(`Header${id}`, true);
        const failed = this.c.failed();
        if (failed.attitude)
            this.updateAI(0, 0, 0);
        else
            this.updateAI(s.pitch, s.roll, s.slip);
        this.updateFD(s, !!failed.attitude);
        this.updateAfcs(s.afcs, failed.airspeed ? null : s.ias);
        this.updateVsRef(s.afcs, !!failed.vsi);
        this.updateAirData(s, failed);
        this.p.show("SelectedALT", s.selectedAlt !== null);
        this.p.show("SelectedALT-bug", !failed.altitude && s.selectedAlt !== null);
        if (s.selectedAlt !== null)
            this.p.text("SelectedALT-text", String(Math.round(s.selectedAlt)));
        // Nav III p.54: after STD BARO the box reads STD BARO, until the BARO knob or the host changes the setting.
        this.p.text("BARO-text", this.ui.stdBaro && s.baro === 29.92 ? "STD BARO" : this.ui.hpa ? `${Math.round(s.baro * 33.8639)}HPA` : `${s.baro.toFixed(2)}IN`);
        this.p.show("SelectedALT-meters", this.ui.meters && s.selectedAlt !== null);
        const selOn = this.ui.meters && s.selectedAlt !== null && !this.ua, altOn = this.ui.meters && !failed.altitude && Number.isFinite(s.alt) && !this.ua;
        this.selMeters.style.display = selOn ? "inline" : "none";
        if (selOn)
            this.selMeters.textContent = `${Math.round(s.selectedAlt * 0.3048)}M`;
        this.altMeters.style.display = altOn ? "inline" : "none";
        if (altOn)
            this.altMeters.lastElementChild.textContent = `${Math.round(s.alt * 0.3048)}M`;
        const showMin = !failed.altitude && !this.ua && s.minimums !== null;
        setStyle(this.minBug, "display", showMin ? "inline" : "none");
        if (showMin && s.minimums !== null)
            setAttr(this.minBug, "transform", `translate(0 ${tapeOffset(s.alt - s.minimums, ALT_STEP)})`);
        this.p.text("OAT-text", Math.abs(s.oat) < 10 ? `${s.oat.toFixed(1)} °C` : `${Math.trunc(s.oat)} °C`);
        this.p.tf("Rose", { rot: failed.heading ? 0 : -s.heading });
        this.updateTurnRate(failed.heading || !Number.isFinite(s.turnRate) ? 0 : s.turnRate);
        this.hdgShown = failed.heading ? null : steady(this.hdgShown, s.heading, 0.7);
        this.p.text("HDG-text", this.hdgShown === null ? "" : deg3(this.hdgShown));
        this.p.show("Heading-bug", !failed.heading && Number.isFinite(s.headingBug));
        if (!failed.heading && Number.isFinite(s.headingBug))
            this.p.tf("Heading-bug", { rot: s.headingBug });
        this.p.text("SelectedHDG-text", deg3(s.headingBug));
        // The start-up's invalid instruments draw as failures; while aligning the attitude area shows the alignment box instead
        // of ATTITUDE FAIL. Unlike FG1000, which leaves the horizon and the rose up behind its flags, an attitude failure
        // blacks out the horizon and pitch ladder (roll scale and aircraft symbol stay) and a heading failure blanks the
        // heading readout and the rose's labels (ticks stay), as IFH Figure 7-73 shows them.
        for (const [f, id] of FAILURES)
            this.p.show(id, !!failed[f]);
        const aligning = this.c.aligning;
        this.p.show("Horizon", !failed.attitude);
        this.p.show("SlipSkid", !failed.attitude); // IFH 7-56, Nav III Fig. 1-13: no slip/skid indicator without attitude
        this.p.show("HDG-text", !failed.heading);
        for (const t of this.roseLabels)
            setStyle(t, "display", failed.heading ? "none" : "inline");
        setStyle(this.alignBox, "display", aligning ? "inline" : "none");
        setStyle(this.alignText, "display", aligning ? "none" : "inline");
        this.surround.setFailed(failed);
        this.p.show("DME1", this.ui.dme);
        if (this.ui.dme) {
            const src = this.ui.dmeSource;
            this.p.text("DME1-SRC-text", src);
            this.p.text("DME1-FREQ-text", s.radios[src === "NAV1" ? "nav1" : "nav2"].active.toFixed(2));
            this.p.text("DME1-DST-text", dmeText(failed[src === "NAV1" ? "nav1" : "nav2"] ? undefined : s.bearings[src]));
        }
        this.setCDISource(s.cdiSource, cdiLabel(s.cdiSource, s.radios));
        this.p.text("SelectedCRS-text", deg3(s.course), s.cdiSource === "GPS" ? MAGENTA : GREEN);
        this.p.text("SelectedCRS-bgtext", s.cdiSource === "GPS" ? "DTK" : "CRS"); // v13 trainer: DTK on GPS (FG1000: always CRS)
        this.updateCDI(s, !!failed.heading);
        const glide = this.c.glide();
        this.p.show("VDI", !!glide);
        if (glide) {
            const color = glide.kind === "GP" ? MAGENTA : GREEN;
            this.p.text("GS-type", "G", color);
            this.p.show("GS-ILS", glide.dev !== null);
            setStyle(this.noGlide, "display", glide.dev === null ? "inline" : "none");
            if (glide.dev === null) {
                const t = this.noGlide.querySelector("tspan");
                if (t.textContent !== glide.kind)
                    t.textContent = glide.kind;
            }
            else {
                this.p.fill("GS-ILS", color);
                // PFDInstruments.svg outer dots at y=197.52 and 371.12 (86.8 either side of center).
                this.p.tf("GS-ILS", { ty: -glide.dev * 86.8 });
            }
        }
        const one = this.updateBRG("BRG1", s.brg1, s, !!failed.heading);
        const two = this.updateBRG("BRG2", s.brg2, s, !!failed.heading);
        this.p.show("BRG-circle", one || two);
        this.p.show("OMI", s.marker !== "");
        // Nav III p.74: outer marker blue, middle yellow, inner white (the NXi's colors).
        if (s.marker)
            this.p.fill("MarkerBG", { O: CYAN, M: "#ffff00" }[s.marker] ?? "#ffffff");
        this.p.text("MarkerText", s.marker);
        for (const r of ["nav", "com"])
            if (this.surround.sel[r] !== this.ui.sel[r])
                this.surround.toggle(r);
        this.surround.setRadios(s.radios, s.cdiSource === "NAV1" ? 1 : s.cdiSource === "NAV2" ? 2 : null, s.comMic);
        this.surround.setVolume("Nav", s.navVolume);
        this.surround.setVolume("Comm", s.comVolume);
        this.updateReversionary(s);
        const keys = this.c.softkeys();
        this.surround.setSoftkeys(keys.map((k) => k.label), keys.map((k) => !!k.lit), keys.map((k) => !!k.dim), this.c.alertList().length > 0);
        this.updateLeg(s.leg);
        this.updateXpdr();
        this.updateWind(failed.heading && s.wind ? { ...s, wind: null } : s);
        this.updateInset(s);
        const w = this.c.windowView();
        this.updateNrst(w);
        this.updateFlightPlan(w);
        this.drawWindow(w);
    }
    // The flight plan window (see fplView). The arrow marks the active waypoint; the cursor, the selected row, which the
    // list scrolls to (to the active waypoint with the cursor off).
    updateFlightPlan(window) {
        // All popups occupy this corner. Restore the plan and its cursor when the foreground window closes.
        const f = window ? null : this.c.fplView();
        this.fpl.show("Group", !!f);
        if (!f)
            return;
        const cur = { sel: f.sel ?? f.active };
        this.fplRows.draw(f.rows, f.sel !== null, this.hl, cur);
        const top = firstRow(cur.sel, f.rows.length, 5);
        for (let i = 0; i < 5; i++)
            this.fpl.show(`Arrow${i}`, f.active >= 0 && top + i === f.active);
        this.fpl.text("Name", f.name);
    }
    // updateTransponder and updateTime (see xpdrView).
    updateXpdr() {
        const x = this.c.xpdrView();
        const color = x.white ? "#ffffff" : "#33ff33";
        this.p.text("XPDR-MODE-text", x.mode, color);
        for (let i = 0; i < 4; i++)
            this.p.text(`XPDR-DIGIT-${3 - i}-text`, x.code[i], color);
        const t = this.c.clock();
        const p2 = (n) => String(Math.floor(n)).padStart(2, "0");
        this.p.text("TIME-text", `${p2(mod(t / 3600, 12))}:${p2(mod(t / 60, 60))}:${p2(mod(t, 60))}`); // FG1000 shows 12 hours
    }
    // setWindDisplay and updateWindData.
    updateWind(s) {
        const opt = this.ui.wind;
        this.p.show("WindData", opt !== 0);
        for (const n of [1, 2, 3])
            this.p.show(`WindData-OPTN${n}`, opt === n && !!s.wind);
        this.p.show("WindData-NODATA", opt !== 0 && !s.wind);
        this.p.show("WindData-NODATA-bg", opt !== 0 && !s.wind);
        if (!opt || !s.wind)
            return;
        let { direction, speed } = s.wind;
        let alpha = direction - s.heading;
        if (speed < 1)
            alpha = direction = 0; // stops the arrows wandering in a calm
        if (opt === 1) {
            const cross = speed * Math.sin((alpha * Math.PI) / 180);
            const head = speed * Math.cos((alpha * Math.PI) / 180);
            this.p.text("WindData-OPTN1-crosswind-text", String(Math.trunc(Math.abs(cross))));
            this.p.tf("WindData-OPTN1-crosswind", { rot: cross > 0.1 ? 180 : 0 });
            this.p.text("WindData-OPTN1-headwind-text", String(Math.trunc(Math.abs(head))));
            this.p.tf("WindData-OPTN1-headwind", { rot: head > 0.1 ? 180 : 0 });
        }
        else if (opt === 2) {
            this.p.tf("WindData-OPTN2-HDG", { rot: alpha + 180 });
            this.p.text("WindData-OPTN2-SPD-text", String(Math.trunc(speed)));
        }
        else {
            this.p.tf("WindData-OPTN3-HDG", { rot: alpha + 180 });
            this.p.text("WindData-OPTN3-HDG-text", `${deg3(direction)}T`);
            this.p.text("WindData-OPTN3-SPD-text", `${Math.trunc(speed)}KT`);
        }
    }
    updateReversionary(s) {
        const on = s.reversionary;
        this.eis.show("Group", on);
        setStyle(this.eisBack, "display", on ? "inline" : "none");
        if (on)
            this.strip.paint(s.engine, this.ui.menu);
        const move = (id, d) => { const e = this.p.el(id); if (e)
            setAttr(e, "transform", on ? `translate(${d.dx} ${d.dy})` : ""); };
        move("OAT", this.rev.oat);
        move("PFD-Map", this.rev.inset);
    }
    // setInsetMapVisible and the inset NavMap: north up, the range on the RANGE knob.
    updateInset(s) {
        const v = this.c.insetView();
        const on = v.on;
        for (const id of ["PFD-Map", "PFD-Map-bg", "PFD-Map-bg-1"])
            this.p.show(id, on);
        setStyle(this.inset, "display", on ? "inline" : "none");
        setStyle(this.panLayer, "display", on && v.pan ? "inline" : "none");
        if (!on)
            return;
        this.p.text("RangeDisplay", rangeLabel(v.range));
        this.p.text("OrientationDisplay", "NORTH UP");
        drawMap(this.inset, { ...s, range: v.range, orientation: "NORTH UP", center: v.pan?.center }, this.insetGeom, v.dcltr);
        if (v.pan && v.info)
            this.panLayer.innerHTML = panMarkup(v.pan, v.info, this.insetGeom, INSET_PAN_FONT);
    }
    // NearestAirportsPFD: three rows of the 25 nearest, scrolled with the FMS knob; ENT shows the selected airport.
    updateNrst(w) {
        const open = w?.kind === "NRST";
        this.nrst.show("Group", open && !w.info);
        this.nrst.show("Info", open && w.info);
        if (!open)
            return;
        const { list, cursor } = w;
        const top = clamp(cursor - 1, 0, Math.max(0, list.length - 3));
        for (let row = 0; row < 3; row++) {
            const n = list[top + row];
            const cells = n
                ? { ID: n.a.id, BRG: deg3(n.brg), DST: `${n.dist.toFixed(1)}nm`, APP: bestApproach(n.a), CommsType: nrstFreq(n.a)[0], CommsFreq: nrstFreq(n.a)[1], RWY: `${n.a.runways[0]?.length ?? 0}ft` }
                : { ID: row === 0 ? "NONE WITHIN 200NM" : "", BRG: "", DST: "", APP: "", CommsType: "", CommsFreq: "", RWY: "" };
            for (const [k, v] of Object.entries(cells))
                this.nrst.text(`${k}${row}`, v);
            this.hl.set(this.nrst.el(`ID${row}`), !!n && top + row === cursor);
        }
        const thumb = this.nrst.el("Scroll");
        if (thumb)
            this.nrst.tf("Scroll", { ty: list.length > 3 ? (top / (list.length - 3)) * 120 : 0 });
        const sel = list[cursor]?.a;
        if (w.info && sel) {
            this.nrst.text("InfoID", sel.id);
            this.nrst.text("InfoName", sel.name.toUpperCase());
            this.nrst.text("InfoFacility", "");
            this.nrst.text("InfoUsage", "PUBLIC");
            this.nrst.text("InfoFacility", sel.city ?? "");
            this.nrst.text("InfoTime", "");
            this.nrst.text("InfoAlt", `${Math.round(sel.elev)}ft`);
            this.nrst.text("InfoRegion", "");
            this.nrst.text("InfoLat", latLon(sel.lat, "N", "S"));
            this.nrst.text("InfoLon", latLon(sel.lon, "E", "W"));
            this.nrst.text("InfoBack", "BACK");
            this.hl.set(this.nrst.el("InfoBack"), true);
        }
    }
    hl = new Highlighter();
    // Measure in screen units without a DOM layout pass, including when the backup is hidden.
    popupWidth(line, size = 18) {
        const pen = this.popupPen ??= document.createElement("canvas").getContext("2d");
        pen.font = `${size}px "Saira Semi Condensed", sans-serif`;
        return pen.measureText(line).width;
    }
    fitLabel(text, width) {
        if (this.popupWidth(text) <= width)
            return text;
        let lo = 0, hi = text.length;
        while (hi - lo > 1) {
            const mid = Math.floor((lo + hi) / 2);
            if (this.popupWidth(text.slice(0, mid)) <= width)
                lo = mid;
            else
                hi = mid;
        }
        return text.slice(0, lo);
    }
    // Nav III Fig 8-102: a cyan title above the messages, with the advisory identifier reversed.
    drawAlerts(lines) {
        const { x, y, width: w, height: h } = this.winBox;
        let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" stroke="#fff" stroke-width="2"/>` +
            `<text x="${x + w / 2}" y="${y + 16}" text-anchor="middle" font-size="16" fill="${CYAN}">ALERTS</text>` +
            `<path d="M${x} ${y + 20}h${w}" stroke="white"/>`;
        lines.forEach((line, i) => {
            const ty = y + 37 + i * 20;
            const at = line.indexOf(" - ");
            if (at > 0) {
                const name = line.slice(0, at);
                out += `<rect x="${x + 8}" y="${ty - 14}" width="${this.popupWidth(name, 16) + 4}" height="18" fill="#fff"/>` +
                    `<text x="${x + 10}" y="${ty}" font-size="16" fill="white"><tspan fill="black">${esc(name)}</tspan>${esc(line.slice(at))}</text>`;
            }
            else
                out += `<text x="${x + 10}" y="${ty}" font-size="16" fill="white">${esc(line)}</text>`;
        });
        this.win.innerHTML = out;
    }
    // TMR/REF (generic timer, speed references, minimums) and ALERTS, drawn in the NRST window's place. FG1000 has
    // these as TODO, so the layout follows the real unit.
    drawWindow(v) {
        const s = this.state;
        if (v === null || v.kind === "NRST") {
            this.win.innerHTML = "";
            return;
        }
        const { x, y, width: w, height: h } = this.winBox;
        const rows = [];
        const end = w - 14;
        if (v.kind === "TMR/REF") {
            // v13 trainer layout: titled REFERENCES, the timer on one row, GLIDE for the glide speed, minimums on one row.
            const t = Math.round(v.time);
            const p2 = (n) => String(n).padStart(2, "0");
            rows.push({ label: "REFERENCES", cells: [], title: true });
            rows.push({ label: "TIMER", cells: [
                    { text: `${p2(Math.floor(t / 3600))}:${p2(Math.floor(t / 60) % 60)}:${p2(t % 60)}`, field: "time", right: 160 },
                    { text: v.up ? "UP" : "DN", field: "dir", right: 200 },
                    { text: v.action, field: "action", right: end },
                ] });
            for (const sp of VSPEEDS) {
                const spd = this.options.vspeeds?.[sp];
                const name = sp === "Vglide" ? "GLIDE" : sp;
                rows.push({ label: `${name}  ${spd === undefined ? "---" : spd}KT`, cells: [{ text: s.vspeedsOn[sp] ? "ON" : "OFF", field: sp, right: end }] });
            }
            rows.push({ label: "MINIMUMS", cells: [
                    { text: s.minimums === null ? "OFF" : "BARO", field: "minimums", right: 180 },
                    { text: s.minimums === null ? MIN_BLANK : `${s.minimums}FT`, field: "minalt", right: end },
                ] });
        }
        else if (v.kind === "DME") {
            // v13 trainer: DME TUNING, the NAV radio the DME window shows; the small FMS knob switches it.
            rows.push({ label: "DME TUNING", cells: [], title: true });
            rows.push({ label: "DME  MODE", cells: [{ text: v.source, field: "mode", right: end }] });
        }
        else if (v.kind === "SETUP") {
            // v13 trainer: PFD SETUP MENU, the display brightness. shortcut: brightness is not ported, so it stays on AUTO.
            rows.push({ label: "PFD SETUP MENU", cells: [], title: true });
            rows.push({ label: "PFD DSPL", cells: [{ text: "AUTO", right: 150, cur: true }, { text: "100.00%", right: end }] });
            rows.push({ label: "MFD DSPL", cells: [{ text: "AUTO", right: 150 }, { text: "___._%", right: end }] });
        }
        else if (v.kind === "ENTRY") {
            // Same identifier editor and lists as the MFD, in the smaller PFD information window.
            const { entry, point, sub, leg, airport } = v;
            rows.push({ label: "WAYPOINT INFORMATION", cells: [], title: true });
            if (sub.open) {
                const top = firstRow(sub.sel, sub.items.length, 5);
                rows.push({ label: SHORTCUTS[sub.type], cells: [], cur: !sub.onList, color: CYAN });
                if (!sub.items.length)
                    rows.push({ label: "NONE", cells: [], color: "#808080" });
                sub.items.slice(top, top + 5).forEach((id, i) => rows.push({ label: id, cells: [], color: CYAN, cur: sub.onList && sub.sel === top + i }));
            }
            else {
                const chars = entry.value || "_".repeat(entry.size);
                rows.push({ label: "", cells: Array.from(chars, (text, i) => ({ text, right: 26 + 15 * i, cur: i === entry.cursor })) });
                for (const text of [point?.name, airport?.city ?? point?.city]) {
                    rows.push({ label: text?.toUpperCase() ?? "", cells: [] });
                }
                rows.push({ label: "BRG", cells: [{ text: leg ? deg3(leg.brg - s.magVar) : "___°", right: 100 },
                        { text: "DIS", right: end - 86, color: "#ffffff" }, { text: leg ? `${leg.dist.toFixed(1)}NM` : "___NM", right: end }] });
                if (point) {
                    rows.push({ label: latLon(point.lat, "N", "S"), cells: [] });
                    rows.push({ label: latLon(point.lon, "E", "W"), cells: [] });
                }
            }
        }
        else if (v.kind === "DTO") {
            // v13 trainer layout: the identifier with its name and city, VNV altitude and offset, bearing, distance, course.
            const crs = v.crs !== null ? deg3(v.crs) : "___°";
            const white = "#ffffff";
            rows.push({ label: "DIRECT TO", cells: [], title: true });
            rows.push({ label: "", cells: [{ text: v.id ?? "_____", right: 80, cur: !v.act }] });
            rows.push({ label: v.name.toUpperCase(), cells: [] }, { label: v.city.toUpperCase(), cells: [] });
            rows.push({ label: "ALT", cells: [{ text: "_____FT", right: 120, cur: false }, { text: "OFFSET", right: end - 50, cur: false, color: white }, { text: "+0NM", right: end, cur: false }] });
            rows.push({ label: "BRG", cells: [{ text: crs, right: 100, cur: false }, { text: "DIS", right: end - 70, cur: false, color: white }, { text: v.dis !== null ? `${v.dis.toFixed(1)}NM` : "___NM", right: end, cur: false }] });
            rows.push({ label: "CRS", cells: [{ text: crs, right: 100, cur: false }] });
            rows.push({ label: "ACTIVATE?", cells: [], cur: v.act });
        }
        else if (v.kind === "PROC") {
            // v13 trainer: the MFD's PROCEDURES items, in the PFD's window.
            if (v.view === "menu") {
                rows.push({ label: "PROCEDURES", cells: [], title: true });
                v.items.forEach((m, i) => rows.push({ label: m.label, cells: [], color: m.enabled ? CYAN : "#808080", cur: i === v.item }));
            }
            else if (v.view === "ask") {
                rows.push({ label: "- NOT APPROVED FOR GPS -", cells: [], title: true });
                for (const t of ["GPS guidance is for", "monitoring only.", v.question])
                    rows.push({ label: t, cells: [] });
                rows.push({ label: "", cells: [{ text: "YES", right: 110, cur: v.yes }, { text: "NO", right: 190, cur: !v.yes }] });
            }
            else {
                const g = v.grp;
                rows.push({ label: { APR: "APPROACH", SID: "DEPARTURE", STAR: "ARRIVAL" }[v.proc], cells: [], title: true });
                rows.push({ label: "", cells: [{ text: v.airport ?? "____", right: 70, cur: g === "APT" }] });
                rows.push({ label: v.name !== null ? v.name.toUpperCase() : "", cells: [] });
                rows.push({ label: "", cells: [{ text: v.procedure ?? "NONE", right: end, cur: g === "APR" && v.any }] });
                const trans = { label: "TRANS", cells: [{ text: v.trans, right: end, cur: g === "TRANS" }] };
                const rwy = { label: "RWY", cells: [{ text: v.rwy, right: end, cur: g === "RWY" }] };
                // Pilot's Guide: a departure's runway comes before its transition, an arrival's after.
                if (v.proc === "SID")
                    rows.push(rwy, trans);
                else if (v.proc === "STAR")
                    rows.push(trans, rwy);
                else {
                    rows.push(trans);
                    const min = minView(v.baro, g === "MIN", g === "MINALT");
                    rows.push({ label: "MINIMUMS", cells: [{ text: min.mode, right: 170, cur: min.cur }, { text: min.alt, right: end, cur: min.altCur }] });
                }
                rows.push({ label: "LOAD?", cells: [], cur: g === "LOAD" });
                if (v.proc === "APR")
                    rows.push({ label: "ACTIVATE?", cells: [], cur: g === "ACTIVATE" });
            }
        }
        else if (v.kind === "MENU") {
            // v13 trainer: the flight plan's PAGE MENU; available options cyan, the rest grey, scrolling with the cursor.
            const opts = v.options;
            const shown = Math.max(1, Math.floor((h - 8) / 22) - 2);
            const top = firstRow(v.cursor, opts.length, shown);
            rows.push({ label: "PAGE MENU", cells: [], title: true }, { label: "OPTIONS", cells: [] });
            opts.slice(top, top + shown).forEach((o, i) => rows.push({ label: o.label, cells: [], color: o.enabled ? CYAN : "#808080", cur: top + i === v.cursor }));
        }
        else if (v.kind === "TOOL") {
            for (const r of v.rows) {
                const cells = r.value === undefined ? [] : [{ text: r.value, right: end, cur: !!r.cur }];
                rows.push({ label: r.label, cells, title: r.title, color: r.dim ? "#808080" : undefined, cur: !!r.cur && r.value === undefined });
            }
        }
        else {
            return this.drawAlerts(v.alerts);
        }
        const line = Math.min(22, (h - 8) / Math.max(rows.length, 1));
        const width = (text) => Math.ceil(this.popupWidth(text)) + 8;
        let out = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#000" stroke="#ffffff" stroke-width="2"/>`;
        rows.forEach(({ label, cells, title, color, cur: on }, i) => {
            if (label)
                label = this.fitLabel(label, Math.min(w - 22, ...cells.map(c => c.right - width(c.text) - 12)));
            const ty = y + 6 + line * (i + 0.8);
            if (on)
                out += `<rect x="${x + 6}" y="${ty - line * 0.8}" width="${width(label)}" height="${line}" fill="${CYAN}"/>`;
            out += title
                ? `<text x="${x + w / 2}" y="${ty}" text-anchor="middle" ${FONT} fill="#ffffff">${esc(label)}</text>`
                : `<text x="${x + 10}" y="${ty}" ${FONT} fill="${on ? "#000" : color ?? "#ffffff"}">${esc(label)}</text>`;
            for (const c of cells) {
                const cur = c.cur ?? ((v.kind === "TMR/REF" && v.field === c.field) || c.field === "mode");
                if (cur)
                    out += `<rect x="${x + c.right - width(c.text) + 4}" y="${ty - line * 0.8}" width="${width(c.text)}" height="${line}" fill="${CYAN}"/>`;
                out += `<text x="${x + c.right}" y="${ty}" text-anchor="end" ${FONT} fill="${cur ? "#000" : c.color ?? CYAN}">${esc(c.text)}</text>`;
            }
        });
        this.win.innerHTML = out;
    }
    // Surround.updateHeaderData, PFD half.
    updateLeg(leg) {
        const sp = this.surround.p;
        sp.text("HeaderTo", leg?.to ?? "");
        sp.text("HeaderFrom", leg?.from ?? "");
        sp.show("HeaderActiveLeg", !!leg && leg.from !== null);
        sp.show("HeaderDTO", !!leg && leg.from === null);
        sp.text("LegDistance", leg ? `${leg.dis.toFixed(1)}nm` : "");
        sp.text("LegBRG", leg ? deg3(leg.brg) : "");
    }
    updateAI(pitch, roll, slip) {
        pitch = clamp(pitch, -80, 80);
        this.p.tf("Horizon", { ty: pitch * 6.849, rot: -roll, glide: true, center: [459, 282.8 - 6.849 * pitch] });
        this.p.tf("bankPointer", { rot: -roll });
        this.p.tf("SlipSkid", { tx: -20 * slip });
        // IFH 7-55: some sky and some ground stay in view at any pitch. Past 47 degrees up and 27 down the sky, ground and
        // horizon line stop while the pitch scale keeps moving, so the ladder still reads the true pitch at the symbol.
        const pin = (clamp(pitch, -27, 47) - pitch) * 6.849;
        for (const id of ["SkyAndGround", "HorizonLine"])
            this.p.tf(id, { ty: pin });
        // The ladder moves inside the horizon; its window stays put on the screen. Only the horizon's own transform changes,
        // so this reads that attribute rather than the CTM (no layout, and no null while the display is hidden).
        const { clip, fromHorizon, fromScreen } = this.ladder;
        setAttr(clip, "transform", matrixAttr(fromHorizon.multiply(ownMatrix(this.p.el("Horizon")).inverse()).multiply(fromScreen)));
    }
    // Pilot's Guide: the color-coded speed range strip on the moving tape; FG1000's tape has none. Drawn along its right
    // edge; where the flap range overlaps the normal range, white takes the inner half (as the arcs nest on a round gauge).
    speedStrip(v, tag) {
        const tape = this.p.el("SpeedTape");
        if (!tape)
            return;
        const y = (kt) => 284.5 - IAS_STEP * kt;
        for (const text of tape.querySelectorAll("text"))
            if (Number(text.textContent) < 20)
                text.style.display = "none";
        const band = (from, to, x, w, fill) => to > from ? `<rect x="${x}" y="${y(to)}" width="${w}" height="${y(from) - y(to)}" fill="${fill}"/>` : "";
        const [x, w] = [229, 10]; // up to the tape's clip at 239, over the tick ends
        const g = tape.appendChild(document.createElementNS(NS, "g"));
        // The 172S strip beyond VNE in Nav III Fig. 2-4. Keep the paint server local to this display.
        const stripe = `${tag}overspeed`;
        g.innerHTML = `<defs><pattern id="${stripe}" width="10" height="16" patternUnits="userSpaceOnUse" x="${x}">` +
            '<rect width="10" height="16" fill="white"/><path fill="red" d="M0 10L10 0V8L0 18Z M0 -6L10 -16V-8L0 2Z"/></pattern></defs>' +
            band(20, v.vso, x, w, "#ff0000") + band(v.vs1, v.vno, x, w, "#00ff00") + band(v.vso, v.vfe, x, w / 2, "#ffffff") +
            band(v.vno, v.vne, x, w, "#ffff00") + band(v.vne, 999, x, w, `url(#${stripe})`);
    }
    // The pitch ladder shows inside a circle under the roll scale, down to the top of the heading box, cut hard (Chris's
    // call; FG1000 cuts a rectangle from y 70, through the pointer, to 370). Also the extreme pitch chevrons
    // (Pilot's Guide: red, pointing to the horizon, from 50° up and 30° down); FG1000 has none, so their shape and
    // spacing are ours. updateAI keeps the window fixed on the screen.
    ladderWindow() {
        const ladder = this.p.el("PitchScale");
        const horizon = this.p.el("Horizon");
        const { cx, cy, r, bottom } = LADDER;
        const id = `glass-ladder-${++ladderCount}`;
        const cp = ladder.parentNode.appendChild(document.createElementNS(NS, "clipPath"));
        cp.id = id;
        cp.setAttribute("clipPathUnits", "userSpaceOnUse");
        const shape = cp.appendChild(document.createElementNS(NS, "path"));
        const dx = Math.sqrt(r * r - (bottom - cy) ** 2); // where the circle meets the flat bottom
        shape.setAttribute("d", `M ${cx - dx} ${bottom} A ${r} ${r} 0 1 1 ${cx + dx} ${bottom} Z`);
        ladder.setAttribute("clip-path", `url(#${id})`);
        // Chevrons midway between the ladder's lines, in the horizon's coordinates (0° at y 282.8, 6.849 px a degree).
        const chevron = (deg) => {
            const [y, d] = [282.8 - 6.849 * deg, deg > 0 ? 1 : -1];
            const pts = `${459 - 34},${y - 16 * d} ${459},${y + 16 * d} ${459 + 34},${y - 16 * d}`;
            return `<polyline points="${pts}" fill="none" stroke="#ffffff" stroke-width="12" stroke-linejoin="miter"/>` +
                `<polyline points="${pts}" fill="none" stroke="#ff0000" stroke-width="8" stroke-linejoin="miter"/>`;
        };
        const chevrons = ladder.appendChild(document.createElementNS(NS, "g"));
        chevrons.innerHTML = [55, 65, 75, -35, -45, -55, -65, -75].map(chevron).join("");
        this.ladder = {
            clip: shape,
            // getCTM gives a legacy SVGMatrix, whose multiply refuses a DOMMatrix
            fromHorizon: DOMMatrix.fromMatrix(ladder.getCTM().inverse().multiply(horizon.getCTM())),
            fromScreen: DOMMatrix.fromMatrix(horizon.parentNode.getCTM().inverse().multiply(this.p.screen.getCTM())),
        };
    }
    updateFD({ fd, pitch, roll }, failed) {
        // Command bars disappear in an unusual attitude.
        const on = !!fd && !failed && !this.ua; // the controller's declutter state, with its recovery hysteresis
        this.p.show("FlightDirector", on);
        if (fd && on)
            this.p.tf("FlightDirector", { ty: -(fd.pitch - pitch) * 6.849, rot: -(roll - fd.roll), center: [459, 282.8] });
    }
    /** The AFCS status box, FLC's airspeed reference (cyan, with its bug) or MAXSPD (flashing yellow) above the tape, and
     * the AFCS status alert above that. */
    updateAfcs(a, ias) {
        for (const [k, id] of AFCS_FIELDS) {
            const f = a?.[k];
            this.surround.p.text(`Header${id}`, f?.text ?? "", AFCS_COLORS[f?.color ?? "white"]);
            this.surround.p.el(`Header${id}`)?.classList.toggle("webglass-flash", !!f?.flash);
        }
        const ref = ias === null ? null : a?.airspeedRef ?? null;
        const max = ias !== null && !!a?.maxspd;
        for (const id of ["SelectedSPD-bg", "SelectedSPD-text"])
            this.p.show(id, ref !== null || max);
        this.p.show("SelectedSPD-symbol", ref !== null && !max);
        this.p.show("SelectedSPD-bug", ref !== null);
        this.p.text("SelectedSPD-text", max ? "MAXSPD" : ref === null ? "" : `${ref}KT`, max ? "#ffff00" : CYAN);
        this.p.el("SelectedSPD-text")?.classList.toggle("webglass-flash", max);
        if (ref !== null && ias !== null)
            this.p.tf("SelectedSPD-bug", { ty: tapeOffset(ias - ref, IAS_STEP) });
        const alert = a?.alert;
        setStyle(this.alertBox, "display", alert?.text ? "inline" : "none");
        const text = this.alertBox.lastElementChild;
        if (text.textContent !== (alert?.text ?? ""))
            text.textContent = alert?.text ?? "";
        setAttr(text, "fill", AFCS_COLORS[alert?.color ?? "white"]);
    }
    /** VS mode: the reference to the nearest 100 fpm above the VSI and its bug (Nav III p.448), as the NXi draws them. */
    updateVsRef(a, vsiFailed) {
        const ref = a?.verticalActive.text === "VS" ? Number(a.verticalReference.text.replace(/[^\d-]/g, "")) : NaN;
        const on = Number.isFinite(ref) && !this.ua;
        this.vsBox.style.display = on ? "inline" : "none";
        this.vsBug.style.display = on && !vsiFailed ? "inline" : "none";
        if (!on)
            return;
        const text = this.vsBox.lastElementChild;
        if (text.textContent !== String(ref))
            text.textContent = String(ref);
        this.vsBug.setAttribute("transform", `translate(0 ${vsiPointer(ref)})`);
    }
    /** The red X is translucent. Suppress the live data itself, including all tape-relative markers. */
    updateAirData(s, failed) {
        const speed = !failed.airspeed, alt = !failed.altitude;
        for (const id of ["SpeedTape", "IAS-bg", "Speed110", "SpeedLint1", "Airspeed-Trend-Indicator"])
            this.p.show(id, speed);
        if (speed)
            this.updateIAS(s.ias, Number.isFinite(s.iasTrend) ? s.iasTrend : 0);
        else
            for (const v of VSPEEDS)
                this.p.show(`IAS-${v}`, false);
        this.p.text("TAS-text", speed && Number.isFinite(s.tas) ? s.tas > 999 ? "---KT" : `${Math.round(s.tas)}KT` : "");
        for (const id of ["LintAlt", "IA-bg", "Alt11100", "AltLint00011", "Altitude-Trend-Indicator"])
            this.p.show(id, alt);
        if (alt)
            this.updateALT(s.alt, Number.isFinite(s.altTrend) ? s.altTrend : 0, s.selectedAlt);
        this.p.show("VSI", !failed.vsi);
        for (const label of this.vsiLabels)
            label.style.display = failed.vsi ? "none" : "inline";
        if (!failed.vsi)
            this.updateVSI(s.vsi);
    }
    /** Keep a trend anchored to the pointer. The artwork has different source rectangles for the two tapes. */
    trend(id, length, sourceHeight) {
        const sy = length / sourceHeight;
        this.p.tf(id, { sy, ty: 284.5 * (1 - sy) });
    }
    updateIAS(ias, trend) {
        const on = this.state.vspeedsOn;
        const speed = clamp(ias, 20, 999);
        const inRange = speed === ias;
        const vne = this.options.vne ?? (this.options.speedRanges ?? SPEEDS_172S).vne;
        const ink = inRange && ias < vne && ias + trend > vne ? "#ffff00" : "#ffffff";
        this.p.fill("IAS-bg", ias >= vne ? "#ff0000" : "#000000");
        this.p.text("Speed110", inRange ? pad(Math.floor(ias / 10), 2) : "---", ink);
        this.p.show("SpeedLint1", inRange);
        this.p.fill("SpeedLint1", ink);
        if (inRange)
            this.p.tf("SpeedLint1", { ty: (mod(ias, 10) + 10) * 36, glide: true });
        this.p.tf("SpeedTape", { ty: speed * IAS_STEP, glide: true });
        this.trend("Airspeed-Trend-Indicator", inRange ? tapeOffset(trend, IAS_STEP) : 0, 5.7716465);
        for (const v of VSPEEDS) {
            const spd = this.options.vspeeds?.[v];
            const show = spd !== undefined && on[v] && Math.abs(spd - speed) < 30;
            this.p.show(`IAS-${v}`, show);
            if (show)
                this.p.tf(`IAS-${v}`, { ty: (speed - spd) * IAS_STEP });
        }
    }
    updateVSI(vsi) {
        this.p.tf("VSI", { ty: vsiPointer(vsi), glide: true });
        this.p.text("VSIText", vsiText(vsi));
    }
    updateALT(alt, trend, selected) {
        // v13 trainer display limits. Keep a clipped tape and dashes outside the readable range.
        const value = clamp(alt, -2000, 99980);
        const inRange = value === alt;
        const central = Math.trunc(value / 100) * 100;
        const hundreds = central ? String(central / 100) : value < 0 ? "-" : "";
        this.p.text("Alt11100", inRange ? hundreds : "-----");
        this.p.show("AltLint00011", inRange);
        if (inRange)
            this.p.tf("AltLint00011", { ty: (value % 100) * 1.24, glide: true });
        this.p.tf("LintAlt", { ty: (value - central) * ALT_STEP, glide: true });
        if (central !== this.labeledAltitude) {
            this.labeledAltitude = central;
            // The center label scrolls into view at the edge of each hundred too.
            for (let place = -6; place <= 6; place++) {
                const position = place === 0 ? "C" : (place > 0 ? "U" : "D") + Math.abs(place);
                const [big, small, offset] = altLabel(central + place * 100);
                this.p.text(`AltBig${position}`, big);
                this.p.text(`AltSmall${position}`, small);
                this.p.tf(`AltSmall${position}`, { tx: offset });
            }
        }
        this.trend("Altitude-Trend-Indicator", inRange ? tapeOffset(trend, ALT_STEP) : 0, 11.6);
        if (selected !== null)
            this.p.tf("SelectedALT-bug", { ty: tapeOffset(value - selected, ALT_STEP) });
    }
    // v13 trainer: the label names the station type, VOR1 or LOC2 (FG1000: NAV1, NAV2).
    setCDISource(source, label) {
        for (const s of ["GPS", "NAV1", "NAV2"]) {
            this.p.show(`${s}-pointer`, source === s);
        }
        this.p.text("CDI-SRC-text", label, source === "GPS" ? MAGENTA : GREEN);
        this.p.show("CDI-SRC-text", source !== "OFF");
    }
    updateCDI(s, noHeading) {
        const src = s.cdiSource, gps = src === "GPS";
        const badRadio = src === "NAV1" ? s.failed.nav1 : src === "NAV2" ? s.failed.nav2 : false;
        const course = src !== "OFF" && Number.isFinite(s.course);
        const valid = course && s.cdiValid && !badRadio && Number.isFinite(s.cdiDots);
        // Heading failure leaves the course straight up with no deviation bar or TO/FROM (IFH Figs. 7-73, 7-74). Signal loss alone leaves the
        // selected VOR/LOC course in place, with no deviation or TO/FROM (Pilot's Guide pp.57, 62).
        this.p.tf("CDI", { rot: course && !noHeading ? s.course - s.heading : 0 });
        this.p.show("CDI-failure", !!badRadio);
        this.p.show("GPS-CTI-diamond", false);
        const xtk = gps && valid && Math.abs(s.cdiDots) > 2 && Number.isFinite(s.xtk);
        this.p.show("CDI-GPS-XTK-text", xtk);
        if (xtk)
            this.p.text("CDI-GPS-XTK-text", `XTK ${Math.abs(s.xtk).toFixed(2)}NM`);
        this.p.show("CDI-GPS-ANN-text", gps);
        if (gps)
            this.p.text("CDI-GPS-ANN-text", !valid ? "NO DATA" : s.obs ? "OBS" : s.susp ? "SUSP" : s.gpsMode);
        if (src === "OFF")
            return;
        this.p.show(`${src}-pointer`, course && (!gps || valid));
        const dev = valid && !noHeading;
        this.p.show(`${src}-CDI`, dev);
        this.p.show(`${src}-TO`, dev && !s.from);
        this.p.show(`${src}-FROM`, dev && s.from);
        if (valid)
            this.p.tf(`${src}-CDI`, { tx: (80 * clamp(s.cdiDots, -2.4, 2.4)) / 2.4 });
    }
    updateBRG(brg, source, s, noHeading) {
        const b = bearingInfo(s, source);
        this.p.show(brg, !!b);
        const pointer = !!b && b.bearing !== null && !noHeading;
        this.p.show(`${brg}-pointer`, pointer);
        if (!b)
            return false;
        this.p.text(`${brg}-SRC-text`, source);
        this.p.text(`${brg}-WPID-text`, b.ident);
        this.p.text(`${brg}-DST-text`, source === "ADF" ? "" : b.bearing === null ? "NO DATA" : b.distance === undefined ? "--nm" : `${b.distance.toFixed(1)}NM`);
        if (b.bearing !== null && !noHeading)
            this.p.tf(`${brg}-pointer`, { rot: b.bearing - s.heading });
        return pointer;
    }
}
// Altitude tape label for one 100 ft line: [thousands, hundreds, x offset of the hundreds], as FG1000 lays it out.
function altLabel(v) {
    let offset = -30.078;
    let prefix = "";
    if (v < 0) {
        v = -v;
        prefix = "-";
        offset += 8.33; // A minus sign in the 25 px label takes about a third of an em.
    }
    if (v === 0)
        return ["", "0", offset];
    if (v % 500 === 0)
        return [prefix + v, "", offset];
    if (v < 1000)
        return ["", prefix + (v % 1000), -30.078];
    if (v < 10000)
        return [prefix + Math.trunc(v / 1000), String(v % 1000), offset + 15.039];
    return [prefix + Math.trunc(v / 1000), String(v % 1000), offset + 30.078];
}
