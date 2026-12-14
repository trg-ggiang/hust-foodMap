"""Render reproducible, high-resolution diagram assets for the final report."""
from pathlib import Path
import math, textwrap, re
from PIL import Image, ImageDraw, ImageFont

INK='#183448'; TEAL='#087e8b'; MUTED='#526878'; LINE='#8aa7b7'
FONT=Path('C:/Windows/Fonts')

class Figure:
    def __init__(self,title,subtitle,height=1250):
        self.im=Image.new('RGB',(1800,height),'white'); self.d=ImageDraw.Draw(self.im)
        self.d.rounded_rectangle((0,0,1799,height-1),radius=22,outline='#d9e4eb',width=2)
        self.d.rounded_rectangle((36,34,46,126),radius=4,fill=TEAL)
        self.text((72,35),title,43,True,INK)
        self.text((72,97),subtitle,25,False,MUTED)
        self.nodes={}
    def font(self,size,bold=False):return ImageFont.truetype(str(FONT/('arialbd.ttf' if bold else 'arial.ttf')),size)
    def text(self,xy,text,size=30,bold=False,fill=INK):
        self.d.multiline_text(xy,text,font=self.font(size,bold),fill=fill,spacing=8)
    def wrap(self,text,width,size,bold=False):
        lines=[]
        for paragraph in text.split('\n'):
            current=''
            # Permit long SQL identifiers to wrap at underscores.
            words=paragraph.replace('_','_ ').split(' ')
            for word in words:
                candidate=current+word if current.endswith('_') else (current+' '+word).strip()
                if self.d.textlength(candidate,font=self.font(size,bold))>width and current:
                    lines.append(current);current=word
                else:current=candidate
            lines.append(current)
        return '\n'.join(lines)
    def card(self,key,box,title,body='',tag=None):
        x,y,w,h=box;self.nodes[key]=box
        self.d.rounded_rectangle((x+4,y+7,x+w+4,y+h+7),radius=18,fill='#e9eff3')
        self.d.rounded_rectangle((x,y,x+w,y+h),radius=18,fill='#f4f8fb',outline='#b9ceda',width=2)
        title=self.wrap(title,w-44,34,True)
        th=18+len(title.splitlines())*43
        self.d.rounded_rectangle((x,y,x+w,y+th+15),radius=18,fill=INK)
        self.d.rectangle((x,y+th,x+w,y+th+15),fill=INK)
        self.text((x+22,y+15),title,34,True,'white')
        if body:self.text((x+22,y+th+33),self.wrap(body,w-44,32),32)
        if tag:self.text((x+22,y+h-42),tag,23,True,TEAL)
    def label(self,xy,text):
        x,y=xy;f=self.font(28);box=self.d.textbbox((0,0),text,font=f);w=box[2]+20;h=43
        self.d.rounded_rectangle((x-w/2,y-h/2,x+w/2,y+h/2),radius=6,fill='white')
        self.d.text((x-w/2+10,y-h/2+3),text,font=f,fill=TEAL)
    def edge(self,a,b,label='',route=None,arrow=True,dashed=False,labelpos=None):
        x,y,w,h=self.nodes[a];X,Y,W,H=self.nodes[b]
        if route:pts=route
        elif abs(y-Y)<5:
            pts=[(x+w,y+h/2),(X,Y+H/2)] if x<X else [(x,y+h/2),(X+W,Y+H/2)]
        else:
            p=(x+w/2,y+h) if y<Y else (x+w/2,y)
            q=(X+W/2,Y) if y<Y else (X+W/2,Y+H)
            mid=(p[1]+q[1])/2;pts=[p,(p[0],mid),(q[0],mid),q]
        self.path(pts,arrow,dashed)
        if label:self.label(labelpos or ((pts[0][0]+pts[-1][0])/2,(pts[0][1]+pts[-1][1])/2),label)
    def path(self,pts,arrow=True,dashed=False):
        for p,q in zip(pts,pts[1:]):
            if dashed:
                length=math.dist(p,q)
                for k in range(0,int(length),22):
                    u=k/length;v=min(k+12,length)/length
                    self.d.line([(p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u),(p[0]+(q[0]-p[0])*v,p[1]+(q[1]-p[1])*v)],fill=LINE,width=3)
            else:self.d.line([p,q],fill=TEAL,width=4)
        if arrow:
            a,b=pts[-2:];angle=math.atan2(b[1]-a[1],b[0]-a[0])
            points=[b,(b[0]-18*math.cos(angle-.45),b[1]-18*math.sin(angle-.45)),(b[0]-18*math.cos(angle+.45),b[1]-18*math.sin(angle+.45))]
            self.d.polygon(points,fill=TEAL)

def render_all(report):
    out=report.ROOT/'output/diagrams';out.mkdir(parents=True,exist_ok=True)
    figures={}
    def save(kind,f):
        path=out/(kind+'.png');f.im.save(path,dpi=(300,300));figures[kind]=path
    # Three-tier architecture: a single reading direction and wide cards.
    f=Figure('Kiến trúc hệ thống','Luồng đọc catalog đã triển khai',1420)
    for i,(title,body) in enumerate([
        ('01  Browser / React','MapLibre · bộ lọc URL · danh sách và marker\nKhông lưu thông tin kết nối database'),
        ('02  Next.js server','Server loader · SSR · same-origin API proxy'),
        ('03  NestJS API','Controller → Service → CatalogRepository\nPool tối đa 5 kết nối cho mỗi instance'),
        ('04  Supabase PostgreSQL','View api_restaurant_catalog\nSchema foodmap · RLS · runtime chỉ đọc')]):
        f.card(str(i),(245,180+i*300,1310,190),title,body)
    for i,label in enumerate(['HTTP / render','HTTP nội bộ','SQL tham số / TLS']):f.edge(str(i),str(i+1),label)
    save('architecture',f)
    f=Figure('Mô hình triển khai','Ranh giới thiết bị, dịch vụ và cơ sở dữ liệu',1060)
    for key,box,title,body in [
        ('browser',(80,200,680,250),'Thiết bị người dùng','Browser · React · MapLibre\nKhông chứa credential database'),
        ('web',(1040,200,680,250),'Dịch vụ Web','Next.js / Node runtime\nSSR · static assets · API proxy'),
        ('db',(80,690,680,250),'Supabase','Pooler TLS → PostgreSQL\nfoodmap · foodmap_meta'),
        ('api',(1040,690,680,250),'Dịch vụ API','NestJS / Node runtime\nCredential runtime ít quyền')]:f.card(key,box,title,body)
    f.edge('browser','web','HTTPS');f.edge('web','api','HTTP nội bộ');f.edge('api','db','SQL / TLS')
    save('deployment',f)
    f=Figure('Sơ đồ lớp đường đọc catalog','Quan hệ phụ thuộc và hợp đồng dữ liệu',1350)
    specs=[('controller','RestaurantsController','+ list(query)\n+ get(id)'),('dto','RestaurantQueryDto','q? · category? · maxPrice?\nopenOnly?: boolean'),('service','RestaurantsService','- catalog: CatalogRepository\n+ list() / get(): Promise<Envelope>'),('model','Restaurant / DataEnvelope<T>','data · source · updatedAt\nmenu · price · coordinate'),('repo','CatalogRepository','- pool: pg.Pool | null\n+ load(id?) · onModuleDestroy()'),('pool','pg.Pool','+ query(sql, params)\n+ end() · max = 5')]
    for i,(key,title,body) in enumerate(specs):f.card(key,(80+(i%2)*960,190+(i//2)*390,680,245),title,body)
    for a,b,l in [('controller','service','phụ thuộc'),('service','repo','phụ thuộc'),('controller','dto','nhận DTO'),('service','model','trả về'),('repo','pool','quản lý')]:f.edge(a,b,l)
    save('class-model',f)
    # Sequence diagrams have more space between messages than the previous PDF.
    for kind,labels,events in [
        ('catalog-sequence',['Browser','Next.js','NestJS API','Repository','PostgreSQL'],[(0,1,'GET /'),(1,2,'GET /api/restaurants'),(2,3,'load()'),(3,4,'SELECT view, $1'),(4,3,'rows + source'),(3,2,'DataEnvelope'),(2,1,'HTTP 200 / 503'),(1,0,'Render / thử lại')]),
        ('review-sequence',['UI dự kiến','Auth / RBAC','Service','Transaction','PostgreSQL'],[(0,1,'Gửi nội dung'),(1,2,'Kiểm tra actor'),(2,3,'BEGIN + khóa review'),(3,4,'INSERT version / event'),(3,4,'UPDATE pointer'),(4,3,'Trigger / constraint'),(3,2,'COMMIT / ROLLBACK'),(2,0,'Kết quả / conflict')])]:
        f=Figure('Sequence: '+('đọc catalog' if kind=='catalog-sequence' else 'ghi đánh giá'),'Luồng đã triển khai' if kind=='catalog-sequence' else 'Thiết kế dự kiến - chưa có API ghi review',1510)
        xs=[180,540,900,1260,1620]
        for i,(x,label) in enumerate(zip(xs,labels)):
            f.card(str(i),(x-150,190,300,100),label)
            f.path([(x,305),(x,1430)],False,True)
        for i,(a,b,label) in enumerate(events):
            y=410+i*138;f.path([(xs[a],y),(xs[b],y)],True,a>b)
            f.label(((xs[a]+xs[b])/2,y-38),label)
        save(kind,f)
    f=Figure('Use case tổng quan','Actor và nhóm chức năng của HUST FoodMap',1520)
    f.d.rounded_rectangle((440,180,1360,1350),radius=20,outline='#a8bfcd',width=3)
    actors=[('guest',(65,260,300,145),'Khách'),('member',(65,855,300,145),'Thành viên'),('admin',(1435,600,300,145),'Admin'),('owner',(1435,1100,300,145),'Owner')]
    for k,b,t in actors:
        x,y,w,h=b;cx=x+w/2
        f.nodes[k]=b
        f.d.ellipse((cx-19,y-8,cx+19,y+30),outline=INK,width=4)
        f.d.line([(cx,y+30),(cx,y+90),(cx-35,y+130)],fill=INK,width=4)
        f.d.line([(cx,y+90),(cx+35,y+130)],fill=INK,width=4)
        f.d.line([(cx-42,y+55),(cx+42,y+55)],fill=INK,width=4)
        f.text((cx-f.d.textlength(t,font=f.font(30,True))/2,y+145),t,30,True)
    cases=[('discover',270,'UC01-03','Tìm quán · xem menu · định hướng'),('account',480,'UC04-05','Đăng ký · đăng nhập · hồ sơ'),('review',690,'UC06-08','Đánh giá · lưu quán · quán ruột'),('plan',900,'UC09-10','Kế hoạch ghé · tổng người'),('manage',1110,'UC11-13','Catalog · kiểm duyệt · tài khoản')]
    for k,y,t,b in cases:
        f.nodes[k]=(510,y,780,150)
        f.d.ellipse((510,y,1290,y+150),fill='#edf6f7',outline=TEAL,width=3)
        for label,offset,size,bold in [(t,32,30,True),(b,82,28,False)]:
            f.text((900-f.d.textlength(label,font=f.font(size,bold))/2,y+offset),label,size,bold)
    f.edge('guest','discover',route=[(365,332),(510,332)],arrow=False)
    for k,y in [('account',555),('review',765),('plan',975)]:f.edge('member',k,route=[(365,927),(405,927),(405,y),(510,y)],arrow=False)
    f.edge('admin','manage',route=[(1435,672),(1395,672),(1395,1180),(1290,1180)],arrow=False)
    f.edge('owner','manage',route=[(1435,1172),(1290,1172)],arrow=False)
    f.text((80,1410),'UC14: triển khai và kiểm chứng catalog do người vận hành thực hiện.',27,False,MUTED)
    save('usecase',f)
    f=Figure('Vòng đời kế hoạch ghé','Các trạng thái có trong schema giai đoạn 1',920)
    f.card('planned',(550,200,700,180),'planned','Kế hoạch đang hiệu lực')
    f.card('cancelled',(80,610,700,180),'cancelled','Người dùng hủy / quán inactive')
    f.card('expired',(1020,610,700,180),'expired','Quá thời điểm hết hạn')
    f.edge('planned','cancelled','Hủy kế hoạch',route=[(730,380),(730,480),(430,480),(430,610)],labelpos=(480,480))
    f.edge('planned','expired','Hết hạn + job / thao tác',route=[(1070,380),(1070,480),(1370,480),(1370,610)],labelpos=(1340,480))
    save('plan-state',f)
    f=Figure('Hoạt động khám phá quán','Luồng tải dữ liệu, lọc và hiển thị',1400)
    for i,title in enumerate(['Nhập nhu cầu / tải trang','Next.js tải catalog từ NestJS','Validate · đọc view PostgreSQL','Lọc / sắp xếp cùng một tập quán','Đồng bộ danh sách và marker','Chọn quán · menu · đường đi']):
        f.card(str(i),(390,190+i*195,1230,140),f'{i+1:02d}  '+title)
    for i in range(5):f.edge(str(i),str(i+1))
    f.text((55,650),'Lỗi tải\nHTTP 503\n↓\nThử lại',29,True,TEAL)
    f.path([(390,710),(300,710),(300,485),(390,485)],True,True)
    save('discovery-activity',f)
    f=Figure('Mô hình dữ liệu tổng quan','Các phân hệ và liên kết nghiệp vụ chính',1230)
    domains=[('identity','Tài khoản / media','users · sessions · tokens · assets'),('catalog','Catalog / nguồn','restaurants · dishes · source records'),('reviews','Đánh giá / phiên bản','reviews · versions · contributions'),('lists','Danh sách / kế hoạch','saved · favorites · visit_plans'),('moderation','Kiểm duyệt','reports · actions · audit'),('notifications','Thông báo','notifications')]
    for i,(k,t,b) in enumerate(domains):f.card(k,(80+(i%2)*960,190+(i//2)*350,680,220),t,b)
    for a,b,l in [('identity','catalog','actor / ảnh'),('identity','reviews',''),('catalog','lists',''),('reviews','moderation',''),('moderation','notifications','sự kiện')]:f.edge(a,b,l,arrow=False)
    save('domain-erd',f)
    groups={
        'identity-erd':('Tài khoản và media',[['users','media_assets'],['auth_sessions','auth_tokens']],[('users','media_assets','0..1 : 0..*'),('users','auth_sessions','1 : 0..*'),('users','auth_tokens','1 : 0..*')]),
        'catalog-erd':('Catalog và nguồn dữ liệu',[['restaurant_source_records','media_assets'],['restaurants','dishes'],['dish_categories','dish_options'],['dish_category_links'],['restaurant_opening_intervals','restaurant_food_groups']],[('restaurant_source_records','restaurants','1 : 0..*'),('restaurants','restaurant_opening_intervals','1 : 0..*'),('restaurants','restaurant_food_groups','1 : 0..*'),('dish_categories','restaurant_food_groups','1 : 0..*'),('restaurants','dishes','1 : 0..*'),('media_assets','restaurants','1 : 0..*'),('dishes','dish_options','1 : 0..*'),('dish_categories','dish_category_links','1 : 0..*'),('dishes','dish_category_links','1 : 0..*')]),
        'review-erd':('Đánh giá theo phiên bản',[['reviews'],['review_versions'],['review_version_images','review_version_moderation'],['review_events','review_monthly_contributions','review_reconsideration_requests']],[('reviews','review_versions','1 : 1..*'),('review_versions','review_version_images','1 : 0..*'),('review_versions','review_version_moderation','1 : 1'),('reviews','review_events','1 : 0..*'),('review_versions','review_monthly_contributions','1 : 0..*'),('reviews','review_reconsideration_requests','1 : 0..*')]),
        'lists-erd':('Danh sách cá nhân và kế hoạch',[['users','restaurants'],['saved_restaurants','favorite_restaurants'],['visit_plans','favorite_dishes']],[('users','saved_restaurants','1 : 0..*'),('restaurants','favorite_restaurants','1 : 0..*'),('favorite_restaurants','favorite_dishes','1 : 0..*'),('users','visit_plans','1 : 0..*')]),
        'moderation-erd':('Kiểm duyệt và thông báo',[['users','reviews'],['content_reports','moderation_actions'],['moderation_action_reports','moderation_action_targets'],['audit_events','notifications']],[('users','content_reports','1 : 0..*'),('reviews','moderation_action_targets','1 : 0..*'),('content_reports','moderation_action_reports','1 : 0..*'),('moderation_actions','moderation_action_reports','1 : 0..1'),('moderation_actions','moderation_action_targets','1 : 0..1'),('users','audit_events','0..1 : 0..*'),('moderation_actions','notifications','0..1 : 0..*')])}
    for kind,(title,rows,edges) in groups.items():
        # Long identifiers are readable in two lines; secondary fields are in the dictionary.
        height=220+len(rows)*380
        f=Figure('ERD: '+title,'Trường khóa tiêu biểu · quan hệ và lực lượng số',height)
        for row,items in enumerate(rows):
            n=len(items);w=680 if n<=2 else 500
            positions=[(1800-w)/2] if n==1 else ([80,1040] if n==2 else [50,650,1250])
            for name,x in zip(items,positions):
                cols=report.BY_TABLE[name]
                pk=set();fk=set()
                for con in report.DB['constraints']:
                    if con['table_name'].split('.')[-1]!=name:continue
                    match=re.search(r'(?:PRIMARY KEY|FOREIGN KEY)\s*\(([^)]+)\)',con['definition'])
                    if match and con['contype'] in ('p','f'):
                        (pk if con['contype']=='p' else fk).update(c.strip().strip('"') for c in match.group(1).split(','))
                selected=([c['column_name'] for c in cols if c['column_name'] in pk]+[c['column_name'] for c in cols if c['column_name'] in fk-pk])[:3]
                body='\n'.join(('PK/FK ' if c in pk&fk else 'PK  ' if c in pk else 'FK  ')+c for c in selected)
                f.card(name,(x,190+row*380,w,255),name,body)
        for idx,(a,b,label) in enumerate(edges):
            x,y,w,h=f.nodes[a];X,Y,W,H=f.nodes[b]
            custom={}
            if kind=='review-erd':
                custom={
                    ('reviews','review_events'): ([(560,317),(24,317),(24,1270),(300,1270),(300,1330)],(230,1270)),
                    ('reviews','review_reconsideration_requests'): ([(1240,317),(1776,317),(1776,1270),(1500,1270),(1500,1330)],(1550,1270)),
                    ('review_versions','review_monthly_contributions'): ([(900,825),(900,1330)],(900,1250)),
                }
            if kind=='catalog-erd':
                custom={
                    ('restaurant_source_records','restaurants'): ([(420,445),(420,570)],(420,510)),
                    ('media_assets','restaurants'): ([(1380,445),(1380,480),(850,480),(850,697),(760,697)],(1100,480)),
                    ('restaurants','dishes'): ([(760,697),(1040,697)],(900,697)),
                    ('dishes','dish_options'): ([(1380,825),(1380,950)],(1380,885)),
                    ('dishes','dish_category_links'): ([(1720,697),(1776,697),(1776,1300),(1100,1300),(1100,1330)],(1500,1300)),
                    ('dish_categories','dish_category_links'): ([(420,1205),(420,1270),(900,1270),(900,1330)],(650,1270)),
                    ('restaurants','restaurant_opening_intervals'): ([(80,697),(24,697),(24,1837),(80,1837)],(110,1550)),
                    ('restaurants','restaurant_food_groups'): ([(760,650),(900,650),(900,520),(1750,520),(1750,1650),(1380,1650),(1380,1710)],(1620,1650)),
                    ('dish_categories','restaurant_food_groups'): ([(420,1205),(420,1630),(1380,1630),(1380,1710)],(700,1630)),
                }
            if kind=='moderation-erd':
                custom={
                    ('users','content_reports'): ([(420,445),(420,570)],(420,510)),
                    ('reviews','moderation_action_targets'): ([(1720,317),(1776,317),(1776,1077),(1720,1077)],(1690,880)),
                    ('content_reports','moderation_action_reports'): ([(420,825),(420,950)],(420,885)),
                    ('moderation_actions','moderation_action_reports'): ([(1200,825),(1200,875),(600,875),(600,950)],(900,875)),
                    ('moderation_actions','moderation_action_targets'): ([(1450,825),(1450,950)],(1450,885)),
                    ('users','audit_events'): ([(80,317),(24,317),(24,1457),(80,1457)],(110,1250)),
                    ('moderation_actions','notifications'): ([(1720,697),(1748,697),(1748,1457),(1720,1457)],(1660,1260)),
                }
            if kind=='lists-erd':
                target='visit_plans' if kind=='lists-erd' else 'audit_events'
                custom={('users',target): ([(80,317),(24,317),(24,885),(420,885),(420,950)],(220,885))}
            if (a,b) in custom:
                route,pos=custom[(a,b)];f.edge(a,b,label,route=route,labelpos=pos,arrow=False)
            elif abs(y-Y)>400:
                # Reserve side corridors so skip-level links never cross entity cards.
                side=24 if idx%2==0 else 1776
                start=(x,y+h/2) if side==24 else (x+w,y+h/2)
                end=(X,Y+H/2) if side==24 else (X+W,Y+H/2)
                f.edge(a,b,label,route=[start,(side,start[1]),(side,end[1]),end],arrow=False,labelpos=(side+115 if side==24 else side-115,y+h+62))
            else:f.edge(a,b,label,arrow=False)
        save(kind,f)
    return figures
