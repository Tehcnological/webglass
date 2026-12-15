"""Print compact comparison tables from results/comparison.json (and markdown for the report)."""
import json, sys
from common import *
A = json.load(open(os.path.join(RESULTS, 'comparison.json')))['aggregate']
cols = [('false_loss', 'FL'), ('false_reception_hard', 'FRh'), ('false_reception_soft', 'FRs'), ('interval_in', 'Iin'),
        ('interval_floor_below_gnss', 'Ilow'), ('interval_false_loss', 'Ihigh'), ('logloss', 'NLL'), ('brier', 'Brier'), ('ece', 'ECE'),
        ('auc_pos_vs_restr', 'AUC'), ('uncertain_frac', 'Unc'), ('mean_pred_sigma_db', 'sig')]
md = '--md' in sys.argv
for split, d in A.items():
    any_m = next(iter(d.values()))
    print(f"\n{split}  (pos {any_m.get('n_pos')}, hard neg {any_m.get('n_hard_neg')}, soft neg {any_m.get('n_soft_neg')}, interval {any_m.get('n_interval')})")
    if md:
        print('| model | ' + ' | '.join(c[1] for c in cols) + ' |')
        print('|---' * (len(cols) + 1) + '|')
    for name, m in d.items():
        vals = [('%.3f' % m[k]) if k in m and k != 'mean_pred_sigma_db' else (('%.1f' % m[k]) if k in m else '-') for k, _ in cols]
        print(('| %s | ' % name + ' | '.join(vals) + ' |') if md else '%-22s ' % name + ' '.join('%6s' % v for v in vals))
