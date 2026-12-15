"""Choose the station sample: 15 VORs per terrain/geography stratum, seeded, before any model is run.

Strata (approximate, by position only, so the choice cannot depend on model behavior):
  WEST     lon < -104.5             approx. Western U.S. Mountainous Area (WUSMA) and Pacific coast
  CENTRAL  -104.5 <= lon < -92 (and lon < -85 north of 37.5)   plains, flat to rolling
  SOUTHEAST lat < 37.5 and lon >= -92                            coastal plain, piedmont, south Appalachians
  NORTHEAST lat >= 37.5 and lon >= -85                           Appalachians, rolling, coastal
Eligible: NASR VOR, VOR/DME, VORTAC; US; CONUS box; operational; ALT_CODE in T/L/H/VL/VH.
Writes data/stations_all.json (every eligible station, for co-channel interference) and data/sample.json.
"""
import random
from common import *


def stratum(lat, lon):
    if lon < -104.5:
        return 'WEST'
    if lat >= 37.5 and lon >= -85:
        return 'NORTHEAST'
    if lat < 37.5 and lon >= -92:
        return 'SOUTHEAST'
    return 'CENTRAL'


def main():
    allst = []
    for r in rows('NAV_BASE'):
        if r['NAV_TYPE'] not in VOR_TYPES or r['COUNTRY_CODE'] != 'US':
            continue
        lat, lon = num(r['LAT_DECIMAL']), num(r['LONG_DECIMAL'])
        var = num(r['MAG_VARN']) or 0.0
        var = var if r['MAG_VARN_HEMIS'] == 'E' else -var
        s = dict(id=r['NAV_ID'], type=r['NAV_TYPE'], name=r['NAME'], state=r['STATE_CODE'], lat=lat, lon=lon,
                 elev_ft=num(r['ELEV']), var_deg=var, var_year=r['MAG_VARN_YEAR'], cls=r['ALT_CODE'],
                 freq=num(r['FREQ']), status=r['NAV_STATUS'])
        allst.append(s)
    save_json(allst, 'stations_all.json')
    elig = [s for s in allst if s['status'].startswith('OPERATIONAL') and s['cls'] in SSV
            and 24 < s['lat'] < 50 and -125 < s['lon'] < -66]
    rng = random.Random(SEED)
    sample = []
    for st in ('WEST', 'CENTRAL', 'SOUTHEAST', 'NORTHEAST'):
        pool = sorted([s for s in elig if stratum(s['lat'], s['lon']) == st], key=lambda s: s['id'])
        pick = rng.sample(pool, 15)
        for s in sorted(pick, key=lambda s: s['id']):
            sample.append(dict(s, stratum=st, pool_size=len(pool)))
    save_json(dict(seed=SEED, rule=__doc__, n=len(sample), eligible=len(elig), stations=sample), 'sample.json')
    from collections import Counter
    print(len(elig), 'eligible;', Counter(s['stratum'] for s in sample), Counter(s['cls'] for s in sample))
    for s in sample:
        print(s['stratum'], s['id'], s['type'], s['cls'], s['state'], round(s['elev_ft']))


if __name__ == '__main__':
    main()
