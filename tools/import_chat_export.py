"""Extract candidate episode manuscripts from a user-supplied local ChatGPT export. No network."""
import sys, json, re, zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
if len(sys.argv)!=2:
    raise SystemExit('Usage: python tools/import_chat_export.py conversations.json_or_zip')
p=Path(sys.argv[1])
if p.suffix.lower()=='.zip':
    with zipfile.ZipFile(p) as z:
        names=[n for n in z.namelist() if re.fullmatch(r'conversations(?:-\d+)?\.json',Path(n).name)]
        if not names: raise SystemExit('No conversations JSON found; copy manuscripts manually instead.')
        convs=[]
        for n in names:
            data=json.loads(z.read(n)); convs.extend(data if isinstance(data,list) else data.get('conversations',[]))
else:
    data=json.loads(p.read_text(encoding='utf-8')); convs=data if isinstance(data,list) else data.get('conversations',[])
meta=json.loads((ROOT/'data/series.json').read_text(encoding='utf-8'))
output=ROOT/'recovered'; output.mkdir(exist_ok=True)
for ep in meta['episodes']:
    candidates=[]
    for conv in convs:
        for node in conv.get('mapping',{}).values():
            msg=node.get('message') or {}
            if (msg.get('author') or {}).get('role') not in ('assistant','user'): continue
            parts=(msg.get('content') or {}).get('parts',[])
            s='\n'.join(x for x in parts if isinstance(x,str))
            # Match episode title near start; avoid previews at the end of other episodes.
            pattern=r'(?m)^#{1,5}\s*\**(?:最終話\s*)?第\s*'+str(ep['number'])+r'\s*話\s*[「『]?'+re.escape(ep['title'])
            hit=re.search(pattern,s[:2500])
            if not hit: continue
            s=s[hit.start():]
            s=re.split(r'(?m)^#{1,6}\s*(?:\*\*)?制作上の補足',s,maxsplit=1)[0].strip()
            if not all(re.search(r'(?m)^#{2,6}\s*\**'+x+r'[\s　]',s) for x in 'ⅠⅡⅢⅣⅤⅥⅦⅧ'): continue
            candidates.append((len(s),s))
    candidates.sort(key=lambda x:x[0],reverse=True)
    if candidates:
        (output/f"{ep['id']}.candidate.md").write_text(candidates[0][1]+'\n',encoding='utf-8')
        print(ep['id'], 'candidate', candidates[0][0], 'characters; review required')
    else: print(ep['id'], 'not found; copy manually')
print('Existing episodes untouched. Check recovered candidates against original chat before replacing.')
