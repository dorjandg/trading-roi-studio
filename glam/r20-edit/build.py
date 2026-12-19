from pathlib import Path
import json,sys
root=Path(__file__).parent
public=Path(sys.argv[1])
items=[]
for path in sorted(public.glob('products*.json')):
 for p in json.loads(path.read_text()):
  if p['availability']!='in_stock':continue
  photo=p['image_url'] or next(iter(p['images'] or []),None)
  if not photo or not photo.startswith('https://glam-lingerie.com/'):continue
  sizes=[v.strip() for v in (p['sizes'] or '').split(',') if v.strip()] or ['One size']
  active=[];colors=[];seen=set()
  for c in [s.strip() for s in (p['colors'] or '').split(',') if s.strip()] or ['']:
   if all((p.get('variant_stock') or {}).get(json.dumps([c,z],ensure_ascii=False,separators=(',',':')))=='out_of_stock' for z in sizes):continue
   active.append(c)
   url=((p.get('color_gallery') or {}).get(c) or [None])[0] or (p.get('color_images') or {}).get(c)
   if c and url and url not in seen and (p.get('photo_verified') or {}).get(c)!=False:colors.append(c);seen.add(url)
  if active:items.append(dict(id=p['id'],name=p['name'],sku=p.get('sku'),brand=p['brand'],photo=photo,colors=colors))
initial=json.loads(Path(sys.argv[2]).read_text())
for k in ['featured','priorities']:
 for x in initial[k]:
  p=next(i for i in items if i['id']==x['id'])
  assert not x.get('color') or x['color'] in p['colors']
settings=dict(issuer='https://floral-river-0fbd.cloudflareaccess.com',aud=sys.argv[3],host='glam-r20-edit.dorjan-gjoni-dg.workers.dev',items=items,initial=initial)
assets={'/staff/'+('' if f=='editor.html' else f):[mime+'; charset=utf-8',(root/f).read_text()] for f,mime in [('editor.html','text/html'),('editor.js','text/javascript'),('style.css','text/css')]}
print((root/'service.mjs').read_text()+'\nexport default create('+json.dumps(settings,ensure_ascii=False)+','+json.dumps(assets,ensure_ascii=False)+');')
