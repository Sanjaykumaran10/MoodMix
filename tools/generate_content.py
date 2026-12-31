#!/usr/bin/env python3
"""Generate JS assets from single-source activity and Life Remedy catalogs."""
import json,pathlib
assets=pathlib.Path(__file__).resolve().parents[1]/'app/src/main/assets'
cats={'Career','Learning','Move','Creative','Social','Reset','Explore','Organize','Play','Build'}
moods={'bored','energized','tired','confused','focused','relaxed'}
activities=[]; category=None; personal=False
for line in (assets/'activities.txt').read_text().splitlines():
    line=line.strip()
    if line.startswith('# Personalized expansion:'):
        personal=True
    if not line or line.startswith('#'):
        continue
    if '|' not in line:
        category=line
        assert category in cats, category
        continue
    mins,energy,locations,title=line.split('|',3)
    mins=int(mins)
    assert category in cats and 1<=mins<=180 and energy in {'low','mid','high'} and set(locations)<=set('HOCX') and locations and 0<len(title)<=160
    item={'id':'a'+str(len(activities)+1),'cat':category,'m':mins,'e':energy,'loc':locations,'title':title}
    if personal:item['personal']=True
    activities.append(item)
assert len(set(a['title'].casefold() for a in activities))==len(activities)
remedies=json.loads((assets/'remedies.json').read_text())
assert all(len(r) in (5,6) and all(isinstance(x,str) and x for x in r) and r[3] in cats and r[4] in moods for r in remedies)
assert len(set(r[1].casefold() for r in remedies))==len(remedies)
for name,items,var in [('activities.js',activities,'BUILTIN'),('remedies.js',remedies,'REMEDIES')]:
    (assets/name).write_text('const '+var+' = '+json.dumps(items,ensure_ascii=False,separators=(',',':'))+';\n')
print(f'{len(activities)} distinct activities, {sum(a.get("personal", False) for a in activities)} personalized, {len(remedies)} remedies')
