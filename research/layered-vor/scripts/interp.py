"""Task C: how published restrictions, changeover points, MEA gaps and MRAs are encoded and meant, and how much
#71's results move if an interpretation is wrong. NASR cycle 2026-11-26 (airways 2026-10-29), national.

Usage: python -I interp.py   (needs .cache/nasr/*.csv, .cache/dl/wmm/WMM2025.COF, ../propagation/data)
Writes results/interp.json.
"""
import csv, json, math, os, re, sys
from collections import Counter, defaultdict
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
PR71 = os.path.join(ROOT, '..', 'propagation')
sys.path.insert(0, os.path.join(PR71, "scripts"))
sys.path.insert(0, HERE)
from common import inverse, direct, ssv_radius_nm, NM, FT, VOR_TYPES  # noqa: E402  (#71 helpers, unchanged)
from build_evidence import parse_station_restrictions, az_in  # noqa: E402
import wmm  # noqa: E402

NASR = os.path.join(ROOT, '.cache', 'nasr')
YEAR = 2026.90  # NASR effective date 2026-11-26


def rows(name):
    with open(os.path.join(NASR, name + '.csv'), newline='', encoding='latin-1') as f:
        yield from csv.DictReader(f)


def num(s):
    try:
        return float(str(s).replace(',', ''))
    except (TypeError, ValueError):
        return None


def pct(a):
    a = np.asarray(a, float)
    return dict(n=int(a.size), median=float(np.median(a)), p10=float(np.percentile(a, 10)), p90=float(np.percentile(a, 90)),
                max=float(a.max())) if a.size else dict(n=0)


def restricted(var, clauses, az_true, d_nm, alt_ft):
    az_mag = (az_true - var) % 360
    for c in clauses:
        az = az_true if c['true'] else az_mag
        if az_in(az, c['a'], c['b']) and d_nm >= c['byd'] and (c['wi'] is None or d_nm <= c['wi']) \
                and (c['blw'] is None or alt_ft < c['blw']):
            return True
    return False


def main():
    M = wmm.load(os.path.join(ROOT, '.cache', 'dl', 'wmm', 'WMM2025.COF'))
    out = {}
    # ---------------------------------------------------------------- 1. magnetic datum
    navs, vor = {}, {}
    for r in rows('NAV_BASE'):
        navs[(r['NAV_ID'], r['NAV_TYPE'])] = r
        if r['NAV_TYPE'] in VOR_TYPES and r['COUNTRY_CODE'] == 'US' and r['MAG_VARN']:
            v = num(r['MAG_VARN']) * (1 if r['MAG_VARN_HEMIS'] == 'E' else -1)
            lat, lon = num(r['LAT_DECIMAL']), num(r['LONG_DECIMAL'])
            vor[r['NAV_ID']] = dict(lat=lat, lon=lon, var=v, year=r['MAG_VARN_YEAR'], elev=num(r['ELEV']) or 0,
                                    wmm=wmm.declination(M, lat, lon, (num(r['ELEV']) or 0) * FT / 1000, YEAR))
    dv = np.array([s['var'] - s['wmm'] for s in vor.values()])
    out['mv_of_record_minus_wmm2025'] = dict(stats=pct(np.abs(dv)), signed=pct(dv), frac_ge2=float(np.mean(np.abs(dv) >= 2)),
                                             frac_ge5=float(np.mean(np.abs(dv) >= 5)),
                                             epoch_years=Counter(s['year'][:3] + '0s' for s in vor.values()).most_common())
    # empirical datum: FIX_NAV radials vs fix coordinates
    fixes = {}
    for r in rows('FIX_BASE'):
        if r['FIX_ID'] not in fixes or r['COUNTRY_CODE'] == 'US':
            fixes[r['FIX_ID']] = r
    res_rec, res_wmm, res_true = [], [], []
    for r in rows('FIX_NAV'):
        s = vor.get(r['NAV_ID'])
        f = fixes.get(r['FIX_ID'])
        b = num(r['BEARING'])
        if not s or not f or b is None or r['NAV_TYPE'] not in VOR_TYPES:
            continue
        d, az = inverse(s['lat'], s['lon'], num(f['LAT_DECIMAL']), num(f['LONG_DECIMAL']))
        if d / NM < 3:
            continue
        w = lambda x: (x + 180) % 360 - 180
        res_rec.append(w(az - s['var'] - b))
        res_wmm.append(w(az - s['wmm'] - b))
        res_true.append(w(az - b))
    rr, rw, rt = (np.abs(np.array(x)) for x in (res_rec, res_wmm, res_true))
    out['fix_nav_radial_residual_deg'] = dict(
        note='true bearing VOR->fix from coordinates, minus variation, minus the published FIX_NAV radial',
        mv_of_record=pct(rr), wmm2025_current=pct(rw), as_true=pct(rt),
        within_0p6_record=float(np.mean(rr <= 0.6)), within_0p6_wmm=float(np.mean(rw <= 0.6)), within_0p6_true=float(np.mean(rt <= 0.6)))
    # effect on #71 evidence: restriction status under three datums
    sample = json.load(open(os.path.join(PR71, 'data', 'sample.json')))['stations']
    S = {s['id']: s for s in sample}
    for s in sample:
        s['wmm'] = vor[s['id']]['wmm'] if s['id'] in vor else s['var_deg']
    R = json.load(open(os.path.join(PR71, 'data', 'restrictions_parsed.json')))
    ev = json.load(open(os.path.join(PR71, 'data', 'evidence.json')))['records']
    flips = {'wmm2025': Counter(), 'true': Counter()}
    total = Counter()
    restr_neg_out = Counter()
    for rec in ev:
        for p in rec['pts']:
            s = S[p['st']]
            d, az = inverse(s['lat'], s['lon'], p['lat'], p['lon'])
            base = restricted(s['var_deg'], R[p['st']], az, d / NM, p['alt_ft'])
            total[rec['kind']] += 1
            for tag, var in (('wmm2025', s['wmm']), ('true', 0.0)):
                if restricted(var, R[p['st']], az, d / NM, p['alt_ft']) != base:
                    flips[tag][rec['kind']] += 1
                    if rec['kind'] == 'restr_neg':
                        restr_neg_out[tag] += 1
    sdv = np.array([s['var_deg'] - s['wmm'] for s in sample])
    out['pr71_sample_datum_effect'] = dict(
        sample_mv_minus_wmm=pct(np.abs(sdv)), total_points=dict(total),
        flips={k: dict(v) for k, v in flips.items()},
        flip_frac={k: sum(v.values()) / sum(total.values()) for k, v in flips.items()},
        restr_neg_points_falling_outside_their_sector={k: restr_neg_out[k] / total['restr_neg'] for k in flips})
    # national: share of each published sector's angular width that a datum error misplaces
    rmk = defaultdict(list)
    for r in rows('NAV_RMK'):
        if r['NAV_TYPE'] in VOR_TYPES:
            rmk[r['NAV_ID']].append(r['REMARK'])
    mis_w, mis_t, widths = [], [], []
    for sid, rs in rmk.items():
        if sid not in vor:
            continue
        cl, _ = parse_station_restrictions(rs)
        e = abs(vor[sid]['var'] - vor[sid]['wmm'])
        for c in cl:
            if c['a'] is None:
                continue
            w = (c['b'] - c['a']) % 360 + 1
            widths.append(w)
            mis_w.append(min(1.0, e / w))
            mis_t.append(min(1.0, abs(vor[sid]['var']) / w))
    out['national_sector_misplacement'] = dict(clauses=len(widths), width_deg=pct(widths),
                                               frac_of_sector_if_current_wmm_used=pct(mis_w),
                                               frac_of_sector_if_read_as_true=pct(mis_t))
    # ---------------------------------------------------------------- 2. changeover points
    desig = {(r['AWY_LOCATION'], r['AWY_ID']): r['AWY_DESIGNATION'] for r in rows('AWY_BASE')}
    seg = list(rows('AWY_SEG_ALT'))
    by = defaultdict(list)
    for r in seg:
        if desig.get((r['AWY_LOCATION'], r['AWY_ID'])) in ('V', 'J'):
            by[(r['AWY_LOCATION'], r['AWY_ID'])].append(r)

    def locate(pid, t):
        t = (t or '').strip()
        if (pid, t) in navs:
            n = navs[(pid, t)]
            return num(n['LAT_DECIMAL']), num(n['LONG_DECIMAL']), t
        if t in ('', 'FIX', 'REP-PT', 'CN', 'WP', 'RP', 'MR', 'MW', 'NRS', 'RADAR', 'VFR-WP', 'GPS-WP') and pid in fixes:
            return num(fixes[pid]['LAT_DECIMAL']), num(fixes[pid]['LONG_DECIMAL']), 'FIX'
        for t2 in VOR_TYPES + ('NDB', 'TACAN', 'NDB/DME'):
            if (pid, t2) in navs:
                n = navs[(pid, t2)]
                return num(n['LAT_DECIMAL']), num(n['LONG_DECIMAL']), t2
        if pid in fixes:
            return num(fixes[pid]['LAT_DECIMAL']), num(fixes[pid]['LONG_DECIMAL']), 'FIX'
        return None

    cop = Counter()
    contain = Counter()
    nearer = Counter()
    dist_err = []
    spans = []  # for the evidence-effect estimate
    for key, rs in by.items():
        rs.sort(key=lambda r: int(r['POINT_SEQ']))
        P = [(r['FROM_POINT'], locate(r['FROM_POINT'], r['FROM_PT_TYPE'])) for r in rs]
        P.append((rs[-1]['TO_POINT'], locate(rs[-1]['TO_POINT'], '')))
        if P[-1][1] is None:
            P.pop()  # last row often has no TO_POINT
        if any(p[1] is None for p in P):
            cop['airway_unlocated'] += 1
            continue
        s = [0.0]
        for i in range(1, len(P)):
            s.append(s[-1] + inverse(P[i - 1][1][0], P[i - 1][1][1], P[i][1][0], P[i][1][1])[0] / NM)
        for k, r in enumerate(rs):
            md = num(r['MAG_COURSE_DIST'])
            if md and k + 1 < len(P):
                dist_err.append(md - (s[k + 1] - s[k]))
        nav = [i for i, p in enumerate(P) if p[1][2] in VOR_TYPES]
        for k, r in enumerate(rs):
            cp, cd = r['CHGOVR_PT'].strip(), num(r['CHGOVR_PT_DIST'])
            if not cp or cd is None:
                continue
            cop['rows'] += 1
            A = max([i for i in nav if i <= k], default=None)
            B = min([i for i in nav if i >= k + 1], default=None)
            if A is None or B is None:
                cop['span_not_vor_bracketed'] += 1
                continue
            L = s[B] - s[A]
            who = 'B_next' if cp == P[B][0] else ('A_prev' if cp == P[A][0] else 'other')
            cop['named_' + who] += 1
            cop['named_is_TO_POINT'] += cp == r['TO_POINT']
            if who == 'other':
                continue
            sn, so = (s[B], s[A]) if who == 'B_next' else (s[A], s[B])
            sgn = 1 if so > sn else -1
            h_named = sn + sgn * cd            # distance measured from the named facility
            h_other = so - sgn * cd            # distance measured from the other facility (#71's reading)
            lo, hi = s[k] - 0.5, s[k + 1] + 0.5
            contain['from_named'] += lo <= h_named <= hi
            contain['from_other'] += lo <= h_other <= hi
            contain['both'] += (lo <= h_named <= hi) and (lo <= h_other <= hi)
            contain['n'] += 1
            nearer['cd_lt_half_span'] += cd < L / 2
            nearer['n'] += 1
            spans.append(dict(awy=key[1], A=P[A][0], B=P[B][0], sA=s[A], sB=s[B], cop_named=h_named, cop_other=h_other,
                              who=who, L=L, cd=cd, seg=(s[k], s[k + 1]),
                              pts=[(P[i][1][0], P[i][1][1], s[i]) for i in range(A, B + 1)], mea=num(r['MIN_ENROUTE_ALT'])))
    out['cop'] = dict(counts=dict(cop), cop_inside_row_segment=dict(contain), named_facility_nearer=dict(nearer),
                      national_shift_between_readings_nm=pct([abs(sp['L'] - 2 * sp['cd']) for sp in spans]),
                      national_shift_frac_of_span=pct([abs(sp['L'] - 2 * sp['cd']) / sp['L'] for sp in spans]),
                      mag_course_dist_minus_geodesic_nm=pct(np.abs(dist_err)))
    # effect on #71's sample: airway points whose governing VOR changes between the readings
    sids = set(S)
    moved = []
    for sp in spans:
        if sp['A'] not in sids or sp['B'] not in sids:
            continue
        a, b = sorted((sp['cop_named'], sp['cop_other']))
        moved.append(dict(awy=sp['awy'], A=sp['A'], B=sp['B'], shift_nm=b - a, span_nm=sp['L'],
                          mid_vs_pr71_nm=abs(sp['cop_other'] - (sp['sA'] + sp['sB']) / 2)))
    out['cop_effect_pr71_sample'] = dict(spans=len(moved), shift_nm=pct([m['shift_nm'] for m in moved]),
                                         frac_of_span=pct([m['shift_nm'] / m['span_nm'] for m in moved]),
                                         examples=moved[:8])
    # ---------------------------------------------------------------- 3. gap and MRA encoding
    vj = [r for r in seg if desig.get((r['AWY_LOCATION'], r['AWY_ID'])) in ('V', 'J')]
    gap = Counter()
    for r in vj:
        gap['rows'] += 1
        gap['SIGNAL_GAP_FLAG=Y'] += r['SIGNAL_GAP_FLAG'] == 'Y'
        gap['AWY_SEG_GAP_FLAG=Y'] += r['AWY_SEG_GAP_FLAG'] == 'Y'
        gap['MEA_GAP=U'] += r['MEA_GAP'] == 'U'
        gap['MEA_GAP=N'] += r['MEA_GAP'] == 'N'
        gap['SIGNAL_GAP_and_MEA_present'] += r['SIGNAL_GAP_FLAG'] == 'Y' and bool(num(r['MIN_ENROUTE_ALT']))
        gap['MEA_GAP=U_and_MEA_present'] += r['MEA_GAP'] == 'U' and bool(num(r['MIN_ENROUTE_ALT']))
        gap['SIGNAL_GAP_and_remark_mentions_gap'] += r['SIGNAL_GAP_FLAG'] == 'Y' and 'GAP' in r['REMARK'].upper()
        gap['remark_UNUSABLE'] += 'UNUSABLE' in r['REMARK'].upper()
        gap['remark_names_radial'] += bool(re.search(r'\bR-?\d{3}\b', r['REMARK'].upper()))
    mra = Counter()
    for r in vj:
        m = num(r['MIN_RECEP_ALT'])
        if not m:
            continue
        mra['seg_rows_with_mra'] += 1
        ff, ft = fixes.get(r['FROM_POINT']), fixes.get(r['TO_POINT'])
        mra['equals_FROM_fix_mra'] += bool(ff) and num(ff['MIN_RECEP_ALT']) == m
        mra['equals_TO_fix_mra'] += bool(ft) and num(ft['MIN_RECEP_ALT']) == m
        mra['mra_le_mea'] += bool(num(r['MIN_ENROUTE_ALT'])) and m <= num(r['MIN_ENROUTE_ALT'])
    mtr = Counter()
    import zipfile
    z = zipfile.ZipFile(os.path.join(ROOT, '.cache', 'dl', 'nasr', 'nasr.zip'))
    for r in csv.DictReader(z.read('MTR_PT.csv').decode('latin-1').splitlines()):
        mtr['points'] += 1
        mtr['points_referencing_a_VOR'] += r['NAV_ID'] in vor
    out['gap_mra_encoding'] = dict(vj_segments=dict(gap), mra=dict(mra), mtr=dict(mtr),
                                   mtr_note='MTR_PT gives NAV_ID, NAVAID_BEARING, NAVAID_DIST only: point definition, no reception altitude or usability field')
    os.makedirs(os.path.join(ROOT, 'results'), exist_ok=True)
    json.dump(out, open(os.path.join(ROOT, 'results', 'interp.json'), 'w'), indent=1)
    print(json.dumps({k: v for k, v in out.items() if k != 'cop_effect_pr71_sample'}, indent=1)[:7000])
    print(json.dumps(out['cop_effect_pr71_sample'], indent=1)[:2500])


if __name__ == '__main__':
    main()
