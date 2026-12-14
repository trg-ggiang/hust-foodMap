"""Reproducible Vietnamese ITSS report. Reads database/test evidence, never .env."""
from pathlib import Path
import json, re, html, math, hashlib
from datetime import datetime, timezone, timedelta
from collections import defaultdict
from reportlab.pdfgen import canvas
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer,
    PageBreak, CondPageBreak, Table, TableStyle, LongTable, Flowable, KeepTogether, Image, Preformatted)
from reportlab.platypus.tableofcontents import TableOfContents
from report_usecases import USECASES, IO

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'output/pdf'; OUT.mkdir(parents=True,exist_ok=True)
EVIDENCE=ROOT/'output/database'
META=json.loads((ROOT/'doc/report-metadata.json').read_text(encoding='utf-8-sig'))
DB=json.loads((EVIDENCE/'local-validation.json').read_text(encoding='utf-8-sig'))
NORMALIZED=EVIDENCE/'normalization-audit.json'
if NORMALIZED.exists():
    current=json.loads(NORMALIZED.read_text(encoding='utf-8'))
    if len(current['tables'])==30:
        DB.update({key:current[key] for key in ('columns','constraints','indexes')})
        DB['tables']=[{'table_name':t['name']} for t in current['tables']]
        DB['triggers']=[{'event_object_table':t['table_name'],'trigger_name':t['tgname'],'event_manipulation':'xem định nghĩa trigger trong migration 010'} for t in current['triggers']]

def load(name, default=None):
    p=EVIDENCE/name
    return json.loads(p.read_text(encoding='utf-8-sig')) if p.exists() else default
CHECKS=load('final-checks.json',{'results':[],'versions':{},'passed':False})
CLOUD=load('supabase-deployment.json')
INTEGRATION=load('api-integration.json',{})
RUNTIME=load('supabase-runtime.json')
LIVE=load('live-api.json')
LOCAL_API=load('local-api.json')
NOW=datetime.now(timezone(timedelta(hours=7))).strftime('%d/%m/%Y')
for face,file in [('VN','arial.ttf'),('VN-Bold','arialbd.ttf'),('VN-Italic','ariali.ttf'),('VN-BoldItalic','arialbi.ttf')]:
    pdfmetrics.registerFont(TTFont(face,str(Path('C:/Windows/Fonts')/file)))
pdfmetrics.registerFontFamily('VN',normal='VN',bold='VN-Bold',italic='VN-Italic',boldItalic='VN-BoldItalic')
NAVY=colors.HexColor('#142A3B'); TEAL=colors.HexColor('#087E8B'); INK=colors.HexColor('#25333E')
LIGHT=colors.HexColor('#EAF3F5'); GRAY=colors.HexColor('#5F6E79'); BORDER=colors.HexColor('#C8D8DF')
W=A4[0]-100
styles=getSampleStyleSheet()
for name in ['Normal','BodyText','Heading1','Heading2','Heading3']:
    styles[name].fontName='VN'; styles[name].textColor=INK
styles['BodyText'].fontSize=10;styles['BodyText'].leading=15;styles['BodyText'].spaceAfter=7
styles['Heading1'].fontName='VN-Bold';styles['Heading1'].fontSize=18;styles['Heading1'].leading=24;styles['Heading1'].textColor=NAVY;styles['Heading1'].spaceAfter=14
styles['Heading2'].fontName='VN-Bold';styles['Heading2'].fontSize=12.5;styles['Heading2'].leading=18;styles['Heading2'].textColor=TEAL;styles['Heading2'].spaceBefore=13;styles['Heading2'].spaceAfter=7
styles['Heading3'].fontName='VN-Bold';styles['Heading3'].fontSize=11;styles['Heading3'].leading=15;styles['Heading3'].spaceBefore=10;styles['Heading3'].spaceAfter=5
for st in ['Heading1','Heading2','Heading3']:styles[st].keepWithNext=True
styles.add(ParagraphStyle(name='Cell',fontName='VN',fontSize=8,leading=11,textColor=INK,splitLongWords=True))
styles.add(ParagraphStyle(name='CellHead',parent=styles['Cell'],fontName='VN-Bold',textColor=colors.white))
styles.add(ParagraphStyle(name='Caption',fontName='VN-Italic',fontSize=8.5,leading=12,textColor=GRAY,spaceAfter=10))
styles.add(ParagraphStyle(name='BulletVN',parent=styles['BodyText'],leftIndent=13,firstLineIndent=-10,spaceAfter=5))
styles.add(ParagraphStyle(name='CodeVN',fontName='VN',fontSize=8,leading=12,backColor=LIGHT,borderPadding=9,spaceAfter=10))

def markup(text):
    text=html.escape(str(text)).replace('—','-').replace('–','-').replace('‑','-')
    text=re.sub(r'`([^`]+)`',r'<font color="#087E8B">\1</font>',text)
    text=re.sub(r'\*\*(.+?)\*\*',r'<b>\1</b>',text)
    text=re.sub(r'(https?://[^\s<]+)',lambda m: '<link href="'+m.group(1)+'" color="#087E8B">'+m.group(1)+'</link>',text)
    return text.replace('\n','<br/>')
def para(text,style='BodyText'): return Paragraph(markup(text),styles[style])
def table(rows,widths=None):
    if not rows:return Spacer(1,1)
    n=len(rows[0]); widths=widths or [W/n]*n
    data=[[para(str(v),'CellHead' if i==0 else 'Cell') for v in row] for i,row in enumerate(rows)]
    t=LongTable(data,colWidths=widths,repeatRows=1,hAlign='LEFT',splitByRow=1)
    t.setStyle(TableStyle([
        ('BACKGROUND',(0,0),(-1,0),NAVY),('VALIGN',(0,0),(-1,-1),'TOP'),
        ('LEFTPADDING',(0,0),(-1,-1),7),('RIGHTPADDING',(0,0),(-1,-1),7),
        ('TOPPADDING',(0,0),(-1,-1),6),('BOTTOMPADDING',(0,0),(-1,-1),6),
        ('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,colors.HexColor('#F3F7F9')]),
        ('LINEBELOW',(0,0),(-1,0),.6,TEAL),('LINEBELOW',(0,1),(-1,-1),.25,BORDER),
    ]))
    return t

TABLE_DESCRIPTIONS={
'users':'Tài khoản ứng dụng, tên hiển thị, role và trạng thái xác minh/khóa. Không đưa hash hoặc email vào catalog.',
'media_assets':'Metadata ảnh, storage_key và trạng thái xử lý. Quyền URL phụ thuộc ngữ cảnh, không mặc định ảnh lịch sử là công khai.',
'auth_sessions':'Phiên xác thực dự kiến, lưu hash refresh token, expiry và thời điểm thu hồi.',
'auth_tokens':'Token dùng một lần cho xác minh email/đặt lại mật khẩu, chỉ lưu hash.',
'restaurants':'Một địa điểm/chi nhánh; giờ mở cùng ngày, tọa độ, ảnh và tác giả quản trị.',
'dishes':'Món thuộc quán; có ảnh, thứ tự và trạng thái còn bán/ngừng bán.',
'dish_options':'Lựa chọn của món với giá VND, thứ tự và cờ còn bán.',
'dish_categories':'Danh mục nhóm món; tên unique không phân biệt hoa/thường.',
'dish_category_links':'Bảng nối nhiều-nhiều giữa món và nhóm món.',
'reviews':'Gốc đánh giá duy nhất cho người/đối tượng, pointer version và trạng thái xóa/ẩn độc lập.',
'review_versions':'Phiên bản append-only; điểm nửa sao, body và cờ lượt chấm thực sự.',
'review_version_images':'Snapshot liên kết ảnh theo phiên bản, thứ tự duy nhất; không thêm ảnh muộn sau commit.',
'review_version_moderation':'Tính hợp lệ của từng phiên bản khi tổng hợp sao và xét lại kiểm duyệt.',
'review_events':'Sự kiện vòng đời review, tác nhân, version liên quan và lý do.',
'review_monthly_contributions':'Projection đóng góp version theo review/tháng; tách lịch sử sao khỏi nội dung hiện tại.',
'review_reconsideration_requests':'Yêu cầu xem xét lại review và trạng thái xử lý dự kiến.',
'saved_restaurants':'Danh sách quán muốn thử riêng tư, độc lập quán ruột.',
'favorite_restaurants':'Quán ruột với visibility theo từng mục và lời giới thiệu có kiểm duyệt.',
'favorite_dishes':'Món nên thử của mục quán ruột; trigger bảo đảm đúng quán.',
'visit_plans':'Kế hoạch ghé trong ngày, số người, snapshot thời lượng/giờ đóng và expiry; không phải đặt bàn.',
'content_reports':'Báo cáo review/lời giới thiệu quán ruột, chống lặp pending và có kết quả xử lý.',
'moderation_actions':'Nhật ký thao tác ẩn/khôi phục/khóa/mở khóa, mục tiêu và lý do.',
'audit_events':'Dấu vết thay đổi rộng hơn theo actor, entity, action và JSON thay đổi.',
'notifications':'Thông báo in-app đúng loại/ngữ cảnh, recipient và dedupe_key.',
'restaurant_source_records':'Thông tin công bố từ nguồn bên ngoài, ngày quan sát, liên kết quán tùy chọn và trạng thái xác minh.',
}
TABLE_DESCRIPTIONS.update({
'restaurant_opening_intervals':'Các khoảng mở cửa hằng ngày; khóa quán/số thứ tự, không lưu JSON lặp trong restaurants.',
'restaurant_food_groups':'Quan hệ quán và nhóm món theo nguồn; thứ tự hiển thị thuộc cặp khóa.',
'moderation_action_reports':'Liên kết hành động với báo cáo; đích được suy ra từ báo cáo.',
'moderation_action_targets':'Đích của hành động trực tiếp, đúng một review, quán ruột hoặc tài khoản.',
'crowd_reports':'Mức đông mới nhất do một người báo cáo tại một quán; thông tin công khai có thời hạn.',
'favorite_dishes':'Khóa ghép danh sách/món và vị trí; trigger đối chiếu cùng quán, không lưu restaurant_id dư.',
'visit_plans':'Kế hoạch trong ngày và snapshot lịch sử; hạn được tính bằng plan_expires_at, không là cột lưu trữ.',
'review_reconsideration_requests':'Yêu cầu xét lại phiên bản; người yêu cầu được suy ra từ chủ đánh giá.',
'moderation_actions':'Thông tin chung của sự kiện kiểm duyệt; đích nằm trong quan hệ trực tiếp hoặc qua báo cáo.'
})
FIELD={
'id':'Khóa định danh UUID.','email':'Email đã trim, duy nhất theo lower(email); riêng tư.',
'password_hash':'Hash mật khẩu hoặc sentinel kỹ thuật, tuyệt đối không trả công khai.',
'display_name':'Tên hiển thị, không yêu cầu duy nhất.','role':'Vai trò owner/admin/user; CHECK không thay RBAC.',
'created_at':'Thời điểm tạo bản ghi.','updated_at':'Thời điểm cập nhật, được trigger hỗ trợ ở bảng tương ứng.',
'user_id':'Chủ sở hữu hoặc tác giả; quyền truy cập cần service xác thực.',
'restaurant_id':'Quán liên quan; một địa điểm độc lập.','dish_id':'Món liên quan.',
'review_id':'Gốc đánh giá liên quan.','version_no':'Số thứ tự phiên bản trong cùng review.',
'rating_units':'Điểm theo nửa sao, 2..10 tương ứng 1..5 sao.',
'rating_submitted':'Có hoạt động chấm sao; false dành cho edit không đổi sao.',
'body':'Nội dung đánh giá của phiên bản.','event_type':'Loại sự kiện, bị giới hạn bởi CHECK.',
'current_version_no':'Pointer phiên bản hiện tại, thuộc đúng review, FK deferred.',
'deleted_at':'Mốc xóa logic của tác giả; NULL là chưa xóa.',
'moderation_state':'Trạng thái hiển thị do kiểm duyệt, độc lập deleted_at.',
'refresh_token_hash':'Hash token phiên, không lưu token thô.',
'token_hash':'Hash token một lần, unique.','purpose':'Mục đích verify_email/reset_password.',
'expires_at':'Hạn hiệu lực của token/phiên/kế hoạch theo ngữ cảnh.',
'consumed_at':'Thời điểm token đã dùng; cần cập nhật có điều kiện.',
'revoked_at':'Thời điểm phiên bị thu hồi.','last_used_at':'Thời điểm sử dụng phiên gần nhất.',
'email_verified_at':'Mốc xác minh email; NULL là chưa xác minh.',
'locked_at':'Mốc khóa tài khoản.','locked_by':'Người thao tác khóa, FK users.',
'lock_reason':'Lý do khóa khi locked_at có giá trị.',
'avatar_asset_id':'Metadata ảnh đại diện, có thể chưa chọn.',
'uploaded_by':'Tài khoản upload media nếu có.','storage_key':'Khóa/đường dẫn ảnh trong hệ thống storage.',
'mime_type':'Định dạng ảnh được phép.','byte_size':'Kích thước byte dương.',
'width':'Chiều rộng ảnh dương nếu đã có.','height':'Chiều cao ảnh dương nếu đã có.',
'state':'Trạng thái xử lý/hợp lệ, tập giá trị theo CHECK.',
'name':'Tên hiển thị của thực thể, có kiểm tra không rỗng.',
'address':'Địa chỉ công bố của địa điểm.','latitude':'Vĩ độ hợp lệ -90..90.',
'longitude':'Kinh độ hợp lệ -180..180.','thumbnail_asset_id':'Ảnh đại diện quán.',
'description':'Mô tả tùy chọn.','opening_time':'Giờ mở cửa một khoảng cùng ngày.',
'closing_time':'Giờ đóng cửa lớn hơn giờ mở theo mô hình hiện tại.',
'visit_duration_minutes':'Thời lượng ghé mặc định, số phút dương.',
'created_by':'Actor tạo dữ liệu.','updated_by':'Actor cập nhật dữ liệu gần nhất.',
'image_asset_id':'Ảnh món.','status':'Trạng thái nghiệp vụ, tập giá trị theo CHECK.',
'sort_order':'Thứ tự hiển thị không âm.','price_vnd':'Giá VND chính xác, không âm.',
'is_available':'Lựa chọn còn bán.','is_active':'Danh mục còn dùng.',
'category_id':'Danh mục nhóm món.','public_slug':'Mã công khai ổn định cho liên kết quán.',
'data_source':'sample/unverified/verified, không đồng nhất với có URL nguồn.',
'month_start':'Ngày đầu tháng nghiệp vụ của projection.',
'withdrawn_at':'Đóng góp tháng bị rút theo chính sách service.',
'asset_id':'Ảnh thuộc snapshot phiên bản.','position':'Vị trí ảnh trong phiên bản, không âm.',
'actor_id':'Người thực hiện sự kiện/thao tác nếu có.','reason':'Lý do nghiệp vụ.',
'hidden_at':'Thời điểm ẩn nội dung.','hidden_by':'Người ẩn nội dung.',
'hidden_reason':'Lý do ẩn.','visibility':'Quyền hiển thị theo từng mục; mặc định riêng tư.',
'introduction':'Lời giới thiệu quán ruột tùy chọn.',
'favorite_id':'Mục quán ruột liên quan.','arrival_at':'Giờ đến dự kiến trong hôm nay.',
'party_size':'Số người chính xác 1..20; không cộng người tạo.',
'duration_minutes_snapshot':'Số phút ghé được chụp lúc tạo plan.',
'closing_at_snapshot':'Mốc đóng cửa dùng tính expiry của plan.',
'cancelled_at':'Thời điểm hủy.','cancelled_by':'Actor hủy nếu có.',
'cancel_reason':'Lý do hủy, bắt buộc khi status cancelled.',
'reporter_id':'Người gửi báo cáo.','reason_code':'Mã lý do thuộc tập giá trị CHECK.',
'details':'Mô tả bổ sung của báo cáo.',
'resolved_by':'Actor giải quyết.','resolution_reason':'Lý do/kết quả xử lý.',
'resolved_at':'Thời điểm giải quyết.','action':'Mã hành động kiểm duyệt/audit.',
'target_user_id':'Tài khoản mục tiêu cho khóa/mở khóa.',
'report_id':'Báo cáo liên quan.','entity_type':'Loại thực thể audit.',
'entity_id':'Định danh thực thể audit.','changes':'JSON object thay đổi, không dùng lưu secret.',
'recipient_id':'Người nhận thông báo riêng.','kind':'Loại thông báo đã định nghĩa.',
'visit_plan_id':'Kế hoạch gắn thông báo hủy.','moderation_action_id':'Thao tác kiểm duyệt gắn thông báo.',
'message':'Nội dung thông báo in-app.','read_at':'Thời điểm đã đọc.',
'dedupe_key':'Khóa unique ngăn thông báo lặp.',
'source_url':'URL https nguồn, khóa chính.',
'restaurant_name':'Tên quán do nguồn công bố, chưa tự ánh xạ catalog.',
'published_address':'Địa chỉ ghi ở nguồn.',
'observed_on':'Ngày quan sát nguồn; không phải cam kết còn đúng hiện tại.',
'listing_price_min_vnd':'Cận dưới giá nguồn công bố, có thể chưa biết.',
'listing_price_max_vnd':'Cận trên giá, đi cùng cận dưới hoặc cùng NULL.',
'published_hours':'Chuỗi giờ do nguồn công bố, chưa chuẩn hóa thành lịch mở.',
'imported_at':'Thời điểm nhập bản ghi nguồn vào DB.',
'verification_status':'unverified/verified/rejected cho nguồn; mặc định chưa xác minh.',
'is_public':'Mục quán ruột được chủ động công khai; mặc định false.',
'moderated_at':'Thời điểm quyết định kiểm duyệt phiên bản.',
'moderated_by':'Actor kiểm duyệt phiên bản, FK users nếu có.',
'removed_at':'Thời điểm bỏ mục/xóa logic theo vòng đời bảng.',
'requested_by':'Người yêu cầu xét lại nội dung.',
'withdrawal_reason':'Lý do rút đóng góp tháng theo chính sách được chốt.',
}
BY_TABLE=defaultdict(list)
for col in DB['columns']:BY_TABLE[col['table_name']].append(col)

class Diagram(Flowable):
    HEIGHTS={'usecase':440,'plan-state':245,'discovery-activity':405,'domain-erd':340,'identity-erd':325,'catalog-erd':520,'review-erd':495,'lists-erd':410,'moderation-erd':410,'architecture':390,'class-model':420,'deployment':330,'catalog-sequence':420,'review-sequence':410}
    def __init__(self,kind):Flowable.__init__(self);self.kind=kind;self.width=W;self.height=self.HEIGHTS[kind]*W/500
    def wrap(self,aw,ah):return self.width,self.height
    def text(self,x,y,w,h,text,size=9,bold=False,align=TA_CENTER,color=INK):
        p=Paragraph(markup(text),ParagraphStyle('diagram',fontName='VN-Bold' if bold else 'VN',fontSize=size,leading=size*1.3,alignment=align,textColor=color,splitLongWords=True))
        _,ph=p.wrap(w,h);p.drawOn(self.canv,x,y+(h-ph)/2)
    def box(self,x,y,w,h,title,body='',fill=LIGHT):
        c=self.canv;c.setFillColor(fill);c.setStrokeColor(BORDER);c.roundRect(x,y,w,h,5,fill=1,stroke=1)
        if body:
            self.text(x+5,y+h-28,w-10,24,title,9,True,color=NAVY)
            self.text(x+7,y+5,w-14,h-33,body,8,align=TA_LEFT)
        else:self.text(x+6,y+4,w-12,h-8,title,9,True,color=NAVY)
        return (x,y,w,h)
    def line(self,points,dashed=False,arrow=True,label='',labelpos=None):
        c=self.canv;c.setStrokeColor(TEAL);c.setLineWidth(.9);c.setDash(3,2) if dashed else c.setDash()
        p=c.beginPath();p.moveTo(*points[0])
        for xy in points[1:]:p.lineTo(*xy)
        c.drawPath(p);c.setDash()
        if arrow:
            a,b=points[-2],points[-1];angle=math.atan2(b[1]-a[1],b[0]-a[0]);s=5
            c.line(b[0],b[1],b[0]-s*math.cos(angle-.5),b[1]-s*math.sin(angle-.5));c.line(b[0],b[1],b[0]-s*math.cos(angle+.5),b[1]-s*math.sin(angle+.5))
        if label:
            x,y=labelpos or ((points[0][0]+points[-1][0])/2,(points[0][1]+points[-1][1])/2)
            tw=min(145,max(28,pdfmetrics.stringWidth(label,'VN',7.3)+8))
            c.setFillColor(colors.white);c.rect(x-tw/2,y-1,tw,16,fill=1,stroke=0);self.text(x-tw/2+2,y,tw-4,13,label,7.3)
    def erdbox(self,x,y,w,name):
        fields=[]
        for col in BY_TABLE[name]:
            if col['column_name']=='id' or col['column_name'].endswith('_id') or col['column_name'] in ('version_no','current_version_no','public_slug','source_url'):
                fields.append(col['column_name'])
        fields=fields[:4]
        return self.box(x,y,w,72,name,'\n'.join(fields),fill=colors.HexColor('#F0F6F8'))
    def relation(self,a,b,label='1 : 0..*'):
        x,y,w,h=a;X,Y,Wb,H=b
        if abs(x-X)<4:
            pts=[(x+w/2,y),(X+Wb/2,Y+H)] if y>Y else [(x+w/2,y+h),(X+Wb/2,Y)]
        elif abs(y-Y)<4:
            pts=[(x+w,y+h/2),(X,Y+H/2)] if x<X else [(x,y+h/2),(X+Wb,Y+H/2)]
        else:
            start=(x+w/2,y) if y>Y else (x+w/2,y+h)
            end=(X+Wb/2,Y+H) if y>Y else (X+Wb/2,Y)
            mid=(start[1]+end[1])/2
            pts=[start,(start[0],mid),(end[0],mid),end]
        self.line(pts,label=label,arrow=False)
    def draw(self):
        c=self.canv;c.saveState();c.scale(W/500,W/500)
        k=self.kind
        if k=='architecture':
            a=self.box(110,315,280,60,'Browser / React client','MapLibre, URL state, local trial; không có DB secret')
            b=self.box(110,210,280,62,'Next.js server / same-origin proxy','Server loader, route dynamic, retry /api')
            d=self.box(110,105,280,62,'NestJS API','Controller → service → CatalogRepository / pool')
            e=self.box(110,0,280,62,'Supabase PostgreSQL','api_restaurant_catalog → bảng foodmap có RLS')
            self.line([(250,315),(250,272)],label='HTTP / render');self.line([(250,210),(250,167)],label='HTTP nội bộ');self.line([(250,105),(250,62)],label='SQL tham số / TLS')
        elif k=='class-model':
            self.box(0,300,220,100,'RestaurantsController','- restaurants: RestaurantsService\n+ list(query)\n+ get(id)')
            self.box(280,300,220,100,'RestaurantQueryDto','q?: string; category?: string\nmaxPrice?: number\nopenOnly?: true/false')
            self.box(0,150,220,105,'RestaurantsService','- catalog: CatalogRepository\n+ list(query): Promise<Envelope>\n+ get(id): Promise<Envelope>')
            self.box(280,150,220,105,'Restaurant / DataEnvelope<T>','Interface dùng chung\ndata: T; source; updatedAt\nRestaurant: menu, price, coordinate...')
            self.box(0,0,220,105,'CatalogRepository','- pool: pg.Pool | null\n+ load(id?): Promise<Envelope>\n+ onModuleDestroy(): Promise<void>')
            self.box(280,0,220,105,'pg.Pool','+ query(sql, params)\n+ end()\nmax=5; timeout hữu hạn')
            self.line([(110,300),(110,255)],label='phụ thuộc');self.line([(110,150),(110,105)],label='phụ thuộc')
            self.line([(220,350),(280,350)],dashed=True,label='nhận DTO');self.line([(220,200),(280,200)],dashed=True,label='trả về');self.line([(220,50),(280,50)],label='quản lý')
        elif k=='deployment':
            self.box(0,210,220,90,'Thiết bị người dùng','Browser / React / MapLibre\nKhông chứa credential database')
            self.box(280,210,220,90,'Dịch vụ Web','Next.js Node runtime\nSSR + static assets + /api proxy')
            self.box(280,60,220,95,'Dịch vụ API','NestJS Node runtime\nCredential runtime ít quyền\nPool tối đa 5 mỗi instance')
            self.box(0,60,220,95,'Supabase','Pooler TLS → PostgreSQL\nPrivate schema foodmap\nLedger trong foodmap_meta')
            self.line([(220,255),(280,255)],label='HTTPS');self.line([(390,210),(390,155)],label='HTTP nội bộ')
            self.line([(280,108),(220,108)],label='SQL / TLS');self.text(0,0,500,40,'Mô hình triển khai thiết kế; chỉ kết luận cloud hoạt động khi có evidence remote verify. Không phải ảnh hiện trạng hạ tầng.',8.3)
        elif k=='usecase':
            c.setStrokeColor(BORDER);c.roundRect(72,15,356,410,5);self.text(100,395,300,24,'HUST FOODMAP - RANH GIỚI HỆ THỐNG',9,True)
            def actor(x,y,name):
                c.setStrokeColor(INK);c.circle(x,y+29,7);c.line(x,y+22,x,y+1);c.line(x-10,y+14,x+10,y+14);c.line(x,y+1,x-9,y-12);c.line(x,y+1,x+9,y-12);self.text(x-35,y-34,70,20,name,8)
            def oval(x,y,label):
                c.setFillColor(LIGHT);c.setStrokeColor(BORDER);c.ellipse(x-76,y-24,x+76,y+24,fill=1);self.text(x-70,y-20,140,40,label,8.4)
            actor(30,340,'Khách');actor(30,145,'Thành viên');actor(470,285,'Admin');actor(470,90,'Owner')
            nodes=[(250,355,'UC01-03\nTìm / xem / định hướng'),(165,267,'UC04-05\nTài khoản / hồ sơ'),(165,182,'UC06-08\nĐánh giá / lưu / quán ruột'),(165,97,'UC09-10\nKế hoạch / tổng người'),(335,267,'UC11-12\nCatalog / kiểm duyệt'),(335,97,'UC13\nVai trò / khóa tài khoản')]
            for x,y,label in nodes:oval(x,y,label)
            for pts in [[(43,354),(174,355)],[(43,160),(89,267)],[(43,155),(89,182)],[(43,150),(89,97)],[(457,298),(411,267)],[(457,104),(411,97)]]:self.line(pts,arrow=False)
            self.text(94,24,310,28,'UC14: công cụ triển khai do người vận hành thực hiện; tách khỏi chức năng người dùng.',8,align=TA_LEFT)
        elif k=='plan-state':
            a=self.box(165,160,170,48,'planned');b=self.box(20,50,185,48,'cancelled');d=self.box(295,50,185,48,'expired')
            self.line([(250,238),(250,208)],label='Tạo hợp lệ',labelpos=(330,215));self.line([(205,160),(112,98)],label='User hủy / quán inactive',labelpos=(125,125));self.line([(295,160),(387,98)],label='Hết hạn + job/thao tác',labelpos=(375,125))
            self.text(20,0,460,35,'View luôn loại expires_at đã qua, kể cả status chưa được cập nhật. Không có travelling/arrived/left trong DB giai đoạn 1.',8.3)
        elif k=='discovery-activity':
            boxes=[self.box(120,y,260,43,t) for y,t in [(350,'Nhập nhu cầu / tải trang'),(280,'Server tải catalog từ NestJS'),(210,'Validate và đọc view PostgreSQL'),(140,'Lọc / sắp xếp cùng một tập quán'),(70,'Đồng bộ danh sách và marker'),(0,'Chọn quán / xem menu / đường đi')]]
            for i in range(len(boxes)-1):self.line([(250,boxes[i][1]),(250,boxes[i+1][1]+43)])
            self.text(5,210,100,55,'Lỗi tải:\n503 → trạng thái lỗi → Thử lại',8)
            self.line([(120,230),(105,230),(105,295),(120,295)],dashed=True)
        elif k=='domain-erd':
            names=[(0,235,'Tài khoản / media','users, sessions, tokens, assets'),(280,235,'Catalog / nguồn','restaurants, menu, source records'),(0,125,'Đánh giá / phiên bản','reviews, versions, contributions'),(280,125,'Danh sách / kế hoạch','saved, favorites, visit_plans'),(0,15,'Kiểm duyệt','reports, actions, audit'),(280,15,'Thông báo','notifications')]
            for x,y,title,body in names:self.box(x,y,220,75,title,body)
            self.line([(220,270),(280,270)],label='actor / ảnh',arrow=False);self.line([(110,235),(110,200)],arrow=False);self.line([(390,235),(390,200)],arrow=False);self.line([(110,125),(110,90)],arrow=False);self.line([(220,50),(280,50)],label='sự kiện',arrow=False)
        elif k in ('catalog-sequence','review-sequence'):
            labels=['Browser','Next.js','NestJS API','Repository','PostgreSQL'] if k=='catalog-sequence' else ['UI dự kiến','Auth/RBAC','Service','Transaction','PostgreSQL']
            xs=[45,147,250,353,455];h=self.HEIGHTS[k]
            for x,label in zip(xs,labels):
                self.box(x-42,h-40,84,32,label)
                c.setStrokeColor(BORDER);c.setDash(3,3);c.line(x,h-45,x,15);c.setDash()
            events=[(0,1,'GET /'),(1,2,'GET /api/restaurants'),(2,3,'load()'),(3,4,'SELECT view, $1'),(4,3,'rows: payload + source'),(3,2,'DataEnvelope'),(2,1,'HTTP 200 / 503'),(1,0,'Render / trạng thái thử lại')] if k=='catalog-sequence' else [(0,1,'Gửi nội dung (chưa có API)'),(1,2,'Actor xác minh, chưa khóa'),(2,3,'BEGIN + khóa review'),(3,4,'INSERT version / ảnh / event'),(3,4,'UPDATE pointer; FK deferred'),(4,3,'Trigger / constraint hợp lệ'),(3,2,'COMMIT hoặc ROLLBACK'),(2,0,'Kết quả / conflict có kiểm soát')]
            y=h-70
            for i,(a,b,label) in enumerate(events):
                self.line([(xs[a],y),(xs[b],y)],dashed=a>b)
                self.text(min(xs[a],xs[b]),y+4,abs(xs[b]-xs[a]),24,label,7.4)
                y-=40
        else:
            n={};B=lambda key,x,y,w=215:n.setdefault(key,self.erdbox(x,y,w,key))
            if k=='identity-erd':
                B('users',0,225);B('media_assets',285,225);B('auth_sessions',0,35);B('auth_tokens',285,35)
                edges=[('users','media_assets','0..1 : 0..*'),('users','auth_sessions','1 : 0..*'),('users','auth_tokens','1 : 0..*')]
            elif k=='catalog-erd':
                B('restaurant_source_records',0,430);B('restaurants',0,300);B('media_assets',285,300);B('dishes',0,160);B('dish_options',285,160);B('dish_category_links',0,20);B('dish_categories',285,20)
                edges=[('restaurants','restaurant_source_records','0..1 : 0..*'),('media_assets','restaurants','1 : 0..*'),('restaurants','dishes','1 : 0..*'),('dishes','dish_options','1 : 0..*'),('dishes','dish_category_links','1 : 0..*'),('dish_categories','dish_category_links','1 : 0..*')]
            elif k=='review-erd':
                B('reviews',170,400,160);B('review_versions',170,285,160);B('review_version_images',0,170,155);B('review_version_moderation',345,170,155);B('review_events',0,30,155);B('review_monthly_contributions',172,30,155);B('review_reconsideration_requests',345,30,155)
                edges=[('reviews','review_versions','1 : 1..*'),('review_versions','review_version_images','1 : 0..*'),('review_versions','review_version_moderation','1 : 1'),('reviews','review_events','1 : 0..*'),('review_versions','review_monthly_contributions','1 : 0..*'),('reviews','review_reconsideration_requests','1 : 0..*')]
            elif k=='lists-erd':
                B('users',0,310);B('restaurants',285,310);B('saved_restaurants',0,175);B('favorite_restaurants',285,175);B('visit_plans',0,25);B('favorite_dishes',285,25)
                edges=[('users','saved_restaurants','1 : 0..*'),('restaurants','favorite_restaurants','1 : 0..*'),('favorite_restaurants','favorite_dishes','1 : 0..*'),('users','visit_plans','1 : 0..*')]
            else:
                B('users',0,310);B('reviews',285,310);B('content_reports',0,175);B('moderation_actions',285,175);B('audit_events',0,25);B('notifications',285,25)
                edges=[('users','content_reports','1 : 0..*'),('reviews','moderation_actions','0..1 : 0..*'),('content_reports','moderation_actions','0..1 : 0..*'),('users','audit_events','0..1 : 0..*'),('moderation_actions','notifications','0..1 : 0..*')]
            for a,b,label in edges:
                if k=='review-erd' and a=='reviews' and b=='review_events':
                    self.line([(170,436),(164,436),(164,66),(155,66)],label=label,arrow=False,labelpos=(164,373))
                elif k=='review-erd' and a=='reviews' and b=='review_reconsideration_requests':
                    self.line([(330,436),(337,436),(337,66),(345,66)],label=label,arrow=False,labelpos=(337,373))
                elif k=='lists-erd' and a=='users' and b=='visit_plans':
                    self.line([(215,346),(250,346),(250,61),(215,61)],label=label,arrow=False,labelpos=(250,120))
                elif k=='moderation-erd' and a=='users' and b=='audit_events':
                    self.line([(215,346),(250,346),(250,61),(215,61)],label=label,arrow=False,labelpos=(250,120))
                else:self.relation(n[a],n[b],label)
        c.restoreState()

class ReportDoc(BaseDocTemplate):
    def __init__(self,filename):
        super().__init__(str(filename),pagesize=A4,leftMargin=50,rightMargin=50,topMargin=52,bottomMargin=48,
            title=META['title'],author='HUST FoodMap project report',subject='Phân tích, thiết kế, dữ liệu và kiểm thử dự án ITSS')
        frame=Frame(50,48,W,A4[1]-100,id='normal',leftPadding=0,rightPadding=0,topPadding=0,bottomPadding=0)
        self.addPageTemplates(PageTemplate(id='report',frames=frame,onPage=self.decorate))
        self._heading_count=0
    def decorate(self,c,doc):
        if doc.page==1:return
        c.saveState();c.setStrokeColor(BORDER);c.line(50,A4[1]-35,A4[0]-50,A4[1]-35)
        c.setFillColor(GRAY);c.setFont('VN',8);c.drawString(50,A4[1]-27,'HUST FOODMAP  |  BÁO CÁO CUỐI KỲ ITSS')
        c.drawRightString(A4[0]-50,29,str(doc.page))
        c.restoreState()
    def afterFlowable(self,f):
        if isinstance(f,Paragraph) and f.style.name in ('Heading1','Heading2'):
            level=0 if f.style.name=='Heading1' else 1
            text=f.getPlainText();key='heading-'+hashlib.sha1((str(level)+text).encode()).hexdigest()[:16]
            self.canv.bookmarkPage(key)
            self.notify('TOCEntry',(level,text,self.page,key))
            self.canv.addOutlineEntry(text,key,level=level,closed=level==0)

story=[]; figure=0
DICTIONARY_TITLE='5.11. Từ điển dữ liệu vật lý'
DICTIONARY_PAGE_BREAK=True
CLOUD_SECTION_PREFIX='10'
DIAGRAM_IMAGES={}
def add(text,style='BodyText'):story.append(para(text,style))
def heading(text,level=2):add(text,'Heading'+str(level))
def add_figure(kind):
    global figure
    block_start=len(story)
    while block_start and isinstance(story[block_start-1],Paragraph) and story[block_start-1].style.name.startswith('Heading'):
        block_start-=1
    figure+=1
    if kind in DIAGRAM_IMAGES:
        from PIL import Image as PILImage
        path=DIAGRAM_IMAGES[kind]
        with PILImage.open(path) as im: iw,ih=im.size
        story.append(Image(str(path),width=W,height=W*ih/iw))
    else:story.append(Diagram(kind))
    story.append(Spacer(1,7))
    captions={'usecase':'Use case tổng quan và actor của HUST FoodMap.','plan-state':'Vòng đời kế hoạch theo schema giai đoạn 1.','discovery-activity':'Luồng khám phá catalog và nhánh phục hồi lỗi.','domain-erd':'Các phân hệ dữ liệu và liên kết chính.','identity-erd':'ERD tài khoản và media, quan hệ chính.','catalog-erd':'ERD catalog, menu và bản ghi nguồn.','review-erd':'ERD đánh giá theo phiên bản và projection.','lists-erd':'ERD danh sách cá nhân và kế hoạch.','moderation-erd':'ERD báo cáo, kiểm duyệt và thông báo.','architecture':'Kiến trúc phân lớp và ranh giới secret.','class-model':'Sơ đồ lớp các thành phần của đường đọc catalog.','deployment':'Mô hình triển khai logic, không phải bằng chứng cloud.','catalog-sequence':'Sequence đường đọc catalog hiện có.','review-sequence':'Sequence ghi review dự kiến, chưa là API đã triển khai.'}
    add(f'Hình {figure}. {captions[kind]}','Caption')
    story[block_start:]=[KeepTogether(story[block_start:])]

def status_block():
    rows=[['Hạng mục','Phạm vi kiểm chứng'],['Thiết kế dữ liệu giai đoạn 1','30 bảng và 8 view trong mô hình phân tích.'],['Catalog API','Truy vấn dữ liệu và kiểm thử tích hợp HTTP/SQL.'],['Triển khai Supabase','Có kết quả kiểm tra kết nối và phân quyền.' if CLOUD else 'Chưa có kết quả kiểm tra triển khai.'],['Giao diện','Phân tích luồng khám phá, lựa chọn quán và hiển thị bản đồ.']]
    story.append(table(rows,[130,W-130]));story.append(Spacer(1,10))

def usecases():
    for uc in USECASES:
        heading(uc['id']+'. '+uc['title'],2)
        story.append(table([['Thuộc tính','Đặc tả'],['Actor',uc['actor']],['Mục tiêu',uc['goal']],['Trạng thái',uc['status']],['Tiền điều kiện',uc['pre']],['Kích hoạt',uc['trigger']]],[100,W-100]))
        heading('Luồng chính',3)
        for i,step in enumerate(uc['flow'],1):add(str(i)+'. '+step,'BulletVN')
        heading('Luồng thay thế và ngoại lệ',3)
        for step in uc['alt']:add('- '+step,'BulletVN')
        add('Hậu điều kiện: '+uc['post'])
        add('Thành phần/dữ liệu: '+uc['data'])
        add('Tiêu chí kiểm tra và giới hạn: '+uc['tests'])
        if uc['id'] in IO:
            inputs,output=IO[uc['id']]
            heading('Dữ liệu vào và điều kiện hợp lệ',3)
            story.append(table([['Trường','Bắt buộc','Ràng buộc / diễn giải']]+list(inputs),[140,94,W-234]))
            add('Dữ liệu ra: '+output)

def relational_schema():
    rows=[['Quan hệ','Khóa chính','Khóa ngoại']]
    for name in TABLE_DESCRIPTIONS:
        cs=[c for c in DB['constraints'] if c['table_name'].split('.')[-1]==name]
        pk=next((c['definition'].replace('PRIMARY KEY ','') for c in cs if c['contype']=='p'),'Không có')
        fks=[c['definition'].replace('FOREIGN KEY ','').replace(' ON DELETE RESTRICT','').replace('foodmap.','') for c in cs if c['contype']=='f']
        rows.append([name,pk,'\n'.join(fks) or 'Không có FK'])
    story.append(table(rows,[145,100,W-245]))

def dictionary():
    if DICTIONARY_PAGE_BREAK:story.append(PageBreak())
    heading(DICTIONARY_TITLE,2)
    add('Phần này trích cột, khóa, CHECK và FK từ schema hiện hành đã triển khai trên Supabase. “Bắt buộc” là NOT NULL; khóa/ràng buộc cụ thể ghi sau bảng cột. Bảng ledger foodmap_meta là metadata triển khai, không tính vào 30 bảng nghiệp vụ. Index và trigger được tổng hợp ở cuối phần.')
    order=['users','media_assets','auth_sessions','auth_tokens','restaurants','dishes','dish_options','dish_categories','dish_category_links','restaurant_source_records','reviews','review_versions','review_version_images','review_version_moderation','review_events','review_monthly_contributions','review_reconsideration_requests','saved_restaurants','favorite_restaurants','favorite_dishes','visit_plans','content_reports','moderation_actions','audit_events','notifications','crowd_reports','restaurant_opening_intervals','restaurant_food_groups','moderation_action_reports','moderation_action_targets']
    for number,name in enumerate(order,1):
        story.append(CondPageBreak(165))
        heading(f'D{number:02d}. {name}',2);add(TABLE_DESCRIPTIONS[name])
        cs=[c for c in DB['constraints'] if c['table_name'].split('.')[-1]==name]
        pkcols=set();fkcols=set()
        for c in cs:
            if c['contype'] in ('p','f'):
                match=re.search(r'(?:PRIMARY KEY|FOREIGN KEY)\s*\(([^)]+)\)',c['definition'])
                if match:
                    cols={s.strip().strip('"') for s in match.group(1).split(',')}
                    (pkcols if c['contype']=='p' else fkcols).update(cols)
        rows=[['Cột','Khóa','Kiểu / NULL','Ý nghĩa']]
        for col in BY_TABLE[name]:
            typ=col['data_type'];typ={'timestamp with time zone':'timestamptz','time without time zone':'time'}.get(typ,typ)
            req='bắt buộc' if col['is_nullable']=='NO' else 'cho NULL'
            desc=FIELD.get(col['column_name'],'Thuộc tính nghiệp vụ; xem CHECK/FK và mô tả bảng để xác định miền giá trị.')
            key='/'.join(k for k,group in [('PK',pkcols),('FK',fkcols)] if col['column_name'] in group)
            rows.append([col['column_name'],key or '-',typ+'; '+req,desc])
        story.append(table(rows,[124,38,100,W-262]))
        constraints=[r for r in DB['constraints'] if r['table_name'].split('.')[-1]==name and r['contype']!='n']
        heading('Khóa và ràng buộc của '+name,3)
        for con in constraints:
            add('- '+con['definition'],'BulletVN')
        indexes=[r for r in DB['indexes'] if r['tablename']==name and 'CREATE UNIQUE INDEX' not in r['indexdef']]
        if indexes:add('Chỉ mục truy cập: '+', '.join(r['indexname'] for r in indexes)+'.','Caption')
    heading('D31. Metadata triển khai - foodmap_meta.applied_migrations',2)
    story.append(table([['Cột','Kiểu','Ý nghĩa'],['name','text PK','Tên migration duy nhất.'],['checksum','text NOT NULL','SHA-256 nội dung; dừng nếu file đã áp bị sửa.'],['applied_at','timestamptz NOT NULL','Thời điểm ghi ledger trong transaction migration.']],[130,130,W-260]))
    heading('Nhóm trigger được kiểm kê từ schema',2)
    seen=set();rows=[['Bảng','Trigger / sự kiện']]
    for t in DB['triggers']:
        key=(t['event_object_table'],t['trigger_name'],t['event_manipulation'])
        if key in seen:continue
        seen.add(key);rows.append([t['event_object_table'],t['trigger_name']+' / '+t['event_manipulation']])
    story.append(table(rows,[175,W-175]))

def test_results():
    rows=[['Lớp kiểm tra','Kết quả / phạm vi']]
    rows += [['Nghiệp vụ SQL gốc','45 kiểm tra thành công, PostgreSQL tạm; 24 bảng trước migration triển khai.'],['Deployment / quyền / catalog',str(DB['checks'])+' kiểm tra thành công; 30 bảng; RLS; reader bị chặn bảng riêng.'],['HTTP + repository + SQL',str(INTEGRATION.get('checks','Chưa có evidence'))+' kiểm tra; PGlite tạm, không phải mạng Supabase.']]
    for r in CHECKS['results']:rows.append([r['name'],('PASS' if r['passed'] else 'FAIL')+f"; {r['seconds']} giây trên máy kiểm thử, không phải benchmark production."])
    if RUNTIME:rows.append(['Supabase runtime/TLS','Login '+RUNTIME['role']+'; TLS authorized; không đọc bảng riêng hoặc ghi base table.'])
    if LIVE:rows.append(['HTTP + Supabase thực tế',str(LIVE['checks'])+' kiểm tra PASS; credential hạn chế; timestamp DB có giá trị.'])
    if LOCAL_API:rows.append(['HTTP snapshot offline',str(LOCAL_API['checks'])+' kiểm tra PASS; không có DATABASE_URL; dữ liệu khớp data/catalog.json.'])
    story.append(table(rows,[160,W-160]))
    add('Phiên bản được ghi tại kiểm tra: '+', '.join(str(k)+' '+str(v) for k,v in CHECKS.get('versions',{}).items())+'.')
    audit=load('npm-audit-final.json',{})
    total=audit.get('metadata',{}).get('vulnerabilities',{}).get('total')
    add('Audit cuối: '+(str(total)+' lỗ hổng được registry báo trong dependency tree.' if total is not None else 'Chưa có bản audit cuối hợp lệ.')+' Build ban đầu bị cảnh báo ở Next.js 16.4.0; đã cập nhật bản vá tương thích và chạy lại, không xem việc bỏ qua cảnh báo là cách sửa.')

def traceability():
    rows=[['Yêu cầu','UC / mô hình','Hiện thực và bằng chứng / phần còn thiếu']]
    links=[('FR01-04','UC01-02; catalog ERD','Next.js/NestJS, DTO, shared grouping; fixture tests và HTTP+SQL. UI map/list cần kiểm tra trực tiếp.'),('FR05','UC03; thuật toán A*','walking-route và dữ liệu OSM; giới hạn mạng/ước tính, chưa benchmark.'),('FR06-07','UC04-05; identity ERD','users/sessions/tokens/media có constraint; thiếu API auth/profile và test authorization.'),('FR08-10','UC06-07; review ERD','Version/FK deferred/projection/moderation có SQL tests; API ghi/biểu đồ chưa hoàn chỉnh.'),('FR11-12','UC08; lists ERD','Schema và FK ghép có; UI hiện local trial, chưa multi-device.'),('FR13-15','UC09-10; plan state','Trigger snapshot, unique, expiry/closure + SQL tests; thiếu API ghi và concurrent remote tests.'),('FR16','UC11; catalog ERD','Tables và view có; admin UI/API chưa có.'),('FR17-18','UC12-13; moderation ERD','Target CHECK/FK/action/audit có; thiếu service RBAC và workflow đầy đủ.'),('FR19-20','UC14; deployment','Provenance, reader, migration/ledger; 50 security checks; cloud cần evidence riêng.'),('NFR01/08','Quyền và ranh giới secret','Negative privilege, field projection, 503 redaction; không test mọi API ghi chưa có.'),('NFR02/06','Transaction và history','Append-only/deferred constraints/trigger; 45 kiểm tra gốc.'),('NFR03/09/10','Repository và test layers','Timeout, pool tối đa5, local HTTP integration; cloud transport/scale chưa chứng minh.')]
    rows.extend(links);story.append(table(rows,[95,125,W-220]))

def cloud_status():
    block_start=len(story)
    heading(CLOUD_SECTION_PREFIX+'.5. Kết quả kiểm tra triển khai',2)
    if CLOUD:
        moment=datetime.fromisoformat(CLOUD['verifiedAt'].replace('Z','+00:00')).astimezone(timezone(timedelta(hours=7))).strftime('%H:%M:%S %d/%m/%Y (Asia/Saigon)')
        add('Kết quả kiểm tra Supabase được ghi nhận lúc '+moment+'. Hồ sơ triển khai gồm số lượng bảng, trạng thái RLS, thống kê dữ liệu và quyền truy cập của tài khoản đọc catalog; nguồn dữ liệu: output/database/supabase-deployment.json.')
        story.append(table([['Thuộc tính','Kết quả'],['Bảng nghiệp vụ',str(len(CLOUD['tables']))],['Counts',json.dumps(CLOUD['counts'],ensure_ascii=False)],['Quyền reader',str(CLOUD['readerPrivacyVerified'])]],[140,W-140]))
        story[block_start:]=[KeepTogether(story[block_start:])]
        if RUNTIME:add('Tài khoản runtime '+RUNTIME['role']+' kết nối qua pooler với kiểm tra CA và hostname. Truy vấn catalog thực hiện thành công; quyền đọc trực tiếp users/auth_tokens và quyền ghi bảng restaurants bị từ chối.')
        if LIVE:add('Bộ kiểm thử HTTP của đường đọc catalog qua NestJS và Supabase ghi nhận '+str(LIVE['checks'])+' trường hợp thành công. Việc kiểm chứng kết nối và phân quyền được đánh giá độc lập với mức độ xác minh thông tin thực địa.')
    else:
        add('Phạm vi kiểm chứng bao gồm migration, kiểm thử cơ sở dữ liệu cục bộ và đường đọc catalog. Trạng thái triển khai Supabase chưa được xác nhận bằng hồ sơ kiểm tra kết nối.')
    heading(CLOUD_SECTION_PREFIX+'.6. Bản dữ liệu trong thư mục data/',2)
    add('Thư mục data/ lưu bản trích xuất catalog công khai, thông tin nguồn và manifest dữ liệu. Các hiện vật PGlite, archive và SQL khởi tạo của giai đoạn 1 phục vụ tái lập môi trường thử nghiệm. Dữ liệu tài khoản riêng và thông tin xác thực được loại trừ khỏi các bản trích xuất công khai.')
    add('CATALOG_SOURCE=local đọc snapshot catalog.json khi muốn chạy offline; DATA_DIR tùy chọn đổi vị trí. CATALOG_SOURCE=database dùng Supabase và trả 503 nếu lỗi, không tự chuyển về file/fixture. CATALOG_SOURCE=sample dành riêng fixture UI. Phân tách chế độ tường minh tránh việc một lần mất mạng làm dữ liệu demo bị nhầm là dữ liệu live.')

def screenshots():
    pics=[(ROOT/'output/playwright/report-desktop.png','Giao diện desktop trong bộ kiểm thử giai đoạn 1 sử dụng dữ liệu fixture.'),(ROOT/'output/playwright/report-search.png','Kết quả tìm kiếm không dấu và marker tương ứng trong tập dữ liệu kiểm thử.'),(ROOT/'output/playwright/report-detail.png','Giao diện chi tiết quán và thực đơn trong tập dữ liệu kiểm thử.'),(ROOT/'output/playwright/report-mobile.png','Giao diện trên viewport 390 × 844 px trong bộ kiểm thử giai đoạn 1.')]
    found=False
    for path,caption in pics:
        if path.exists():
            from PIL import Image as PILImage
            width,height=PILImage.open(path).size
            scale=min(W/width,430/height)
            story.append(KeepTogether([Image(str(path),width=width*scale,height=height*scale),para(caption,'Caption')]));found=True
    if not found:add('Phân tích giao diện được thực hiện từ cấu trúc mã nguồn. Bộ hồ sơ kiểm thử chưa có ảnh chụp giao diện tương ứng.')
    else:add('Bộ ảnh ghi nhận phiên kiểm thử giao diện giai đoạn 1 trên dữ liệu fixture: tìm kiếm không dấu, đồng bộ quán/marker, chi tiết thực đơn và nhóm món. Kích thước mobile 390 px không ghi nhận tràn ngang. Phạm vi kiểm thử lớp nền bản đồ được đánh giá riêng; số sao và lượt ghé trong fixture không tham gia thống kê nghiệp vụ.')

def cover():
    def ca(text,name):
        story.append(Paragraph(markup(text),ParagraphStyle('Cover'+name,parent=styles[name])))
    story.append(Spacer(1,36));ca(META['school'],'Heading2');story.append(Spacer(1,26))
    ca('BÁO CÁO CUỐI KỲ','Heading1');ca('HỌC PHẦN '+META['course']+'  |  HỌC KỲ '+META['semester'],'Heading2')
    story.append(Spacer(1,20))
    coverstyle=ParagraphStyle('CoverTitle',fontName='VN-Bold',fontSize=29,leading=37,textColor=NAVY,spaceAfter=18)
    story.append(Paragraph('HUST FOODMAP',coverstyle))
    ca('Hệ thống khám phá quán ăn quanh Bách Khoa','Heading2')
    add('Phân tích yêu cầu, thiết kế dữ liệu, kiến trúc và kiểm thử hệ thống.')
    story.append(Spacer(1,42))
    story.append(table([['Thông tin','Nội dung'],['Giảng viên',META['teacher']],['Sinh viên',META['student']],['MSSV',META['student_id']]],[135,W-135]))
    story.append(PageBreak())

def parse_md(text):
    lines=text.splitlines();i=0;buf=[];code=False;code_lines=[]
    def flush():
        if buf:add(' '.join(buf));buf.clear()
    while i<len(lines):
        line=lines[i].strip()
        if line.startswith('```'):
            flush()
            if code:
                story.append(Preformatted('\n'.join(code_lines),styles['CodeVN'],maxLineLength=88));code_lines=[]
            code=not code;i+=1;continue
        if code:code_lines.append(lines[i]);i+=1;continue
        if not line:flush();i+=1;continue
        if line.startswith('[['):
            flush()
            if line.startswith('[[diagram:'):add_figure(line[10:-2])
            else:{'[[status]]':status_block,'[[usecases]]':usecases,'[[dictionary]]':dictionary,'[[relational-schema]]':relational_schema,'[[test-results]]':test_results,'[[traceability]]':traceability,'[[cloud-status]]':cloud_status,'[[screenshots]]':screenshots}[line]()
            i+=1;continue
        if line.startswith('#'):
            flush();level=len(line)-len(line.lstrip('#'));title=line[level:].strip()
            if level==1:
                while story and isinstance(story[-1],Spacer):story.pop()
                story.append(PageBreak())
            heading(title,min(level,3));i+=1;continue
        if line.startswith('|'):
            flush();rows=[]
            while i<len(lines) and lines[i].strip().startswith('|'):
                row=[v.strip() for v in lines[i].strip().strip('|').split('|')]
                if not all(re.fullmatch(r':?-+:?',v) for v in row):rows.append(row)
                i+=1
            n=len(rows[0]);widths=None
            if n==4:widths=[64,215,105,W-384] if rows[0][0]=='Mã' else [W/n]*n
            elif n==3:widths=[116,150,W-266]
            story.append(table(rows,widths));story.append(Spacer(1,9));continue
        if re.match(r'^(\d+\.|-)\s',line):flush();add(line,'BulletVN');i+=1;continue
        buf.append(line);i+=1
    flush()

def main():
    global DIAGRAM_IMAGES
    from report_diagram_images import render_all
    DIAGRAM_IMAGES=render_all(__import__(__name__))
    cover()
    heading('Mục lục',1)
    toc=TableOfContents();toc.levelStyles=[ParagraphStyle('TOC0',fontName='VN-Bold',fontSize=10,leading=14,spaceBefore=5,textColor=NAVY),ParagraphStyle('TOC1',fontName='VN',fontSize=8.2,leading=11,leftIndent=14,textColor=INK)]
    story.append(toc)
    parse_md((ROOT/'doc/bao-cao-cuoi-ky.md').read_text(encoding='utf-8'))
    pdf=OUT/'HUST_FoodMap_Bao_cao_cuoi_ky_ITSS.pdf'
    ReportDoc(pdf).multiBuild(story,maxPasses=5)
    print(json.dumps({'pdf':str(pdf),'bytes':pdf.stat().st_size,'figures':figure,'usecases':len(USECASES),'tables':len(TABLE_DESCRIPTIONS),'cloudVerified':bool(CLOUD)},ensure_ascii=False))

if __name__=='__main__':main()
