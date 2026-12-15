"""Task A: qualify the compact P.528 table against fresh reference values (lut_ref.py), criteria in CRITERIA.md.

Writes results/lut_qualification.json and .cache/lut/*.i16 (tables for lut.mjs).
Usage: python -I lut_qualify.py
"""
import gzip, json, math, os
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..')
REF = os.path.join(ROOT, '.cache', 'ref')
LUT = os.path.join(ROOT, '.cache', 'lut')
OP = (122.0, 162.0)  # operational region: +/-20 dB around the 142.2 dB nominal budget (19.2 dBW - (-123 dBW))


def ld(name):
    return dict(np.load(os.path.join(REF, name + '.npz')))


def stats(e):
    e = np.abs(np.asarray(e, float))
    if e.size == 0:
        return dict(n=0)
    return dict(n=int(e.size), rms=float(np.sqrt(np.mean(e ** 2))), p95=float(np.percentile(e, 95)),
                p99=float(np.percentile(e, 99)), max=float(e.max()))


R_E = 6371.0


def lfs(d_km, h2_m, h1_m=5.0, f=113.0):
    """Free-space loss over the straight chord between the terminals above a 6,371 km sphere (no refraction)."""
    a1, a2 = R_E + h1_m / 1000, R_E + np.asarray(h2_m, float) / 1000
    r = np.sqrt(a1 * a1 + a2 * a2 - 2 * a1 * a2 * np.cos(np.asarray(d_km, float) / R_E))
    return 32.45 + 20 * np.log10(f) + 20 * np.log10(np.maximum(r, 1e-6))


class Table:
    """Bilinear in (d, ln h2), int16 at 0.1 dB, as #71's tables.py / bench.mjs, but over an explicit domain."""

    def __init__(self, D, H, A, excess=False):
        self.D, self.H, self.lnH, self.excess = D, H, np.log(H), excess
        if excess:  # store loss minus chord free-space loss; add it back analytically at lookup
            dd, hh = np.meshgrid(D, H, indexing='ij')
            A = A - lfs(dd, hh)
        self.q = np.round(A * 10).astype('<i2')
        self.T = self.q.astype(float) / 10

    def nodes(self):
        """Loss the table reproduces at its own nodes."""
        if not self.excess:
            return self.T
        dd, hh = np.meshgrid(self.D, self.H, indexing='ij')
        return self.T + lfs(dd, hh)

    def __call__(self, d, h2):
        return self._bilinear(d, h2) + (lfs(d, h2) if self.excess else 0.0)

    def _bilinear(self, d, h2):
        d, h2 = np.asarray(d, float), np.asarray(h2, float)
        fd = np.interp(d, self.D, np.arange(len(self.D)))
        fh = np.interp(np.log(h2), self.lnH, np.arange(len(self.H)))
        i = np.minimum(fd.astype(int), len(self.D) - 2)
        j = np.minimum(fh.astype(int), len(self.H) - 2)
        ti, tj = fd - i, fh - j
        T = self.T
        return ((1 - ti) * (1 - tj) * T[i, j] + ti * (1 - tj) * T[i + 1, j] + (1 - ti) * tj * T[i, j + 1]
                + ti * tj * T[i + 1, j + 1])

    def nbytes(self):
        return self.q.nbytes, len(gzip.compress(self.q.tobytes(), 9))


def region_stats(err, ref):
    op = (ref >= OP[0]) & (ref <= OP[1])
    return dict(all=stats(err), operational=stats(err[op]))


def a1_pass(rs):
    a, o = rs['all'], rs['operational']
    return bool(a['rms'] <= 0.5 and a['p99'] <= 1.5 and o.get('p99', 0) <= 1.0 and a['max'] <= 6.0)


def monotonicity(T, An, Mn):
    """Reversals beyond the radio horizon at the table's own nodes, where the reference is monotone."""
    Tn = T.nodes()
    bh = Mn != 1  # P.528 diffraction (2) or troposcatter (3)
    out = {}
    pair = bh[1:, :] & bh[:-1, :]
    ok = np.diff(An, axis=0) >= 0
    out['d'] = dict(pairs=int(pair.sum()), ref_reversals=int((pair & ~ok).sum()),
                    table_reversals_where_ref_monotone=int((pair & ok & (np.diff(Tn, axis=0) < -0.1)).sum()))
    pair = bh[:, 1:] & bh[:, :-1]
    ok = np.diff(An, axis=1) <= 0
    out['h2'] = dict(pairs=int(pair.sum()), ref_reversals=int((pair & ~ok).sum()),
                     table_reversals_where_ref_monotone=int((pair & ok & (np.diff(Tn, axis=1) > 0.1)).sum()))
    los = (Mn[1:, :] == 1) & (Mn[:-1, :] == 1)
    out['los_reference_reversals_along_d'] = dict(pairs=int(los.sum()), reversals=int((los & (np.diff(An, axis=0) < 0)).sum()))
    out['pass'] = out['d']['table_reversals_where_ref_monotone'] == 0 and out['h2']['table_reversals_where_ref_monotone'] == 0
    return out


def evaluate(T, An, Mn, pre):
    """A1, A2 (table + correction), A3a, A5, A6 for one table on one test set (pre = '' or 'fresh_')."""
    r = ld(pre + 'rand')
    e = T(r['d'], r['h2']) - r['A']
    res = dict(A1=region_stats(e, r['A']))
    res['A1']['pass'] = a1_pass(res['A1'])
    big = np.abs(e) > 1.0
    res['A1']['err_gt_1dB'] = dict(n=int(big.sum()), d_km_p50=float(np.median(r['d'][big])) if big.any() else None,
                                   loss_db_max=float(r['A'][big].max()) if big.any() else None)
    res['A2_table_plus_correction'] = {}
    for tag in ('f108', 'f11795'):
        x = ld(pre + tag)
        res['A2_table_plus_correction'][tag] = region_stats(T(x['d'], x['h2']) + 20 * np.log10(x['f'] / 113.0) - x['A'], x['A'])
    a3a = {}
    for tag in ('edge_d0', 'edge_d500', 'edge_h15', 'edge_h20k'):
        x = ld(pre + tag)
        rs = region_stats(T(x['d'], x['h2']) - x['A'], x['A'])
        rs['pass'] = a1_pass(rs)
        a3a[tag] = rs
    a3a['pass'] = bool(all(v['pass'] for v in a3a.values()))
    res['A3a'] = a3a
    res['A5_monotonicity'] = monotonicity(T, An, Mn)
    raw, gz = T.nbytes()
    res['A6'] = dict(raw_bytes=raw, gzip_bytes=gz, pass_=bool(raw <= 65536 and gz <= 32768))
    return res


def main():
    os.makedirs(LUT, exist_ok=True)
    out = {}
    g = ld('grid')
    D = np.linspace(0, 500, 801)
    H = np.geomspace(1.5, 20000, 189)
    A = g['A'].reshape(len(D), len(H))
    mode = g['mode'].reshape(len(D), len(H))
    assert np.allclose(g['d'].reshape(A.shape)[:, 0], D) and np.allclose(g['h2'].reshape(A.shape)[0], H)
    assert np.all(np.isfinite(A)) and (g['rtn'] == 0).all()
    # #71's table equals the fresh reference at its nodes (every 4th distance and height of the master grid)
    pr71 = np.fromfile(os.path.join(ROOT, '.cache', 'p528_pr71.i16'), '<i2').reshape(201, 48) / 10
    out['pr71_table_vs_fresh_reference_at_nodes'] = stats(pr71 - A[::4, ::4])
    rand = ld('rand')
    # ---- A8 resolution trade-off, both parameterizations, uniform grids
    trade = []
    for excess in (False, True):
        for sd in (1, 2, 4, 8, 16):
            for sh in (1, 2, 4):
                T = Table(D[::sd], H[::sh], A[::sd, ::sh], excess)
                rs = region_stats(T(rand['d'], rand['h2']) - rand['A'], rand['A'])
                raw, gz = T.nbytes()
                trade.append(dict(stored='excess over free space' if excess else 'loss', n_d=len(T.D), d_step_km=float(T.D[1] - T.D[0]),
                                  n_h=len(T.H), raw_bytes=raw, gzip_bytes=gz, rms=rs['all']['rms'], p99=rs['all']['p99'],
                                  max=rs['all']['max'], op_p99=rs['operational']['p99'], op_max=rs['operational']['max'],
                                  a1_pass=a1_pass(rs)))
    out['A8_resolution'] = trade
    passing = [t for t in trade if t['a1_pass']]
    out['A8_smallest_uniform_passing'] = min(passing, key=lambda t: t['raw_bytes']) if passing else None
    # ---- the table under test (#71, pre-registered) and the post-hoc candidate (C2)
    T71 = Table(D[::4], H[::4], A[::4, ::4])
    idx = np.r_[np.arange(0, 8), np.arange(8, 801, 4)]  # 0.625 km steps to 5 km, then 2.5 km
    C2 = Table(D[idx], H[::2], A[idx][:, ::2], excess=True)
    out['T71'] = dict(definition='#71 table: loss, 201 x 48 uniform, bilinear (d, ln h2)', first_test_set=evaluate(T71, A[::4, ::4], mode[::4, ::4], ''))
    out['C2'] = dict(definition='post hoc: excess over chord free-space loss, 207 distances (0.625 km to 5 km, then 2.5 km), 95 log heights',
                     first_test_set=evaluate(C2, A[idx][:, ::2], mode[idx][:, ::2], ''),
                     fresh_test_set=evaluate(C2, A[idx][:, ::2], mode[idx][:, ::2], 'fresh_'))
    # ---- A2 correction alone (exact reference values, independent of any table)
    a2 = {}
    for tag in ('f108', 'f11795', 'fband'):
        x, x113 = ld(tag), ld(tag + '_at113')
        a2[tag] = region_stats(x113['A'] + 20 * np.log10(x['f'] / 113.0) - x['A'], x['A'])
    a2['pass'] = bool(all(a2[t]['all']['rms'] <= 0.3 and a2[t]['all']['p99'] <= 1.0 for t in ('f108', 'f11795')))
    out['A2_correction_only'] = a2
    # ---- A3b station antenna height (a property of P.528, not of any table)
    base = ld('h1_5')
    a3b = {}
    for h1 in (3, 8, 10, 15, 30):
        x = ld(f'h1_{h1}')
        a3b[f'h1_{h1}m'] = region_stats(base['A'] - x['A'], x['A'])
    a3b['pass'] = bool(all(a3b[f'h1_{h}m']['operational']['p95'] <= 3.0 for h in (3, 8, 10)))
    out['A3b'] = a3b
    o = ld('outside')
    out['A3c_reference_outside_domain'] = [dict(d=float(d), h2=float(h), rtn=int(r), A=float(a)) for d, h, r, a in
                                           zip(o['d'], o['h2'], o['rtn'], o['A'])]
    # ---- A9 DME
    a9 = {}
    TD = Table(np.linspace(0, 500, 201), np.geomspace(1.5, 20000, 48), ld('dme_grid')['A'].reshape(201, 48))
    TDx = Table(np.linspace(0, 500, 401), np.geomspace(1.5, 20000, 95), ld('dme_grid_fine')['A'].reshape(401, 95))
    for tag in ('dme962', 'dme1087', 'dme1213'):
        x, x113 = ld(tag), ld(tag + '_at113')
        a9[tag] = dict(
            vor_table_113_plus_20logf=region_stats(T71(x['d'], x['h2']) + 20 * np.log10(x['f'] / 113) - x['A'], x['A']),
            vor_reference_113_plus_20logf=region_stats(x113['A'] + 20 * np.log10(x['f'] / 113) - x['A'], x['A']),
            dme_table_1087_201x48=region_stats(TD(x['d'], x['h2']) + 20 * np.log10(x['f'] / 1087) - x['A'], x['A']),
            dme_table_1087_401x95=region_stats(TDx(x['d'], x['h2']) + 20 * np.log10(x['f'] / 1087) - x['A'], x['A']))
    for k in ('vor_table_113_plus_20logf', 'dme_table_1087_201x48', 'dme_table_1087_401x95'):
        a9[k + '_passes_A1'] = bool(all(a1_pass(a9[t][k]) for t in ('dme962', 'dme1087', 'dme1213')))
        a9[k + '_operational_p99_max'] = max(a9[t][k]['operational']['p99'] for t in ('dme962', 'dme1087', 'dme1213'))
    a9['dme_table_bytes'] = {'201x48': dict(zip(('raw', 'gzip'), TD.nbytes())), '401x95': dict(zip(('raw', 'gzip'), TDx.nbytes()))}
    out['A9_dme'] = a9
    # tables and check vectors for lut.mjs
    T71.q.tofile(os.path.join(LUT, 'vor_t71.i16'))
    C2.q.tofile(os.path.join(LUT, 'vor_c2.i16'))
    fr = ld('fresh_rand')
    sel = np.random.default_rng(7).choice(len(fr['d']), 300, replace=False)
    json.dump(dict(c2_d=D[idx].tolist(), c2_h=H[::2].tolist(), d=fr['d'][sel].tolist(), h2=fr['h2'][sel].tolist(),
                   py_t71=T71(fr['d'][sel], fr['h2'][sel]).tolist(), py_c2=C2(fr['d'][sel], fr['h2'][sel]).tolist(),
                   ref=fr['A'][sel].tolist()), open(os.path.join(LUT, 'vectors.json'), 'w'))
    json.dump(out, open(os.path.join(ROOT, 'results', 'lut_qualification.json'), 'w'), indent=1)
    short = lambda ev: dict(A1=ev['A1']['pass'], A1_all={k: round(v, 3) for k, v in ev['A1']['all'].items()},
                            A1_op={k: round(v, 3) for k, v in ev['A1']['operational'].items()}, A3a=ev['A3a']['pass'],
                            A3a_fail=[k for k, v in ev['A3a'].items() if isinstance(v, dict) and not v['pass']],
                            A5=ev['A5_monotonicity']['pass'], A6=ev['A6'])
    print(json.dumps(dict(node=out['pr71_table_vs_fresh_reference_at_nodes'], T71=short(out['T71']['first_test_set']),
                          C2=short(out['C2']['first_test_set']), C2_fresh=short(out['C2']['fresh_test_set']),
                          A2=a2['pass'], A3b=a3b['pass'], smallest=out['A8_smallest_uniform_passing'],
                          dme={k: v for k, v in a9.items() if k.endswith(('_A1', '_max'))}), indent=1))


if __name__ == '__main__':
    main()
