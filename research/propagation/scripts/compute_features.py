"""Per evidence point: geometry, terrain, and the physical losses every model needs, from the reference code.

  L528_95 / L528_50   P.528 basic transmission loss (p = 95 % / 50 % of time), smooth earth, h1 = ANT_H_M above
                      station ground, h2 = aircraft height above station ground (min 1.5 m)
  Litm_real           ITM point-to-point, 3DEP profile, time 95 / location 50 / situation 50
  Litm_smooth         ITM point-to-point on a flat profile at station elevation, same terminals and settings
  Lund_528            power-sum co-channel (same frequency) undesired loss over all NASR VOR-family stations within
                      600 km, P.528 p=50 (interference side)
Writes .cache/features.json (keyed by point key) and data/station_features.json.
"""
import json, math, os, sys, time
import multiprocessing as mp
from common import *

ITM_STEP_M = 500.0
ITM_HMAX = 3000.0
A_E = 8.5e6  # 4/3 effective earth radius (m) for the knife-edge geometry


def j_nu(nu):
    """Single knife-edge loss (dB), the standard Fresnel-Kirchhoff approximation (as in ITU-R P.526 eq. 31)."""
    return 6.9 + 20 * math.log10(math.sqrt((nu - 0.1) ** 2 + 1) + nu - 0.1) if nu > -0.78 else 0.0


def knife_edge(pfl, h_tx_m, alt_m, f_mhz):
    """Principal-edge (Deygout first edge) diffraction for the real profile and for a smooth profile at the
    station elevation, both on the same 4/3 curved earth and same terminals. Returns (J_real, J_smooth, clear_deg):
    the terrain excess J_real - J_smooth leaves the smooth-earth part to P.528. Valid at any aircraft height."""
    n, dx = int(pfl[0]), pfl[1]
    z = pfl[2:]
    d = n * dx
    lam = 299.792458 / f_mhz
    ht = z[0] + h_tx_m
    nu_r = nu_s = -9.0
    th_max = -9.0
    for i in range(1, n):
        x = i * dx
        b = x * (d - x) / (2 * A_E)
        y = ht + (alt_m - ht) * x / d
        k = math.sqrt(2 * d / (lam * x * (d - x)))
        nu_r = max(nu_r, (z[i] + b - y) * k)
        nu_s = max(nu_s, (z[0] + b - y) * k)
        th_max = max(th_max, math.atan((z[i] - ht) / x - x / (2 * A_E)))
    eps = math.atan((alt_m - ht) / d - d / (2 * A_E))
    return j_nu(nu_r), j_nu(nu_s), math.degrees(eps - th_max)


def key(p):
    return f"{p['st']}|{p['lat']}|{p['lon']}|{p['alt_ft']}"


def p528_loss(d_km, h_a, h_b, f, p):
    import refs
    h1, h2 = sorted((max(1.5, h_a), max(1.5, h_b)))
    h2 = min(h2, 20000.0)
    rtn, r = refs.p528(max(d_km, 0.0), h1, h2, f, 0, p)
    if rtn not in (0, 11):
        raise RuntimeError(f'p528 rtn {rtn}')
    return r.A__db, r.A_fs__db, r.propagation_mode


def work(args):
    import refs
    from terrain import Dem
    st, pts, cochan = args
    dem = Dem(st)
    f = st['freq']
    elev_m = st['elev_ft'] * FT
    out = {}
    for p in pts:
        d_m, az = inverse(st['lat'], st['lon'], p['lat'], p['lon'])
        alt_m = p['alt_ft'] * FT
        h2 = alt_m - elev_m
        ground = float(dem.sample(p['lat'], p['lon']))
        L95, Lfs, mode = p528_loss(d_m / 1000, ANT_H_M, h2, f, 95.0)
        L50, _, _ = p528_loss(d_m / 1000, ANT_H_M, h2, f, 50.0)
        pfl = dem.profile(st['lat'], st['lon'], az, max(d_m, 2000.0), ITM_STEP_M)
        pfl[2] = elev_m  # surveyed station elevation; 30" DEM smooths summits
        h_rx = alt_m - pfl[-1]
        h_rx_c = min(max(h_rx, 0.5), ITM_HMAX)
        rtn, Lr, w, iv = refs.itm_p2p(ANT_H_M, h_rx_c, pfl, f, time=95.0)
        flat = pfl[:2] + [elev_m] * (len(pfl) - 2)
        h_rx_s = min(max(h2, 0.5), ITM_HMAX)
        rtn2, Ls, w2, iv2 = refs.itm_p2p(ANT_H_M, h_rx_s, flat, f, time=95.0)
        Jr, Js, clear = knife_edge(pfl, ANT_H_M, alt_m, f)
        # co-channel undesired, power sum
        acc = 0.0
        for u in cochan:
            du_m, _ = inverse(u['lat'], u['lon'], p['lat'], p['lon'])
            if du_m > 600e3:
                continue
            Lu, _, _ = p528_loss(du_m / 1000, ANT_H_M, alt_m - u['elev_ft'] * FT, f, 50.0)
            acc += 10 ** (-Lu / 10)
        out[key(p)] = dict(d_nm=d_m / NM, az=az, h_ath_ft=p['alt_ft'] - st['elev_ft'], ground_m=ground,
                           h_agl_m=alt_m - ground, L528_95=L95, L528_50=L50, Lfs=Lfs, mode528=mode,
                           Litm_real=Lr, itm_rtn=rtn, itm_mode=iv.mode, itm_Aref=iv.A_ref__db, itm_clamped=h_rx > ITM_HMAX,
                           Litm_smooth=Ls, itm_rtn_s=rtn2, itm_mode_s=iv2.mode, itm_Aref_s=iv2.A_ref__db,
                           theta_hzn_tx=iv.theta_hzn[0], J_real=Jr, J_smooth=Js, clear_deg=clear, h_rx_itm=h_rx, Lund_528=(-10 * math.log10(acc)) if acc > 0 else None)
    return out


def main():
    ev = load_json('evidence.json')['records']
    sample = {s['id']: s for s in load_json('sample.json')['stations']}
    allst = [s for s in load_json('stations_all.json') if s['status'].startswith('OPERATIONAL')]
    by_st = {}
    for r in ev:
        for p in r['pts']:
            by_st.setdefault(p['st'], {})[key(p)] = p
    tasks = []
    for sid, pts in by_st.items():
        st = sample[sid]
        cochan = [u for u in allst if u['freq'] == st['freq'] and u['id'] != sid]
        items = list(pts.values())
        for i in range(0, len(items), 25):
            tasks.append((st, items[i:i + 25], cochan))
    t = time.time()
    feats = {}
    with mp.Pool(int(os.environ.get("WORKERS", "4"))) as pool:
        for o in pool.imap_unordered(work, tasks):
            feats.update(o)
    print('points', len(feats), 'seconds', round(time.time() - t, 1))
    json.dump(feats, open(os.path.join(CACHE, 'features.json'), 'w'))
    from terrain import Dem
    sf = {}
    for sid, st in sample.items():
        dem = Dem(st)
        sf[sid] = dict(rough10_m=dem.roughness(st['lat'], st['lon'], 10.0), rough40_m=dem.roughness(st['lat'], st['lon'], 40.0),
                       n_cochannel_600km=sum(1 for u in allst if u['freq'] == st['freq'] and u['id'] != sid
                                             and inverse(u['lat'], u['lon'], st['lat'], st['lon'])[0] < 600e3))
    save_json(sf, 'station_features.json')


if __name__ == '__main__':
    main()
