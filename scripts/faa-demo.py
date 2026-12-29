"""Writes demo/faa-2613.json, the real procedures index.html?faa shows, from an OpenFlightNav Schema v2 database.

The FAA's NASR and CIFP (public domain, cycle 2613), compiled by github.com/Tehcnological/openflightnav (Apache-2.0).
Not for navigation. With that package importable: python scripts/faa-demo.py openflightnav_2613.sqlite
"""
import json
import math
import sqlite3
import sys

from openflightnav import NavDatabase, export_webglass_procedures

PROCS = {
    "KDCA": {"H19-Z", "I01", "R01", "AMEEE1", "HORTO4", "CAPSS4", "FRDMM7"},
    "KHLN": {"H09-Z", "H27-Y", "I27-Y", "I27-Z", "VOR-B", "R09-Y", "STAKK5", "HLN5"},
    "KPRC": {"I21L", "S12", "R12", "R21L", "WNSKI2"},
    "KPHX": {"I08", "I25L", "R08-Y", "BROAK1", "BXK4", "BRUSR1", "EAGUL6"},
}
USES = [("LCL", "TOWER"), ("GND", "GROUND"), ("CD", "CLEARANCE"), ("APCH", "APPROACH"), ("ATIS", "ATIS"), ("CTAF", "CTAF"), ("UNICOM", "UNICOM")]


def trim(v):
    if isinstance(v, float):
        return round(v, 5)
    if isinstance(v, list):
        return [trim(x) for x in v]
    return {k: trim(x) for k, x in v.items()} if isinstance(v, dict) else v


def nm(a, b, c, d):
    return 60 * math.hypot(a - c, (b - d) * math.cos(math.radians(a)))


path = sys.argv[1]
q = sqlite3.connect(f"file:{path}?mode=ro", uri=True).execute
out = {"source": "FAA NASR and CIFP, cycle 2613 (public domain), compiled by OpenFlightNav Schema v2. Not for navigation.", "airports": []}
with NavDatabase(path) as db:
    for icao, wanted in PROCS.items():
        bundle = export_webglass_procedures(db, icao)
        bundle["procedures"] = [p for p in bundle["procedures"] if p["proc_id"] in wanted]
        assert len(bundle["procedures"]) == len(wanted), (icao, wanted - {p["proc_id"] for p in bundle["procedures"]})
        arpt, name, city, state, lat, lon, elev, var = q(
            "select arpt_id,name,city,state_code,lat_deg,lon_deg,elev_ft_msl,mag_var_deg from airports where icao_id=?", (icao,)).fetchone()
        freqs = {}
        for mhz, use in q("select freq_mhz,freq_use from frequencies where arpt_id=? and freq_mhz between 118 and 136.99", (arpt,)):
            label = next((v for k, v in USES if use.startswith(k)), None)
            if label:
                freqs.setdefault((label, f"{mhz:.3f}"), None)
        points = [{"id": i, "type": "NDB" if k == "NDB" else "VOR", "lat": a, "lon": o, "name": n, "magVar": d if d is not None else v,
                   "freq": str(int(f) // 10) if k == "NDB" else f"{int(f) / 100:.2f}", "kind": "NDB" if k == "NDB" else "VORTAC" if c[1:2] in "TM" else "VOR/DME" if c[1:2] == "D" else "VOR"}
                  for i, k, a, o, n, v, d, f, c in q("select ident,nav_kind,lat_deg,lon_deg,name,mag_var_deg,station_decl_deg,freq_khz_or_10khz,nav_class from navaids")
                  if a is not None and (k == "NDB" or c[:1] == "V") and nm(lat, lon, a, o) < 80]
        rings = []
        for cls, poly in q("select airspace_class,polygon_geojson from airspace_volumes where airspace_class in ('B','C','D') and max_lat>? and min_lat<? and max_lon>? and min_lon<?",
                           (lat - .6, lat + .6, lon - .7, lon + .7)):
            g = json.loads(poly)
            for part in ([g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]):
                r = part[0]
                step = max(1, len(r) // 90)  # shortcut: thinned for the demo map's size, not for any other use
                rings.append({"cls": cls, "rings": [[[round(p[1], 4), round(p[0], 4)] for p in [*r[:-1:step], r[-1]]]]})
        out["airports"].append(trim({
            "airport": {"id": icao, "name": name, "city": city, "region": state, "lat": lat, "lon": lon, "elev": round(elev),
                        "runways": [{"id": i.replace("/", "-"), "length": l, "width": w, "surface": s, "lights": t} for i, l, w, s, t in
                                    q("select rwy_id,length_ft,width_ft,surface_code,lighting_code from runways where arpt_id=?", (arpt,))],
                        "freqs": [{"use": u, "freq": f} for u, f in freqs]},
            "magVar": var, "points": points, "airspaces": rings, "bundle": bundle}))
with open("demo/faa-2613.json", "w", encoding="utf-8", newline="\n") as f:
    json.dump(out, f, separators=(",", ":"))
    f.write("\n")
