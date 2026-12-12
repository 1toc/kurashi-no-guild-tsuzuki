from pathlib import Path
import re, json
ROOT=Path(__file__).resolve().parents[1]
ROMAN='ⅠⅡⅢⅣⅤⅥⅦⅧ'
series=json.loads((ROOT/'data/series.json').read_text(encoding='utf-8'))
out=[]
for ep in series['episodes']:
    path=ROOT/ep['file']
    s=path.read_text(encoding='utf-8')
    matches=list(re.finditer(r'^#{2,6}\s+(?:\*\*)?([ⅠⅡⅢⅣⅤⅥⅦⅧ])[\s　]+(.+?)\s*$',s,re.M))
    assert [m.group(1) for m in matches]==list(ROMAN), f'{path}: eight ordered acts required'
    for i,m in enumerate(matches):
        body=s[m.end():matches[i+1].start() if i+1<len(matches) else len(s)].strip()
        body=re.sub(r'\n\s*---\s*$','',body).strip()
        assert body, f'{path}: empty scene {i+1}'
        out.append(dict(id=f"{ep['id']}-s{i+1:02}",episode_id=ep['id'],number=i+1,roman=m.group(1),title=m.group(2).strip('*').strip(),body_markdown=body))
assert len(out)==96 and len(set(x['id'] for x in out))==96
(ROOT/'data/scenes.json').write_text(json.dumps({'schema_version':1,'source_status':series['source_status'],'scenes':out},ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
print(f'Validated {len(series["episodes"])} episodes / {len(out)} scenes')
