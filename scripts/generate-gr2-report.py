"""FoodMap report reorganized around the exact user-selected GR2 repository."""
from pathlib import Path
import importlib.util, re, json

HERE=Path(__file__).resolve().parent
spec=importlib.util.spec_from_file_location('foodmap_report',HERE/'generate-final-report.py')
r=importlib.util.module_from_spec(spec);spec.loader.exec_module(r)
from report_diagram_images import render_all
r.DIAGRAM_IMAGES=render_all(r)
source=(r.ROOT/'doc/bao-cao-cuoi-ky.md').read_text(encoding='utf8')
def section(start,end):
    return source[source.index(start):source.index(end)].strip()
def body(start,end):
    return section(start,end).split('\n',1)[1].strip()
def nested(text,old,prefix):
    return re.sub(r'^## '+re.escape(old)+r'\.(\d+)\.',lambda m:'### '+prefix+'.'+m.group(1)+'.',text,flags=re.M)

intro=body('# 1. Vấn đề, mục tiêu và phạm vi','# 2. Khảo sát')
architecture=nested(body('# 6. Kiến trúc','# 7. Thiết kế'),'6','5.2')
algorithms=section('## 7.1. Tìm kiếm','## 7.3. Hợp đồng')
algorithms=nested(algorithms,'7','5.3')
api=body('## 7.3. Hợp đồng','## 7.4. Thiết kế')
db=body('# 5. Thiết kế dữ liệu','# 6. Kiến trúc').replace('[[dictionary]]','')
db=nested(db,'5','5.4')
security=nested(body('# 8. Hiện thực','# 9. Kiểm thử'),'8','5.5')
ui=body('## 7.4. Thiết kế','# 8. Hiện thực')
requirements=body('# 2. Khảo sát','## 2.5. Đối chiếu')
requirements=re.sub(r'^## 2\.(\d+)\.',r'## C.\1.',requirements,flags=re.M)
rules=body('# 4. Quy tắc','# 5. Thiết kế dữ liệu')
rules=re.sub(r'^## 4\.(\d+)\.',r'## D.\1.',rules,flags=re.M)
usecases=body('# 3. Mô hình','# 4. Quy tắc')
usecases=re.sub(r'^## 3\.(\d+)\.',r'## A.\1.',usecases,flags=re.M)
usecases=usecases.replace('[[diagram:usecase]]','')
decisions=body('# Phụ lục A. Các quyết định','# Phụ lục B. Danh mục')
checklist=source[source.index('# Phụ lục B. Danh mục'):].split('\n',1)[1].strip()
refs=body('# Tài liệu tham khảo','# Phụ lục A.')
refs=refs[:refs.index('[H1]')]+refs[refs.index('[R8]'):]

md=f'''# 1. GIỚI THIỆU

HUST FoodMap là hệ thống hỗ trợ sinh viên khám phá quán ăn quanh Đại học Bách khoa Hà Nội. Báo cáo trình bày bối cảnh bài toán, phân tích yêu cầu, thiết kế hệ thống, mô hình dữ liệu, triển khai và kiểm thử. Đặc tả use case, từ điển dữ liệu và ma trận truy vết được trình bày trong các phụ lục.

{intro}

## 1.6. Vấn đề giải quyết và thay đổi sau hệ thống

| Tình huống ban đầu | Cách FoodMap hỗ trợ | Giới hạn cần hiểu đúng |
| --- | --- | --- |
| Tìm thông tin quán từ nhiều nơi | Danh sách và bản đồ trong cùng trang | Catalog hiện có dữ liệu demo, chưa phải khảo sát đầy đủ |
| Khó so sánh món, giá và vị trí | Tìm không dấu, nhóm món, min/max giá, menu | Thời gian đi/chờ còn là ước tính, không cam kết thực tế |
| Catalog chỉ có fixture trong backend | Có repository PostgreSQL và snapshot offline rõ chế độ | Không tự fallback khi mất kết nối DB |
| Khó bảo toàn lịch sử và quyền riêng | Schema review/version/plan, RLS và view công khai | API ghi nghiệp vụ và xác thực chưa hoàn chỉnh |
| Thiếu bằng chứng triển khai | Migration có ledger, kiểm tra runtime/HTTP và data export | Chưa có benchmark tải lớn hoặc diễn tập restore production |

Đường đọc catalog, schema Supabase và snapshot offline đã được kiểm chứng. Dữ liệu demo giữ source=sample; các API ghi/xác thực chưa hoàn chỉnh được phân biệt với phần thiết kế dữ liệu. Kết quả và bằng chứng cụ thể nằm ở Chương 6.

# 2. TÁC GIẢ VÀ PHẠM VI TRÁCH NHIỆM

| Thông tin | Giá trị |
| --- | --- |
| Đơn vị | {r.META['school']} |
| Học phần / học kỳ | {r.META['course']} / {r.META['semester']} |
| Sinh viên | {r.META['student']} |
| MSSV | {r.META['student_id']} |
| Giảng viên | {r.META['teacher']} |

Báo cáo do sinh viên Triệu Trường Giang, MSSV 20235700 thực hiện dưới sự hướng dẫn của giảng viên Nguyễn Linh Giang. Nội dung phân tích và kết quả triển khai dựa trên mã nguồn và bằng chứng kiểm thử trong repository FoodMap.

## 2.1. Quy ước trạng thái hiện thực

| Trạng thái | Ý nghĩa |
| --- | --- |
| Đã chạy và kiểm chứng | Có API/mã thực thi và evidence kiểm thử tương ứng |
| Có thiết kế/schema | Bảng/ràng buộc đã hiện thực nhưng chưa đồng nghĩa có UI/API hoàn chỉnh |
| Thử nghiệm local | Lưu trong browser hoặc đọc snapshot, không là đồng bộ tài khoản |
| Đề xuất phát triển | Cần yêu cầu, thiết kế và kiểm thử tiếp; không tính là tính năng hoàn tất |

# 3. MÔI TRƯỜNG HOẠT ĐỘNG

## 3.1. Thành phần hệ thống

| Thành phần | Công nghệ FoodMap | Vai trò |
| --- | --- | --- |
| Frontend | Next.js {r.CHECKS['versions'].get('next','16.4.6')}, React {r.CHECKS['versions'].get('react','19.3.0')}, TypeScript | Server render và giao diện khám phá tương tác |
| Backend | NestJS {r.CHECKS['versions'].get('@nestjs/core','11.2.7')}, TypeScript | HTTP/DTO/service/repository |
| Database cloud | PostgreSQL trên Supabase | 30 bảng nghiệp vụ, view, trigger và phân quyền |
| Driver | pg {r.CHECKS['versions'].get('pg','8.23.1')} | Pool, truy vấn tham số và TLS |
| Dữ liệu local | PGlite và JSON trong data/ | Bản seed bền vững và catalog offline |
| Bản đồ | MapLibre GL JS và mạng đường OSM cục bộ | Marker, tương tác bản đồ và tuyến A* |
| Hợp đồng | packages/contracts | Restaurant, DataEnvelope và quy tắc nhóm món dùng chung |

Hệ thống sử dụng PostgreSQL làm cơ sở dữ liệu, trình điều khiển pg cho tầng truy cập dữ liệu và Next.js cho ứng dụng web. Kiến trúc tập trung vào nghiệp vụ khám phá địa điểm ăn uống trong khu vực HUST.

## 3.2. Nền tảng và điều kiện chạy

Môi trường kiểm thử gồm Windows, Node.js {r.CHECKS['versions'].get('node','v22.22.2')} và npm. Phiên bản Node.js tối thiểu là 22.12. Kết nối Supabase và dịch vụ bản đồ yêu cầu truy cập mạng; chế độ cục bộ sử dụng bản dữ liệu catalog lưu trong tệp JSON.

## 3.3. Sơ đồ triển khai và ranh giới kết nối

[[diagram:deployment]]

Browser không chứa credential PostgreSQL. Next.js server tải catalog từ API nội bộ; browser retry qua /api cùng nguồn. NestJS dùng login ít quyền qua pooler Supabase. DIRECT_URL chỉ dành cho migration; DATABASE_URL của runtime là foodmap_backend, không dùng postgres để phục vụ catalog lâu dài.

# 4. HƯỚNG DẪN CÀI ĐẶT VÀ CHẠY THỬ

## 4.1. Chuẩn bị và cài dependency

Các thư viện phụ thuộc được cài đặt tại thư mục gốc hust_foodmap bằng npm install. Cấu hình kết nối máy chủ được lưu trong apps/api/.env và loại trừ khỏi hệ thống quản lý mã nguồn. Thông tin xác thực cơ sở dữ liệu chỉ được sử dụng tại backend.

```text
npm install
npm run typecheck
npm test
npm run db:validate
npm run build
```

## 4.2. Database và cấu hình

| Biến | Nơi dùng | Quy tắc |
| --- | --- | --- |
| DATABASE_URL | NestJS runtime | Login chỉ đọc catalog; TLS xác minh CA/hostname |
| DIRECT_URL | Migration CLI | Kết nối session/direct được cấp quyền áp schema |
| CATALOG_SOURCE | Backend | database, local hoặc sample; chọn tường minh khi demo |
| DATA_DIR | Chế độ local | Thư mục catalog.json; mặc định data/ của dự án |
| API_INTERNAL_URL | Next.js server | Địa chỉ API nội bộ, không công khai cho browser |
| NEXT_PUBLIC_API_URL | Browser nếu cấu hình | Endpoint công khai/proxy, không phải DB URL |

Project Supabase đã có dữ liệu không cần khởi tạo lại từ đầu. Với môi trường mới được chỉ định, thực hiện plan trước apply; không chạy fresh-install SQL lên database đang có application schema. db:reader chỉ provision lần đầu, không tự xoay credential khi role đã tồn tại.

```text
npm run db:plan
npm run db:deploy
npm run db:verify
# Provision một lần khi chưa có runtime role:
npm run db:reader
# Xuất catalog công khai và snapshot local:
npm run db:export
```

## 4.3. Khởi chạy và các địa chỉ cục bộ

```text
npm run dev
# Hoặc sau khi build:
npm run start
```

| Thành phần | Địa chỉ mặc định | Kiểm tra |
| --- | --- | --- |
| Web development | http://localhost:5173 | Giao diện Next.js; đổi cổng nếu có dịch vụ khác đang dùng |
| Web production local | http://localhost:3001 | Giao diện sau npm run build |
| API | http://localhost:3000/api/restaurants | Envelope và catalog |
| Health | http://localhost:3000/api/health | Liveness, không thay readiness DB |

Các địa chỉ trên phục vụ môi trường chạy cục bộ. Với CATALOG_SOURCE=local, backend đọc data/catalog.json; trường hợp tệp dữ liệu thiếu hoặc không hợp lệ, API trả mã lỗi 503.

## 4.4. Kịch bản kiểm thử chức năng

| TC | Thao tác | Kết quả mong đợi | Bằng chứng |
| --- | --- | --- | --- |
| ST01 | Đọc catalog API | 6 quán; source=sample; updatedAt có giá trị trong chế độ DB | HTTP + Supabase thực tế |
| ST02 | Tìm co hanh | Chỉ Bún chả cô Hạnh; danh sách/marker nhất quán | API và Playwright local |
| ST03 | Chọn nhóm Cơm | Có quán com và chay | API/SQL/grouping tests |
| ST04 | Mở chi tiết com, rồi ID không có | Detail đúng; ID thiếu trả404; input SQL không mở rộng kết quả | HTTP test |
| ST05 | Kiểm tra reader | Đọc view được, đọc users/token hoặc ghi bảng gốc bị từ chối | Negative permission trên DB |
| ST06 | Chạy offline bằng local | Catalog khớp data/catalog.json mà không có DB URL | 4 kiểm tra HTTP offline |
| ST07 | Mở web desktop/mobile | Tìm/lọc/chi tiết hoạt động; mobile390px không tràn ngang | Ảnh và quan sát Playwright |

Kịch bản ST07 trong bộ kiểm thử giai đoạn 1 xác nhận marker và các điều khiển bản đồ. Phạm vi kiểm tra lớp nền được ghi nhận riêng tại phần kết quả thực nghiệm.

# 5. NGUYÊN LÝ CƠ BẢN

## 5.1. Actor và chức năng nghiệp vụ

[[diagram:usecase]]

Khách xem quán/menu và tìm kiếm. Thành viên theo thiết kế có review, danh sách cá nhân và kế hoạch; admin quản trị catalog/kiểm duyệt; owner cấp/gỡ admin. Đường đọc catalog đã có và kiểm chứng. Các use case ghi nhạy cảm mới có schema hoặc nguyên mẫu local được đánh dấu riêng trong Phụ lục A, không coi là API đã triển khai.

## 5.2. Tích hợp hệ thống

{architecture}

### 5.2.7. API và endpoint thực có

{api}

## 5.3. Các thuật toán cơ bản

{algorithms}

### 5.3.3. Giá quán từ các lựa chọn còn bán

Khoảng giá của quán được tính từ các lựa chọn món đang bán trong dish_options. Phép tổng hợp lấy giá nhỏ nhất và lớn nhất của các món có trạng thái available, bảo đảm dữ liệu giá trong catalog nhất quán với thực đơn.

```text
options = các lựa chọn còn bán của các món available
min_price = MIN(options.price_vnd)
max_price = MAX(options.price_vnd)
categories = các nhóm món còn có lựa chọn hợp lệ
```

### 5.3.4. Tổng hợp điểm sao và đóng góp theo tháng

Điểm hiện tại lấy version đang trỏ của review visible/chưa xóa với moderation eligible. Điểm tháng lấy contribution của review/tháng và đúng version đã đóng góp, không áp ngược nội dung hiện tại cho mọi tháng. Điểm nửa sao dùng rating_units từ2 đến10; trung bình hiển thị bằng AVG(rating_units)/2. Không tạo điểm mẫu vào database khi chưa có review.

### 5.3.5. Snapshot thời lượng và hết hạn kế hoạch

```text
expires_at = MIN(arrival_at + duration_minutes_snapshot,
                 closing_at_snapshot)
planned_people = SUM(party_size)
  cho status=planned AND expires_at > statement_timestamp()
```

Party size là đúng số nhập, không cộng thêm người tạo. Tổng công khai gồm cả lịch có giờ đến tương lai nếu chưa hết hiệu lực, không phải số khách đang hiện diện. Partial unique và trigger hỗ trợ một planned hợp lệ mỗi user. Vòng đời, ảnh hưởng ngừng quán và các điểm chưa chốt nằm ở Phụ lục D.

## 5.4. Thiết kế cơ sở dữ liệu

{db}

## 5.5. Bảo mật, migration và truy xuất nguồn gốc

{security}

# 6. KẾT QUẢ

## 6.1. Kết quả theo phạm vi hiện thực

| Hạng mục | Kết quả | Phạm vi/giới hạn |
| --- | --- | --- |
| Database | 30 bảng,8 view;11 migration lên Supabase | Chưa tính bảng ledger; đây là schema nghiệp vụ giai đoạn1 |
| Dữ liệu | 6 quán,13 món,4 bản ghi nguồn | Demo có nhãn sample; không tự đặt verified |
| Catalog API | Đọc cloud và snapshot local, truy vấn tham số | Không tự fallback; lỗi DB trả503 an toàn |
| Phân quyền DB | Reader chỉ đọc view công khai, TLS được xác minh | Không đồng nghĩa đã triển khai auth/RBAC người dùng cuối |
| Giao diện | Tìm/lọc/chọn quán/menu, map markers, local trial | Provider nền bản đồ chưa đạt trong phiên chụp |
| Tài khoản/review/plan/admin | Schema, constraint và thiết kế workflow có | API ghi và đồng bộ UI chưa hoàn chỉnh |
| Dữ liệu bàn giao | JSON, SQL fresh-install, manifest và snapshot PGlite | Không phải full backup dữ liệu riêng Supabase |

## 6.2. Screenshots và diễn giải

{ui}

## 6.3. Kiểm thử thực tế

[[test-results]]

## 6.4. Giới hạn của bằng chứng và khả năng tái lập

{body('## 9.4. Giới hạn bằng chứng','# 10. Triển khai')}

[[cloud-status]]

## 6.7. Hạn chế và hướng phát triển

{body('## 11.2. Hạn chế','## 11.3. Lộ trình')}

Hướng phát triển gồm hoàn thiện kiểm soát quyền sở hữu đối tượng, kiểm thử giao dịch đồng thời, xác minh dữ liệu quán và đánh giá khả năng phục hồi. Hiệu năng và tính sẵn sàng được đánh giá theo các mục tiêu SLO xác định cho môi trường triển khai.

# 7. TÀI LIỆU THAM KHẢO

[R0] Bùi Quang Hưng. MULTI-TENANT POS MANAGEMENT SYSTEM. GR2_HUST_2025.1, nhánh hungdz, commit 7947eac503f38e7067ddd861b037402c08752571. Tài liệu tham khảo về cấu trúc trình bày và tổ chức hồ sơ dự án. https://github.com/Gnuhq26/GR2_HUST_2025.1/tree/7947eac503f38e7067ddd861b037402c08752571

{refs}

# PHỤ LỤC A. ĐẶC TẢ USE CASE CHI TIẾT

{usecases}

# PHỤ LỤC B. TỪ ĐIỂN DỮ LIỆU VẬT LÝ

[[dictionary]]

# PHỤ LỤC C. YÊU CẦU VÀ MA TRẬN TRUY VẾT

{requirements}

## C.5. Truy vết yêu cầu - mô hình - kiểm thử

[[traceability]]

# PHỤ LỤC D. QUY TẮC NGHIỆP VỤ VÀ VÒNG ĐỜI

{rules}

## D.5. Các quyết định cần chốt

{decisions}

# PHỤ LỤC E. DANH MỤC HỒ SƠ KỸ THUẬT

{checklist}
'''

# Avoid inherited cross-references to old chapter numbers.
md=md.replace('ở mục 10.5','ở mục 6.5').replace('tại mục 10.5','tại mục 6.5')
path=r.ROOT/'doc/bao-cao-theo-mau-gr2.md';path.write_text(md,encoding='utf8')
r.DICTIONARY_TITLE='B.1. Đặc tả 30 bảng nghiệp vụ và metadata triển khai'
r.DICTIONARY_PAGE_BREAK=False
r.CLOUD_SECTION_PREFIX='6'
r.cover();r.heading('Mục lục',1)
toc=r.TableOfContents();toc.levelStyles=[r.ParagraphStyle('TOC0',fontName='VN-Bold',fontSize=10,leading=14,spaceBefore=5,textColor=r.NAVY),r.ParagraphStyle('TOC1',fontName='VN',fontSize=8.2,leading=11,leftIndent=14,textColor=r.INK)]
r.story.append(toc)
r.parse_md(md)
pdf=r.OUT/'HUST_FoodMap_Bao_cao_theo_mau_GR2.pdf'
r.ReportDoc(pdf).multiBuild(r.story,maxPasses=5)
print(json.dumps({'pdf':str(pdf),'bytes':pdf.stat().st_size,'figures':r.figure,'templateCommit':'7947eac503f38e7067ddd861b037402c08752571'},ensure_ascii=False))
