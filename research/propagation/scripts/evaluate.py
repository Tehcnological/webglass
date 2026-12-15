"""Fit and compare the six models on identical held-out evidence. Seeded; writes results/*.json.

Models
  M1 SSV        published standard service volume (AIM TBL 1-1-1 + AC 00-31A lower edge), binary
  M2 FG         FlightGear newnavradio.cxx VOR signal quality (reimplemented, GPL-2.0-or-later)
  M3 P528       P.528 p=95 %, nominal 19.2 dBW EIRP vs -123 dBW, no calibration
  M4 ITM        ITM p2p with 3DEP terrain, same link budget, no calibration (terminal height capped at 3,000 m)
  M5 P528+cal   P.528 + regularized calibration (class EIRP, receiver threshold, station offset, directional
                Fourier terms, model sigma) + guidance-quality and interference factors
  M6 hybrid     P.528 + terrain excess (ITM real - ITM smooth, same terminals) + the same calibration
Ablations: M6u = hybrid physics without calibration; M6x = naive double-counted sum (P.528 + ITM attenuation
relative to free space), without calibration.
"""
import json, math, os, sys, time
import numpy as np
from scipy.optimize import minimize
from scipy.special import log_ndtr, ndtr, expit
from common import *

FEATS = None
W_OTHER = 0.3     # P(MEA - GNSS MEA gap not caused by VOR reception), assumed
SIG0 = 6.0        # fixed probit scale for the uncalibrated physical models (dB), assumed
DU_REQ, DU_SIG = 20.0, 3.0   # ICAO co-channel D/U (6050.32B para. 1003 cites 20 dB + 3 dB = 23 dB assignment)
CLASSES = ['T', 'L', 'H', 'VL', 'VH']
FG_NOMINAL = {'T': 25.0, 'L': 40.0, 'VL': 40.0, 'H': 130.0, 'VH': 130.0}
FG_TBL = {  # fgdata Navaids/range.{term,low,high} @ 6871bfba
    'term': [(0, 7), (166.6, 10), (320, 15), (650, 20), (1000, 25), (12000, 50), (18000, 0)],
    'low': [(0, 7), (166.6, 10), (320, 15), (650, 20), (1000, 25), (18000, 50), (27000, 0)],
    'high': [(0, 10), (100, 15), (200, 20), (300, 25), (500, 30), (750, 35), (1000, 40), (14500, 100), (18000, 130),
             (31500, 200), (45000, 130), (60000, 100), (75000, 0)]}
HARD_NEG = ('restr_neg', 'restr_facility')
SOFT_NEG = ('mra_soft_neg', 'seg_gap_neg', 'seg_maa_neg')


def interp(tbl, x):
    if x <= tbl[0][0]:
        return tbl[0][1]
    for (x0, y0), (x1, y1) in zip(tbl, tbl[1:]):
        if x <= x1:
            return y0 + (y1 - y0) * (x - x0) / (x1 - x0)
    return tbl[-1][1]


def fg_quality(cls, h_ath_ft, d_nm):
    """newnavradio.cxx VOR::ServiceVolume::adjustRange + NavRadioComponent/VOR::computeSignalQuality_norm."""
    h = max(0.0, h_ath_ft)
    nom = FG_NOMINAL[cls]
    if nom < 25.0 + 1e-9:
        rng = interp(FG_TBL['term'], h) * 1.3
    elif nom < 50.0 + 1e-9:
        rng = interp(FG_TBL['low'], h) * nom / 40.0 * 1.3
    else:
        rng = interp(FG_TBL['high'], h) * nom / 130.0 * 1.3
    slant = math.hypot(d_nm, h / 6076.12)
    cone = 0.5 * h / 6000.0  # nm
    if d_nm < cone:
        t = 1 - d_nm / cone if cone > 0 else 1
        return 1 - t * t
    if slant <= rng:
        return 1.0
    return rng * rng / (slant * slant) if rng > 0 else 0.0


# ------------------------------------------------------------------ data assembly
class Data:
    """Flat arrays over points, with record -> point index lists."""

    def __init__(self, recs, sample, sfeat):
        self.recs = recs
        self.S = {s['id']: s for s in sample}
        self.sids = sorted(self.S)
        self.sidx = {s: i for i, s in enumerate(self.sids)}
        P = []
        self.rec_pts = []
        for r in recs:
            idx = []
            for p in r['pts']:
                idx.append(len(P))
                P.append(p)
            self.rec_pts.append(np.array(idx))
        self.P = P
        n = len(P)
        f = [FEATS[f"{p['st']}|{p['lat']}|{p['lon']}|{p['alt_ft']}"] for p in P]
        self.st = np.array([self.sidx[p['st']] for p in P])
        self.cls = np.array([CLASSES.index(self.S[p['st']]['cls']) for p in P])
        self.az = np.radians([x['az'] for x in f])
        self.d_nm = np.array([x['d_nm'] for x in f])
        self.h_ath = np.array([x['h_ath_ft'] for x in f])
        self.L528 = np.array([x['L528_95'] for x in f])
        self.L528_50 = np.array([x['L528_50'] for x in f])
        self.Litm = np.array([x['Litm_real'] for x in f])
        self.Lsm = np.array([x['Litm_smooth'] for x in f])
        self.delta = self.Litm - self.Lsm          # ITM terrain excess (terminal height capped at 3,000 m)
        self.dke = np.array([x['J_real'] - x['J_smooth'] for x in f])  # knife-edge terrain excess, any height
        self.clear = np.clip(np.array([x['clear_deg'] for x in f]), -3, 3)
        self.Lfs_itm = np.array([x['Litm_smooth'] - x['itm_Aref_s'] for x in f])  # ITM free-space reference
        self.Aref_itm = np.array([x['itm_Aref'] for x in f])
        self.Lund = np.array([x['Lund_528'] if x['Lund_528'] is not None else 400.0 for x in f])
        self.clamped = np.array([x['itm_clamped'] for x in f])
        self.mode528 = np.array([x['mode528'] for x in f])
        self.ssv = np.array([in_ssv(self.S[p['st']]['cls'], x['h_ath_ft'], x['d_nm']) for p, x in zip(P, f)])
        self.fgq = np.array([fg_quality(self.S[p['st']]['cls'], x['h_ath_ft'], x['d_nm']) for p, x in zip(P, f)])
        rough = np.array([sfeat[s]['rough10_m'] for s in self.sids])
        lr = np.log(rough + 10.0)
        self.zrough_st = (lr - lr.mean()) / lr.std()
        self.grp = np.array([p.get('grp', '') for p in P])
        self.w = np.array([r['w'] for r in recs])
        self.kind = [r['kind'] for r in recs]
        self.pol = [r['pol'] for r in recs]


# ------------------------------------------------------------------ calibrated model
class Calib:
    """margin_i = 19.2 + b_cls + u_s + g_s(az) - L_i - T ; P(usable) = Phi(m/sigma) (1-q_g) (1-q_i)."""
    PRIOR = dict(T=(-123.0, 4.0), b=(0.0, 3.0), bT=(-3.0, 3.0), u=(0.0, 3.0), g=(0.0, 2.0), logsig=(math.log(6.0), 0.5),
                 g0=(-3.0, 2.0), g1=(0.0, 1.0))

    def __init__(self, D, loss, directional=True, terrain_guidance=False):
        self.D, self.loss, self.directional = D, loss, directional
        # guidance-quality covariates per point: intercept [+ station roughness + clearance angle (terrain)]
        cols = [np.ones(len(loss))]
        if terrain_guidance:
            cols += [D.zrough_st[D.st], D.clear]
        self.Xg = np.stack(cols, 1)
        self.kg = self.Xg.shape[1]
        ns = len(D.sids)
        self.ns = ns
        self.nf = 4 if directional else 0
        # parameter vector layout
        self.iT = 0
        self.ib = 1
        self.iu = 6
        self.ig = 6 + ns
        self.isig = self.ig + ns * self.nf
        self.ig0 = self.isig + 1
        self.n = self.isig + 1 + self.kg
        pm = np.zeros(self.n)
        ps = np.zeros(self.n)
        pm[0], ps[0] = self.PRIOR['T']
        for c in range(5):
            pm[1 + c], ps[1 + c] = self.PRIOR['bT'] if CLASSES[c] == 'T' else self.PRIOR['b']
        pm[self.iu:self.ig], ps[self.iu:self.ig] = self.PRIOR['u']
        pm[self.ig:self.isig], ps[self.ig:self.isig] = self.PRIOR['g']
        pm[self.isig], ps[self.isig] = self.PRIOR['logsig']
        pm[self.ig0], ps[self.ig0] = self.PRIOR['g0']
        pm[self.ig0 + 1:], ps[self.ig0 + 1:] = self.PRIOR['g1']
        self.pm, self.ps = pm, ps
        a = D.az
        self.basis = np.stack([np.cos(a), np.sin(a), np.cos(2 * a), np.sin(2 * a)], 1) if directional else np.zeros((len(a), 0))
        # interference: fixed per point, from the model's own desired loss (p=50 analogue)
        Ldes50 = loss - D.L528 + D.L528_50
        self.qi = np.clip(ndtr((DU_REQ - (D.Lund - Ldes50)) / DU_SIG), 0, 1 - 1e-9)
        self.fixed = {}

    def margin(self, th):
        D = self.D
        m = EIRP_REF_DBW + th[self.ib + D.cls] + th[self.iu + D.st] - self.loss - th[self.iT]
        if self.directional:
            G = th[self.ig:self.isig].reshape(self.ns, 4)
            m = m + np.einsum('ij,ij->i', self.basis, G[D.st])
        return m

    def rec_terms(self, th, rec_ids, m=None, sig=None, unseen=None):
        """Per record: (loglik, dlogL/dm at argmin point(s), dlogL/dlogsig, dlogL/dlogit_qg, P_usable)."""
        D = self.D
        if m is None:
            m = self.margin(th)
        if sig is None:
            sig = np.exp(th[self.isig])
        qg_pt = np.clip(expit(self.Xg @ th[self.ig0:self.ig0 + self.kg]), 1e-9, 1 - 1e-9)
        out = []
        for r in rec_ids:
            idx = D.rec_pts[r]
            s = sig
            if unseen is not None and unseen[r]:
                s = math.sqrt(sig ** 2 + self.ps[self.iu] ** 2 + (2 * self.ps[self.ig] ** 2 if self.directional else 0))
            pol = D.pol[r]
            if pol == 'interval':
                hi = idx[D.grp[idx] == 'hi']
                lo = idx[D.grp[idx] == 'lo']
                ih, il = hi[np.argmin(m[hi])], lo[np.argmin(m[lo])]
                zh, zl = m[ih] / s, m[il] / s
                Ph, Pl = ndtr(zh), ndtr(zl)
                band = max(Ph - Pl, 1e-6)
                lik = (1 - W_OTHER) * band + W_OTHER * Ph
                phh, phl = math.exp(-zh * zh / 2) / math.sqrt(2 * math.pi), math.exp(-zl * zl / 2) / math.sqrt(2 * math.pi)
                dzh = ((1 - W_OTHER) * (phh if Ph - Pl > 1e-6 else 0) + W_OTHER * phh) / lik
                dzl = (-(1 - W_OTHER) * (phl if Ph - Pl > 1e-6 else 0)) / lik
                out.append((math.log(lik), ((ih, dzh / s), (il, dzl / s)), -(dzh * zh + dzl * zl), None, Ph, Pl))
                continue
            i = idx[np.argmin(m[idx])]
            z = m[i] / s
            qg = qg_pt[i]
            qi = self.qi[idx].max()
            logPhi = log_ndtr(z)
            phi_over_Phi = math.exp(-z * z / 2 - 0.5 * math.log(2 * math.pi) - logPhi)
            logU = logPhi + math.log1p(-qg) + math.log1p(-qi)
            U = math.exp(logU)
            if pol == 'pos':
                ll = logU
                dz = phi_over_Phi
                dlq = -qg  # d log(1-qg) / d logit(qg)
            else:
                U = min(U, 1 - 1e-12)
                ll = math.log1p(-U)
                dz = -U / (1 - U) * phi_over_Phi
                dlq = U / (1 - U) * qg
            out.append((ll, ((i, dz / s),), -dz * z, (i, dlq), U, None))
        return out

    def negpost(self, th, rec_ids):
        D = self.D
        m = self.margin(th)
        terms = self.rec_terms(th, rec_ids, m)
        dm = np.zeros(len(m))
        ll = 0.0
        dls = 0.0
        dgam = np.zeros(self.kg)
        for r, (l, grads, dlsig, dlq, U, _) in zip(rec_ids, terms):
            w = D.w[r]
            ll += w * l
            for i, g in grads:
                dm[i] += w * g
            dls += w * dlsig
            if dlq is not None:
                dgam += w * dlq[1] * self.Xg[dlq[0]]
        grad = np.zeros(self.n)
        grad[self.iT] = -dm.sum()
        np.add.at(grad, self.ib + D.cls, dm)
        np.add.at(grad, self.iu + D.st, dm)
        if self.directional:
            Gg = np.zeros((self.ns, 4))
            np.add.at(Gg, D.st, dm[:, None] * self.basis)
            grad[self.ig:self.isig] = Gg.ravel()
        grad[self.isig] = dls
        grad[self.ig0:self.ig0 + self.kg] = dgam
        # Gaussian priors
        z = (th - self.pm) / self.ps
        lp = -0.5 * np.sum(z * z)
        grad_p = -z / self.ps
        f = -(ll + lp)
        g = -(grad + grad_p)
        for k, v in self.fixed.items():
            g[k] = 0.0
        return f, g

    def fit(self, rec_ids, th0=None):
        th = self.pm.copy() if th0 is None else th0.copy()
        for k, v in self.fixed.items():
            th[k] = v
        res = minimize(self.negpost, th, args=(rec_ids,), jac=True, method='L-BFGS-B', options=dict(maxiter=3000))
        self.th = res.x
        self.res = res
        return res

    def hessian(self, rec_ids, eps=1e-4):
        n = self.n
        H = np.zeros((n, n))
        g0 = self.negpost(self.th, rec_ids)[1]
        for k in range(n):
            t = self.th.copy()
            t[k] += eps
            H[:, k] = (self.negpost(t, rec_ids)[1] - g0) / eps
        return (H + H.T) / 2


def gradcheck(C, rec_ids):
    rng = np.random.default_rng(SEED)
    th = C.pm + rng.normal(0, 0.3, C.n) * C.ps
    f, g = C.negpost(th, rec_ids)
    worst = 0.0
    for k in rng.choice(C.n, 12, replace=False).tolist() + [C.iT, C.isig] + list(range(C.ig0, C.n)):
        t = th.copy()
        t[k] += 1e-5
        num = (C.negpost(t, rec_ids)[0] - f) / 1e-5
        worst = max(worst, abs(num - g[k]) / (abs(num) + 1e-3))
    assert worst < 1e-2, f'gradient check failed: {worst}'
    return worst


# ------------------------------------------------------------------ fixed models -> per-record P(usable)
def fixed_probs(D, name, rec_ids):
    """(P_usable per record, decision usable per record, extra) for uncalibrated models."""
    if name == 'M1_SSV':
        pt_p = np.where(D.ssv, 0.98, 0.02)
        dec_pt = D.ssv
    elif name == 'M2_FG':
        pt_p = np.clip(D.fgq, 0.02, 0.98)
        dec_pt = D.fgq > 0.2  # FG in-range rule
    else:
        L = {'M3_P528': D.L528, 'M4_ITM': D.Litm, 'M6u_hybrid_uncal': D.L528 + D.dke,
             'M6u_hybrid_itm_uncal': D.L528 + D.delta, 'M6x_naive_sum': D.L528 + D.Aref_itm}[name]
        m = EIRP_REF_DBW - L - P_MIN_DBW
        pt_p = ndtr(m / SIG0)
        dec_pt = m >= 0
    P, dec, lo = [], [], []
    for r in rec_ids:
        idx = D.rec_pts[r]
        if D.pol[r] == 'interval':
            hi = idx[D.grp[idx] == 'hi']
            l = idx[D.grp[idx] == 'lo']
            P.append(pt_p[hi].min())
            dec.append(bool(dec_pt[hi].all()))
            lo.append((pt_p[l].min(), bool(dec_pt[l].all())))
        else:
            P.append(pt_p[idx].min())
            dec.append(bool(dec_pt[idx].all()))
            lo.append(None)
    return np.array(P), np.array(dec), lo


def score(D, rec_ids, P, dec, lo, sig_pred=None):
    """Metrics on a set of test records."""
    out = {}
    kinds = [D.kind[r] for r in rec_ids]
    pol = [D.pol[r] for r in rec_ids]
    w = D.w[rec_ids]
    pos = np.array([p == 'pos' for p in pol])
    hneg = np.array([k in HARD_NEG for k in kinds])
    sneg = np.array([k in SOFT_NEG for k in kinds])
    itv = np.array([p == 'interval' for p in pol])
    Pc = np.clip(P, 1e-4, 1 - 1e-4)
    if pos.any():
        out['false_loss'] = float(np.mean(~dec[pos]))
        out['n_pos'] = int(pos.sum())
    if hneg.any():
        out['false_reception_hard'] = float(np.mean(dec[hneg]))
        out['n_hard_neg'] = int(hneg.sum())
    if sneg.any():
        out['false_reception_soft'] = float(np.average(dec[sneg], weights=w[sneg]))
        out['n_soft_neg'] = int(sneg.sum())
    if itv.any():
        res = []
        for r, P_hi, d_hi, l in zip(np.array(rec_ids)[itv], P[itv], dec[itv], [lo[i] for i in np.where(itv)[0]]):
            res.append('false_loss' if not d_hi else ('floor_below_gnss' if l[1] else 'in_interval'))
        out['interval_in'] = float(np.mean([x == 'in_interval' for x in res]))
        out['interval_floor_below_gnss'] = float(np.mean([x == 'floor_below_gnss' for x in res]))
        out['interval_false_loss'] = float(np.mean([x == 'false_loss' for x in res]))
        out['n_interval'] = int(itv.sum())
    b = pos | hneg | sneg
    y = pos[b].astype(float)
    if b.any():
        out['logloss'] = float(-np.average(y * np.log(Pc[b]) + (1 - y) * np.log(1 - Pc[b]), weights=w[b]))
        out['brier'] = float(np.average((Pc[b] - y) ** 2, weights=w[b]))
        bins = np.minimum((Pc[b] * 10).astype(int), 9)
        ece = 0.0
        for k in range(10):
            sel = bins == k
            if sel.any():
                ece += sel.mean() * abs(Pc[b][sel].mean() - y[sel].mean())
        out['ece'] = float(ece)
        out['uncertain_frac'] = float(np.mean((Pc[b] > 0.2) & (Pc[b] < 0.8)))
    if pos.any() and hneg.any():
        # discrimination: P(usable) ranks a published positive above a restriction negative (ties count half)
        pp, nn = P[pos][:, None], P[hneg][None, :]
        out['auc_pos_vs_restr'] = float(((pp > nn) + 0.5 * (pp == nn)).mean())
    if sig_pred is not None:
        out['mean_pred_sigma_db'] = float(np.mean(sig_pred))
    out['n'] = len(rec_ids)
    return out


def calib_predict(C, rec_ids, unseen):
    th = C.th
    terms = C.rec_terms(th, rec_ids, unseen=unseen)
    sig = math.exp(th[C.isig])
    P = np.array([t[4] for t in terms])
    dec = P >= 0.5
    lo = []
    for r, t in zip(rec_ids, terms):
        if C.D.pol[r] == 'interval':
            lo.append((t[5], t[5] >= 0.5))
        else:
            lo.append(None)
    sp = []
    for r in rec_ids:
        if unseen[r]:
            sp.append(math.sqrt(sig ** 2 + C.ps[C.iu] ** 2 + (2 * C.ps[C.ig] ** 2 if C.directional else 0)))
        else:
            sp.append(sig)
    return P, dec, lo, np.array(sp)


def splits(D):
    rng = np.random.default_rng(SEED)
    strata = {}
    for s in D.sids:
        strata.setdefault(D.S[s]['stratum'], []).append(s)
    folds = [[] for _ in range(5)]
    for st in sorted(strata):
        ids = sorted(strata[st])
        rng.shuffle(ids)
        for i, s in enumerate(ids):
            folds[i % 5].append(s)
    rec_st = [set(r['stations']) for r in D.recs]
    allr = np.arange(len(D.recs))
    out = []
    for k, f in enumerate(folds):
        f = set(f)
        test = [r for r in allr if rec_st[r] & f]
        train = [r for r in allr if not (rec_st[r] & f)]
        out.append(('station_5fold', f'fold{k}', train, test, True))
    for region in ('WEST', 'NORTHEAST'):
        f = {s for s in D.sids if D.S[s]['stratum'] == region}
        test = [r for r in allr if rec_st[r] & f]
        train = [r for r in allr if not (rec_st[r] & f)]
        out.append((f'region_{region}', region, train, test, True))
    for name, pref in (('holdout_segments', 'seg_'), ('holdout_mra', 'mra_'), ('holdout_restrictions', 'restr_')):
        test = [r for r in allr if D.kind[r].startswith(pref)]
        train = [r for r in allr if not D.kind[r].startswith(pref)]
        out.append((name, name, train, test, False))
    return out, folds


def main():
    global FEATS
    FEATS = json.load(open(os.path.join(CACHE, 'features.json')))
    ev = load_json('evidence.json')['records']
    sample = load_json('sample.json')['stations']
    sfeat = load_json('station_features.json')
    D = Data(ev, sample, sfeat)
    allr = list(range(len(ev)))
    t0 = time.time()
    gc = max(gradcheck(Calib(D, D.L528), allr), gradcheck(Calib(D, D.L528 + D.dke, True, True), allr))
    print('gradient check rel err', gc)
    SPL, folds = splits(D)
    fixed_names = ['M1_SSV', 'M2_FG', 'M3_P528', 'M4_ITM', 'M6u_hybrid_uncal', 'M6u_hybrid_itm_uncal', 'M6x_naive_sum']
    calib_models = {'M5_P528_cal': (D.L528, False), 'M6_hybrid_cal': (D.L528 + D.dke, True),
                    'M6b_hybrid_itm_cal': (D.L528 + D.delta, True)}
    results = {}
    fitted = {}
    for split, fold, train, test, by_station in SPL:
        test_st = set()
        if by_station:
            for r in test:
                test_st |= set(D.recs[r]['stations'])
        unseen = np.zeros(len(ev), bool)
        if by_station:
            unseen[test] = True
        for name in fixed_names:
            P, dec, lo = fixed_probs(D, name, test)
            results.setdefault(split, {}).setdefault(name, []).append(score(D, test, P, dec, lo))
        for name, (L, tg) in calib_models.items():
            for directional in (True, False):
                C = Calib(D, L, directional, tg)
                C.fit(train)
                P, dec, lo, sp = calib_predict(C, test, unseen)
                key = name + ('' if directional else '_nodir')
                s = score(D, test, P, dec, lo, sp)
                s['train_converged'] = bool(C.res.success)
                results.setdefault(split, {}).setdefault(key, []).append(s)
        print(split, fold, len(train), len(test), round(time.time() - t0, 1), 's')
    # aggregate folds (record-weighted means)
    agg = {}
    for split, md in results.items():
        agg[split] = {}
        for name, lst in md.items():
            keys = set().union(*[l.keys() for l in lst])
            a = {}
            for k in keys:
                vals = [(l[k], l.get('n', 1)) for l in lst if k in l and isinstance(l[k], (int, float))]
                if not vals:
                    continue
                if k.startswith('n'):
                    a[k] = int(sum(v for v, _ in vals))
                else:
                    a[k] = float(np.average([v for v, _ in vals], weights=[n for _, n in vals]))
            agg[split][name] = a
    # per-kind breakdown for the region splits and the station folds (pooled)
    save_json(dict(folds=folds, gradcheck=gc, results=results, aggregate=agg,
                   assumptions=dict(W_OTHER=W_OTHER, SIG0=SIG0, DU_REQ=DU_REQ, DU_SIG=DU_SIG, prior=Calib.PRIOR,
                                    EIRP_REF=EIRP_REF_DBW, P_MIN=P_MIN_DBW, ANT_H_M=ANT_H_M)),
              'comparison.json', RESULTS)
    print(json.dumps(agg, indent=1)[:6000])


if __name__ == '__main__':
    main()
