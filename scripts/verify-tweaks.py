#!/usr/bin/env python3
# usage: verify-tweaks.py signed.ipa name.dylib [name2.dylib ...] [--absent old.dylib ...]
# Independent check (macholib) that each named dylib sits in the .app root, is an arm64 Mach-O,
# and that the app's main binary loads it with LC_LOAD_DYLIB @executable_path/<name>;
# names after --absent must no longer be loaded or present. Prints every load command path.
import sys, zipfile, io, plistlib, json
from macholib.MachO import MachO
from macholib.mach_o import LC_LOAD_DYLIB, LC_LOAD_WEAK_DYLIB
ipa, rest = sys.argv[1], sys.argv[2:]
want, absent = (rest[:rest.index('--absent')], rest[rest.index('--absent')+1:]) if '--absent' in rest else (rest, [])
z = zipfile.ZipFile(ipa); names = z.namelist()
app = sorted({n.split('/')[1] for n in names if n.startswith('Payload/') and n.count('/') >= 2 and n.split('/')[1].endswith('.app')})[0]
root = 'Payload/%s/' % app
info = plistlib.loads(z.read(root + 'Info.plist')); exe = info['CFBundleExecutable']
def loads(b):
    m = MachO.__new__(MachO); m.filename = 'x'; m.fat = None; m.headers = []; m.allow_unknown_load_commands = True
    m.load(io.BytesIO(b)); out = []
    for h in m.headers:
        for lc, cmd, data in h.commands:
            if lc.cmd in (LC_LOAD_DYLIB, LC_LOAD_WEAK_DYLIB):
                out.append(('weak ' if lc.cmd == LC_LOAD_WEAK_DYLIB else '') + data.rstrip(b'\0').decode())
    return m, out
_, deps = loads(z.read(root + exe))
res = {'app': app, 'exe': exe, 'loads': deps, 'ok': True, 'checks': []}
for n in want:
    p = root + n; present = p in names; lc = '@executable_path/' + n in deps
    arch = None
    if present:
        mm, tdeps = loads(z.read(p)); arch = [h.header.cputype for h in mm.headers]
        res.setdefault('tweakDeps', {})[n] = tdeps
    ok = present and lc and arch and 16777228 in arch
    res['checks'].append({'dylib': n, 'inBundle': present, 'LC_LOAD_DYLIB': lc, 'cputypes': arch, 'ok': bool(ok)}); res['ok'] &= bool(ok)
for n in absent:
    gone = not any(d.endswith('/' + n) for d in deps) and not any(x.startswith(root) and x.endswith('/' + n) or x == root + n for x in names)
    res['checks'].append({'removed': n, 'ok': gone}); res['ok'] &= gone
cr = plistlib.loads(z.read(root + '_CodeSignature/CodeResources'))
for n in want: res['checks'].append({'inCodeResources': n, 'ok': n in cr.get('files2', {})}); res['ok'] &= n in cr.get('files2', {})
print(json.dumps(res, indent=1)); sys.exit(0 if res['ok'] else 1)
