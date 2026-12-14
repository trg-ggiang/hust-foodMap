from pathlib import Path
import fitz,json,math,sys
from PIL import Image,ImageDraw
ROOT=Path(__file__).resolve().parents[1]
pdf=Path(sys.argv[1]).resolve() if len(sys.argv)>1 else ROOT/'output/pdf/HUST_FoodMap_Bao_cao_cuoi_ky_ITSS.pdf'
out=ROOT/'tmp'/('pdfs-gr2' if 'theo_mau_GR2' in pdf.name else 'pdfs');out.mkdir(parents=True,exist_ok=True)
doc=fitz.open(pdf); thumbs=[];issues=[];figures=[]
for i,page in enumerate(doc):
    pix=page.get_pixmap(matrix=fitz.Matrix(1.25,1.25),alpha=False)
    image=Image.frombytes('RGB',[pix.width,pix.height],pix.samples)
    image.save(out/f'page-{i+1:03d}.png')
    thumb=image.copy();thumb.thumbnail((235,332));thumbs.append(thumb)
    text=page.get_text()
    if len(text)<150 and not page.get_images():issues.append({'page':i+1,'type':'short-page','text':text})
    if '\ufffd' in text or '\u25a0' in text:issues.append({'page':i+1,'type':'replacement-glyph'})
    if 'Hình ' in text:figures.append(i+1)
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines',[]):
            for span in line['spans']:
                x0,y0,x1,y1=span['bbox']
                if x0<42 or x1>page.rect.width-42 or y0<15 or y1>page.rect.height-15:
                    issues.append({'page':i+1,'type':'text-near-page-edge','text':span['text'][:90]})
for start in range(0,len(thumbs),12):
    sheet=Image.new('RGB',(4*255,3*365),'#c9d0d5');draw=ImageDraw.Draw(sheet)
    for j,thumb in enumerate(thumbs[start:start+12]):
        x=(j%4)*255+10;y=(j//4)*365+23
        sheet.paste(thumb,(x,y));draw.text((x,y-17),f'PAGE {start+j+1}',fill='black')
    sheet.save(out/f'contact-{start//12+1:02d}.png')
report={'pages':len(doc),'figurePages':figures,'issues':issues,'pdf':str(pdf)}
(out/'qa.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(report,ensure_ascii=True))
