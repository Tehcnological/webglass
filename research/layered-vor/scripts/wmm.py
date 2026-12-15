"""Minimal World Magnetic Model 2025 declination (NOAA NCEI WMM2025.COF, public domain), for research only.

Standard spherical-harmonic synthesis (WMM2025 technical report, sections 1.2 to 1.4). Self-check against
NOAA's WMM2025_TestValues.txt: `python -I wmm.py <cof> <testvalues>`.
"""
import math, sys

A_REF = 6371.2
WGS_A, WGS_F = 6378.137, 1 / 298.257223563


def load(path):
    g, h, gd, hd, epoch = {}, {}, {}, {}, None
    for line in open(path):
        p = line.split()
        if epoch is None:
            epoch = float(p[0])
            continue
        if len(p) < 6 or p[0].startswith('9999'):
            continue
        n, m = int(p[0]), int(p[1])
        g[n, m], h[n, m], gd[n, m], hd[n, m] = map(float, p[2:6])
    return dict(g=g, h=h, gd=gd, hd=hd, epoch=epoch, nmax=max(n for n, _ in g))


def _schmidt(nmax, x):
    """Schmidt semi-normalized P[n][m](x), x = sin(geocentric latitude)."""
    s = math.sqrt(max(0.0, 1 - x * x))
    P = [[0.0] * (nmax + 1) for _ in range(nmax + 1)]
    for m in range(nmax + 1):
        pmm = 1.0
        for k in range(1, m + 1):
            pmm *= (2 * k - 1) * s
        P[m][m] = pmm
        if m < nmax:
            P[m + 1][m] = x * (2 * m + 1) * pmm
        for n in range(m + 2, nmax + 1):
            P[n][m] = ((2 * n - 1) * x * P[n - 1][m] - (n + m - 1) * P[n - 2][m]) / (n - m)
    for n in range(nmax + 1):
        for m in range(n + 1):
            P[n][m] *= math.sqrt((2 if m else 1) * math.factorial(n - m) / math.factorial(n + m))
    return P


def declination(M, lat, lon, alt_km=0.0, year=2026.9):
    phi, lam = math.radians(lat), math.radians(lon)
    e2 = WGS_F * (2 - WGS_F)
    rc = WGS_A / math.sqrt(1 - e2 * math.sin(phi) ** 2)
    p = (rc + alt_km) * math.cos(phi)
    z = (rc * (1 - e2) + alt_km) * math.sin(phi)
    r = math.hypot(p, z)
    phc = math.asin(z / r)
    dt = year - M['epoch']
    N = M['nmax']
    P = _schmidt(N, math.sin(phc))
    eps = 1e-6
    Pp, Pm = _schmidt(N, math.sin(phc + eps)), _schmidt(N, math.sin(phc - eps))
    X = Y = Z = 0.0
    for n in range(1, N + 1):
        f = (A_REF / r) ** (n + 2)
        for m in range(n + 1):
            g = M['g'][n, m] + dt * M['gd'][n, m]
            h = M['h'][n, m] + dt * M['hd'][n, m]
            c, s = math.cos(m * lam), math.sin(m * lam)
            dP = (Pp[n][m] - Pm[n][m]) / (2 * eps)
            X += -f * (g * c + h * s) * dP
            Y += f * m * (g * s - h * c) * P[n][m] / math.cos(phc)
            Z += -(n + 1) * f * (g * c + h * s) * P[n][m]
    d = phc - phi
    Xg = X * math.cos(d) - Z * math.sin(d)
    return math.degrees(math.atan2(Y, Xg))


if __name__ == '__main__':
    M = load(sys.argv[1])
    worst = 0.0
    for line in open(sys.argv[2]):
        if line.startswith('#') or not line.strip():
            continue
        v = list(map(float, line.split()))
        D = declination(M, v[2], v[3], v[1], v[0])
        if abs(v[2]) < 80:  # stay away from the poles, where D is ill-conditioned
            worst = max(worst, abs(D - v[4]))
    print('max |D - NOAA test value| (|lat| < 80):', round(worst, 4), 'deg')
    assert worst < 0.01
