"""Identifiability of the calibration parameters: Laplace posterior vs prior, profile likelihoods, and the
in-sample vs held-out gap that shows memorization. Fits on all evidence (this is analysis, not validation).
Writes results/identifiability.json.
"""
import json, math
import numpy as np
import evaluate as E
from common import *


def logpost_profile(C, rec, idx, grid, others_fixed=None):
    out = []
    th0 = None
    for v in grid:
        C.fixed = {idx: v}
        if others_fixed:
            C.fixed.update(others_fixed)
        r = C.fit(rec, th0)
        th0 = C.th
        f, _ = C.negpost(C.th, rec)
        z = (C.th - C.pm) / C.ps
        out.append((-f, -f + 0.5 * float(np.sum(z * z))))  # (log posterior, log likelihood)
    C.fixed = {}
    out = np.array(out)
    return dict(rel_logpost=(out[:, 0] - out[:, 0].max()).round(3).tolist(),
                rel_loglik=(out[:, 1] - out[:, 1].max()).round(3).tolist())


def groups(C):
    g = {'T_rx': [C.iT], 'class_EIRP': list(range(C.ib, C.ib + 5)), 'station_offset': list(range(C.iu, C.ig)),
         'directional': list(range(C.ig, C.isig)), 'log_sigma': [C.isig], 'guidance': list(range(C.ig0, C.n))}
    return {k: v for k, v in g.items() if v}


def analyse(D, name, L, terrain_guidance, rec):
    C = E.Calib(D, L, True, terrain_guidance)
    C.fit(rec)
    th = C.th.copy()
    H = C.hessian(rec)
    cov = np.linalg.inv(H + 1e-9 * np.eye(C.n))
    sd = np.sqrt(np.clip(np.diag(cov), 0, None))
    ratio = sd / C.ps
    out = dict(converged=bool(C.res.success), map={}, ratio={})
    out['map']['T_rx_dbw'] = float(th[C.iT])
    out['map']['class_eirp_dbw'] = {c: float(EIRP_REF_DBW + th[C.ib + i]) for i, c in enumerate(E.CLASSES)}
    out['map']['sigma_db'] = float(math.exp(th[C.isig]))
    out['map']['guidance'] = th[C.ig0:C.n].tolist()
    out['map']['margin_offset_db'] = {c: float(th[C.ib + i] - (th[C.iT] - P_MIN_DBW)) for i, c in enumerate(E.CLASSES)}
    for g, ids in groups(C).items():
        r = ratio[ids]
        out['ratio'][g] = dict(median=float(np.median(r)), min=float(r.min()), max=float(r.max()),
                               frac_below_0p5=float(np.mean(r < 0.5)))
    # correlation T vs class EIRP; sd of the identifiable difference (EIRP_c - T)
    out['corr_T_classEIRP'] = {c: float(cov[C.iT, C.ib + i] / (sd[C.iT] * sd[C.ib + i])) for i, c in enumerate(E.CLASSES)}
    out['sd_margin_offset'] = {}
    for i, c in enumerate(E.CLASSES):
        v = cov[C.ib + i, C.ib + i] + cov[C.iT, C.iT] - 2 * cov[C.iT, C.ib + i]
        prior = math.sqrt(C.ps[C.ib + i] ** 2 + C.ps[C.iT] ** 2)
        out['sd_margin_offset'][c] = dict(post=float(math.sqrt(max(v, 0))), prior=prior)
    # profile likelihoods
    gridT = np.arange(-150.0, -94.0, 5.0)
    out['profile_T_free_eirp'] = dict(grid=gridT.tolist(), **logpost_profile(C, rec, C.iT, gridT))
    fixed_b = {C.ib + i: C.pm[C.ib + i] for i in range(5)}
    out['profile_T_eirp_at_prior_mean'] = dict(grid=gridT.tolist(), **logpost_profile(C, rec, C.iT, gridT, fixed_b))
    gridS = np.log(np.array([2.0, 3, 4, 6, 8, 12, 16, 24]))
    out['profile_sigma'] = dict(grid_db=np.exp(gridS).round(1).tolist(), **logpost_profile(C, rec, C.isig, gridS))
    # per-station: evidence count vs shrinkage
    n_ev = np.zeros(len(D.sids))
    for r in rec:
        for s in D.recs[r]['stations']:
            n_ev[D.sidx[s]] += 1
    out['station_offset_ratio_vs_evidence'] = [dict(st=s, n=int(n_ev[i]), ratio=float(ratio[C.iu + i]),
                                                    u_map=float(th[C.iu + i])) for i, s in enumerate(D.sids)]
    # memorization: in-sample vs held-out (station folds) for directional vs no directional terms
    return out, C


def structural_check(D, L, tg, rec):
    """Likelihood-only profiles (flat priors on T and class EIRP; other priors kept), no directional terms.
    The likelihood depends on T and class EIRP only through EIRP_c - T, so the T profile must be flat."""
    C = E.Calib(D, L, False, tg)
    C.ps[C.iT] = 100.0
    C.ps[C.ib:C.ib + 5] = 100.0

    def loglik(th):
        f, _ = C.negpost(th, rec)
        z = (th - C.pm) / C.ps
        return -f + 0.5 * float(np.sum(z * z))
    out = {'T_profile': [], 'offset_profile': []}
    th0 = None
    for T in (-150.0, -140.0, -130.0, -123.0, -115.0, -105.0):
        C.fixed = {C.iT: T}
        C.fit(rec, th0)
        th0 = C.th
        out['T_profile'].append(dict(T=T, loglik=round(loglik(C.th), 2), eirp_VH=round(EIRP_REF_DBW + C.th[C.ib + 4], 2)))
    th0 = None
    for off in (-10.0, -5.0, 0.0, 5.0, 10.0, 15.0, 20.0, 25.0, 30.0):
        C.fixed = {C.iT: P_MIN_DBW}
        C.fixed.update({C.ib + i: off for i in range(5)})
        C.fit(rec, th0)
        th0 = C.th
        out['offset_profile'].append(dict(common_margin_offset_db=off, loglik=round(loglik(C.th), 2)))
    C.fixed = {}
    return out


def main():
    E.FEATS = json.load(open(os.path.join(CACHE, 'features.json')))
    ev = load_json('evidence.json')['records']
    D = E.Data(ev, load_json('sample.json')['stations'], load_json('station_features.json'))
    rec = list(range(len(ev)))
    res = {}
    for name, L, tg in (('M5_P528_cal', D.L528, False), ('M6_hybrid_cal', D.L528 + D.dke, True)):
        o, C = analyse(D, name, L, tg, rec)
        # in-sample scores with and without directional terms
        for directional in (True, False):
            C2 = E.Calib(D, L, directional, tg)
            C2.fit(rec)
            P, dec, lo, sp = E.calib_predict(C2, rec, np.zeros(len(ev), bool))
            o['in_sample' + ('' if directional else '_nodir')] = E.score(D, rec, P, dec, lo, sp)
        # sensitivity of the fitted margin offset to the weight given to "other causes" of MEA - GNSS MEA
        sens = {}
        for wo in (0.05, 0.3, 0.6):
            E.W_OTHER = wo
            C3 = E.Calib(D, L, False, tg)
            C3.fit(rec)
            sens[wo] = dict(T=float(C3.th[C3.iT]), eirp_VH=float(EIRP_REF_DBW + C3.th[C3.ib + 4]),
                            margin_offset_VH=float(C3.th[C3.ib + 4] - (C3.th[C3.iT] - P_MIN_DBW)),
                            sigma=float(math.exp(C3.th[C3.isig])))
        E.W_OTHER = 0.3
        o['w_other_sensitivity'] = sens
        o['structural_check'] = structural_check(D, L, tg, rec)
        print('structural', o['structural_check'])
        res[name] = o
        print(name, json.dumps({k: o[k] for k in ('map', 'ratio', 'sd_margin_offset', 'corr_T_classEIRP')}, indent=1))
        print('profile T free', o['profile_T_free_eirp'])
        print('profile T fixed eirp', o['profile_T_eirp_at_prior_mean'])
        print('profile sigma', o['profile_sigma'])
        print('w_other', sens)
    save_json(res, 'identifiability.json', RESULTS)


if __name__ == '__main__':
    main()
