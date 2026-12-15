"""ctypes bindings to the NTIA reference implementations built by build_refs.bat.

NTIA/p528 @ 34c6e281ce9fe089ca06d915bb9061cb57750a52 (Rec. ITU-R P.528-5)
NTIA/itm  @ 62168e686e8af4a234cf3f8067d80b543a5d52ef (ITM v1.4)
Both are NTIA releases (17 U.S.C. 105). Unmodified source; only compiled.
"""
import ctypes as C
import os

HERE = os.path.dirname(os.path.abspath(__file__))
BUILD = os.path.join(HERE, '..', '.cache', 'build')


class P528Result(C.Structure):
    _fields_ = [('propagation_mode', C.c_int), ('warnings', C.c_int),
                ('d__km', C.c_double), ('A__db', C.c_double), ('A_fs__db', C.c_double),
                ('A_a__db', C.c_double), ('theta_h1__rad', C.c_double)]


class ITMInter(C.Structure):
    _fields_ = [('theta_hzn', C.c_double * 2), ('d_hzn__meter', C.c_double * 2),
                ('h_e__meter', C.c_double * 2), ('N_s', C.c_double), ('delta_h__meter', C.c_double),
                ('A_ref__db', C.c_double), ('A_fs__db', C.c_double), ('d__km', C.c_double), ('mode', C.c_int)]


_p528 = C.CDLL(os.path.join(BUILD, 'p528.dll'))
_p528.P528.argtypes = [C.c_double] * 4 + [C.c_int, C.c_double, C.POINTER(P528Result)]
_p528.P528.restype = C.c_int

_itm = C.CDLL(os.path.join(BUILD, 'itm.dll'))
_D = C.c_double
_itm.ITM_P2P_TLS_Ex.argtypes = [_D, _D, C.POINTER(_D), C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D, _D,
                                C.POINTER(_D), C.POINTER(C.c_long), C.POINTER(ITMInter)]
_itm.ITM_P2P_TLS_Ex.restype = C.c_int
_itm.ITM_AREA_TLS.argtypes = [_D, _D, C.c_int, C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D, _D,
                              C.POINTER(_D), C.POINTER(C.c_long)]
_itm.ITM_AREA_TLS.restype = C.c_int


def p528(d_km, h1_m, h2_m, f_mhz, pol=0, p=50.0):
    """Returns (rtn, Result). h1 <= h2 required by the reference code."""
    r = P528Result()
    rtn = _p528.P528(d_km, h1_m, h2_m, f_mhz, pol, p, C.byref(r))
    return rtn, r


def itm_p2p(h_tx, h_rx, pfl, f_mhz, climate=5, N0=301.0, pol=0, eps=15.0, sigma=0.005,
            mdvar=1, time=50.0, loc=50.0, sit=50.0):
    """pfl = [n_intervals, spacing_m, z0..zn]. Returns (rtn, A_db, warnings, inter)."""
    arr = (_D * len(pfl))(*pfl)
    a = _D()
    w = C.c_long()
    iv = ITMInter()
    rtn = _itm.ITM_P2P_TLS_Ex(h_tx, h_rx, arr, climate, N0, f_mhz, pol, eps, sigma, mdvar, time, loc, sit,
                              C.byref(a), C.byref(w), C.byref(iv))
    return rtn, a.value, w.value, iv


def itm_area(h_tx, h_rx, tx_sc, rx_sc, d_km, dh, climate, N0, f, pol, eps, sigma, mdvar, time, loc, sit):
    a = _D()
    w = C.c_long()
    rtn = _itm.ITM_AREA_TLS(h_tx, h_rx, tx_sc, rx_sc, d_km, dh, climate, N0, f, pol, eps, sigma, mdvar,
                            time, loc, sit, C.byref(a), C.byref(w))
    return rtn, a.value, w.value


_itm.ITM_P2P_CR.argtypes = [_D, _D, C.POINTER(_D), C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D,
                            C.POINTER(_D), C.POINTER(C.c_long)]
_itm.ITM_AREA_CR.argtypes = [_D, _D, C.c_int, C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D, C.c_int, _D, _D,
                             C.POINTER(_D), C.POINTER(C.c_long)]


def itm_p2p_cr(h_tx, h_rx, pfl, climate, N0, f, pol, eps, sigma, mdvar, conf, rel):
    arr = (_D * len(pfl))(*pfl)
    a = _D()
    w = C.c_long()
    rtn = _itm.ITM_P2P_CR(h_tx, h_rx, arr, climate, N0, f, pol, eps, sigma, mdvar, conf, rel, C.byref(a), C.byref(w))
    return rtn, a.value, w.value


def itm_area_cr(h_tx, h_rx, tx_sc, rx_sc, d_km, dh, climate, N0, f, pol, eps, sigma, mdvar, conf, rel):
    a = _D()
    w = C.c_long()
    rtn = _itm.ITM_AREA_CR(h_tx, h_rx, tx_sc, rx_sc, d_km, dh, climate, N0, f, pol, eps, sigma, mdvar, conf, rel,
                           C.byref(a), C.byref(w))
    return rtn, a.value, w.value
