// The G1000 NXi PFD: the PFD's behavior (PfdController) with the NXi softkeys (profile.ts) and drawing (pfd-draw.ts), from
// the G1000 NXi Pilot's Guide (190-03296-00). Same options, inputs and state as GlassPfd, so a host can swap one for the
// other. Each change redraws the screen as markup; only the layers whose markup changed are replaced.
import { buildDisplay } from "../display.js";
import { bezelInput } from "../bezel.js";
import { PfdController } from "../pfd-controller.js";
import { SPEEDS_172S } from "../glass-pfd.js";
import { bearingInfo, cdiLabel, dmeText } from "../radio.js";
import { firstRow } from "../ui-model.js";
import { latLon } from "../nav.js";
import { rangeLabel, stepRange } from "../map.js";
import { panMarkup } from "../pan.js";
import { pfdLayers } from "./pfd-draw.js";
import { drawNxiMap } from "./map-draw.js";
import { eisStrip, engineDraw } from "./mfd-draw.js";
import { NXI, PARENTS, nxiUi } from "./profile.js";
import { DEFS, SCREEN_STYLE, syncFlash, FLASH, mapBox, northArrow, groupBox, CYAN, GREEN, YELLOW, MAG, LGRAY, NEAR_WHITE, DIS_GRAY, t, valUnit, hiText, button, blanks, popDivider, scrollBar, mapAirport, deg3, fontW, } from "./kit.js";
let units = 0;
const VSPEED_TAGS = [["Vr", "R"], ["Vx", "X"], ["Vglide", "G"], ["Vy", "Y"]];
const AFCS_INK = { white: NEAR_WHITE, green: GREEN, yellow: YELLOW, red: "#ff0000" };
/** The guide's 45 s softkey timeout: the level goes back to its parent. */
export const SOFTKEY_TIMEOUT_S = 45;
// Popup slot, lower right: x 709 to 1019, title rule at 516.
const X = 709, L = X + 8, R = X + 302;
/** PROC's menu items in the NXi's mixed case. */
const procLabel = (s) => s.toLowerCase().replace(/(^|\s)\w/g, (c) => c.toUpperCase()).replace("-final", "-Final");
/** "3500FT" as value and unit. */
const refParts = (s) => { const m = s.match(/^(.*?)([A-Za-z]+)$/); return m ? [m[1], m[2]] : [s, ""]; };
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const hms = (sec, pad = false) => {
    const v = Math.max(0, Math.round(sec)), h = Math.floor(v / 3600), p2 = (n) => String(n).padStart(2, "0");
    return `${pad ? p2(h) : h}:${p2(Math.floor(v / 60) % 60)}:${p2(v % 60)}`;
};
export class NxiPfd {
    options;
    svg;
    c;
    layer;
    tag;
    shown = [];
    clock;
    idle;
    unbezel = () => { };
    constructor(container, options = {}) {
        this.options = options;
        const { svg, screen } = buildDisplay(container, [], "Primary flight display", options);
        this.svg = svg;
        this.tag = `nxi-p${++units}-`;
        // Plain text is white and the "dg" digits semi-bold, as the art expects.
        screen.classList.add("nxi-screen");
        screen.insertAdjacentHTML("beforeend", `${SCREEN_STYLE}<defs>${this.scope(DEFS)}</defs><g></g>`);
        this.layer = screen.lastElementChild;
        this.c = new PfdController({
            draw: () => this.draw(), onChange: (p) => this.options.onChange?.(p), onInput: (i) => this.options.onInput?.(i),
            onAlertsClosed: (m) => this.options.onAlertsClosed?.(m),
            // Alerts wrap to the popup's text width (x 717 to 1011), whole words, at the window's 16.
            alertFits: (line) => fontW(line, 16) <= R - L,
            // The inset as drawn (242 x 226, range at half its height). shortcut: reversionary's wider inset pans at this width too.
            startup: options.startup, inset: { w: 242, h: 226, px: 113, bar: 32 },
        }, NXI);
        this.clock = setInterval(() => this.c.tick() || this.draw(), 1000);
        if (options.bezel)
            this.unbezel = bezelInput(svg, (i) => this.input(i), options.afcsKeys ?? false);
        this.draw();
    }
    /** True while the AHRS aligns at power-up (see GlassPfd.aligning). */
    get aligning() {
        return this.c.aligning;
    }
    /** Merge new values into the state and redraw. */
    set(patch) {
        this.c.set(patch);
    }
    destroy() {
        clearInterval(this.clock);
        clearTimeout(this.idle);
        this.c.destroy();
        this.unbezel();
    }
    input(i) {
        this.c.input(i);
        // The controller ranges the inset map only; the HSI map takes RANGE the same way here.
        if (i.control === "RANGE" && nxiUi(this.c).layout === "hsi" && !this.c.ua) {
            this.c.ui.insetRange = stepRange(this.c.ui.insetRange, i.value);
            this.draw();
        }
        // Softkeys go back a level after 45 s with no input (PDF 40); the transponder levels go to the top (PDF 143).
        clearTimeout(this.idle);
        this.idle = setTimeout(() => {
            const m = this.c.ui.menu;
            if (m in PARENTS)
                this.c.go(m === "xpdr" || m === "code" ? "top" : PARENTS[m]), this.draw();
        }, SOFTKEY_TIMEOUT_S * 1000);
    }
    // Ids the art references, made unique to this unit so two displays on a page do not share them.
    scope(markup) {
        return markup.replace(/(url\(#|id=")nxi-/g, `$1${this.tag}`);
    }
    draw() {
        // An airspeed-only update changes the airspeed layer, not the bars, softkeys or map: leave unchanged layers in place
        // (their flashing text keeps its phase).
        const layers = pfdLayers(this.view()).map((m) => this.scope(m));
        if (this.layer.childElementCount !== layers.length)
            this.layer.innerHTML = layers.map(() => "<g></g>").join("");
        layers.forEach((m, i) => {
            if (m === this.shown[i])
                return;
            this.layer.children[i].innerHTML = m;
            syncFlash(this.layer.children[i]);
        });
        this.shown = layers;
    }
    /** The draw state, from the controller's state and views. */
    view() {
        const c = this.c, s = c.state, u = c.ui, n = nxiUi(c), o = this.options;
        const failed = c.failed();
        const sr = o.speedRanges ?? SPEEDS_172S;
        const afcs = s.afcs;
        const vsRef = afcs?.verticalActive.text === "VS" ? Number(afcs.verticalReference.text.replace(/[^\d-]/g, "")) || null : null;
        const minFill = s.minimums === null ? CYAN : s.alt <= s.minimums ? YELLOW : s.alt - s.minimums <= 100 ? "#ffffff" : CYAN;
        const brg = (src) => {
            // PDF 75: an ILS frequency removes the pointer and its window; a NAV radio not receiving a VOR (or failed), or GPS with
            // no active waypoint, shows NO DATA and no needle, a NAV radio its frequency until the station is in range.
            const b = bearingInfo({ ...s, failed }, src);
            if (!b)
                return null;
            return { src, ident: esc(b.ident || "----"), brg: b.bearing, dis: b.distance?.toFixed(1), noData: b.bearing === null && src !== "ADF" };
        };
        const radios = s.radios;
        const x = c.xpdrView();
        const leg = s.leg;
        const field = (f) => esc(f?.text ?? "");
        // The controller's test: a failed attitude is not an unusual one, and cannot declutter the display.
        const ua = c.ua, att = !failed.attitude, hdgOk = !failed.heading;
        const glide = c.glide();
        const cdiOk = s.cdiValid && Number.isFinite(s.cdiDots) && !(s.cdiSource === "NAV1" ? failed.nav1 : s.cdiSource === "NAV2" ? failed.nav2 : false);
        const draw = {
            // A failed attitude holds the roll scale level (the last attitude is not shown).
            pitch: att ? s.pitch : 0, roll: att ? s.roll : 0, slip: att ? s.slip * 12 : 0,
            fd: s.fd && att && !ua ? { pitch: s.fd.pitch - s.pitch, roll: s.fd.roll - s.roll } : null,
            ias: s.ias, iasTrend: s.iasTrend, overspeed: s.ias >= (o.vne ?? sr.vne), refIas: afcs?.airspeedRef ?? null, maxspd: !!afcs?.maxspd, tas: s.tas,
            vspeeds: VSPEED_TAGS.filter(([v]) => s.vspeedsOn[v] && o.vspeeds?.[v] !== undefined).map(([v, tag]) => [tag, o.vspeeds[v]]).sort((a, b) => a[1] - b[1]),
            bands: [[20, sr.vso, "#ff0000"], [sr.vso, sr.vfe, "#ffffff"], [sr.vs1, sr.vfe, "#008000", true], [sr.vfe, sr.vno, "#008000"], [sr.vno, sr.vne, YELLOW], [sr.vne, 400, "url(#nxi-barber)"]],
            alt: s.alt, altTrend: s.altTrend, ua, selAlt: s.selectedAlt === null || ua ? null : Math.round(s.selectedAlt),
            baro: ua ? null : u.hpa ? String(Math.round(s.baro * 33.8639)) : s.baro.toFixed(2), baroUnit: u.hpa ? "HPA" : "IN",
            mins: s.minimums === null ? null : { src: "BARO", alt: s.minimums, fill: minFill },
            // PDF 54-55: a green glideslope diamond on a localizer (NO GS without one), a magenta glidepath diamond on a GPS approach
            // with vertical guidance (NO GP after a downgrade past the FAF), none otherwise. The controller decides (glide()).
            vdev: glide ? { letter: "G", ink: glide.kind === "GP" ? MAG : GREEN, ...(glide.dev === null ? { mark: "nogp" } : { dev: glide.dev * 2 }) } : null,
            marker: s.marker || null,
            vs: s.vsi, selVs: vsRef,
            // HSI Track (Layout): the rose follows GPS track in place of heading (PDF 158). With no track, the bug sits under the lubber line.
            // A failed heading turns nothing: the rose stays put (labels off, pfd-draw), the turn trend goes. Inferred from the
            // classic unit (IFH Fig. 7-73); the NXi guide only says heading is flagged.
            hdg: !hdgOk ? 0 : n.hsiTrack && s.track !== undefined ? s.track : s.heading, selHdg: s.headingBug, trk: s.track ?? (hdgOk ? s.heading : 0),
            turn: hdgOk && Number.isFinite(s.turnRate) ? s.turnRate * 6 : 0,
            cdi: {
                src: s.cdiSource === "OFF" ? "" : cdiLabel(s.cdiSource, radios), mode: s.cdiSource === "GPS" ? (s.obs ? "OBS" : s.gpsMode) : "",
                // Invalid deviation, or a failed receiver driving it, takes the CDI off (PDF 76); the course pointer stays.
                crs: s.course, dev: cdiOk ? (32 * Math.max(-2.4, Math.min(2.4, s.cdiDots))) : null, toFrom: cdiOk ? (s.from ? "FROM" : "TO") : null,
                flag: s.susp ? "SUSP" : cdiOk ? undefined : "NO DATA", crsLabel: s.cdiSource === "GPS" ? "DTK" : "CRS",
                xtk: s.cdiSource === "GPS" && cdiOk && Math.abs(s.cdiDots) > 2 && Number.isFinite(s.xtk) ? Math.abs(s.xtk).toFixed(2) : undefined,
            },
            brg1: brg(s.brg1), brg2: brg(s.brg2),
            nav: { failed: [!!failed.nav1, !!failed.nav2],
                stby: [radios.nav1.standby.toFixed(2), radios.nav2.standby.toFixed(2)], act: [radios.nav1.active.toFixed(2), radios.nav2.active.toFixed(2)],
                ident: [esc(radios.nav1.id), esc(radios.nav2.id)], cdi: s.cdiSource === "NAV1" ? 1 : s.cdiSource === "NAV2" ? 2 : 0, tune: u.sel.nav,
            },
            com: { failed: [!!failed.com1, !!failed.com2], act: [radios.com1.active.toFixed(3), radios.com2.active.toFixed(3)], stby: [radios.com1.standby.toFixed(3), radios.com2.standby.toFixed(3)], tune: u.sel.com,
                // The COM MIC transceiver's active is green (PDF 21, 118), COM1 when unset, as on the NXi MFD.
                mic: s.comMic === undefined ? 1 : s.comMic },
            status: {
                // The active leg, and the distance and bearing to its waypoint (Pilot's Guide p.139).
                from: leg?.from ? esc(leg.from) : null, to: leg ? esc(leg.to) : null, dis: leg ? leg.dis.toFixed(1) : "__._", brg: leg ? deg3(leg.brg) : "___°",
                lat: ua ? "" : field(afcs?.lateralActive), latArm: ua ? "" : field(afcs?.lateralArmed), ap: field(afcs?.status),
                vert: ua ? "" : field(afcs?.verticalActive), vertArm: ua ? "" : field(afcs?.verticalArmed),
                // The AFCS's own reference (ALT's held altitude, FLC's speed); VS mode's comes from the selected-VS bug.
                ...(afcs?.verticalReference.text && vsRef === null && !ua ? { vertRef: refParts(esc(afcs.verticalReference.text)) } : {}),
                // The shared AFCS's colors and flashes: a disconnect's AP yellow or red, an armed mode white, a mode change flashing.
                flash: afcs ? { lat: afcs.lateralActive.flash, latArm: afcs.lateralArmed.flash, ap: afcs.status.flash, vert: afcs.verticalActive.flash, vertArm: afcs.verticalArmed.flash } : undefined,
                inks: afcs ? { lat: AFCS_INK[afcs.lateralActive.color], latArm: AFCS_INK[afcs.lateralArmed.color], ap: AFCS_INK[afcs.status.color],
                    vert: AFCS_INK[afcs.verticalActive.color], vertArm: AFCS_INK[afcs.verticalArmed.color] } : undefined,
            },
            oat: Math.round(s.oat),
            xpdr: { code: x.code, mode: x.mode, fill: x.white ? "#ffffff" : GREEN, entry: u.xpdrEdit },
            tmr: hms(c.timerValue()), lcl: hms(c.clock() % 86400, true),
            softkeys: c.softkeys().map((k) => {
                const key = k;
                return { label: esc(key.label), value: key.value, state: key.dim ? "disabled" : key.lit && !key.pill ? "lit" : undefined, pill: key.pill ? (key.lit ? (key.dim ? "dim" : "on") : "off") : undefined,
                    // A new message: the Alerts key reads Message and flashes until pressed (pp.39, 58, 447).
                    flash: key.label === "Message" || undefined };
            }),
            att: failed.attitude ? (c.aligning ? "align" : "fail") : null,
            fail: { ias: failed.airspeed, alt: failed.altitude, vsi: failed.vsi, hdg: failed.heading },
            dme: u.dme ? { src: u.dmeSource, freq: radios[u.dmeSource === "NAV1" ? "nav1" : "nav2"].active.toFixed(2), dis: dmeText(failed[u.dmeSource === "NAV1" ? "nav1" : "nav2"] ? undefined : s.bearings[u.dmeSource]).replace("NM", "") } : null,
            // Option 1 (PDF 91): the arrow points where the wind blows, relative to the nose.
            // Wind relative to the nose needs the heading: NO WIND DATA without it (PDF 84).
            wind: u.wind && s.wind && hdgOk && !ua ? windDraw(u.wind, s.wind, s.heading + s.magVar) : null,
            meters: u.meters && !ua ? { alt: Math.round(s.alt * 0.3048), sel: s.selectedAlt === null ? null : Math.round(s.selectedAlt * 0.3048) } : null,
            popups: [],
        };
        const v = c.insetView();
        // Reversionary mode (PDF 29, 119): the engine strip down the left, OAT right of it, the inset map lower right.
        const rev = s.reversionary;
        if (rev) {
            draw.oatX = 150;
            draw.extra = eisStrip(engineDraw(s.engine), "normal");
        }
        // The inset (Figure 5-1): 242 x 226 at the lower left, or the lower right (314 wide) in reversionary mode.
        const slot = rev ? { x: 710, y: 481, w: 314, h: 226 } : { x: 0, y: 481, w: 242, h: 226 };
        if (n.layout === "inset" && v.on) {
            // Pan mode (joystick push): the map moves under the pointer, with its info bar (as the classic inset).
            const geo = { ...slot, cx: slot.x + slot.w / 2, cy: slot.y + slot.h / 2, px: slot.h / 2 };
            draw.inset = { ...slot, body: this.map(s, v.range, v.dcltr, geo, "NORTH UP", v.pan?.center) + (v.pan && v.info ? panMarkup(v.pan, v.info, geo, 12) : "") };
        }
        // A heading-up map without a heading would be turned wrong: blank inside the rose (inferred, as the rose above).
        if (n.layout === "hsi" && !ua)
            draw.hsiMap = { body: !hdgOk ? "" : this.map({ ...s, heading: draw.hdg }, v.range, v.dcltr, { x: 284.5, y: 466, w: 351, h: 351, cx: 460, cy: 641.5, px: 175.5 }, "HDG UP"), range: rangeParts(v.range) };
        const w = c.windowView(), f = c.fplView();
        const popup = w ? this.windowPopup(w) : f ? this.fplPopup(f) : null;
        if (popup)
            draw.popups.push(popup);
        if ((s.wind === null || !hdgOk) && u.wind && !ua)
            draw.extra = (draw.extra ?? "") + t(289, 489, "NO WIND DATA", 14, "#ffffff", "middle");
        if (afcs?.alert.text)
            draw.top = `<rect x="155" y="58" width="85" height="20" rx="3" fill="#000000" stroke="#ffffff"/>` + t(197.5, 74, esc(afcs.alert.text), 16, AFCS_INK[afcs.alert.color], "middle", afcs.alert.flash ? FLASH : "");
        return draw;
    }
    map(s, range, dcltr, m, orientation = "NORTH UP", center) {
        const md = { ...s, range, orientation, center };
        if (orientation !== "NORTH UP")
            return drawNxiMap(md, m, dcltr);
        // The inset's indicators (Figure 5-1): the orientation at the top left, the range box under it (text 13), the north arrow below.
        const [r, u] = rangeParts(range);
        return drawNxiMap(md, m, dcltr) + mapBox(m.x + 3, m.y + 3, "NORTH UP", "", 13) + mapBox(m.x + 3, m.y + 22, r, u, 13) + northArrow(m.x + 16, m.y + 56, 26);
    }
    fplPopup(f) {
        // The plan's origin and destination with the DTK and DIS headers, a rule, then five rows 29 tall. The cursor (on as the
        // window opens, pp.203, 210) highlights the selected identifier and the list follows it; the arrow marks the active leg.
        const top = firstRow(f.sel ?? f.active, f.rows.length, 5);
        const body = t(753, 540, esc(f.name), 20, CYAN) + t(881, 540, "DTK", 14) + t(961, 540, "DIS", 14) + popDivider(X + 4, R - 4, 548) +
            f.rows.slice(top, top + 5).map((r, i) => {
                const y = 573 + i * 29, act = top + i === f.active, ink = act ? MAG : CYAN, flown = top + i < f.active, val = act ? MAG : flown ? LGRAY : NEAR_WHITE;
                return (top + i === f.sel ? hiText(736, y, blanks(esc(r.ID)), 20, "start", fontW(r.ID, 20)) : t(736, y, blanks(esc(r.ID)), 20, ink)) + t(931, y, blanks(r.DTK || ""), 20, val, "end") + t(1011, y, blanks((r.DIS || "").toUpperCase()), 20, val, "end") +
                    (act ? `<path d="M733 ${y - 7}l-9 -6v12Z" fill="${MAG}"/>` : "");
            }).join("") + (f.rows.length > 5 ? scrollBar(1014, 552, 704, top / f.rows.length, Math.min(1, (top + 5) / f.rows.length)) : "");
        return { title: "Flight Plan", body };
    }
    // The open window as an NXi popup in the lower right.
    windowPopup(w) {
        const s = this.c.state;
        switch (w.kind) {
            case "ENTRY": {
                // Waypoint Information (pp.209-210): the identifier being spelled, its name and city, bearing and distance from the
                // aircraft, its position; turned left first, the waypoint list in its place. The NXi MFD's window, in the PFD's slot.
                if (w.sub.open) {
                    const top = firstRow(w.sub.sel, w.sub.items.length, 5), title = ["Flight Plan", "Nearest", "Recent", "User", "Airway"][w.sub.type] ?? "";
                    return { title: "Waypoint Information", body: (w.sub.onList ? t(864, 542, title, 18, NEAR_WHITE, "middle") : hiText(864, 542, title, 18, "middle")) + popDivider(X + 4, R - 4, 552) +
                            (w.sub.items.length ? w.sub.items.slice(top, top + 5).map((id, i) => w.sub.onList && top + i === w.sub.sel ? hiText(L, 576 + i * 24, esc(id), 18) : t(L, 576 + i * 24, esc(id), 18, CYAN)).join("")
                                : t(L, 576, "NONE", 18, NEAR_WHITE)) };
                }
                const e = w.entry, p = w.point, ch = e.value[e.cursor] ?? "_", before = e.value.slice(0, e.cursor);
                const id = e.editing ? t(L, 542, esc(before), 20, CYAN) + hiText(L + fontW(before, 20), 542, esc(ch), 20) + t(L + fontW(before + ch, 20) + 2, 542, blanks(esc(e.value.slice(e.cursor + 1))), 20, CYAN)
                    : hiText(L, 542, blanks(esc(p?.id ?? "_____")), 20, "start", fontW(p?.id ?? "_____", 20));
                const leg = w.leg;
                return { title: "Waypoint Information", body: id + t(L, 566, esc(p ? w.airport?.name ?? p.name ?? p.id : ""), 16, CYAN) + t(L, 588, esc(p ? w.airport?.city ?? p.city ?? "" : ""), 16, CYAN) +
                        popDivider(X + 4, R - 4, 598) + t(L, 622, "BRG", 14, LGRAY) + t(L + 40, 622, leg ? deg3(leg.brg - s.magVar) : blanks("___°"), 18, NEAR_WHITE) +
                        t(880, 622, "DIS", 14, LGRAY) + valUnit(1005, 622, leg ? leg.dist.toFixed(1) : blanks("__._"), 18, "NM", 13, NEAR_WHITE) +
                        (p ? t(L, 646, latLon(p.lat, "N", "S"), 16, NEAR_WHITE) + t(1005, 646, latLon(p.lon, "E", "W"), 16, NEAR_WHITE, "end") : "") +
                        t(864, 690, 'Press "ENT" to accept', 16, NEAR_WHITE, "middle") };
            }
            case "NRST": {
                const sel = w.list[w.cursor]?.a;
                // ENT on an airport (PDF 59): its details, with Back to return to the list.
                if (w.info && sel)
                    return { title: "Airport Information", body: t(L, 548, esc(sel.id), 20, CYAN) + mapAirport(800, 542) + t(1005, 548, "Public", 16, NEAR_WHITE, "end") +
                            t(L, 574, esc(sel.name.toUpperCase().slice(0, 34)), 16, NEAR_WHITE) + t(L, 598, esc(sel.city ?? ""), 16, NEAR_WHITE) + popDivider(X + 4, R - 4, 610) +
                            t(L, 634, "ELEV", 14, LGRAY) + valUnit(1005, 634, Math.round(sel.elev), 18, "FT", 13, NEAR_WHITE) +
                            t(L, 658, latLon(sel.lat, "N", "S"), 16, NEAR_WHITE) + t(1005, 658, latLon(sel.lon, "E", "W"), 16, NEAR_WHITE, "end") + button(L, 672, 70, 26, "Back", { cursor: true }) };
                if (!w.list.length)
                    return { title: "Nearest Airports", body: t(X + 155, 600, "None Within 200NM", 18, NEAR_WHITE, "middle") };
                const top = firstRow(w.cursor, w.list.length, 3);
                const body = w.list.slice(top, top + 3).map((r, i) => {
                    const y = 540 + i * 58, a = r.a, cur = top + i === w.cursor;
                    const freq = a.freqs.find((q) => /TWR|TOWER/i.test(q.use)) ?? a.freqs[0];
                    const rwy = Math.max(0, ...a.runways.map((q) => q.length ?? 0));
                    const appr = a.approaches.some((p) => /^ILS/.test(p)) ? "ILS" : a.approaches.some((p) => /RNAV|GPS/.test(p)) ? "RNAV" : a.approaches.length ? "VOR" : "VFR";
                    return (i ? popDivider(X + 4, R - 14, y - 23) : "") + (cur ? hiText(L, y, esc(a.id), 20) : t(L, y, esc(a.id), 20, CYAN)) + mapAirport(788, y - 7) +
                        t(856, y, deg3(r.brg), 20, NEAR_WHITE, "end") + valUnit(930, y, r.dist.toFixed(1), 20, "NM", 14, NEAR_WHITE) + t(940, y, appr, 16, NEAR_WHITE) +
                        (freq ? t(L, y + 29, esc(freq.use.toUpperCase().slice(0, 10)), 14, NEAR_WHITE) + t(858, y + 29, esc(freq.freq), 20, CYAN, "end") : "") +
                        (rwy ? t(868, y + 29, "RWY", 14, NEAR_WHITE) + valUnit(1000, y + 29, rwy, 20, "FT", 14, NEAR_WHITE) : "");
                }).join("") + scrollBar(1011, 522, 704, top / w.list.length, Math.min(1, (top + 3) / w.list.length));
                return { title: "Nearest Airports", body };
            }
            case "TMR/REF": {
                // No title strip: the window is x 708 to 1024, y 481 to 707, its rows straight from the top.
                const cur = (f, x, y, s2, size = 18, anchor = "start") => w.field === f ? hiText(x, y, s2, size, anchor) : t(x, y, s2, size, CYAN, anchor);
                const o = this.options.vspeeds ?? {};
                const rows = VSPEED_TAGS.filter(([v]) => o[v] !== undefined).map(([v], i) => {
                    const y = 539 + i * 20, name = v === "Vglide" ? "Vg" : v;
                    return t(716, y, name, 16, NEAR_WHITE) + valUnit(922, y, o[v], 18, "KT", 14, CYAN) + cur(v, 1000, y, s.vspeedsOn[v] ? "On" : "Off", 16, "end");
                }).join("");
                const rule = (y) => `<rect x="713" y="${y}" width="288" height="2" fill="#646464"/>`;
                const body = t(716, 506, "Timer", 18, "#969696") + cur("time", 871, 506, hms(w.time), 18, "end") + cur("dir", 876, 506, w.up ? "Up" : "Dn") +
                    button(916, 491, 82, 22, w.action === "START?" ? "Start?" : w.action === "STOP?" ? "Stop?" : "Reset?", { cursor: w.field === "action" }) +
                    rule(519) + rows + rule(609) +
                    t(716, 629, "MINS", 18, NEAR_WHITE) + cur("minimums", 908, 629, s.minimums === null ? "Off" : "BARO", 18, "end") +
                    (s.minimums === null ? "" : w.field === "minalt" ? hiText(1008, 629, `${s.minimums}FT`, 18, "end") : valUnit(1008, 629, s.minimums, 18, "FT", 12, CYAN));
                return { title: "", x: 708, y: 481, w: 316, h: 226, body };
            }
            case "DME": {
                // ADF: active green, the swap arrow, standby (the cursor's when on it); its mode and volume under it; then DME.
                const adf = s.radios.adf, khz = (f) => f.toFixed(1), lab = (x, y, s2, anchor = "start") => t(x, y, s2, 14, "#ffffff", anchor);
                const swapArrow = `<path d="M861 537H886M861 537l5 -4M861 537l5 4M886 537l-5 -4M886 537l-5 4" fill="none" stroke="${CYAN}" stroke-width="2"/>`;
                return { title: "ADF/DME TUNING", body: lab(716, 543, "ADF") +
                        (adf ? t(796, 543, khz(adf.active), 20, GREEN) + swapArrow + (w.field === "adf" ? hiText(896, 543, khz(adf.standby), 16) : t(896, 543, khz(adf.standby), 16, NEAR_WHITE))
                            : t(796, 543, blanks("___._"), 20, DIS_GRAY)) +
                        lab(826, 567, "MODE", "end") + t(916, 567, "ADF", 18, CYAN, "end") + lab(951, 567, "VOL", "end") + t(991, 567, "100%", 16, CYAN, "end") +
                        popDivider(X + 4, R - 4, 578) + lab(716, 603, "DME") + lab(796, 603, "MODE") +
                        (w.field === "dme" ? hiText(851, 603, w.source, 18) : t(851, 603, w.source, 18, CYAN)) + popDivider(X + 4, R - 4, 615) };
            }
            case "SETUP":
                // shortcut: brightness is not modeled, so both rows stay on Auto.
                // 110 high: the window starts at 598, its title strip ends at 626.
                return { title: "PFD Setup Menu", h: 110, body: t(L + 14, 650, "PFD Display", 18, CYAN) + hiText(885, 650, "Auto", 20, "middle") +
                        t(L + 14, 680, "MFD Display", 18, CYAN) + t(885, 680, "Auto", 20, CYAN, "middle") };
            case "DTO": {
                const id = w.id ?? "_____";
                const body = (w.act ? t(L, 540, blanks(esc(id)), 18, CYAN) : hiText(L, 540, blanks(esc(id)), 18)) + t(797, 540, esc(w.city), 18, CYAN) +
                    t(L, 563, esc(w.name), 18, CYAN) + popDivider(X + 4, R - 4, 575) +
                    // ALT and Offset in columns 185 and 115 wide, each value 4 after its label; MSL after an airport's altitude.
                    t(L, 598, "ALT", 14, LGRAY) + t(L + 28, 598, `${blanks("_____")}FT`, 14, CYAN) + (s.airports.some((a) => a.id === w.id) ? t(L + 28 + fontW("_____FT", 14) + 9, 598, "MSL", 14, CYAN) : "") +
                    t(L + 185, 598, "Offset", 14, LGRAY) + t(L + 230, 598, "+0NM", 14, CYAN) +
                    popDivider(X + 4, R - 4, 610) +
                    t(L, 633, "BRG", 13.5, "#b7b7b7") + t(758, 633, w.crs === null ? blanks("___°") : deg3(w.crs), 18, NEAR_WHITE) + t(880, 633, "DIS", 13.5, "#b7b7b7") +
                    valUnit(1005, 633, w.dis === null ? blanks("__._") : w.dis.toFixed(1), 18, "NM", 13, NEAR_WHITE) +
                    t(L, 657, "CRS", 13.5, "#b7b7b7") + t(758, 657, w.crs === null ? blanks("___°") : deg3(w.crs), 18, CYAN) +
                    button(L, 672, 92, 26, "Activate?", { size: 18, cursor: w.act }) + button(953, 672, 56, 26, "Hold?", { size: 18 });
                return { title: "Direct To", body };
            }
            case "PROC":
                if (w.view === "menu")
                    return { title: "Procedures", body: w.items.map((m, i) => {
                            const y = 536 + i * 24, label = esc(procLabel(m.label));
                            return i === w.item ? hiText(714, y, label, 18) : t(714, y, label, 18, m.enabled ? CYAN : "#464646");
                        }).join("") };
                if (w.view === "ask")
                    return { title: "Not Approved For GPS", body: t(L, 548, "GPS guidance is for monitoring only.", 16, NEAR_WHITE) +
                            t(L, 576, esc(w.question), 16, NEAR_WHITE) + button(760, 640, 70, 26, "Yes", { cursor: w.yes }) + button(890, 640, 70, 26, "No", { cursor: !w.yes }) };
                {
                    const g = w.grp, row = (y, label, value, on) => t(L, y, label, 14, LGRAY) + (on ? hiText(1005, y, esc(value), 16, "end") : t(1005, y, esc(value), 16, CYAN, "end"));
                    let y = 540, body = (g === "APT" ? hiText(L, y, blanks(esc(w.airport ?? "____")), 18) : t(L, y, blanks(esc(w.airport ?? "____")), 18, CYAN)) + t(L + 70, y, esc(w.name ?? ""), 14, NEAR_WHITE);
                    const name = { APR: "Approach", SID: "Departure", STAR: "Arrival" }[w.proc];
                    const rows = [[name, w.procedure ?? "None", g === "APR" && w.any]];
                    const trans = ["Transition", w.trans, g === "TRANS"], rwy = ["Runway", w.rwy, g === "RWY"];
                    if (w.proc === "SID")
                        rows.push(rwy, trans);
                    else if (w.proc === "STAR")
                        rows.push(trans, rwy);
                    else
                        rows.push(trans, ["MINS", w.baro === null ? "Off" : `BARO ${w.baro}FT`, g === "MIN" || g === "MINALT"]);
                    for (const r of rows)
                        body += row((y += 24), ...r);
                    body += button(L, 676, 80, 24, "Load?", { cursor: g === "LOAD" }) + (w.proc === "APR" ? button(925, 676, 80, 24, "Activate?", { cursor: g === "ACTIVATE" }) : "");
                    return { title: `Select ${name}`, body };
                }
            case "MENU": {
                // A gray panel over the popup: its own gray title, then an Options group box with three rows of 24.
                const top = firstRow(w.cursor, w.options.length, 3);
                const rows = w.options.length ? w.options.slice(top, top + 3).map((m, i) => {
                    const y = 600 + i * 24;
                    return top + i === w.cursor ? hiText(724, y, esc(m.label), 16) : t(724, y, esc(m.label), 16, m.enabled ? CYAN : "#464646");
                }).join("")
                    : t(724, 600, "No Options", 16, NEAR_WHITE);
                const body = `<rect x="714" y="490" width="306" height="194" rx="10" fill="#323232" stroke="#969696" stroke-width="4"/>` +
                    t(867, 538, "Page Menu", 16, "#828282", "middle") +
                    groupBox({ x: 717, y: 572, w: 300, h: 96, title: "Options", body: rows + (w.options.length > 3 ? scrollBar(1009, 580, 660, top / w.options.length, (top + 3) / w.options.length) : "") });
                // The popup is the panel's size, so only the panel's frame shows.
                return { title: "", x: 712, y: 488, w: 310, h: 198, body };
            }
            case "TOOL": {
                let title = "", y = 520, body = "";
                for (const r of w.rows) {
                    if (r.title) {
                        title = r.label;
                        continue;
                    }
                    y += 22;
                    const ink = r.dim ? DIS_GRAY : NEAR_WHITE;
                    // The model's YES and NO answers read OK and Cancel on the NXi (pp.203-206), as the NXi MFD's questions.
                    const label = esc({ YES: "OK", NO: "Cancel" }[r.label] ?? r.label);
                    body += r.value === undefined ? (r.cur ? hiText(L, y, label, 16) : t(L, y, label, 16, ink))
                        : t(L, y, esc(r.label), 16, LGRAY) + (r.cur ? hiText(1005, y, esc(r.value), 16, "end") : t(1005, y, esc(r.value), 16, CYAN, "end"));
                }
                return { title: title || "Page Menu", body };
            }
            case "ALERTS":
                // The controller's wrapped lines, eight from the large FMS knob's scroll position.
                return { title: "Alerts", body: w.alerts.length ? w.alerts.map((a, i) => t(L, 540 + i * 21, esc(a), 16, NEAR_WHITE)).join("")
                        : t(X + 155, 600, "No Alerts", 16, NEAR_WHITE, "middle") };
        }
    }
}
/** The wind box's values for option `opt` from the wind (true, from) and the true heading. A calm holds the arrows still. */
export function windDraw(opt, w, trueHdg) {
    const a = w.speed < 1 ? 0 : ((w.direction - trueHdg) * Math.PI) / 180;
    return { opt, rel: Math.round(w.speed < 1 ? 180 : w.direction + 180 - trueHdg), spd: Math.round(w.speed), dir: w.direction, head: w.speed * Math.cos(a), cross: w.speed * Math.sin(a) };
}
/** The map range as the range box shows it: number and unit. */
function rangeParts(r) {
    const m = rangeLabel(r).match(/^([\d.]+)(\w+)$/);
    return m ? [m[1], m[2].toUpperCase()] : [rangeLabel(r), ""];
}
