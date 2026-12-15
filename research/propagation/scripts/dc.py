"""Double-counting analysis: P.528 smooth-earth diffraction vs ITM's, and what each hybrid construction adds."""
import json
import numpy as np
from common import *

F = json.load(open(os.path.join(CACHE, 'features.json')))
v = list(F.values())
g = lambda k: np.array([x[k] for x in v], float)
L528, Lfs, mode = g('L528_95'), g('Lfs'), g('mode528')
Aref_s, Aref_r = g('itm_Aref_s'), g('itm_Aref')
Lsm, Lr = g('Litm_smooth'), g('Litm_real')
dke = g('J_real') - g('J_smooth')
hrx = g('h_rx_itm')
valid = (hrx > 0.5) & (hrx <= 3000)
A528 = L528 - Lfs  # P.528 excess over free space: smooth-earth diffraction/LOS lobing, absorption, 95 % variability
pct = lambda a: np.percentile(a, [10, 50, 90]).round(1).tolist()
out = {}
for nm, sel in (('p528_diffraction_mode', (mode == 2) & valid), ('p528_los_mode', (mode == 1) & valid)):
    out[nm] = dict(n=int(sel.sum()), p528_excess_db=pct(A528[sel]), itm_smooth_Aref_db=pct(Aref_s[sel]),
                   corr=float(np.corrcoef(A528[sel], Aref_s[sel])[0, 1]) if sel.sum() > 2 else None)
# what the naive construction adds on top of the difference construction
naive_extra = Aref_r - (Lr - Lsm)   # = Aref_s + (ITM free-space terms, equal for both runs)
out['naive_minus_hybrid_db'] = dict(all=pct(naive_extra[valid]), diffraction_mode=pct(naive_extra[(mode == 2) & valid]))
out['ke_vs_itm_excess'] = dict(n=int(valid.sum()), corr=float(np.corrcoef(dke[valid], (Lr - Lsm)[valid])[0, 1]),
                               rms_db=float(np.sqrt(np.mean((dke - (Lr - Lsm))[valid] ** 2))),
                               itm_excess=pct((Lr - Lsm)[valid]), ke_excess=pct(dke[valid]))
out['itm_height_cap'] = dict(points=len(v), above_3000m_agl=int((hrx > 3000).sum()))
save_json(out, 'double_counting.json', RESULTS)
print(json.dumps(out, indent=1))
