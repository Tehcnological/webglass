"""Markdown model-comparison table for REPORT.md from results/comparison.json, bench.json, tables.json."""
import json
import numpy as np
from common import *
A = json.load(open(os.path.join(RESULTS, 'comparison.json')))['aggregate']
B = json.load(open(os.path.join(RESULTS, 'bench.json')))['ns_per_update']
T = json.load(open(os.path.join(RESULTS, 'tables.json')))
med = lambda k: int(np.median([v[k] for v in T['stations'].values()]))
mx = lambda k: int(max(v[k] for v in T['stations'].values()))
g = T['p528_table']['gzip_bytes']
cost = {  # runtime ns per update (Node, incl. ~80 ns geodesy); per-station gzip size; shared table
    'M1_SSV': (B['M1_SSV'], '1 B (class)', '-'),
    'M2_FG': (B['M2_FG'], '1 B (class)', '-'),
    'M3_P528': (B['M3_P528'], '0', f'{g/1000:.1f} KB'),
    'M4_ITM': (B['M4_ITM'], f"{med('itm_gzip')/1000:.0f} KB (max {mx('itm_gzip')/1000:.0f})", '-'),
    'M5_P528_cal': (B['M5_P528_cal'], '~20 B', f'{g/1000:.1f} KB'),
    'M6_hybrid_cal': (B['M6_hybrid_cal'], f"{med('ke_gzip')/1000:.0f} KB (max {mx('ke_gzip')/1000:.0f})", f'{g/1000:.1f} KB'),
    'M6b_hybrid_itm_cal': (B['M6_hybrid_cal'], f"{med('itmd_gzip')/1000:.0f} KB (max {mx('itmd_gzip')/1000:.0f})", f'{g/1000:.1f} KB'),
    'M6u_hybrid_uncal': (B['M6_hybrid_cal'], f"{med('ke_gzip')/1000:.0f} KB", f'{g/1000:.1f} KB'),
    'M6x_naive_sum': (B['M6_hybrid_cal'], f"{med('itm_gzip')/1000:.0f} KB", f'{g/1000:.1f} KB'),
}
models = ['M1_SSV', 'M2_FG', 'M3_P528', 'M4_ITM', 'M5_P528_cal', 'M6_hybrid_cal', 'M6b_hybrid_itm_cal', 'M6u_hybrid_uncal', 'M6x_naive_sum']
splits = [('station_5fold', 'Whole stations, 5-fold (geographic generalization to unseen stations)'),
          ('region_WEST', 'Region held out: WEST (approx. WUSMA)'), ('region_NORTHEAST', 'Region held out: NORTHEAST'),
          ('holdout_segments', 'Airway segments held out (same stations)'), ('holdout_mra', 'MRA records held out (same stations)'),
          ('holdout_restrictions', 'Restriction records held out (same stations)')]
f = lambda m, k, p=3: ('%.*f' % (p, m[k])) if k in m else '-'
for sp, title in splits:
    d = A[sp]
    any_m = d['M1_SSV']
    print(f"\n**{title}.** Test records: {any_m.get('n_pos', 0)} positive, {any_m.get('n_hard_neg', 0)} restriction negatives, "
          f"{any_m.get('n_soft_neg', 0)} soft negatives, {any_m.get('n_interval', 0)} MEA/GNSS-MEA intervals.\n")
    print('| Model | False loss | False recep. (restr.) | False recep. (soft) | Floor in (GNSS, MEA] | Floor below GNSS MEA | NLL | ECE | AUC pos vs restr. | Uncertain (0.2-0.8) | Pred. sigma dB |')
    print('|---|---|---|---|---|---|---|---|---|---|---|')
    for m in models:
        x = d[m]
        print(f"| {m} | {f(x,'false_loss')} | {f(x,'false_reception_hard')} | {f(x,'false_reception_soft')} | {f(x,'interval_in')} | "
              f"{f(x,'interval_floor_below_gnss')} | {f(x,'logloss')} | {f(x,'ece')} | {f(x,'auc_pos_vs_restr')} | {f(x,'uncertain_frac')} | {f(x,'mean_pred_sigma_db',1)} |")
print('\n| Model | Runtime per update (ns, Node) | Per-station data (gzip) | Shared table (gzip) |')
print('|---|---|---|---|')
for m in models:
    c = cost[m]
    print(f'| {m} | {c[0]:.0f} | {c[1]} | {c[2]} |')
