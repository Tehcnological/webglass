// Published procedure geometry on the maps: RF and AF arcs and distance-coded holds drawn as OpenFlightNav Schema v2 gives
// them, and nothing drawn for a leg the FAA does not define (a CA or a procedure turn). Legs are the FAA's, cycle 2613.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { importOpenFlightNavProcedures, parseCifp } from "../dist/navdata.js";
import { approachPatch, asWaypoint, holdAtWaypoint, legLine, procedurePoints } from "../dist/nav.js";
import { drawNxiMap } from "../dist/nxi/map-draw.js";

const data = JSON.parse(readFileSync(new URL("../demo/faa-2613.json", import.meta.url), "utf8"));
const at = (id) => data.airports.find((a) => a.airport.id === id);
const proc = (id, name) => importOpenFlightNavProcedures(at(id).bundle).find((p) => p.name === name);
const nm = (a, b) => Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos((a.lat * Math.PI) / 180)) * 60;
const M = { x: 0, y: 0, w: 600, h: 600, cx: 300, cy: 300, px: 300 };
const map = (o) => ({ heading: 0, lat: 38.87, lon: -77.04, range: 10, orientation: "NORTH UP", points: [], airspaces: [], route: [], activeLeg: -1, ...o });
const curves = (svg) => [...svg.matchAll(/<path d="([^"]*)" fill="none" stroke="(#\w+)"/g)].filter((m) => m[1].split("L").length > 4);

test("KDCA RNAV (RNP) Z RWY 19: each RF leg curves between its fixes at the published radius", () => {
  const bundle = at("KDCA").bundle.procedures.find((p) => p.proc_id === "H19-Z");
  const pts = procedurePoints(proc("KDCA", "RNAV (RNP) Z RWY 19"), "VECTORS");
  const rf = bundle.common.filter((l) => l.path_term === "RF");
  assert.deepEqual(pts.filter((p) => p.arc).map((p) => p.id), rf.map((l) => l.fix_ident));
  assert.deepEqual(rf.map((l) => l.fix_ident), ["FONVI", "JUBOL", "FIROP"]);
  for (const leg of rf) {
    const i = pts.findIndex((p) => p.id === leg.fix_ident), line = legLine(pts[i - 1], pts[i]);
    assert.ok(nm(line[0], pts[i - 1]) < 0.01 && nm(line.at(-1), pts[i]) < 0.01, `${leg.fix_ident} joins its fixes`);
    // The circle through the arc's two ends and a point between them (r = abc / 4K), not the exporter's own center.
    const [a, m, b] = [line[0], line[line.length >> 1], line.at(-1)], [ab, am, mb] = [nm(a, b), nm(a, m), nm(m, b)], h = (ab + am + mb) / 2;
    const r = (ab * am * mb) / (4 * Math.sqrt(h * (h - ab) * (h - am) * (h - mb))), published = leg.parameters.published_radius_m / 1852;
    assert.ok(Math.abs(r - published) / published < 0.03, `${leg.fix_ident}: radius ${r.toFixed(2)} nm, published ${published.toFixed(2)}`);
  }
});

test("KHLN ILS Z RWY 27: the DME arc keeps its distance from the VOR", () => {
  const pts = procedurePoints(proc("KHLN", "ILS Z RWY 27"), "CUSDA"), hln = at("KHLN").points.find((p) => p.id === "HLN");
  const arcs = pts.filter((p) => p.arc);
  assert.deepEqual(arcs.map((p) => p.id), ["ZIMUM", "DOOKR"]);
  const d = arcs.flatMap((p) => legLine(pts[pts.indexOf(p) - 1], p)).map((q) => nm(q, hln));
  assert.ok(Math.max(...d) - Math.min(...d) < 0.15, `${Math.min(...d)} to ${Math.max(...d)} nm`);
});

test("only the published leg curves: a direct-to, an inserted waypoint or a removed fix goes straight", () => {
  const pts = procedurePoints(proc("KDCA", "RNAV (RNP) Z RWY 19"), "VECTORS"), i = pts.findIndex((p) => p.id === "FIROP");
  const here = { lat: pts[i - 1].lat, lon: pts[i - 1].lon }; // a direct-to pressed right at the arc's start is still direct
  assert.deepEqual(legLine(pts[i - 2], pts[i]), [pts[i - 2], pts[i]]);
  assert.equal(curves(drawNxiMap(map({ route: pts, activeLeg: i }), M)).filter((m) => m[2] === "#ff00ff").length, 1);
  assert.equal(curves(drawNxiMap(map({ route: pts, activeLeg: i, directFrom: here }), M)).filter((m) => m[2] === "#ff00ff").length, 0);
  const bad = (coordinates) => importOpenFlightNavProcedures({ contract: "openflightnav.webglass_procedures.v1", procedures: [{ airport_id: "KX", proc_type: "STAR", proc_id: "X1", runways: {}, transitions: {}, missed: [],
    common: [{ path_term: "RF", fix_ident: "A", lat: 1, lon: 1, alt1_ft: null, geom_status: "RESOLVED", geometry: { type: "LineString", coordinates } }] }] })[0].legs[0].geometry;
  assert.deepEqual([undefined, [], [[1, 1]], [[1, 1], ["x", 2]]].map(bad), [null, null, null, null], "geometry the maps cannot draw is left out");
  assert.ok(!("arc" in asWaypoint(pts[i])) && !("holding" in asWaypoint(pts.at(-1))));
});

test("a published hold draws once, at its fix, until the pilot enters one there", () => {
  const pts = procedurePoints(proc("KDCA", "RNAV (RNP) Z RWY 19"), "VECTORS"), last = pts.at(-1);
  assert.equal(last.id, "BADDN");
  assert.deepEqual(pts.filter((p) => p.holding).map((p) => p.id), ["BADDN"]);
  assert.ok(nm({ lat: last.holding[0][1], lon: last.holding[0][0] }, last) < 0.01);
  const s = { points: [], airports: [], vtf: false, ...approachPatch([], pts, "activate", last) };
  const count = (route) => curves(drawNxiMap(map({ route, activeLeg: 0 }), M)).length;
  const own = holdAtWaypoint(s, s.route.length - 1, { course: 354, turn: "R", time: 1 }).route;
  assert.equal(count(pts) - count(own), 1);
});

test("legs the FAA does not define add no waypoint and no line", () => {
  const p = proc("KPRC", "VOR/DME RWY 12"); // DRK transition: a procedure turn; the missed approach climbs first
  assert.deepEqual(p.conditionalLegs.map((l) => [l.section, l.type, l.geometry]), [["missed", "CA", null]]);
  const pts = procedurePoints(p, "DRK");
  assert.ok(pts.every((q) => Number.isFinite(q.lat) && q.id && !q.arc && !q.holding), "PI and the timed hold have no published track");
  const published = new Set(at("KPRC").bundle.procedures.flatMap((x) => [x.common, x.missed, ...Object.values(x.transitions)].flat()).map((l) => l.fix_ident));
  assert.ok(pts.every((q) => published.has(q.id)));
});

// parseCifp and the import above, compared over the whole cycle, found these. Records: FAACIFP18, cycle 2613, unchanged.
const CIFP = `
SUSAD        GTH   K4011450 DLW                    GTH N33464180W100201031E0046019411     NARGUTHRIE                       253602605
SUSAP 06FAK7A        0     070YHN26542935W080194229W005000028         1800018000P    MNAR    WILLIAM P GWINN               796591105
SUSAP 06FAK7ECLMNT35ALL   010CLMNTK EA0E       IF                                 B 110000900018000250                     796722607
SUSAP 06FAK7ECLMNT35ALL   020MAZELK7EA0E       TF                                                                          796732607
SUSAP 06FAK7ECLMNT35ALL   030FRWAYK7EA0E       TF                                   04000                                  796742607
SUSAP 06FAK7ECLMNT35ALL   040AMILAK7EA0EY      TF                                   04000                                  796752607
SUSAP 06FAK7ECLMNT35ALL   05006FA K7PA0AE      VM                     2700                                                 796762607
SUSAP 3F6 K4CGUTWO K40    W     N33562181W100165489                       E0046     NAR           GUTWO                    900842605
SUSAP 3F6 K4FR36   AGTH   010GTH  K4D 0VE AR   HF                     01070040    + 03600     18000                 B PS   900851907
SUSAP 3F6 K4FR36   R      010GTH  K4D 0V  I    IF                                 + 03600     18000                 B PS   900861907
SUSAP 3F6 K4FR36   R      020GUTWOK4PC1E  F 010TF                                 + 03500                 RW36  K4PGB PS   900872510
SUSAP 3F6 K4FR36   R      020GUTWOK4PC2WN          N          ALNAV                                                   PS   900881907
SUSAP 3F6 K4FR36   R      030RW36 K4PG0GY M 031TF                                   01900             -300          B PS   900892510
SUSAP 3F6 K4FR36   R      040         0  M     CA                     3550        + 02260                           B PS   900901907
SUSAP 3F6 K4FR36   R      050GTH  K4D 0VY  R010DF                                 + 03600                           B PS   900911907
SUSAP 3F6 K4FR36   R      060GTH  K4D 0VE  R   HM                     01070040    + 03600                           B PS   900921907
SUSAP 3F6 K4GRW36    0031863550 N34012376W100165521         +0536101850000050050R                                          900941907
SUSAEAENRT   AMILA K70    W     N26564890W080030461                       W0076     NAR           AMILA                    277472605
SUSAEAENRT   CLMNT K 0    W     N27123469W079494541                       W0077     NAR           CLMNT                    316522605
SUSAEAENRT   FRWAY K70    W     N26570804W079585671                       W0076     NAR           FRWAY                    358062605
SUSAEAENRT   MAZEL K70    W     N27013365W079561898                       W0076     NAR           MAZEL                    441772504`;

test("CIFP: a fix at a DME with no VOR (GTH) keeps its leg", () => {
  const [rnav] = parseCifp(CIFP).filter((p) => p[0] === "3F6");
  assert.deepEqual(rnav[2].GTH.map((l) => l.slice(0, 5)), [["GTH", 33.77828, -100.3362, "HF", "3600+"]]);
  assert.deepEqual(rnav[3].map((l) => l[0]), ["GTH", "GUTWO", "RW36", "GTH", "GTH"]);
});

test("a vector leg's reference fix is no waypoint, in either import (06FA CLMNT THREE ends in heading 270, vectors)", () => {
  const star = parseCifp(CIFP).find((p) => p[0] === "06FA");
  assert.deepEqual(star[3].map((l) => l[0]), ["CLMNT", "MAZEL", "FRWAY", "AMILA"]);
  const leg = (path_term, fix_ident, lat, lon) => ({ seq_no: 10, path_term, fix_ident, lat, lon, role: null, alt_desc: null, alt1_ft: null, alt2_ft: null, geom_status: "CONDITIONAL", geometry: null, parameters: {} });
  const bundle = (proc_type, common, transitions = {}) => ({ contract: "openflightnav.webglass_procedures.v1", procedures: [{ airport_id: "06FA", proc_type, proc_id: "CLMNT3", runways: {}, transitions, common, missed: [] }] });
  const [p] = importOpenFlightNavProcedures(bundle("STAR", [leg("TF", "AMILA", 26.8, -80.4), leg("VM", "06FA", 26.90815, -80.32897)]));
  assert.deepEqual([p.legs.map((l) => l.fix), p.conditionalLegs.map((l) => [l.type, l.fix])], [["AMILA"], [["VM", "06FA"]]]);
  // KSHD SNDOA3 off runway 05: heading 060, then the MOL 036 radial. MOL is behind the aircraft and never flown to.
  const [sid] = importOpenFlightNavProcedures(bundle("SID", [leg("VI", null, null, null), leg("FM", "MOL", 37.9, -79.1), leg("DF", "SNDOA", 38.4, -78.6)], { OUT: [leg("IF", "06FA", 26.90815, -80.32897), leg("TF", "NEXTT", 39, -78)] }));
  assert.deepEqual([sid.legs.map((l) => l.fix), sid.transitions.OUT.map((l) => l.fix)], [["SNDOA"], ["NEXTT"]], "nor the departure airport again");
  // An approach the FAA gives transitions for but no final legs is not offered, as in parseCifp.
  assert.deepEqual(importOpenFlightNavProcedures(bundle("IAP", [], { PVD: [leg("IF", "PVD", 41.7, -71.4)] })), []);
});
