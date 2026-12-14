import json
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics as fm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import simpleSplit

root=Path(__file__).resolve().parents[1]
data=json.loads((root/'output/catalog-audit.json').read_text(encoding='utf8'))
for key,file in [('A','arial'),('B','arialbd')]:
    fm.registerFont(TTFont(key,'C:/Windows/Fonts/'+file+'.ttf'))
c=canvas.Canvas(str(root/'output/HUST-FoodMap-14-12-2026.pdf'),pagesize=A4)
c.setTitle('HUST FoodMap | Nghiệm thu 14/12/2026')
def draw(x,y,text,size=10,font='A',color='#152e3c'):
    c.setFillColor(color)
    c.setFont(font,size)
    c.drawString(x,y,text)
def page(title,subtitle):
    draw(36,796,'HUST FOODMAP     /     GR2                                       BÁCH – KINH – XÂY     •     14.12.2026',11,'B','#ad2436')
    draw(36,749,title,23,'B')
    draw(36,722,subtitle,10)
    draw(36,31,'Supabase • Đọc dữ liệu ngày 14/12/2026                                      Trang '+str(c.getPageNumber()),9)
def row(y,label,name,note,url=None):
    draw(36,y,label,10,'B','#ad2436')
    for line in simpleSplit(name,'B',10,459):
        draw(90,y,line,10,'B')
        y-=14
    for line in simpleSplit(note,'A',9,459):
        draw(90,y,line,9)
        y-=12
    if url:c.linkURL(url,(33,y,555,y+27),relative=0)
    return y-6
page('Kết quả nghiệm thu cục bộ','11 bài kiểm thử API và 29 kiểm tra tích hợp đạt. TypeScript và bản build production đã qua.')
y=684
for i,(name,note) in enumerate([
('Đăng ký và phiên đăng nhập','Gmail xác thực SMTP thành công. OTP, phiên và quyền truy cập được thử bằng PGlite và thư giả lập. Chưa xác nhận thư đến hộp thư thật.'),
('Khám phá và đánh giá','Playwright giữ bộ lọc 40.000đ và 60 phút ở 320px và 1366px. Đăng ảnh và chọn quán thay thế dùng phản hồi mô phỏng. Cần thử bàn phím trên điện thoại thật.'),
('Độ đông và triển khai','Đã thử quyền nhân viên và hạn 2 giờ trên dữ liệu cô lập. Chưa nghiệm thu hai thiết bị hoặc URL HTTPS công khai.')]):
    y=row(y,'0'+str(i+1),name,note)
draw(36,y-10,'Thông tin cần xác minh tại 13 quán',15,'B')
y-=40
for i,v in enumerate(data['venues'],1):
    missing=[k for k,val in [('điện thoại',v['phone']),('giờ mở cửa',v['hours']),('khoảng giá',v['price_known'])] if not val]
    y=row(y,str(i),v['name'],'Thiếu '+', '.join(missing) if missing else 'Đủ trường')
assert y>35
c.showPage()
pending=[s for s in data['sources'] if not s['linked']]
for start in range(0,len(pending),15):
    page('Nguồn chờ đối chiếu','Nhấn tên để mở nguồn. Số bên trái là dòng Excel. Dấu * chỉ nguồn ngoài bảng nhập.')
    y=680
    for s in pending[start:start+15]:
        y=row(y,str(s['row_number'] or '*'),s['restaurant_name'],s['published_address'],s['source_url'])
    assert y>35
    c.showPage()
c.save()
