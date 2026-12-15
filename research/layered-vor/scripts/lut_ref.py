"""Fresh NTIA P.528 reference values for qualifying the compact lookup table (task A).

Reference: NTIA/p528 @ 34c6e281 (P.528-5), the unmodified MSVC build from #71 (copied into .cache/build, SHA-256
checked below). Seed 20261216, independent of #71's points. Writes .cache/ref/*.npz (git-ignored).
Usage: python -I lut_ref.py [workers] [fresh]
"""
import ctypes as C, hashlib, math, os, sys, time
import multiprocessing as mp
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, '..', '.cache')
DLL = os.path.join(CACHE, 'build', 'p528.dll')
DLL_SHA = '6efbdec8f558b2e0cdae193d1948a15b17911abb542f2dc996ee9c280bfa8a51'
OUT = os.path.join(CACHE, 'ref')
SEED = 20261216


class R(C.Structure):
    _fields_ = [('mode', C.c_int), ('warnings', C.c_int), ('d__km', C.c_double), ('A__db', C.c_double),
                ('A_fs__db', C.c_double), ('A_a__db', C.c_double), ('theta_h1__rad', C.c_double)]


_lib = None


def call(args):
    """(d_km, h1_m, h2_m, f_mhz, pol, p) -> (rtn, A_db, mode, warnings). Terminals sorted (reference needs h1 <= h2)."""
    global _lib
    if _lib is None:
        _lib = C.CDLL(DLL)
        _lib.P528.argtypes = [C.c_double] * 4 + [C.c_int, C.c_double, C.POINTER(R)]
        _lib.P528.restype = C.c_int
    d, h1, h2, f, pol, p = args
    a, b = sorted((h1, h2))
    r = R()
    rtn = _lib.P528(d, a, b, f, int(pol), p, C.byref(r))
    return rtn, r.A__db, r.mode, r.warnings


def run(pool, name, cols):
    """cols: dict of equal-length arrays d, h1, h2, f, pol, p."""
    t = time.time()
    args = list(zip(*(np.asarray(cols[k], float).tolist() for k in ('d', 'h1', 'h2', 'f', 'pol', 'p'))))
    res = pool.map(call, args, chunksize=64)
    rtn, A, mode, warn = (np.array(x) for x in zip(*res))
    np.savez(os.path.join(OUT, name + '.npz'), rtn=rtn, A=A, mode=mode, warn=warn, **{k: np.asarray(v, float) for k, v in cols.items()})
    print(f'{name}: {len(args)} calls, {time.time() - t:.1f} s, rtn!=0: {int((rtn != 0).sum())}', flush=True)
    return time.time() - t


def cols(d, h2, f=113.0, h1=5.0, pol=0, p=95.0):
    n = len(d)
    full = lambda v: np.full(n, v, float) if np.isscalar(v) else np.asarray(v, float)
    return dict(d=full(d), h1=full(h1), h2=full(h2), f=full(f), pol=full(pol), p=full(p))


def main():
    assert hashlib.sha256(open(DLL, 'rb').read()).hexdigest() == DLL_SHA, 'unexpected p528.dll'
    os.makedirs(OUT, exist_ok=True)
    workers = int(sys.argv[1]) if len(sys.argv) > 1 else max(1, os.cpu_count() - 2)
    fresh = len(sys.argv) > 2 and sys.argv[2] == 'fresh'
    rng = np.random.default_rng(SEED + 1 if fresh else SEED)
    if fresh:  # independent second test set for the candidate designed after the first results (post hoc)
        with mp.Pool(workers) as pool:
            n = 20000
            run(pool, 'fresh_rand', cols(rng.uniform(0, 500, n), np.exp(rng.uniform(math.log(1.5), math.log(20000), n))))
            for tag, lo, hi, hlo, hhi in (('fresh_edge_d0', 0, 2.5, 1.5, 20000), ('fresh_edge_d500', 495, 500, 1.5, 20000),
                                          ('fresh_edge_h15', 0, 500, 1.5, 3.0), ('fresh_edge_h20k', 0, 500, 15000, 20000)):
                run(pool, tag, cols(rng.uniform(lo, hi, 1500), np.exp(rng.uniform(math.log(hlo), math.log(hhi), 1500))))
            for tag, f in (('fresh_f108', 108.0), ('fresh_f11795', 117.95)):
                run(pool, tag, cols(rng.uniform(0, 500, 4000), np.exp(rng.uniform(math.log(1.5), math.log(20000), 4000)), f))
        return
    rnd_d = lambda n, lo=0.0, hi=500.0: rng.uniform(lo, hi, n)
    rnd_h = lambda n, lo=1.5, hi=20000.0: np.exp(rng.uniform(math.log(lo), math.log(hi), n))
    timing = {}
    with mp.Pool(workers) as pool:
        # master grid: every 2nd/4th/.. node reproduces coarser grids, incl. #71's 201 x 48 exactly
        D = np.linspace(0, 500, 801)
        H = np.geomspace(1.5, 20000, 189)
        dd, hh = np.meshgrid(D, H, indexing='ij')
        timing['grid'] = run(pool, 'grid', cols(dd.ravel(), hh.ravel()))
        # random in-domain points at 113 MHz
        n = 20000
        timing['rand'] = run(pool, 'rand', cols(rnd_d(n), rnd_h(n)))
        # frequency: same (d, h2) at f and at 113 MHz isolates the 20 log10(f/113) correction
        for tag, f in (('f108', 108.0), ('f11795', 117.95), ('fband', None), ('dme962', 962.0), ('dme1087', 1087.0), ('dme1213', 1213.0)):
            m = 4000
            d, h = rnd_d(m), rnd_h(m)
            fv = rng.uniform(108.0, 117.95, m) if f is None else f
            pol = 1 if tag.startswith('dme') else 0  # DME is vertically polarized
            run(pool, tag, cols(d, h, fv, pol=pol))
            run(pool, tag + '_at113', cols(d, h, 113.0))
        # DME candidate table, 1087 MHz vertical, #71 grid shape
        D2 = np.linspace(0, 500, 201)
        H2 = np.geomspace(1.5, 20000, 48)
        dd, hh = np.meshgrid(D2, H2, indexing='ij')
        run(pool, 'dme_grid', cols(dd.ravel(), hh.ravel(), 1087.0, pol=1))
        D3 = np.linspace(0, 500, 401)
        H3 = np.geomspace(1.5, 20000, 95)
        dd, hh = np.meshgrid(D3, H3, indexing='ij')
        run(pool, 'dme_grid_fine', cols(dd.ravel(), hh.ravel(), 1087.0, pol=1))
        # station antenna height sensitivity: same points, h1 in {3, 8, 10, 15, 30} m
        m = 4000
        d, h = rnd_d(m), rnd_h(m)
        for h1 in (3.0, 5.0, 8.0, 10.0, 15.0, 30.0):
            run(pool, f'h1_{h1:g}', cols(d, h, h1=h1))
        # domain edges
        m = 1500
        run(pool, 'edge_d0', cols(rnd_d(m, 0, 2.5), rnd_h(m)))
        run(pool, 'edge_d500', cols(rnd_d(m, 495, 500), rnd_h(m)))
        run(pool, 'edge_h15', cols(rnd_d(m), rnd_h(m, 1.5, 3.0)))
        run(pool, 'edge_h20k', cols(rnd_d(m), rnd_h(m, 15000, 20000)))
        # what the reference does just outside the table's domain (for the out-of-range policy)
        run(pool, 'outside', cols(np.array([0, 500, 600, 1000, 1800, 250, 250, 250, 250]),
                                  np.array([20000, 20000, 20000, 20000, 20000, 1.0, 0.5, 25000, 40000.0])))


if __name__ == '__main__':
    main()
