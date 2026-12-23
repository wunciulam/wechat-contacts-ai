#!/usr/bin/env python3
"""Build a reproducible unpacked extension and installable ZIP from the shared parser."""
from pathlib import Path
import json, re, zipfile
here=Path(__file__).resolve().parent
root=here.parent.parent
parser=(root/'services/kachabaoCsv.mjs').read_text()
if re.search(r'^\s*import\s',parser,re.M): raise SystemExit('Shared parser must be standalone')
parser=re.sub(r'^\s*export\s+(?=(?:async\s+)?(?:function|const|let|class)\b)', '', parser, flags=re.M)
if re.search(r'^\s*export\s', parser,re.M): raise SystemExit('Unsupported parser export')
collector=here/'collector.js'
collector.write_text('/* Generated with build.py; parser from services/kachabaoCsv.mjs */\n(() => {\n'+parser+'\n'+(here/'collector-entry.js').read_text()+'\n})();\n')
version=json.loads((here/'manifest.json').read_text())['version']
if not re.fullmatch(r'\d+\.\d+\.\d+', version): raise SystemExit('Invalid extension version')
dest=root/f'public/downloads/kachabao-capture-v{version}.zip'
dest.parent.mkdir(parents=True,exist_ok=True)
with zipfile.ZipFile(dest,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for name in ['manifest.json','background.js','bridge.js','collector.js']:
        info=zipfile.ZipInfo(name,(2026,12,22,0,0,0))
        info.external_attr=0o644<<16
        info.compress_type=zipfile.ZIP_DEFLATED
        z.writestr(info,(here/name).read_bytes())
print(dest)
