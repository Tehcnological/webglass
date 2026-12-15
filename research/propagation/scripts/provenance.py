"""Record SHA-256 of every input and derived file. Usage: python provenance.py --nasr-zip <path> --itu-zip <path>"""
import argparse, glob, subprocess, time
from common import *


def git(path, *args):
    return subprocess.run(['git', '-C', path, *args], capture_output=True, text=True).stdout.strip()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--nasr-zip', required=True)
    ap.add_argument('--itu-zip', required=True)
    a = ap.parse_args()
    src = os.path.join(CACHE, 'src')
    refs = {}
    for name in ('p528', 'itm'):
        p = os.path.join(src, name)
        refs[name] = dict(url=f'https://github.com/NTIA/{name}', commit=git(p, 'rev-parse', 'HEAD'),
                          license_file='LICENSE.md', license_git_blob=git(p, 'rev-parse', 'HEAD:LICENSE.md'),
                          license='NTIA software release: US Government work (17 U.S.C. 105), worldwide royalty-free '
                                  'grant; modified works should carry a change notice. Used unmodified (compiled only).',
                          dll_sha256=sha256(os.path.join(CACHE, 'build', name + '.dll')))
    out = dict(generated=time.strftime('%Y-%m-%d'),
               nasr=dict(zip=os.path.basename(a.nasr_zip), zip_sha256=sha256(a.nasr_zip), cycle='2026-11-26 (airways 2026-10-29)',
                         files={os.path.basename(f): sha256(f) for f in sorted(glob.glob(os.path.join(NASR, '*.csv')))}),
               itu_p528_zip=dict(file=os.path.basename(a.itu_zip), sha256=sha256(a.itu_zip),
                                 note='ITU copyright; read locally for validation only, not redistributed'),
               reference_code=refs,
               flightgear=dict(newnavradio='flightgear@13b78725aefdc219852938b2f1c72bd3b085b59c src/Instrumentation/newnavradio.cxx',
                               range_tables={os.path.basename(f): sha256(f) for f in sorted(glob.glob(os.path.join(CACHE, 'fg', 'range.*')))},
                               fgdata_commit='6871bfbaf045cccea15e0b2957461b4141c0c25e', license='GPL-2.0-or-later'),
               terrain=load_json('provenance_terrain.json'),
               derived={os.path.relpath(f, ROOT).replace('\\', '/'): sha256(f)
                        for f in sorted(glob.glob(os.path.join(DATA, '*.json')) + glob.glob(os.path.join(RESULTS, '*.json')))
                        if not f.endswith('provenance.json')})
    save_json(out, 'provenance.json')
    print('ok', len(out['derived']), 'derived files')


if __name__ == '__main__':
    main()
