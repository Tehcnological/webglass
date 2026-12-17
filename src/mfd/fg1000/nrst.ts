// FG1000's drawing of the NRST pages: Nasal/MFDPages/NearestAirports, NearestVOR, NearestNDB, NearestIntersections and
// NearestFrequencies (Copyright 2018 Stuart Buchanan), ported to TypeScript under GPL-2.0-or-later, and NRST - NEAREST
// USER WPTS in the approach window's style beside the navigation map (FG1000 has no such page or SVG).
import { latLon } from "../../nav.js";
import { firstRow } from "../../ui-model.js";
import { ListView } from "../../ui.js";
import { PageDraw, PanelDraw, type MfdDraw } from "./page.js";
import { brg, dis, navFreq, sidePanel, type PanelRow } from "./panel.js";
import type { NearestAirportsPage, NearestFrequenciesPage, NearestNavPage, NearestUserPage } from "../nrst.js";

export class NearestAirportsDraw extends PageDraw<NearestAirportsPage> {
  private apts = new ListView(this.p, ["Arrow", "ID", "CRS", "DST"], 5, "ID", true, { trough: "AirportScrollBar", thumb: "AirportScroll" });
  private freqs = new ListView(this.p, ["FreqLabel", "Freq"], 3, "Freq", false, { trough: "FreqScrollBar", thumb: "FreqScroll" });
  private apprs = new ListView(this.p, ["Approach"], 3, "Approach", false, { trough: "ApproachScrollBar", thumb: "ApproachScroll" });

  draw() {
    const v = this.model.view();
    const hl = this.d.hl;
    this.apts.draw(v.list.map((n) => ({ ID: n.item.id, CRS: brg(n.brg), DST: dis(n.dist) })), v.crsr && v.grp === "APT", hl, { sel: v.sel });
    const a = v.apt;
    this.p.text("Name", a ? a.name.toUpperCase() : "NONE WITHIN 200NM");
    this.p.text("Alt", a ? `${Math.round(a.elev)}ft` : "");
    const r = a?.runways[v.rwy];
    this.p.text("RunwayID", r?.id ?? "");
    this.p.text("RunwayDimensions", r ? `${r.length}ft x ${r.width}ft` : "");
    this.p.text("RunwaySurface", r?.surface ?? "");
    this.p.show("RunwayIDLeft", v.rwy > 0);
    this.p.show("RunwayIDRight", !!a && v.rwy < a.runways.length - 1);
    hl.set(this.p.el("RunwayID"), v.crsr && v.grp === "RNWY" && !!r);
    this.freqs.draw(v.freqs, v.crsr && v.grp === "FREQ", hl, { sel: v.freqSel });
    this.apprs.draw(v.approaches.map((n) => ({ Approach: n })), v.crsr && v.grp === "APR", hl, { sel: v.aprSel });
  }
}

export class NearestNavDraw extends PageDraw<NearestNavPage> {
  private list = new ListView(this.p, ["Arrow", "ID", "CRS", "DST"], 11, "ID", true, { trough: "ScrollTrough", thumb: "ScrollThumb" });

  draw() {
    const v = this.model.view();
    const hl = this.d.hl;
    this.list.draw(v.items.map((n) => ({ ID: n.item.id, CRS: brg(n.brg), DST: dis(n.dist) })), v.crsr && v.grp === "LIST", hl, { sel: v.sel });
    const p = v.point;
    this.p.text("Name", p ? (p.name ?? "").toUpperCase() : "NONE WITHIN 200NM");
    // The intersection page has no name field: with none in range its first information line says so (Nav III p.175).
    this.p.text("Lat", p ? latLon(p.lat, "N", "S") : v.type === "FIX" ? "NONE WITHIN 200NM" : "");
    this.p.text("Lon", p ? latLon(p.lon, "E", "W") : "");
    this.p.text("Freq", p?.freq ? (v.type === "VOR" ? navFreq(p.freq) : p.freq) : "");
    hl.set(this.p.el("Freq"), v.crsr && v.grp === "FREQ" && !!p?.freq);
    if (v.type === "FIX") {
      // The nearest VOR, and the fix's radial and distance from it.
      const r = v.radial;
      this.p.text("VORID", r?.vor.id ?? "");
      this.p.text("VORFreq", r ? navFreq(r.vor.freq) : "");
      this.p.text("VORCRS", r ? brg(r.brg) : "");
      this.p.text("VORDST", r ? dis(r.dist) : "");
    }
  }
}

export class NearestFrequenciesDraw extends PageDraw<NearestFrequenciesPage> {
  private wx = new ListView(this.p, ["WXID", "WXType", "WXFreq"], 8, "WXFreq", false, { trough: "ScrollTrough", thumb: "ScrollThumb" });

  draw() {
    const v = this.model.view();
    const hl = this.d.hl;
    for (const type of ["ARTCC", "FSS"] as const) {
      const f = v[type];
      this.p.text(`${type}Name`, f?.item.name ?? "");
      this.p.text(`${type}BRG`, brg(f?.brg));
      this.p.text(`${type}DIS`, dis(f?.dist));
      for (let i = 0; i < 3; i++) {
        this.p.text(`${type}Freq${i}`, f?.freqs[i] ? Number(f.freqs[i]).toFixed(3) : "");
        hl.set(this.p.el(`${type}Freq${i}`), v.crsr && v.grp === type && v.sel[type] === i && !!f?.freqs[i]);
      }
    }
    this.wx.draw(v.wx.map((n) => ({ WXID: n.item.id, WXType: n.item.name, WXFreq: Number(n.item.freq).toFixed(3) })), v.crsr && v.grp === "WX", hl, { sel: v.wxSel });
  }
}

const NRST_USER_ROWS = 15;

export class NearestUserDraw extends PanelDraw<NearestUserPage> {
  private drawn = "";

  constructor(d: MfdDraw, model: NearestUserPage, screen: SVGGElement, after: Element) {
    super(d, model, screen, after);
  }

  draw() {
    const v = this.model.view();
    const items = v.items;
    const top = firstRow(v.sel, items.length, NRST_USER_ROWS);
    const rows: PanelRow[] = items.slice(top, top + NRST_USER_ROWS).map((n, i) => ({
      label: n.item.id, mid: brg(n.brg), value: dis(n.dist), color: "#ffffff", cur: v.crsr && top + i === v.sel ? "label" : undefined,
    }));
    const p = items[v.sel]?.item;
    this.drawn = sidePanel(this.g, [
      { title: "USER WAYPOINTS", rows: rows.length ? rows : [{ label: "NONE WITHIN 200NM" }] },
      { title: "LOCATION", rows: [{ label: "LAT", value: p ? latLon(p.lat, "N", "S") : "" }, { label: "LON", value: p ? latLon(p.lon, "E", "W") : "" }] },
    ], this.drawn);
  }
}
