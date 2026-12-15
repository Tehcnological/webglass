"""Validate the compiled NTIA p528 and itm DLLs against their published reference vectors.

P.528: ITU-R P.528-5 data tables (R-REC-P.528-5-202109-I!!ZIP-E.zip, sha256 64c28ec3...b204), read locally
from --itu (not redistributed: ITU copyright). Values are published to 0.1 dB, so a cell passes when
|computed - published| <= 0.05 dB (rounding), with a second tally at 0.1 dB.
ITM: p2p.csv/pfls.csv/area.csv and cmd_examples/o_*.txt shipped in the NTIA/itm repo at the pinned commit.

Usage: python validate_refs.py --itu <dir with 'Data Tables'> [--all-freqs]
Writes results/ref_validation.json.
"""
import argparse, csv, glob, json, os, re, sys, time
sys.path.insert(0, os.path.dirname(__file__))
import refs

ROOT = os.path.join(os.path.dirname(__file__), '..')
ITM_SRC = os.path.join(ROOT, '.cache', 'src', 'itm')


def _cell(args):
    d, a, b, f, pol, p = args
    rtn, res = refs.p528(d, a, b, f, pol, p)
    return rtn, res.A__db


POOL = None


def p528_table(path, pol, row_stride):
    rows = list(csv.reader(open(path, newline='', encoding='utf-8-sig')))
    f = float(re.match(r'([\d,]+) MHz', os.path.basename(path)).group(1).replace(',', ''))
    p = float(re.search(r'Lb\(([\d.]+)\)', os.path.basename(path)).group(1)) * 100
    h2 = [float(x) for x in rows[1][2:]]
    h1 = [float(x) for x in rows[2][2:]]
    tasks, refv = [], []
    for r in rows[4::row_stride]:
        if not r or not r[0]:
            continue
        d = float(r[0])
        for j, (a, b) in enumerate(zip(h1, h2)):
            if d == 0 and a == b:
                continue  # zero-length path, table prints 0
            tasks.append((d, a, b, f, pol, p))
            refv.append(float(r[2 + j]))
    out = POOL.map(_cell, tasks, chunksize=64)
    n = n05 = n10 = 0
    worst, worst_at = 0.0, None
    for t, ref, (rtn, A) in zip(tasks, refv, out):
        if rtn not in (0, 11):  # 0 SUCCESS, 11 SUCCESS_WITH_WARNINGS (checked below)
            continue
        diff = abs(A - ref)
        n += 1
        n05 += diff <= 0.05 + 1e-9
        n10 += diff <= 0.1 + 1e-9
        if diff > worst:
            worst, worst_at = diff, dict(d_km=t[0], h1=t[1], h2=t[2], ref=ref, got=round(A, 3))
    return dict(file=os.path.basename(path), f_mhz=f, p=p, cells=n, skipped_nonzero_rtn=len(tasks) - n,
                pass_0p05=n05, pass_0p1=n10, max_abs_diff_db=round(worst, 4), worst=worst_at)


def itm_vectors():
    out = []
    pfls = [[float(x) for x in line.split(',') if x.strip()] for line in open(os.path.join(ITM_SRC, 'pfls.csv')) if line.strip()]
    for i, r in enumerate(csv.DictReader(open(os.path.join(ITM_SRC, 'p2p.csv')))):
        rtn, a, w, _ = refs.itm_p2p(float(r['h_tx__meter']), float(r['h_rx__meter']), pfls[i], float(r['f__mhz']),
                                    int(r['climate']), float(r['N_0']), int(r['pol']), float(r['epsilon']),
                                    float(r['sigma']), int(r['mdvar']), float(r['time']), float(r['location']),
                                    float(r['situation']))
        out.append(dict(src='p2p.csv', case=i, ref=float(r['A__db']), got=round(a, 4), rtn=rtn, tol=0.005))
    for i, r in enumerate(csv.DictReader(open(os.path.join(ITM_SRC, 'area.csv')))):
        rtn, a, w = refs.itm_area(float(r['h_tx__meter']), float(r['h_rx__meter']), int(r['tx_siting_criteria']),
                                  int(r['rx_siting_criteria']), float(r['d__km']), float(r['delta_h__meter']),
                                  int(r['climate']), float(r['N_0']), float(r['f__mhz']), int(r['pol']),
                                  float(r['epsilon']), float(r['sigma']), int(r['mdvar']), float(r['time']),
                                  float(r['location']), float(r['situation']))
        out.append(dict(src='area.csv', case=i, ref=float(r['A__db']), got=round(a, 4), rtn=rtn, tol=0.05))
    # cmd_examples: point-to-point over pfl.txt and area mode
    ex = os.path.join(ITM_SRC, 'cmd_examples')
    pfl = [float(x) for x in open(os.path.join(ex, 'pfl.txt')).read().replace('\n', ',').split(',') if x.strip()]

    def kv(name):
        d = {}
        for line in open(os.path.join(ex, name)):
            k, *v = line.strip().split(',')
            d[k] = [float(x) for x in v]
        return d

    def loss(name):
        return float(re.search(r'Basic Transmission Loss\s+([\d.]+)', open(os.path.join(ex, name)).read()).group(1))

    i = kv('i_p2ptls.txt')
    rtn, a, w, _ = refs.itm_p2p(i['h_tx__meter'][0], i['h_rx__meter'][0], pfl, i['f__mhz'][0], int(i['climate'][0]),
                                i['N_0'][0], int(i['pol'][0]), i['epsilon'][0], i['sigma'][0], int(i['mdvar'][0]),
                                i['time'][0], i['location'][0], i['situation'][0])
    out.append(dict(src='o_p2ptls.txt', case=0, ref=loss('o_p2ptls.txt'), got=round(a, 4), rtn=rtn, tol=0.05))
    i = kv('i_p2pcr.txt')
    rtn, a, w = refs.itm_p2p_cr(i['h_tx__meter'][0], i['h_rx__meter'][0], pfl, int(i['climate'][0]), i['N_0'][0],
                                i['f__mhz'][0], int(i['pol'][0]), i['epsilon'][0], i['sigma'][0], int(i['mdvar'][0]),
                                i['confidence'][0], i['reliability'][0])
    out.append(dict(src='o_p2pcr.txt', case=0, ref=loss('o_p2pcr.txt'), got=round(a, 4), rtn=rtn, tol=0.05))
    i = kv('i_areatls.txt')
    rtn, a, w = refs.itm_area(i['h_tx__meter'][0], i['h_rx__meter'][0], int(i['tx_site_criteria'][0]),
                              int(i['rx_site_criteria'][0]), i['d__km'][0], i['delta_h__meter'][0], int(i['climate'][0]),
                              i['N_0'][0], i['f__mhz'][0], int(i['pol'][0]), i['epsilon'][0], i['sigma'][0],
                              int(i['mdvar'][0]), i['time'][0], i['location'][0], i['situation'][0])
    out.append(dict(src='o_areatls.txt', case=0, ref=loss('o_areatls.txt'), got=round(a, 4), rtn=rtn, tol=0.05))
    i = kv('i_areacr.txt')
    rtn, a, w = refs.itm_area_cr(i['h_tx__meter'][0], i['h_rx__meter'][0], int(i['tx_site_criteria'][0]),
                                 int(i['rx_site_criteria'][0]), i['d__km'][0], i['delta_h__meter'][0],
                                 int(i['climate'][0]), i['N_0'][0], i['f__mhz'][0], int(i['pol'][0]), i['epsilon'][0],
                                 i['sigma'][0], int(i['mdvar'][0]), i['confidence'][0], i['reliability'][0])
    out.append(dict(src='o_areacr.txt', case=0, ref=loss('o_areacr.txt'), got=round(a, 4), rtn=rtn, tol=0.05))
    # tables
    i = kv('i_p2pcr_tbl.txt')
    txt = open(os.path.join(ex, 'o_p2pcr_tbl.txt')).read().split('with Confidence')[1].strip().splitlines()
    for line in txt[1:]:
        parts = line.split()
        if len(parts) != 1 + len(i['confidence']) or not re.match(r'^[\d.]+$', parts[0]):
            continue
        rel = float(parts[0])
        for c, ref in zip(i['confidence'], parts[1:]):
            rtn, a, w = refs.itm_p2p_cr(i['h_tx__meter'][0], i['h_rx__meter'][0], pfl, int(i['climate'][0]),
                                        i['N_0'][0], i['f__mhz'][0], int(i['pol'][0]), i['epsilon'][0], i['sigma'][0],
                                        int(i['mdvar'][0]), c, rel)
            out.append(dict(src='o_p2pcr_tbl.txt', case=f'rel{rel}_conf{c}', ref=float(ref), got=round(a, 4), rtn=rtn, tol=0.05))
    i = kv('i_areacr_tbl.txt')
    lines = open(os.path.join(ex, 'o_areacr_tbl.txt')).read().split('with Confidence')[1].strip().splitlines()[2:]
    for line in lines:
        parts = line.split()
        if len(parts) != 2 + len(i['confidence']) or not re.match(r'^[\d.]+$', parts[0]):
            continue
        d = float(parts[0])
        for c, ref in zip(i['confidence'], parts[2:]):
            rtn, a, w = refs.itm_area_cr(i['h_tx__meter'][0], i['h_rx__meter'][0], int(i['tx_site_criteria'][0]),
                                         int(i['rx_site_criteria'][0]), d, i['delta_h__meter'][0],
                                         int(i['climate'][0]), i['N_0'][0], i['f__mhz'][0], int(i['pol'][0]),
                                         i['epsilon'][0], i['sigma'][0], int(i['mdvar'][0]), c, i['reliability'][0])
            out.append(dict(src='o_areacr_tbl.txt', case=f'd{d}_conf{c}', ref=float(ref), got=round(a, 4), rtn=rtn, tol=0.05))
    for o in out:
        o['diff'] = round(abs(o['got'] - o['ref']), 4)
        o['pass'] = o['rtn'] in (0, 1) and o['diff'] <= o['tol'] + 1e-9
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--itu', required=True)
    ap.add_argument('--all-freqs', action='store_true')
    a = ap.parse_args()
    global POOL
    import multiprocessing as mp
    POOL = mp.Pool(14)
    res = {}
    t = time.time()
    itm = itm_vectors()
    res['itm'] = dict(cases=len(itm), passed=sum(o['pass'] for o in itm),
                      max_abs_diff_db=max(o['diff'] for o in itm), detail=itm)
    print('ITM', res['itm']['passed'], '/', res['itm']['cases'], 'max diff', res['itm']['max_abs_diff_db'])
    files = sorted(glob.glob(os.path.join(a.itu, 'Data Tables', '*.csv')))
    # Find the polarization the tables use from one in-band file.
    probe = [f for f in files if f.endswith('125 MHz - Lb(0.50)_P528.csv')][0]
    pol_scores = {pol: p528_table(probe, pol, 25)['pass_0p05'] for pol in (0, 1)}
    pol = max(pol_scores, key=pol_scores.get)
    print('P528 polarization probe (cells passing at 0.05 dB):', pol_scores, '-> using', pol)
    tables = []
    for f in files:
        mhz = float(re.match(r'([\d,]+) MHz', os.path.basename(f)).group(1).replace(',', ''))
        in_band = mhz in (100.0, 125.0)
        if not in_band and not a.all_freqs:
            stride = 20  # subsample out-of-band tables
        else:
            stride = 1
        r = p528_table(f, pol, stride)
        r['row_stride'] = stride
        tables.append(r)
        print(r['file'], r['cells'], r['pass_0p05'], r['pass_0p1'], r['max_abs_diff_db'])
    cells = sum(r['cells'] for r in tables)
    res['p528'] = dict(polarization=pol, pol_probe=pol_scores, cells=cells,
                       pass_0p05=sum(r['pass_0p05'] for r in tables), pass_0p1=sum(r['pass_0p1'] for r in tables),
                       in_band_cells=sum(r['cells'] for r in tables if r['f_mhz'] in (100, 125)),
                       in_band_pass_0p05=sum(r['pass_0p05'] for r in tables if r['f_mhz'] in (100, 125)),
                       max_abs_diff_db=max(r['max_abs_diff_db'] for r in tables), tables=tables)
    res['seconds'] = round(time.time() - t, 1)
    json.dump(res, open(os.path.join(ROOT, 'results', 'ref_validation.json'), 'w'), indent=1)
    print('P528', res['p528']['pass_0p05'], '/', cells, 'max', res['p528']['max_abs_diff_db'])


if __name__ == '__main__':
    main()
