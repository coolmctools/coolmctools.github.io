"""Refresh bundled Java pack versions from Mojang and misode/mcmeta."""
import json, urllib.request, pathlib
def get(url):
    return json.load(urllib.request.urlopen(url,timeout=30))
manifest=get('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json')['versions']
meta={v['id']:v for v in get('https://raw.githubusercontent.com/misode/mcmeta/summary/versions/data.json')}
ids=[v['id'] for v in manifest]
# Special builds omitted from mcmeta. Values come from version.json inside each client JAR.
special={'26w14a':(84,0,101,1),'25w14craftmine':(55,0,71,0),
 '24w14potato':(30,0,36,0),'23w13a_or_b':(13,0,13,0),
 '22w13oneblockatatime':(8,0,9,0),'20w14infinite':(5,0,5,0)}
out=[]
for i,v in enumerate(manifest):
    name=v['id']
    if i>ids.index('13w24a'): break
    if name in meta:
        row=meta[name]
        r,rm,d,dm=[row[k+'_pack_version'+suffix] for k in ('resource','data') for suffix in ('','_minor')]
    elif name in special: r,rm,d,dm=special[name]
    elif name.startswith('1.14.') or i>ids.index('1.14'):
        # Historical transitions from minecraft.wiki/w/Pack_format
        r=1+sum(i<=ids.index(first) for first in ['15w31a','16w32a','17w48a'])
        if name=='1.8.9': r=1
        d=4 if i<=ids.index('17w48a') else 0
        rm=dm=0
    else: raise ValueError(name)
    out.append([name,r,rm,d,dm,v['type']=='release'])
print(len(out),out[0],out[-1])
pathlib.Path('src/versions.json').write_text('[\n'+',\n'.join(json.dumps(x) for x in out)+'\n]\n')
