"""Task B: layered VOR reception prototype, configurations 1 to 6 on #71's held-out evidence.

L1 physical reception   P.528 margin (dB), continuous; never presented as measured field strength.
L2 guidance quality     independent of RF level: documented terms (cone of confusion, co-channel D/U) and, in
                        5b/6, a logistic term fitted on training stations' restrictions.
L3 operational          published constraints used directly, as classes: restricted, assured_specific
                        (airway MEA, MRA, MOCA within 22 nm), assured_generic (SSV), unknown.
L4 receiver             l4.py, driven along airway tracks and restriction arcs.

Configurations: 1 SSV binary; 2 constraints only; 3 P.528 alone; 4 P.528 + constraints; 5a/5b P.528 + L2 +
constraints (documented L2 only / plus fitted L2); 6 = 5b with terrain excess in L1 and terrain covariates in L2
(uses #71's precomputed per-point terrain features; no new download).

Usage: python -I layered.py   Writes results/layered.json.
"""
import json, math, os, sys
from collections import Counter, defaultdict
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
PR71 = os.path.join(ROOT, '..', 'propagation')
sys.path.insert(0, os.path.join(PR71, 'scripts'))
sys.path.insert(0, HERE)
from common import inverse, direct, ssv_radius_nm, in_ssv, NM, FT, SEED  # noqa: E402  (#71 helpers)
from build_evidence import restricted as pr71_restricted  # noqa: E402
import l4  # noqa: E402

EIRP, PMIN, SIG = 19.2, -123.0, 6.0     # AC 00-31A budget; 6 dB probit scale as #71's uncalibrated models
DU_REQ, DU_SIG = 20.0, 3.0              # ICAO co-channel D/U, Order 6050.32B
CONE_DEG = 60.0                         # AC 00-31A para 23.d, "approximately 60 degrees"
PUB_SPEC = ('seg_mea_pos', 'mra_pos', 'seg_moca_pos')
PUB_GEN = ('ssv_pos', 'mon_pos')
INFERRED = ('restr_inside_pos', 'restr_ceiling_pos')
RESTR = ('restr_neg', 'restr_facility')
UNCERTAIN = ('mra_soft_neg', 'seg_maa_neg', 'seg_gnss_interval')
CONFIGS = ['1_ssv', '2_constraints', '3_p528', '4_p528_constraints', '5a_p528_l2doc_constraints',
           '5b_p528_l2fit_constraints', '6_terrain_l2fit_constraints']
sig = lambda z: 1 / (1 + math.exp(-max(-30.0, min(30.0, z))))
Phi = np.vectorize(lambda z: 0.5 * math.erfc(-z / math.sqrt(2)))


def load():
    ev = json.load(open(os.path.join(PR71, 'data', 'evidence.json')))['records']
    sample = json.load(open(os.path.join(PR71, 'data', 'sample.json')))['stations']
    sfeat = json.load(open(os.path.join(PR71, 'data', 'station_features.json')))
    R = json.load(open(os.path.join(PR71, 'data', 'restrictions_parsed.json')))
    F = json.load(open(os.path.join(ROOT, '.cache', 'features.json')))
    return ev, {s['id']: s for s in sample}, sfeat, R, F


# ------------------------------------------------------------------ L1
def l1_margin(L):
    """Nominal link margin over the AC 00-31A budget. Physically estimated, not measured."""
    return EIRP - np.asarray(L) - PMIN


# ------------------------------------------------------------------ L2
def elev_deg(d_nm, h_ath_ft):
    return math.degrees(math.atan2(h_ath_ft * FT - 5.0, max(d_nm * NM, 1.0)))


def l2_documented(x):
    """Probability that guidance is unusable for documented, RF-level-independent reasons."""
    e = elev_deg(x['d_nm'], x['h_ath_ft'])
    q_cone = 1.0 / (1.0 + math.exp(-(e - CONE_DEG) / 2.5))     # "approximately" 60 deg: soft edge, assumed width
    q_i = 0.0
    if x.get('Lund_528') is not None:
        du = x['Lund_528'] - x['L528_50']                      # equal EIRP assumed, as #71
        q_i = 0.5 * math.erfc(-((DU_REQ - du) / DU_SIG) / math.sqrt(2))
    return 1 - (1 - q_cone) * (1 - q_i)


def l2_covariates(x, st, sfeat, terrain=False):
    r = ssv_radius_nm(st['cls'], x['h_ath_ft'])
    c = [1.0, min(x['d_nm'] / r, 3.0) if r > 0 else 3.0, elev_deg(x['d_nm'], x['h_ath_ft']) / 5.0, math.log((max(x['h_ath_ft'], 0) + 1000) / 5000),
         1.0 if st['cls'] in ('VL', 'VH') else 0.0]
    if terrain:
        c += [max(-3.0, min(3.0, x['clear_deg'])), math.log(sfeat[st['id']]['rough10_m'] + 10) - 4.5]
    return c


def fit_logistic(X, y, w, prior_sd):
    """MAP logistic regression, Gaussian prior (mean -3 on the intercept, 0 elsewhere), Newton steps."""
    X, y, w = np.asarray(X), np.asarray(y, float), np.asarray(w, float)
    m0 = np.zeros(X.shape[1]); m0[0] = -3.0
    P = np.diag(1 / np.asarray(prior_sd) ** 2)
    b = m0.copy()
    for _ in range(50):
        p = 1 / (1 + np.exp(-np.clip(X @ b, -30, 30)))
        g = X.T @ (w * (y - p)) - P @ (b - m0)
        H = X.T @ (X * (w * p * (1 - p))[:, None]) + P
        step = np.linalg.solve(H, g)
        step *= min(1.0, 2.0 / max(np.abs(step).max(), 1e-12))   # damped Newton
        b += step
        if np.abs(step).max() < 1e-8:
            break
    return b


# ------------------------------------------------------------------ L3
class Constraints:
    """Published operational constraints as inputs. Classes are kept distinct; nothing here touches L1."""

    def __init__(self, S, R, input_recs, hidden_restr_stations):
        self.S = S
        self.R = {s: ([] if s in hidden_restr_stations else R[s]) for s in S}
        self.assure = defaultdict(list)          # station -> [(lat, lon, alt_floor, radius_nm, rec_id, kind)]
        for r in input_recs:
            if r['kind'] in PUB_SPEC:
                rad = 1.0 if r['kind'] == 'mra_pos' else 4.5   # Victor airway half width 4 nm, 5 nm point spacing
                for p in r['pts']:
                    self.assure[p['st']].append((p['lat'], p['lon'], p['alt_ft'], rad, r['id'], r['kind']))
        self.arr = {s: np.array([a[:4] for a in v]) for s, v in self.assure.items()}
        self.ids = {s: [a[4] for a in v] for s, v in self.assure.items()}

    def classify(self, st_id, lat, lon, alt_ft, d_nm, az, exclude_rec=None):
        s = self.S[st_id]
        if pr71_restricted(s, self.R[st_id], az, d_nm, alt_ft):
            return 'restricted'
        A = self.arr.get(st_id)
        if A is not None and len(A):
            dy = (A[:, 0] - lat) * 60.0
            dx = (A[:, 1] - lon) * 60.0 * math.cos(math.radians(lat))
            ok = (np.hypot(dx, dy) <= A[:, 3]) & (alt_ft >= A[:, 2] - 1e-6)
            if exclude_rec is not None:
                ok &= np.array([i != exclude_rec for i in self.ids[st_id]])
            if ok.any():
                return 'assured_specific'
        if in_ssv(s['cls'], alt_ft - s['elev_ft'], d_nm):
            return 'assured_generic'
        return 'unknown'


# ------------------------------------------------------------------ configurations at one point
def decide(cfg, l3, m, q_doc, q_fit, m_terr=None, q_fit_t=None):
    """-> (state, p_usable, source). state in {'usable', 'unusable', 'unknown'}."""
    if cfg == '1_ssv':
        return ('usable', 0.98, 'ssv') if l3 in ('assured_generic', 'assured_specific_in_ssv') else ('unusable', 0.02, 'ssv')
    if cfg == '3_p528':
        p = float(Phi(m / SIG))
        return ('usable' if m >= 0 else 'unusable'), p, 'physical'
    if l3 == 'restricted':
        return 'unusable', 0.0, 'published unusable'
    if l3 == 'assured_specific':
        return 'usable', 1.0, 'published specific assurance'
    if cfg == '2_constraints':
        return ('usable', 1.0, 'published generic assurance') if l3 == 'assured_generic' else ('unknown', None, 'unknown')
    if cfg == '4_p528_constraints':
        if l3 == 'assured_generic':
            return 'usable', 1.0, 'published generic assurance'
        p = float(Phi(m / SIG))
        return ('usable' if p >= 0.5 else 'unusable'), p, 'physically estimated'
    # 5a, 5b, 6: guidance quality also applies inside the generic SSV assurance (SSV excludes terrain, AIM 1-1-8)
    mm = m_terr if cfg.startswith('6') else m
    q = q_doc if cfg.startswith('5a') else 1 - (1 - q_doc) * (1 - (q_fit_t if cfg.startswith('6') else q_fit))
    p = float(Phi(mm / SIG)) * (1 - q)
    return ('usable' if p >= 0.5 else 'unusable'), p, 'estimated with guidance quality'


def splits(S, ev):
    """#71's splits (evaluate.splits), reproduced: same seed, same stratified station folds."""
    rng = np.random.default_rng(SEED)
    strata = defaultdict(list)
    for s in sorted(S):
        strata[S[s]['stratum']].append(s)
    folds = [[] for _ in range(5)]
    for st in sorted(strata):
        ids = sorted(strata[st])
        rng.shuffle(ids)
        for i, s in enumerate(ids):
            folds[i % 5].append(s)
    out = []
    for k, f in enumerate(folds):
        out.append(('station_5fold', set(f), None))
    for region in ('WEST', 'NORTHEAST'):
        out.append((f'region_{region}', {s for s in S if S[s]['stratum'] == region}, None))
    out.append(('holdout_segments', set(), 'seg_'))
    out.append(('holdout_mra', set(), 'mra_'))
    return out, folds


def main():
    ev, S, sfeat, R, F = load()
    feat = lambda p: F[f"{p['st']}|{p['lat']}|{p['lon']}|{p['alt_ft']}"]
    SPL, folds = splits(S, ev)
    assert [sorted(f) for f in folds] == [sorted(f) for f in json.load(open(os.path.join(PR71, 'results', 'comparison.json')))['folds']], \
        'fold assignment differs from #71'
    preds = defaultdict(list)       # split -> list of per-record dicts
    conflicts = Counter()
    coefs = {}
    for split, test_st, pref in SPL:
        if pref is None:
            test = [i for i, r in enumerate(ev) if set(r['stations']) & test_st]
            train = [i for i, r in enumerate(ev) if not set(r['stations']) & test_st]
            inputs = [ev[i] for i in range(len(ev))]          # assurances stay inputs; own record excluded below
            hidden = test_st                                  # restrictions of test stations are never inputs
        else:
            test = [i for i, r in enumerate(ev) if r['kind'].startswith(pref)]
            train = [i for i, r in enumerate(ev) if not r['kind'].startswith(pref)]
            inputs = [ev[i] for i in train]
            hidden = set()
        L3 = Constraints(S, R, inputs, hidden)
        # fitted L2: restriction points (y = 1) against published and inferred positives (y = 0), training records only
        models = {}
        for terr in (False, True):
            X, y, w = [], [], []
            for i in train:
                r = ev[i]
                if r['kind'] in RESTR or r['kind'] in PUB_SPEC + PUB_GEN + INFERRED:
                    for p in r['pts']:
                        X.append(l2_covariates(feat(p), S[p['st']], sfeat, terr))
                        y.append(1.0 if r['kind'] in RESTR else 0.0)
                        w.append(1.0 / len(r['pts']))
            sd = [2.0] + [1.0] * (len(X[0]) - 1)
            models[terr] = fit_logistic(X, y, w, sd)
        coefs.setdefault(split, []).append({str(k): v.tolist() for k, v in models.items()})
        for i in test:
            r = ev[i]
            rec = dict(id=r['id'], kind=r['kind'], st=r['stations'][0], w=r['w'], pts={})
            for cfg in CONFIGS:
                rec['pts'][cfg] = []
            rec['m'] = []
            rec['l3'] = []
            for p in r['pts']:
                x = feat(p)
                st = S[p['st']]
                if r['pol'] != 'neg' and elev_deg(x['d_nm'], x['h_ath_ft']) > CONE_DEG:
                    # a published assurance does not claim guidance inside the overhead cone (AC 00-31A 23.d),
                    # so these points (airway records start at the VOR) are not scored for any configuration
                    conflicts['positive_points_in_cone_not_scored'] += 1
                    continue
                l3 = L3.classify(p['st'], p['lat'], p['lon'], p['alt_ft'], x['d_nm'], x['az'], exclude_rec=r['id'])
                m = float(l1_margin(x['L528_95']))
                mt = float(l1_margin(x['L528_95'] + (x['J_real'] - x['J_smooth'])))
                qd = l2_documented(x)
                qf = float(sig(np.dot(models[False], l2_covariates(x, st, sfeat))))
                qft = float(sig(np.dot(models[True], l2_covariates(x, st, sfeat, True))))
                if l3 == 'assured_specific' and m < 0:
                    conflicts['assured_specific_but_p528_margin_below_0'] += 1   # reported, never resolved by changing L1
                if l3 == 'assured_specific' and r['kind'] in RESTR:
                    conflicts['hidden_restriction_inside_input_airway_assurance'] += 1
                l3_ssv = 'assured_generic' if in_ssv(st['cls'], p['alt_ft'] - st['elev_ft'], x['d_nm']) else 'outside'
                for cfg in CONFIGS:
                    rec['pts'][cfg].append(decide(cfg, l3_ssv if cfg == '1_ssv' else l3, m, qd, qf, mt, qft))
                rec['m'].append(m)
                rec['l3'].append(l3)
                rec['grp'] = rec.get('grp', []) + [p.get('grp', '')]
            if rec['m']:
                preds[split].append(rec)
    res = dict(metrics={}, conflicts=dict(conflicts), l2_coefficients=coefs)
    for split in preds:
        res['metrics'][split] = metrics(preds[split])
    res['bootstrap_5b_vs_4'] = bootstrap(preds['station_5fold'], '5b_p528_l2fit_constraints', '4_p528_constraints')
    res['bootstrap_6_vs_4'] = bootstrap(preds['station_5fold'], '6_terrain_l2fit_constraints', '4_p528_constraints')
    res['bootstrap_5a_vs_4'] = bootstrap(preds['station_5fold'], '5a_p528_l2doc_constraints', '4_p528_constraints')
    res['physical_signal'] = physical(preds['station_5fold'])
    res['receiver'] = receiver_outcomes(ev, S, R, F, coefs, folds, sfeat)
    res['l4_self_test'] = l4.self_test()
    json.dump(res, open(os.path.join(ROOT, 'results', 'layered.json'), 'w'), indent=1)
    print_tables(res)


# ------------------------------------------------------------------ scoring
def rec_state(pts, pol_pos):
    """Record-level state: a positive record is usable only if every point is; unknown if any point is unknown."""
    st = [s for s, _, _ in pts]
    if 'unusable' in st:
        return 'unusable'
    if 'unknown' in st:
        return 'unknown'
    return 'usable'


def rec_p(pts):
    ps = [p for _, p, _ in pts if p is not None]
    return min(ps) if len(ps) == len(pts) else None


def klass(kind):
    for name, ks in (('published_unusable', RESTR), ('published_specific', PUB_SPEC), ('published_generic', PUB_GEN),
                     ('inferred', INFERRED), ('uncertain', UNCERTAIN)):
        if kind in ks:
            return name


def metrics(recs):
    out = {}
    for cfg in CONFIGS:
        by = defaultdict(list)
        for r in recs:
            pts = r['pts'][cfg]
            if r['kind'] == 'seg_gnss_interval':
                hi = [p for p, g in zip(pts, r['grp']) if g == 'hi']
                lo = [p for p, g in zip(pts, r['grp']) if g == 'lo']
                by['uncertain_interval'].append((rec_state(hi, True), rec_state(lo, True), None))
                continue
            by[klass(r['kind'])].append((rec_state(pts, True), rec_p(pts), r['kind']))
        m = {}
        for k, v in by.items():
            n = len(v)
            if k == 'uncertain_interval':
                m[k] = dict(n=n, usable_at_mea=sum(a == 'usable' for a, _, _ in v) / n,
                            usable_at_gnss_mea=sum(b == 'usable' for _, b, _ in v) / n,
                            unknown_at_gnss_mea=sum(b == 'unknown' for _, b, _ in v) / n)
                continue
            st = Counter(s for s, _, _ in v)
            d = dict(n=n, usable=st['usable'] / n, unusable=st['unusable'] / n, unknown=st['unknown'] / n)
            ps = [p for _, p, _ in v if p is not None]
            d['uncertain_0p2_0p8'] = float(np.mean([(0.2 < p < 0.8) for p in ps])) if ps else None
            if k == 'published_unusable':
                d['false_reception'] = d['usable']
            elif k != 'uncertain':
                d['false_loss'] = d['unusable']
            m[k] = d
        # discrimination: P(usable) for published positives (specific+generic+inferred) vs restrictions
        pos = [rec_p(r['pts'][cfg]) for r in recs if klass(r['kind']) in ('published_specific', 'published_generic', 'inferred')]
        neg = [rec_p(r['pts'][cfg]) for r in recs if klass(r['kind']) == 'published_unusable']
        pos = np.array([p for p in pos if p is not None]); neg = np.array([p for p in neg if p is not None])
        if len(pos) and len(neg):
            m['auc_pos_vs_restr'] = float(((pos[:, None] > neg[None, :]) + 0.5 * (pos[:, None] == neg[None, :])).mean())
            y = np.r_[np.ones(len(pos)), np.zeros(len(neg))]
            pp = np.clip(np.r_[pos, neg], 1e-4, 1 - 1e-4)
            m['brier'] = float(np.mean((pp - y) ** 2))
        out[cfg] = m
    return out


def bootstrap(recs, a, b, n=2000):
    """Station bootstrap of (a - b) in false reception (restrictions) and false loss (specific assurance)."""
    rng = np.random.default_rng(SEED)
    by = defaultdict(list)
    for r in recs:
        by[r['st']].append(r)
    sts = sorted(by)

    def stat(rs):
        fr = {c: [] for c in (a, b)}
        fl = {c: [] for c in (a, b)}
        for r in rs:
            k = klass(r['kind'])
            for c in (a, b):
                s = rec_state(r['pts'][c], True)
                if k == 'published_unusable':
                    fr[c].append(s == 'usable')
                elif k == 'published_specific':
                    fl[c].append(s == 'unusable')
        return (np.mean(fr[a]) - np.mean(fr[b]) if fr[a] else 0.0, np.mean(fl[a]) - np.mean(fl[b]) if fl[a] else 0.0)

    point = stat(recs)
    draws = np.array([stat([r for s in rng.choice(sts, len(sts)) for r in by[s]]) for _ in range(n)])
    lo, hi = np.percentile(draws, [2.5, 97.5], axis=0)
    return dict(false_reception_diff=point[0], fr_ci95=[lo[0], hi[0]], false_loss_specific_diff=point[1],
                fl_ci95=[lo[1], hi[1]], n_draws=n,
                b2_pass=bool(point[0] <= -0.10 and hi[0] < 0 and point[1] <= 0.02))


def physical(recs):
    """L1 margins by evidence class. There is no measured RF data, so this only describes the estimate."""
    out = {}
    by = defaultdict(list)
    for r in recs:
        by[klass(r['kind'])].append(min(r['m']))
    for k, v in by.items():
        v = np.array(v)
        out[k] = dict(n=len(v), margin_p10=float(np.percentile(v, 10)), margin_median=float(np.median(v)),
                      frac_margin_below_0=float(np.mean(v < 0)))
    out['note'] = 'nominal P.528 link margin (19.2 dBW EIRP, -123 dBW); no measured field strength exists to compare'
    return out


# ------------------------------------------------------------------ L4 along tracks
def receiver_outcomes(ev, S, R, F, coefs, folds, sfeat):
    """Fly arcs across every parsed restriction sector of the 60 stations (at the restriction point's distance
    and altitude, 140 kt, 1 s updates), with the restriction known (compliance) and hidden (held-out), and
    airway records at their MEA. L1 off the evidence points comes from the C2 table (lut_qualify.Table)."""
    import lut_qualify as Q
    g = Q.ld('grid')
    D = np.linspace(0, 500, 801)
    H = np.geomspace(1.5, 20000, 189)
    idx = np.r_[np.arange(0, 8), np.arange(8, 801, 4)]
    C2 = Q.Table(D[idx], H[::2], g['A'].reshape(801, 189)[idx][:, ::2], excess=True)
    fold_of = {s: k for k, f in enumerate(folds) for s in f}
    st_coef = {s: np.array(coefs['station_5fold'][fold_of[s]]['False']) for s in S}
    kt = 140.0
    out = {}
    for mode in ('known', 'hidden'):
        agg = defaultdict(lambda: Counter())
        for r in ev:
            if r['kind'] != 'restr_neg':
                continue
            p = r['pts'][0]
            s = S[p['st']]
            cl = [c for c in R[p['st']] if c['text'] == r['meta']['clause']]
            if not cl or cl[0]['a'] is None:
                continue
            c = cl[0]
            d0, _ = inverse(s['lat'], s['lon'], p['lat'], p['lon'])
            dn = d0 / NM
            width = (c['b'] - c['a']) % 360 + 1
            span = width + 20.0
            n = max(2, int(span * math.radians(1) * dn / (kt / 3600.0)))
            x0 = F[f"{p['st']}|{p['lat']}|{p['lon']}|{p['alt_ft']}"]
            for cfg in ('1_ssv', '3_p528', '4_p528_constraints', '5b_p528_l2fit_constraints'):
                rx = l4.Receiver()
                prev, trans, first_in_checked = None, 0, None
                for k in range(n + 1):
                    az_mag = (c['a'] - 10.0 + span * k / n) % 360
                    az_true = (az_mag + s['var_deg']) % 360
                    h2 = (p['alt_ft'] - s['elev_ft']) * FT
                    L = float(C2(dn * NM / 1000, max(h2, 1.5))) + 20 * math.log10(s['freq'] / 113.0)
                    m = float(l1_margin(L))
                    inside = pr71_restricted(s, [c], az_true, dn, p['alt_ft'])
                    restr_flag = inside and mode == 'known' and cfg.startswith(('4', '5'))
                    gok = True
                    if cfg == '1_ssv':
                        m = 30.0 if in_ssv(s['cls'], p['alt_ft'] - s['elev_ft'], dn) else -30.0
                    if cfg.startswith('5'):
                        x = dict(x0, az=az_true)
                        q = 1 - (1 - l2_documented(x)) * (1 - sig(np.dot(st_coef[p['st']], l2_covariates(x, s, sfeat))))
                        gok = float(Phi(m / SIG)) * (1 - q) >= 0.5
                    o = rx.update(1.0, [l4.Cand(p['st'], m, az_mag, guidance_ok=gok, restricted=restr_flag)])
                    if k < 15:
                        continue  # let acquisition and ident settle before scoring
                    a = agg[cfg]
                    a['in' if inside else 'out'] += 1
                    a['in_valid' if inside and o.guidance_valid else 'x'] += 1
                    a['in_ident' if inside and o.ident else 'y'] += 1
                    a['out_valid' if (not inside) and o.guidance_valid else 'z'] += 1
                    if inside and first_in_checked is None:
                        first_in_checked = o.guidance_valid
                        a['first_in_update_valid'] += bool(o.guidance_valid)
                        a['arcs'] += 1
                    if prev is not None and o.guidance_valid != prev:
                        trans += 1
                    prev = o.guidance_valid
                agg[cfg]['transitions'] += trans
        out[mode] = {cfg: dict(arcs=a['arcs'], in_sector_valid=a['in_valid'] / max(a['in'], 1),
                               in_sector_ident=a['in_ident'] / max(a['in'], 1),
                               out_sector_valid=a['out_valid'] / max(a['out'], 1),
                               first_in_sector_update_valid=a['first_in_update_valid'],
                               transitions_per_arc=a['transitions'] / max(a['arcs'], 1)) for cfg, a in agg.items()}
    # airway records at their MEA: fraction of time guidance valid (the record is an input assurance here)
    aw = defaultdict(Counter)
    for r in ev:
        if r['kind'] != 'seg_mea_pos':
            continue
        pts = r['pts']
        for cfg in ('3_p528', '4_p528_constraints'):
            rx = l4.Receiver()
            for a, b in zip(pts, pts[1:]):
                dseg, az = inverse(a['lat'], a['lon'], b['lat'], b['lon'])
                n = max(1, int(dseg / NM / (kt / 3600.0) / 5))   # 5 s updates along the segment
                for k in range(n):
                    lat, lon = direct(a['lat'], a['lon'], az, dseg * k / n)
                    s = S[a['st']] if k < n / 2 else S[b['st']]
                    dd, azs = inverse(s['lat'], s['lon'], lat, lon)
                    h2 = (r['meta']['mea'] - s['elev_ft']) * FT
                    if dd / 1000 > 500 or h2 > 20000:
                        continue
                    L = float(C2(dd / 1000, max(h2, 1.5))) + 20 * math.log10(s['freq'] / 113.0)
                    o = rx.update(5.0, [l4.Cand(s['id'], float(l1_margin(L)), azs)])
                    aw[cfg]['n'] += 1
                    aw[cfg]['valid'] += o.guidance_valid
    out['airways_at_mea'] = {cfg: dict(updates=c['n'], guidance_valid=c['valid'] / max(c['n'], 1)) for cfg, c in aw.items()}
    out['note'] = ('config 4 on airways uses the L1 signal for acquisition; the published assurance is not used to raise '
                   'the signal. Config 2 has no signal model and cannot drive a receiver outside assured airspace.')
    return out


def print_tables(res):
    for split, m in res['metrics'].items():
        print('\n==', split)
        for cfg, d in m.items():
            row = [cfg[:28].ljust(28)]
            for k in ('published_unusable', 'published_specific', 'published_generic', 'inferred'):
                if k in d:
                    v = d[k]
                    key = 'false_reception' if k == 'published_unusable' else 'false_loss'
                    row.append(f"{k[:10]} {v[key]:.3f}/unk {v['unknown']:.3f} (n={v['n']})")
            row.append(f"AUC {d.get('auc_pos_vs_restr', float('nan')):.3f}")
            print(' | '.join(row))
    for k in ('bootstrap_5a_vs_4', 'bootstrap_5b_vs_4', 'bootstrap_6_vs_4', 'conflicts', 'physical_signal', 'receiver'):
        print(k, json.dumps(res[k], indent=0)[:1800])


if __name__ == '__main__':
    main()
