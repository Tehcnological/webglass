"""Shared helpers: NASR loading, geodesy (spherical), SSV tables, paths."""
import csv, hashlib, json, math, os

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
CACHE = os.path.join(ROOT, '.cache')
NASR = os.path.join(CACHE, 'nasr')
DATA = os.path.join(ROOT, 'data')
RESULTS = os.path.join(ROOT, 'results')
SEED = 20261215
R_EARTH_M = 6371008.8
NM = 1852.0
FT = 0.3048
VOR_TYPES = ('VOR', 'VOR/DME', 'VORTAC')
EIRP_REF_DBW = 19.2      # AC 00-31A App.1 Fig.2: 100 W, 3 dB cable loss, 2.2 dBi -> 19.2 dBW EIRP
P_MIN_DBW = -123.0       # AC 00-31A para 53: -120 dBW/m2 == -123 dBW isotropic at 118 MHz
ANT_H_M = 5.0            # assumed VOR antenna height above station ground (not in NASR)


def rows(name):
    with open(os.path.join(NASR, name + '.csv'), newline='', encoding='latin-1') as f:
        yield from csv.DictReader(f)


def num(s):
    try:
        return float(str(s).replace(',', ''))
    except (TypeError, ValueError):
        return None


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for b in iter(lambda: f.read(1 << 20), b''):
            h.update(b)
    return h.hexdigest()


def inverse(lat1, lon1, lat2, lon2):
    """Great-circle distance (m) and initial true bearing (deg) from 1 to 2, spherical earth."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    a = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    d = 2 * R_EARTH_M * math.asin(min(1.0, math.sqrt(a)))
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return d, (math.degrees(math.atan2(y, x)) + 360) % 360


def direct(lat, lon, az_deg, d_m):
    p1, l1, a, dr = math.radians(lat), math.radians(lon), math.radians(az_deg), d_m / R_EARTH_M
    p2 = math.asin(math.sin(p1) * math.cos(dr) + math.cos(p1) * math.sin(dr) * math.cos(a))
    l2 = l1 + math.atan2(math.sin(a) * math.sin(dr) * math.cos(p1), math.cos(dr) - math.sin(p1) * math.sin(p2))
    return math.degrees(p2), (math.degrees(l2) + 540) % 360 - 180


# AIM TBL 1-1-1 (VOR SSVs), altitudes ATH (ft), radii nm. Bands: (lo_ft, hi_ft, radius_nm).
SSV = {
    'T': [(1000, 12000, 25)],
    'L': [(1000, 18000, 40)],
    'H': [(1000, 14500, 40), (14500, 60000, 100), (18000, 45000, 130)],
    'VL': [(1000, 5000, 40), (5000, 18000, 70)],
    'VH': [(1000, 5000, 40), (5000, 14500, 70), (14500, 60000, 100), (18000, 45000, 130)],
}
# Lower edge below 1,000 ft ATH (AC 00-31A Fig. 2-4/2-5, read by eye): T 0 ft at 6.5 nm to 1,000 ft at
# 25 nm; L/H 0 ft at 10 nm to 1,000 ft at 40 nm. Linear between.
LOWER_EDGE = {'T': (6.5, 25.0), 'L': (10.0, 40.0)}


def ssv_radius_nm(cls, h_ath_ft):
    """Radius of the published SSV at height h (ft above transmitter), 0 if outside every band."""
    if cls not in SSV:
        return 0.0
    if h_ath_ft < 1000:
        if h_ath_ft < 0:
            return 0.0
        a, b = LOWER_EDGE['T' if cls == 'T' else 'L']
        return a + (b - a) * h_ath_ft / 1000.0
    r = 0.0
    for lo, hi, rad in SSV[cls]:
        if lo <= h_ath_ft <= hi:
            r = max(r, rad)
    return r


def in_ssv(cls, h_ath_ft, d_nm):
    return d_nm <= ssv_radius_nm(cls, h_ath_ft)


def load_json(name):
    return json.load(open(os.path.join(DATA, name)))


def save_json(obj, name, where=DATA):
    with open(os.path.join(where, name), 'w') as f:
        json.dump(obj, f, indent=1)
