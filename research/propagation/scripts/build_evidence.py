"""Turn NASR operational data for the sampled stations into evidence records with their proper meaning.

Every record is operational evidence (published usability), never a field-strength measurement.
Record = dict(id, kind, pol, w, stations, pts, meta). pol: 'pos' (usable at every point), 'neg' (unusable at
the point, or somewhere among the points), 'interval' (floor between the 'lo' and 'hi' point sets).
Point = dict(st, lat, lon, alt_ft, grp). Writes data/evidence.json and data/restrictions_parsed.json.
"""
import re
from collections import defaultdict, Counter
from common import *
from terrain import Dem, RADIUS_NM

SUBJ = re.compile(r'\b(VOR(?:TAC)?(?:/DME)?|VOR AZIMUTH|VOR PORTION|DME|TACAN(?: AZIMUTH)?|TACAN AZ|TAC AZ|TACAN PORTION)\s+(?:IS\s+)?(UNUSBL|UNUSABLE)')


def norm(text):
    t = text.upper()
    t = re.sub(r'(\d),(\d{3})\b', r'\1\2', t)  # thousands commas
    t = t.replace('ALL ALTS', '').replace('BLO ', 'BLW ').replace('BLD ', 'BLW ').replace('BELOW ', 'BLW ')
    return t


def parse_clause(c):
    """-> dict(a, b, byd, wi, blw) or None. Radials magnetic unless suffixed T."""
    s = c.strip().strip('.').strip()
    if not s:
        return None
    out = dict(a=None, b=None, byd=0.0, wi=None, blw=None, true=False, text=s)
    m = re.match(r'^(?:RADIALS?\s+)?(\d{1,3})(T?)(?:\s*(?:-|THRU|TO)\s*(\d{1,3})(T?))?\s*(?:DEG(?:REES)?)?(?:\s*RADIALS?)?', s)
    rest = s
    if m:
        out['a'] = float(m.group(1)) % 360
        out['b'] = float(m.group(3)) % 360 if m.group(3) else out['a']
        out['true'] = bool(m.group(2) or m.group(4))
        rest = s[m.end():]
    m = re.search(r'BYD\s+(\d+(?:\.\d+)?)\s*NM', rest)
    if m:
        out['byd'] = float(m.group(1))
        rest = rest.replace(m.group(0), '')
    m = re.search(r'WI\s+(\d+(?:\.\d+)?)\s*NM', rest)
    if m:
        out['wi'] = float(m.group(1))
        rest = rest.replace(m.group(0), '')
    m = re.search(r'BLW\s+(\d+)\s*(?:FT)?(?:\s*MSL)?', rest)
    if m:
        out['blw'] = float(m.group(1))
        rest = rest.replace(m.group(0), '')
    if rest.strip(' .'):
        return dict(out, unparsed=rest.strip())
    return out


def parse_station_restrictions(remarks):
    """VOR-azimuth 'unusable' clauses from a station's NAV_RMK remarks."""
    clauses, bad = [], []
    for rmk in remarks:
        t = norm(rmk)
        ms = list(SUBJ.finditer(t))
        for k, m in enumerate(ms):
            if not m.group(1).startswith('VOR'):
                continue
            body = t[m.end(): ms[k + 1].start() if k + 1 < len(ms) else len(t)]
            parts = [p for p in re.split(r';', body)]
            for part in parts:
                sub = [x for x in part.split(',')]
                parsed = [parse_clause(x) for x in sub]
                parsed = [p for p in parsed if p]
                # comma group: a bare radial range inherits the qualifiers of the next item (distributive reading)
                for i in range(len(parsed) - 1, -1, -1):
                    p = parsed[i]
                    if i + 1 < len(parsed) and p['byd'] == 0 and p['blw'] is None and p['wi'] is None and 'unparsed' not in p:
                        q = parsed[i + 1]
                        p.update(byd=q['byd'], blw=q['blw'], wi=q['wi'], inherited=True)
                for p in parsed:
                    (bad if 'unparsed' in p else clauses).append(p)
    return clauses, bad


def az_in(az, a, b):
    if a is None:
        return True
    return (az - a) % 360 <= (b - a) % 360 + 1e-9


def restricted(st, clauses, az_true, d_nm, alt_ft):
    az_mag = (az_true - st['var_deg']) % 360
    for c in clauses:
        az = az_true if c['true'] else az_mag
        if az_in(az, c['a'], c['b']) and d_nm >= c['byd'] and (c['wi'] is None or d_nm <= c['wi']) \
                and (c['blw'] is None or alt_ft < c['blw']):
            return True
    return False


def main():
    sample = load_json('sample.json')['stations']
    S = {s['id']: s for s in sample}
    dems = {s['id']: Dem(s) for s in sample}
    recs, dropped = [], Counter()

    def pt(st, lat, lon, alt_ft, grp=''):
        s = S[st]
        d, az = inverse(s['lat'], s['lon'], lat, lon)
        if d / NM > RADIUS_NM - 2:
            dropped['beyond_dem'] += 1
            return None
        g = float(dems[st].sample(lat, lon)) / FT
        if alt_ft < g + 100:
            dropped['below_terrain'] += 1
            return None
        return dict(st=st, lat=round(lat, 6), lon=round(lon, 6), alt_ft=round(alt_ft, 1), grp=grp)

    def add(kind, pol, w, pts, **meta):
        pts = [p for p in pts if p]
        if not pts:
            dropped[kind + '_empty'] += 1
            return
        recs.append(dict(id=f'{kind}:{len(recs)}', kind=kind, pol=pol, w=w, stations=sorted({p['st'] for p in pts}),
                         pts=pts, meta=meta))

    # ---------- restrictions (NAV_RMK) ----------
    rmk = defaultdict(list)
    for r in rows('NAV_RMK'):
        if r['NAV_ID'] in S and r['NAV_TYPE'] in VOR_TYPES:
            rmk[r['NAV_ID']].append(r['REMARK'])
    R = {}
    parse_stats = Counter()
    for sid, s in S.items():
        cl, bad = parse_station_restrictions(rmk.get(sid, []))
        R[sid] = cl
        parse_stats['clauses'] += len(cl)
        parse_stats['unparsed'] += len(bad)
        for c in bad:
            parse_stats['unparsed_examples'] = parse_stats.get('unparsed_examples', 0)
        cls = s['cls']
        elev = s['elev_ft']
        for c in cl:
            a, b = (c['a'], c['b']) if c['a'] is not None else (0.0, 359.9)
            mid_mag = (a + ((b - a) % 360) / 2) % 360
            az_true = mid_mag if c['true'] else (mid_mag + s['var_deg']) % 360
            alt = c['blw'] - 1000 if c['blw'] else elev + 5000
            alt = max(alt, elev + 1000)
            rmax = ssv_radius_nm(cls, alt - elev)
            d_lo = c['byd']
            d_hi = c['wi'] if c['wi'] else (rmax if rmax > d_lo + 2 else d_lo + 10)
            dn = (d_lo + d_hi) / 2
            kind = 'restr_facility' if c['a'] is None else 'restr_neg'
            add(kind, 'neg', 1.0, [pt(sid, *direct(s['lat'], s['lon'], az_true, dn * NM), alt)], clause=c['text'],
                in_ssv=dn <= rmax)
            # companions: just above the ceiling, just inside BYD; positive only where published SSV assures use
            if c['blw']:
                alt2 = c['blw'] + 1000
                if in_ssv(cls, alt2 - elev, dn) and not restricted(s, cl, az_true, dn, alt2):
                    add('restr_ceiling_pos', 'pos', 1.0, [pt(sid, *direct(s['lat'], s['lon'], az_true, dn * NM), alt2)], clause=c['text'])
            if c['byd'] >= 6:
                d2 = c['byd'] - 3
                if in_ssv(cls, alt - elev, d2) and not restricted(s, cl, az_true, d2, alt):
                    add('restr_inside_pos', 'pos', 1.0, [pt(sid, *direct(s['lat'], s['lon'], az_true, d2 * NM), alt)], clause=c['text'])
        # ---------- SSV and VOR MON positives in unrestricted directions ----------
        for k in range(12):
            az = 15 + 30 * k
            cand = [('ssv_pos', 0.9 * (25 if cls == 'T' else 40), 1000.0)]
            if cls in ('VL', 'VH'):
                cand.append(('mon_pos', 66.0, 5100.0))
            if cls in ('H', 'VH'):
                cand += [('ssv_pos', 90.0, 15500.0), ('ssv_pos', 117.0, 19000.0)]
            for kind, dn, hath in cand:
                if restricted(s, cl, az, dn, elev + hath):
                    dropped[kind + '_restricted'] += 1
                    continue
                add(kind, 'pos', 1.0, [pt(sid, *direct(s['lat'], s['lon'], az, dn * NM), elev + hath)], az=az)

    # ---------- MRAs (FIX_BASE + FIX_NAV) ----------
    fixes = {}
    for r in rows('FIX_BASE'):
        if r['FIX_ID'] not in fixes or r['COUNTRY_CODE'] == 'US':
            fixes[r['FIX_ID']] = r
    fixnav = defaultdict(list)
    for r in rows('FIX_NAV'):
        fixnav[r['FIX_ID']].append(r)
    seg_rows = list(rows('AWY_SEG_ALT'))
    mea_at_fix = defaultdict(list)
    for r in seg_rows:
        mea = num(r['MIN_ENROUTE_ALT'])
        if mea:
            mea_at_fix[r['FROM_POINT']].append(mea)
            mea_at_fix[r['TO_POINT']].append(mea)
    for fid, f in fixes.items():
        mra = num(f['MIN_RECEP_ALT'])
        if not mra:
            continue
        vors = [r for r in fixnav.get(fid, []) if r['NAV_TYPE'] in VOR_TYPES]
        lat, lon = num(f['LAT_DECIMAL']), num(f['LONG_DECIMAL'])
        lo = [m for m in mea_at_fix.get(fid, []) if m < mra]
        alt_lo = max(lo) if lo else mra - 1000
        for r in vors:
            if r['NAV_ID'] not in S:
                continue
            add('mra_pos', 'pos', 1.0, [pt(r['NAV_ID'], lat, lon, mra)], fix=fid, mra=mra)
            # "reception from an off-course facility may not be adequate at the MEA" (8260.19K 2-10-7): which
            # defining facility is limiting is not published, so each shares the negative evidence.
            add('mra_soft_neg', 'neg', round(0.5 / len(vors), 3), [pt(r['NAV_ID'], lat, lon, alt_lo)], fix=fid,
                mra=mra, alt_lo=alt_lo, n_vor=len(vors))

    # ---------- airways (AWY_SEG_ALT, V and J only) ----------
    desig = {(r['AWY_LOCATION'], r['AWY_ID']): r['AWY_DESIGNATION'] for r in rows('AWY_BASE')}
    navs = {}
    for r in rows('NAV_BASE'):
        navs[(r['NAV_ID'], r['NAV_TYPE'])] = r
    by_awy = defaultdict(list)
    for r in seg_rows:
        if desig.get((r['AWY_LOCATION'], r['AWY_ID'])) in ('V', 'J'):
            by_awy[(r['AWY_LOCATION'], r['AWY_ID'])].append(r)
    cop_stats = Counter()

    def locate(pid, ptype):
        t = ptype.strip()
        if (pid, t) in navs:
            n = navs[(pid, t)]
            return num(n['LAT_DECIMAL']), num(n['LONG_DECIMAL']), t
        if pid in fixes:
            return num(fixes[pid]['LAT_DECIMAL']), num(fixes[pid]['LONG_DECIMAL']), 'FIX'
        for t2 in VOR_TYPES:
            if (pid, t2) in navs:
                n = navs[(pid, t2)]
                return num(n['LAT_DECIMAL']), num(n['LONG_DECIMAL']), t2
        return None

    for key, rs in by_awy.items():
        rs.sort(key=lambda r: int(r['POINT_SEQ']))
        pts_ = []
        for r in rs:
            pts_.append((r['FROM_POINT'], locate(r['FROM_POINT'], r['FROM_PT_TYPE'])))
        last = rs[-1]['TO_POINT']
        pts_.append((last, locate(last, '') if last else None))
        if any(p[1] is None for p in pts_[:-1]):
            cop_stats['airway_unlocated'] += 1
            continue
        if pts_[-1][1] is None:
            pts_ = pts_[:-1]
        s_cum = [0.0]
        for i in range(1, len(pts_)):
            d, _ = inverse(pts_[i - 1][1][0], pts_[i - 1][1][1], pts_[i][1][0], pts_[i][1][1])
            s_cum.append(s_cum[-1] + d / NM)
        nav_idx = [i for i, p in enumerate(pts_) if p[1][2] != 'FIX']
        for k, r in enumerate(rs):
            if k + 1 >= len(pts_):
                break
            A = max([i for i in nav_idx if i <= k], default=None)
            B = min([i for i in nav_idx if i >= k + 1], default=None)
            def gov_id(i):
                return pts_[i][0] if i is not None and pts_[i][1][2] in VOR_TYPES else None
            if A is not None and B is not None:
                s_cop = (s_cum[A] + s_cum[B]) / 2
                for rr in rs[A:B]:
                    cp, cd = rr['CHGOVR_PT'], num(rr['CHGOVR_PT_DIST'])
                    if cp and cd:
                        # Layout: CHGOVR_PT = next facility; distance of the COP "between this NAVAID facility and
                        # the next", read here as measured from this (span start) facility. Assumption, see REPORT.
                        if cp == pts_[B][0] and 0 < cd < s_cum[B] - s_cum[A]:
                            s_cop = s_cum[A] + cd
                            if rr is r:
                                cop_stats['offset_cop_segments'] += 1
                        elif rr is r:
                            cop_stats['offset_facility_not_bracketing'] += 1
            else:
                s_cop = None
            s0, s1 = s_cum[k], s_cum[k + 1]
            n = max(2, int((s1 - s0) / 5.0) + 1)
            seg_pts = []
            for j in range(n + 1):
                f = j / n
                (la0, lo0, _), (la1, lo1, _) = pts_[k][1], pts_[k + 1][1]
                dseg, azseg = inverse(la0, lo0, la1, lo1)
                lat, lon = direct(la0, lo0, azseg, f * dseg)
                s = s0 + f * (s1 - s0)
                if s_cop is None:
                    g = gov_id(A) if A is not None else gov_id(B)
                else:
                    g = gov_id(A) if s < s_cop else gov_id(B)
                seg_pts.append((g, lat, lon, s))
            govs = {g for g, *_ in seg_pts}
            if not govs <= set(S):
                continue  # some portion governed by an unsampled or non-VOR facility
            mea = [x for x in (num(r['MIN_ENROUTE_ALT']), num(r['MIN_ENROUTE_ALT_OPPOSITE'])) if x]
            if not mea:
                continue
            mea = min(mea)
            gps = [x for x in (num(r['GPS_MIN_ENROUTE_ALT']), num(r['GPS_MIN_ENROUTE_ALT_OPPOSITE'])) if x]
            gps = min(gps) if gps else None
            moca = num(r['MIN_OBSTN_CLNC_ALT'])
            maa = num(r['MAX_AUTH_ALT'])
            sid = f"{key[1]}:{r['POINT_SEQ']}"
            dsg = desig[key]
            meta = dict(seg=sid, awy=key[1], desig=dsg, mea=mea, gnss=gps, moca=moca, maa=maa, frm=r['FROM_POINT'], to=r['TO_POINT'])
            usable = r['MEA_GAP'].strip() != 'U'
            if usable:
                add('seg_mea_pos', 'pos', 1.0, [pt(g, la, lo, mea) for g, la, lo, s in seg_pts], **meta)
            if usable and gps and gps < mea:
                add('seg_gnss_interval', 'interval', 1.0,
                    [pt(g, la, lo, mea, 'hi') for g, la, lo, s in seg_pts] + [pt(g, la, lo, gps, 'lo') for g, la, lo, s in seg_pts], **meta)
            if usable and moca and moca < mea:
                near = []
                for g, la, lo, s in seg_pts:
                    d, _ = inverse(S[g]['lat'], S[g]['lon'], la, lo)
                    if d / NM <= 22:
                        near.append(pt(g, la, lo, moca))
                if near:
                    add('seg_moca_pos', 'pos', 1.0, near, **meta)
            if r['SIGNAL_GAP_FLAG'] == 'Y':
                add('seg_gap_neg', 'neg', 0.5, [pt(g, la, lo, mea) for g, la, lo, s in seg_pts], **meta)
            default_maa = 17500 if dsg == 'V' else 45000
            if maa and maa < default_maa:
                add('seg_maa_neg', 'neg', 0.5, [pt(g, la, lo, maa + 1000) for g, la, lo, s in seg_pts], **meta)
    save_json(dict(n=len(recs), kinds=Counter(r['kind'] for r in recs), dropped=dropped, cop=cop_stats,
                   parse=parse_stats, records=recs), 'evidence.json')
    save_json({k: v for k, v in R.items()}, 'restrictions_parsed.json')
    print(Counter(r['kind'] for r in recs))
    print('points', sum(len(r['pts']) for r in recs), 'dropped', dropped, 'cop', cop_stats, 'parse', parse_stats)


if __name__ == '__main__':
    main()
