"""Reproducible source archive for the offline app (standard library only)."""
import hashlib,zipfile
from pathlib import Path
base=Path(__file__).resolve().parent
version='Rejoinary-0.3.0-dev.1'
files=sorted([base/x for x in ('LICENSE','OPEN-ME.txt','README.md','index.html','mark.svg','app.css','app.js','engine.js','pack.py','package.json')]+list((base/'docs').glob('*.md'))+[base/'docs'/'agenda.png',base/'docs'/'carry-preview.png']+list((base/'tests').glob('*.py'))+list((base/'tests').glob('*.js')),key=lambda x:x.relative_to(base).as_posix())
def package(target,files):
 with zipfile.ZipFile(target,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
  for p in files:
   name=version+'/'+p.relative_to(base).as_posix();info=zipfile.ZipInfo(name,(2026,12,29,0,0,0));info.compress_type=zipfile.ZIP_DEFLATED;info.external_attr=0o100644<<16;z.writestr(info,p.read_bytes(),compresslevel=9)
if __name__=='__main__':
 for key,group in [('desktop-and-source',files),('QA',[base/'docs'/'qa.md']+sorted((base/'qa').glob('*.*')))]:
  out=base.parent/(version+'-'+key+'.zip');package(out,group);print(hashlib.sha256(out.read_bytes()).hexdigest(),out.name,out.stat().st_size)
