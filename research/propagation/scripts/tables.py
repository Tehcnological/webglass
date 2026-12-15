"""Runtime forms of each model, built offline, with their cost, size and approximation error.

  P.528 global table   Lb(d, h2) at h1 = 5 m, 113 MHz, p = 95 %; frequency handled as +20 log10(f/113)
  per-station tables   az 5 deg x 48 distances (0-120 nm) x 16 heights (0-60,000 ft above station):
                         ITM absolute loss (M4), knife-edge terrain excess (M6), ITM terrain excess (M6b)
Stored quantized (0.1 dB int16 for absolute loss, 0.5 dB int8 for excess) and gzip-compressed to report size.
Writes .cache/tables/*.bin (for bench.mjs) and results/tables.json.
"""
import gzip, json, math, os, time
import multiprocessing as mp
import numpy as np
from common import *

TD = os.path.join(CACHE, 'tables')
D_KM = np.linspace(0, 500, 201)
H2_M = np.geomspace(1.5, 20000, 48)
AZ = np.arange(0, 360, 5.0)
DN = np.linspace(0, 120, 49)[1:]            # nm
HF = np.array([0, 500, 1000, 2000, 3000, 4000, 5000, 6500, 8000, 10000, 12500, 15000, 18000, 25000, 35000, 60000.0])  # ft above station


def p528_cell(a):
    import refs
    d, h2 = a
    h1, h2 = sorted((ANT_H_M, max(h2, 1.5)))
    rtn, r = refs.p528(d, h1, h2, 113.0, 0, 95.0)
    return r.A__db


def ke_grid(prof_z, dx, elev_m, f):
    """Knife-edge excess for every (distance, height) cell along one radial (vectorized)."""
    lam = 299.792458 / f
    A_E = 8.5e6
    out = np.zeros((len(DN), len(HF)))
    ht = elev_m + ANT_H_M
    for i, dn in enumerate(DN):
        d = dn * NM
        n = int(round(d / dx))
        x = np.arange(1, n) * dx
        if len(x) == 0:
            continue
        z = prof_z[1:n]
        b = x * (d - x) / (2 * A_E)
        k = np.sqrt(2 * d / (lam * x * (d - x)))
        alt = elev_m + HF * FT
        y = ht + (alt[:, None] - ht) * x[None, :] / d
        nr = ((z + b)[None, :] - y) * k[None, :]
        ns = ((elev_m + b)[None, :] - y) * k[None, :]
        J = lambda v: np.where(v > -0.78, 6.9 + 20 * np.log10(np.sqrt((v - 0.1) ** 2 + 1) + v - 0.1), 0.0)
        out[i] = J(nr.max(1)) - J(ns.max(1))
    return out


def station_tables(st):
    import refs
    from terrain import Dem
    t0 = time.time()
    dem = Dem(st)
    elev = st['elev_ft'] * FT
    f = st['freq']
    step = 500.0
    ke = np.zeros((len(AZ), len(DN), len(HF)))
    itm = np.zeros_like(ke)
    itm_d = np.zeros_like(ke)
    for a, az in enumerate(AZ):
        pfl = dem.profile(st['lat'], st['lon'], az, DN[-1] * NM, step)
        pfl[2] = elev
        z = np.array(pfl[2:])
        ke[a] = ke_grid(z, step, elev, f)
        for i, dn in enumerate(DN):
            n = int(round(dn * NM / step))
            sub = [float(n), step] + pfl[2:3 + n]
            flat = [float(n), step] + [elev] * (n + 1)
            for j, hf in enumerate(HF):
                alt = elev + hf * FT
                hr = min(max(alt - sub[-1], 0.5), 3000.0)
                hs = min(max(alt - elev, 0.5), 3000.0)
                _, Lr, _, _ = refs.itm_p2p(ANT_H_M, hr, sub, f, time=95.0)
                _, Ls, _, _ = refs.itm_p2p(ANT_H_M, hs, flat, f, time=95.0)
                itm[a, i, j] = Lr
                itm_d[a, i, j] = Lr - Ls
    return st['id'], ke, itm, itm_d, time.time() - t0


def interp3(T, az, dn, hf):
    """Trilinear lookup, az periodic. Mirrors bench.mjs."""
    fa = (az % 360) / 5.0
    a0 = int(fa) % len(AZ)
    a1 = (a0 + 1) % len(AZ)
    ta = fa - int(fa)
    fd = np.interp(dn, DN, np.arange(len(DN)))
    d0 = min(int(fd), len(DN) - 2)
    td = fd - d0
    fh = np.interp(hf, HF, np.arange(len(HF)))
    h0 = min(int(fh), len(HF) - 2)
    th = fh - h0
    v = 0.0
    for aa, wa in ((a0, 1 - ta), (a1, ta)):
        for dd, wd in ((d0, 1 - td), (d0 + 1, td)):
            for hh, wh in ((h0, 1 - th), (h0 + 1, th)):
                v += wa * wd * wh * T[aa, dd, hh]
    return v


def interp2(T, d_km, h2):
    fd = np.interp(d_km, D_KM, np.arange(len(D_KM)))
    fh = np.interp(math.log(max(h2, 1.5)), np.log(H2_M), np.arange(len(H2_M)))
    i0, j0 = min(int(fd), len(D_KM) - 2), min(int(fh), len(H2_M) - 2)
    ti, tj = fd - i0, fh - j0
    return ((1 - ti) * (1 - tj) * T[i0, j0] + ti * (1 - tj) * T[i0 + 1, j0] + (1 - ti) * tj * T[i0, j0 + 1]
            + ti * tj * T[i0 + 1, j0 + 1])


def main():
    os.makedirs(TD, exist_ok=True)
    workers = int(os.environ.get('WORKERS', '4'))
    sample = load_json('sample.json')['stations']
    res = {}
    t = time.time()
    with mp.Pool(workers) as pool:
        cells = [(d, h) for d in D_KM for h in H2_M]
        P = np.array(pool.map(p528_cell, cells, chunksize=32)).reshape(len(D_KM), len(H2_M))
        res['p528_table'] = dict(cells=P.size, wall_s=round(time.time() - t, 1), workers=workers,
                                 cpu_s_est=round((time.time() - t) * workers, 1))
        q = np.round(P * 10).astype('<i2')
        q.tofile(os.path.join(TD, 'p528.i16'))
        res['p528_table'].update(raw_bytes=q.nbytes, gzip_bytes=len(gzip.compress(q.tobytes(), 9)))
        print('p528 table', res['p528_table'])
        out = pool.map(station_tables, sample)
    per = {}
    for sid, ke, itm, itm_d, sec in out:
        qi = np.round(itm * 10).astype('<i2')
        qk = np.clip(np.round(ke * 2), -127, 127).astype('i1')
        qd = np.clip(np.round(itm_d * 2), -127, 127).astype('i1')
        qi.tofile(os.path.join(TD, f'{sid}.itm.i16'))
        qk.tofile(os.path.join(TD, f'{sid}.ke.i8'))
        qd.tofile(os.path.join(TD, f'{sid}.itmd.i8'))
        per[sid] = dict(cpu_s=round(sec, 1), itm_gzip=len(gzip.compress(qi.tobytes(), 9)),
                        ke_gzip=len(gzip.compress(qk.tobytes(), 9)), itmd_gzip=len(gzip.compress(qd.tobytes(), 9)),
                        itm_raw=qi.nbytes, ke_raw=qk.nbytes)
        np.save(os.path.join(TD, f'{sid}.npy'), np.stack([itm, ke, itm_d]))
    res['stations'] = per
    # approximation error against the exact per-point values used in the evaluation
    feats = json.load(open(os.path.join(CACHE, 'features.json')))
    S = {s['id']: s for s in sample}
    err = {'p528': [], 'itm': [], 'ke': [], 'itmd': []}
    for k, x in feats.items():
        sid = k.split('|')[0]
        st = S[sid]
        if x['d_nm'] > DN[-1] or x['h_ath_ft'] < 0 or x['h_ath_ft'] > HF[-1]:
            continue
        T = np.load(os.path.join(TD, f'{sid}.npy'))
        h2 = x['h_ath_ft'] * FT
        Lp = interp2(P, x['d_nm'] * NM / 1000, h2) + 20 * math.log10(st['freq'] / 113.0)
        err['p528'].append(Lp - x['L528_95'])
        err['itm'].append(interp3(T[0], x['az'], x['d_nm'], x['h_ath_ft']) - x['Litm_real'])
        err['ke'].append(interp3(T[1], x['az'], x['d_nm'], x['h_ath_ft']) - (x['J_real'] - x['J_smooth']))
        err['itmd'].append(interp3(T[2], x['az'], x['d_nm'], x['h_ath_ft']) - (x['Litm_real'] - x['Litm_smooth']))
    res['approx_error_db'] = {k: dict(n=len(v), rms=float(np.sqrt(np.mean(np.square(v)))),
                                      p95_abs=float(np.percentile(np.abs(v), 95))) for k, v in err.items()}
    res['grid'] = dict(az_step_deg=5, n_dist=len(DN), dist_nm=[float(DN[0]), float(DN[-1])], heights_ft=HF.tolist(),
                       p528_d_km=[0, 500, len(D_KM)], p528_h2_m=[1.5, 20000, len(H2_M)])
    save_json(res, 'tables.json', RESULTS)
    print(json.dumps(res['approx_error_db'], indent=1))
    print('median per-station cpu s', np.median([v['cpu_s'] for v in per.values()]),
          'gzip itm/ke/itmd', np.median([v['itm_gzip'] for v in per.values()]),
          np.median([v['ke_gzip'] for v in per.values()]), np.median([v['itmd_gzip'] for v in per.values()]))


if __name__ == '__main__':
    main()
