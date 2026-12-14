"""Collect factual public listing metadata; never invent dishes or reviews."""
from pathlib import Path
import urllib.request, re, json, html, concurrent.futures, sys
from datetime import datetime, timezone
sys.stdout.reconfigure(encoding='utf8')
ROOT=Path(__file__).resolve().parents[1]
LISTINGS=[
 ('com-tho-bach-khoa-ta-quang-buu','Cơm', [['10:15','14:45'],['17:00','21:30']]),
 ('co-khanh-bun-ca','Bún & phở',[['06:30','20:00']]),
 ('nha-an-bach-khoa','Cơm',[['09:00','22:00']]),
 ('banh-mi-nhu-y-tran-dai-nghia','Ăn nhanh',[['07:00','21:00']]),
 ('bun-ca-thai-binh-ta-quang-buu','Bún & phở',[['09:00','21:00']]),
 ('phuc-long-coffee-tea-tran-dai-nghia','Đồ uống',None),
 ('chao-bach-khoa-le-thanh-nghi','Ăn nhanh',[['15:00','21:00']]),
 ('chao-suon-bach-khoa-ta-quang-buu','Ăn nhanh',[['15:00','20:00']]),
 ('quan-com-76-ngo-tu-do','Cơm',[['09:30','14:00'],['17:00','20:30']]),
 ('com-sinh-vien-78-ngo-tu-do','Cơm',[['09:00','14:00'],['16:00','21:00']]),
 ('huy-go-cook-com-han-quoc','Cơm',None),
 ('dakgalbi-tiem-ga-ran-han-quoc-tran-dai-nghia','Ăn nhanh',[['09:30','22:00']]),
 ('mukbang-do-an-han-quoc-tran-dai-nghia','Ăn nhanh',[['09:30','21:30']]),
]
COORDINATE_OVERRIDES={
 # Foody's Huy Go Cook pin differs from the listing for the physical branch at 257.
 'huy-go-cook-com-han-quoc': (20.9970688,105.8460097,
  'https://foodreview.vn/restaurant/huy-go-cook-tran-dai-nghia-quan-re3hikbsz0t4'),
}
def collect(item):
 slug,category,hours=item;url='https://www.foody.vn/ha-noi/'+slug
 try:
  raw=urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Mozilla/5.0'}),timeout=30).read().decode('utf8')
  def meta(key):
   m=re.search(r'<meta[^>]+(?:property|itemprop)="'+re.escape(key)+r'"[^>]+content="([^"]+)"',raw)
   return html.unescape(m[1]) if m else None
  def field(key):
   m=re.search(r'"'+key+r'"\s*:\s*("(?:[^"\\]|\\.)*"|[\d.]+)',raw)
   return json.loads(m[1]) if m else None
  name=meta('og:title');lat=meta('place:location:latitude');lng=meta('place:location:longitude')
  address=field('Address');low=field('PriceMin');high=field('PriceMax')
  if not all([name,lat,lng,address]):return {'skip':slug,'reason':'Missing location or address metadata'}
  # Only accept coordinates in the actual HUST neighbourhood.
  if not (20.985<float(lat)<21.025 and 105.82<float(lng)<105.88):return {'skip':slug,'reason':'Outside HUST neighbourhood'}
  image=meta('og:image');local_image=None
  if image and image.startswith('https://'):
   try:
    from PIL import Image
    from io import BytesIO
    blob=urllib.request.urlopen(urllib.request.Request(image,headers={'User-Agent':'Mozilla/5.0'}),timeout=25).read()
    im=Image.open(BytesIO(blob)).convert('RGB');im.thumbnail((1200,1200))
    dest=ROOT/'apps/web/public/images/restaurants'/f'{slug}.webp';dest.parent.mkdir(parents=True,exist_ok=True);im.save(dest,quality=86)
    local_image='/images/restaurants/'+dest.name
   except Exception:pass
  latitude,longitude,coordinate_source=COORDINATE_OVERRIDES.get(slug,(float(lat),float(lng),url))
  return {'slug':slug,'name':name.split(' ở ')[0].strip(),'address':address,'latitude':latitude,'longitude':longitude,'coordinateSource':coordinate_source,'priceMin':int(low) if low else None,'priceMax':int(high) if high else None,'hours':hours,'category':category,'image':local_image or '/images/restaurant-unavailable.svg','imageSource':image if local_image else None,'sourceUrl':url,'observedAt':datetime.now(timezone.utc).isoformat()}
 except Exception as e:return {'skip':slug,'reason':type(e).__name__}
with concurrent.futures.ThreadPoolExecutor(max_workers=3) as executor:rows=list(executor.map(collect,LISTINGS))
dest=ROOT/'data/real-restaurants.json';dest.write_text(json.dumps([r for r in rows if 'skip' not in r],ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps({'collected':len([r for r in rows if 'skip' not in r]),'skipped':[r for r in rows if 'skip' in r]},ensure_ascii=False))
