# 1. GIỚI THIỆU

HUST FoodMap là hệ thống hỗ trợ sinh viên khám phá quán ăn quanh Đại học Bách khoa Hà Nội. Báo cáo trình bày bối cảnh bài toán, phân tích yêu cầu, thiết kế hệ thống, mô hình dữ liệu, triển khai và kiểm thử. Đặc tả use case, từ điển dữ liệu và ma trận truy vết được trình bày trong các phụ lục.

## 1.1. Bối cảnh bài toán

Sinh viên thường cần quyết định nơi ăn trong khoảng thời gian giữa các tiết học, với ngân sách và quãng đường giới hạn. Thông tin quán nằm rải rác trên mạng xã hội, bản đồ hoặc truyền miệng; tên món và mức giá không luôn đi kèm địa điểm, giờ mở cửa hay thông tin nhóm món. Một danh sách chỉ sắp theo điểm sao có thể không phù hợp với người chỉ có một khoảng nghỉ ngắn hoặc muốn ăn một món cụ thể.

Bài toán được phân tích từ nhu cầu tìm kiếm địa điểm ăn uống trong khu vực trường đại học và đặc điểm của hệ thống hiện hữu. Phương pháp nghiên cứu gồm phân tích yêu cầu, khảo sát mã nguồn, mô hình hóa và kiểm thử chức năng. Phạm vi đánh giá chưa bao gồm khảo sát định lượng hoặc thử nghiệm A/B.

## 1.2. Phát biểu vấn đề

Hệ thống cần hỗ trợ sinh viên tìm kiếm và so sánh các quán quanh HUST theo món ăn, giá và vị trí, đồng thời thể hiện nguồn gốc và mức độ xác minh thông tin. Mô hình tài khoản cần bảo đảm tính nhất quán, quyền riêng tư và khả năng truy vết lịch sử đối với đánh giá, danh sách cá nhân và kế hoạch ghé quán.

## 1.3. Mục tiêu và chỉ báo đánh giá

| Mã | Mục tiêu | Chỉ báo/tiêu chí có thể kiểm tra |
| --- | --- | --- |
| OBJ01 | Rút ngắn luồng tìm và xem quán | Người dùng tìm/lọc và mở chi tiết mà không phải rời trang bản đồ |
| OBJ02 | Đồng nhất thông tin giữa danh sách và map | Cùng tập ID sau lọc, chọn quán phản ánh lên marker và sidebar |
| OBJ03 | Minh bạch nguồn dữ liệu | Envelope có source; seed có nhãn sample; không sinh sao/độ đông giả trong DB |
| OBJ04 | Bảo toàn quy tắc nghiệp vụ dữ liệu | CHECK/FK/UQ/trigger và kiểm thử từ chối dữ liệu sai |
| OBJ05 | Bảo vệ dữ liệu cá nhân | Catalog reader không đọc users, auth_tokens, auth_sessions hoặc review riêng |
| OBJ06 | Có thể tái lập triển khai | Migration có checksum/ledger, seed lặp an toàn, lệnh verify và bằng chứng |

Các chỉ báo trên là tiêu chí thiết kế hoặc kiểm thử. Chưa có đo lường người dùng thực tế để kết luận thời gian tìm quán giảm bao nhiêu phần trăm. Đánh giá hiệu năng ở chương kiểm thử cũng không thay thế benchmark trên hạ tầng production.

## 1.4. Các bên liên quan

| Bên liên quan | Nhu cầu | Trách nhiệm/giới hạn |
| --- | --- | --- |
| Khách chưa đăng nhập | Xem bản đồ, quán/menu, tìm kiếm | Không được truy cập dữ liệu tài khoản hay kế hoạch riêng |
| Thành viên | Lưu quán, quán ruột, đánh giá, kế hoạch | Quyền ghi nhạy cảm cần xác minh email và không bị khóa |
| Admin | Cập nhật quán/menu, xử lý báo cáo | Không sửa điểm sao hoặc nội dung đánh giá thay tác giả |
| Chủ hệ thống | Quản trị và cấp/gỡ admin | Luồng chuyển quyền owner cần kiểm soát riêng |
| Nhóm phát triển/vận hành | Chất lượng, bảo mật, sao lưu | Quản lý migration, credential và kiểm tra triển khai |
| Chủ quán | Nguồn thông tin bên ngoài | Chưa là actor thao tác trực tiếp; chưa có xác nhận đặt bàn |

## 1.5. Phạm vi và ngoài phạm vi

Phạm vi sản phẩm giai đoạn 1 gồm tài khoản, catalog quán/menu, đánh giá quán và món có phiên bản, quán đã lưu, quán ruột, kế hoạch ghé trong ngày, báo cáo vi phạm và thông báo trong app. Phạm vi hiện thực chạy được của bản mã nguồn hẹp hơn: khám phá catalog và bản đồ; các thao tác lưu/kế hoạch tại trình duyệt đang là thử nghiệm; nhánh đọc catalog PostgreSQL được bổ sung trong đợt hoàn thiện này.

Không đưa vào phạm vi: thanh toán, đặt chỗ cần chủ quán xác nhận, chủ quán tự quản lý menu, thu thập lịch sử vị trí người dùng, tự xác nhận đã đến/đã rời, thông báo email nghiệp vụ hay suy diễn số người có kế hoạch thành độ đông thực tế. Những trạng thái dự kiến rộng hơn trong shared contracts không tự mở rộng phạm vi database đã chốt.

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
| Đơn vị | ĐẠI HỌC BÁCH KHOA HÀ NỘI |
| Học phần / học kỳ | ITSS / 2026.1 |
| Sinh viên | Triệu Trường Giang |
| MSSV | 20235700 |
| Giảng viên | Nguyễn Linh Giang |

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
| Frontend | Next.js 16.4.6, React 19.3.0, TypeScript | Server render và giao diện khám phá tương tác |
| Backend | NestJS 11.2.7, TypeScript | HTTP/DTO/service/repository |
| Database cloud | PostgreSQL trên Supabase | 30 bảng nghiệp vụ, view, trigger và phân quyền |
| Driver | pg 8.23.1 | Pool, truy vấn tham số và TLS |
| Dữ liệu local | PGlite và JSON trong data/ | Bản seed bền vững và catalog offline |
| Bản đồ | MapLibre GL JS và mạng đường OSM cục bộ | Marker, tương tác bản đồ và tuyến A* |
| Hợp đồng | packages/contracts | Restaurant, DataEnvelope và quy tắc nhóm món dùng chung |

Hệ thống sử dụng PostgreSQL làm cơ sở dữ liệu, trình điều khiển pg cho tầng truy cập dữ liệu và Next.js cho ứng dụng web. Kiến trúc tập trung vào nghiệp vụ khám phá địa điểm ăn uống trong khu vực HUST.

## 3.2. Nền tảng và điều kiện chạy

Môi trường kiểm thử gồm Windows, Node.js v22.22.2 và npm. Phiên bản Node.js tối thiểu là 22.12. Kết nối Supabase và dịch vụ bản đồ yêu cầu truy cập mạng; chế độ cục bộ sử dụng bản dữ liệu catalog lưu trong tệp JSON.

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

### 5.2.1. Kiến trúc tổng thể

[[diagram:architecture]]

Monorepo npm gồm apps/web (Next.js App Router, React), apps/api (NestJS) và packages/contracts. Route Next.js là Server Component; phần tương tác nằm trong client feature; MapLibre được tải động trên browser. Server loader chỉ biết URL backend nội bộ. Browser gọi cùng nguồn /api; rewrite phía Next.js chuyển tới NestJS, tránh phát tán URL database hoặc địa chỉ backend nội bộ qua biến NEXT_PUBLIC.

Trong backend, controller nhận DTO hợp lệ rồi gọi service; service áp bộ lọc chung trên Restaurant; repository đóng gói truy vấn PostgreSQL và DataEnvelope. Với DATABASE_URL, dữ liệu đọc từ view catalog. Không cấu hình DB hoặc chọn sample rõ ràng thì có thể chạy fixture phục vụ phát triển. Nếu đã chọn database mà truy vấn lỗi, trả 503 đã lược thông tin nhạy cảm thay vì trộn sang fixture.

### 5.2.2. Trách nhiệm module

| Thành phần | Trách nhiệm | Không nên đảm nhận |
| --- | --- | --- |
| app/page.tsx và server/restaurants.ts | Tải catalog theo request, truyền initial props | Quản lý localStorage hoặc secret phía client |
| CatalogClient | Loading/error/retry và vòng đời request | Đọc trực tiếp PostgreSQL |
| FoodMap/discovery components | Danh sách, chọn quán, map và chức năng thử nghiệm | Giả lập API ghi đã có trên server |
| discovery-query model/hook | Parse/serialize URL, lọc/sắp xếp, state | Bảo đảm phân quyền server |
| walking-route | Tìm tuyến trong mạng đường cục bộ | Cam kết chỉ đường toàn thành phố |
| RestaurantsController/DTO | HTTP, validation query, status | Nối trực tiếp connection string vào SQL |
| RestaurantsService | Luật đọc/lọc catalog và 404 | Trả credential hoặc DB error nguyên bản |
| CatalogRepository | Pool, query tham số hóa, mapping envelope, 503 | Quyết định quyền ghi review/plan chưa có |
| SQL/view | Toàn vẹn và projection an toàn | Thay thế toàn bộ xác thực/RBAC của service |

### 5.2.3. Sơ đồ lớp đường đọc catalog

[[diagram:class-model]]

Sơ đồ lớp tập trung vào những thành phần thực có trong đường đọc, không vẽ controller/service cho các chức năng ghi chưa xây. Controller phụ thuộc RestaurantsService qua dependency injection; service dùng CatalogRepository; repository quản lý pg.Pool và trả DataEnvelope. Restaurant là interface hợp đồng dùng chung, không phải ORM entity hoặc bảng được lưu nguyên một JSON tùy ý trong database.

### 5.2.4. Sequence tải catalog

[[diagram:catalog-sequence]]

Khác biệt so với kiến trúc chỉ fetch trên client là server có thể cung cấp catalog ngay trong lần render đầu. React cache gom việc gọi loader trong phạm vi phù hợp của render, không được hiểu là cache vĩnh viễn dữ liệu Supabase. fetch đặt no-store, route force-dynamic; build không cần kết nối API. Timeout hữu hạn giúp người dùng nhận trạng thái phục hồi thay vì chờ vô hạn.

### 5.2.5. Sequence ghi đánh giá - thiết kế cho bước tích hợp tiếp

[[diagram:review-sequence]]

Luồng này là hợp đồng thiết kế, chưa là endpoint đã triển khai. Với edit, service khóa review root trước khi chọn version_no kế tiếp; insert version, ảnh và event; cập nhật pointer; commit. Nếu ảnh, pointer hoặc contribution sai, rollback toàn bộ. Không dùng thao tác UPDATE review_versions để sửa lịch sử. Trường hợp concurrent edit cần xử lý conflict/retry và kiểm thử hai kết nối thật trước khi phát hành.

### 5.2.6. Transaction kế hoạch và xử lý cạnh tranh

Service dự kiến khóa theo cùng thứ tự quán → user → plan để giảm deadlock. Trigger kiểm tra tài khoản đã xác minh, chưa khóa, quán active, giờ đến hợp lệ và snapshot hết hạn. Unique planned bảo vệ trường hợp hai request cùng user lọt kiểm tra ứng dụng. PostgreSQL có thể vẫn trả lỗi cạnh tranh; service cần retry có giới hạn cho lỗi có thể retry, không retry mọi lỗi validation.

Khi admin ngừng hoạt động quán, thay status và hủy kế hoạch/thông báo là một transaction qua trigger. Đổi giờ đóng hoặc duration mặc định là nghiệp vụ khác; không tự diễn giải là hủy mọi lịch nếu yêu cầu chưa chốt. Không cho đổi restaurant_id của plan; muốn đổi quán phải hủy rồi tạo mới.

### 5.2.7. API và endpoint thực có

| Phương thức/route | Đầu vào | Kết quả chính | Lỗi đáng chú ý |
| --- | --- | --- | --- |
| GET /api/health | Không | status=ok, kiểm tra tiến trình | Không thay kiểm tra readiness DB |
| GET /api/restaurants | q, category, maxPrice, openOnly | DataEnvelope của danh sách Restaurant | 400 query sai; 503 DB không khả dụng |
| GET /api/restaurants/:id | public_id/slug | DataEnvelope của một Restaurant | 404 ID không có; 503 DB lỗi |

DataEnvelope gồm data, source và updatedAt. Source chỉ verified khi toàn tập trả về verified; nếu toàn sample thì sample; tập trộn không được gắn verified. ID truy vấn database là tham số $1, không nối từ chuỗi người dùng. Contract Restaurant hiện có rating/reviews/plans kiểu số, nên DB dùng 0 khi chưa có dữ liệu hợp lệ, không seed số sao để giao diện đẹp hơn.

API hiện chưa có POST/PATCH/DELETE nghiệp vụ cho tài khoản, review, favorites, plan hay admin. Phần đề xuất endpoint cho các chức năng đó là thiết kế tiếp theo, không phải danh sách API đã chạy: POST /auth/register, POST /reviews, POST /visit-plans, PATCH /visit-plans/:id, POST /reports và PATCH /admin/restaurants/:id. Cần đặc tả authorization, idempotency, version conflict và validation trước khi đưa vào triển khai.

## 5.3. Các thuật toán cơ bản

### 5.3.1. Tìm kiếm tiếng Việt và lọc nhóm món

Tên quán, category, các category phụ, địa chỉ và tên món được ghép để so khớp. Chuẩn hóa dùng Unicode NFD, bỏ dấu kết hợp, đổi đ/Đ thành d/D rồi lowercase. Cách này đáp ứng truy vấn “co hanh” tìm “cô Hạnh” mà không làm thay đổi dữ liệu lưu gốc. DTO giới hạn q và từ chối field không hỗ trợ; maxPrice phải là số không âm, openOnly nhận true/false đúng định dạng.

Một quán có thể thuộc nhiều nhóm món theo thành phần thực đơn. Chẳng hạn, quán chay phục vụ cơm rau củ và bún nấm được phân loại đồng thời vào Cơm, Ăn chay và Bún & phở. Thư viện food-groups cung cấp quy tắc dùng chung cho frontend và API. Thuật toán tìm kiếm thực hiện duyệt tuyến tính trên catalog; tối ưu full-text hoặc trigram thuộc hướng mở rộng khi quy mô dữ liệu tăng.

### 5.3.2. Đường đi bộ và ước tính thời gian

Mạng đường đi bộ lưu tọa độ [longitude, latitude] và cạnh vô hướng, dẫn xuất từ OpenStreetMap trong vùng nhỏ quanh HUST. Thuật toán chọn nút gần điểm đầu/cuối trong bán kính 90 m. A* ưu tiên g(n)+h(n), với chi phí và heuristic đều dùng cùng phép xấp xỉ khoảng cách mặt phẳng địa phương. Candidate set được quét để tìm điểm ưu tiên tốt nhất; đây không phải implementation heap tối ưu.

Trong trường hợp xấu, việc quét candidate có thể dẫn tới thành phần chi phí O(V²); dựng adjacency O(V+E), tìm nút gần O(V), bộ nhớ O(V+E). Báo cáo không ghi O((V+E)logV) vì mã hiện tại chưa dùng priority queue. Tuyến trả độ dài giữa các nút trên mạng, chưa cộng đoạn nối chính xác từ tọa độ đầu/cuối vào nút gần nhất. Nếu ngoài phạm vi hoặc mất kết nối mạng đường, cần thông báo hạn chế thay vì bịa tuyến.

Bộ lọc thời gian đi bộ với vị trí người dùng dùng khoảng cách Haversine đường chim bay chia 80 m/phút; đây là ước tính khác với tuyến A*. Khi không có vị trí, UI còn sử dụng trường walk theo dữ liệu minh họa. Bản DB không tạo walk/wait quan sát giả, đặt giá trị chưa có là 0 theo contract cũ. Vì vậy trước khi dùng bộ lọc thời gian làm cam kết thực tế cần chuẩn hóa contract sang giá trị nullable hoặc tính từ tọa độ gốc đáng tin cậy. Tổng thời gian bữa ăn cũng chỉ là heuristic, chưa có dữ liệu chờ tại quán.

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

### 5.4.1. Quan điểm mô hình hóa

Mô hình dùng PostgreSQL với schema ứng dụng `foodmap`. Mỗi chi nhánh/địa điểm là một restaurant độc lập. Menu tách dishes và dish_options để một món có nhiều lựa chọn giá; nhóm món là quan hệ nhiều-nhiều. Tài khoản, phiên/token, lịch sử đánh giá và dữ liệu cá nhân nằm ngoài projection catalog công khai. Provenance tách khỏi catalog để việc có một URL nguồn không đồng nghĩa đã có tọa độ/menu/ảnh đủ để công khai một quán.

Khóa thực thể dùng UUID; khóa bảng nối là khóa ghép khi phù hợp. Giá VND dùng numeric(12,0), tọa độ dùng numeric(9,6), thời điểm dùng timestamptz. Ngày/tháng nghiệp vụ dùng Asia/Saigon. Không dùng float cho tiền và không lưu vị trí lịch sử của người dùng. Chính sách giờ mở ban đầu là một khoảng cùng ngày, opening_time < closing_time; chưa hỗ trợ nhiều ca hoặc qua nửa đêm.

### 5.4.2. ERD tổng quan theo phân hệ

[[diagram:domain-erd]]

Sáu phân hệ chia trách nhiệm, không phải sáu database độc lập. Các bảng dùng chung users, media_assets, restaurants và dishes tạo liên kết xuyên phân hệ. Các sơ đồ sau biểu diễn quan hệ chính và bội số để bảo đảm dễ đọc trên A4; danh sách FK, khóa ghép và CHECK đầy đủ có trong từ điển dữ liệu được trích từ PostgreSQL kiểm thử, tránh bỏ mất chi tiết trong sơ đồ tổng quan.

### 5.4.3. ERD tài khoản và media

[[diagram:identity-erd]]

users chứa hồ sơ và trạng thái tài khoản; auth_sessions chứa hash refresh token chứ không lưu token thô; auth_tokens tách mục đích xác minh email/đặt lại mật khẩu. media_assets giữ metadata và storage_key, không chứa byte ảnh. Có vòng FK hợp lệ giữa avatar của user và người upload media nên FK avatar được bổ sung sau khi hai bảng đã tồn tại. Danh tính Supabase Auth chưa được ánh xạ tự động vào users; không dùng auth.uid() với một khóa ứng dụng không có quan hệ đã thiết kế.

### 5.4.4. ERD quán, menu và nguồn dữ liệu

[[diagram:catalog-erd]]

restaurants lưu tọa độ, giờ mở, trạng thái và thời lượng ghé mặc định. dishes thuộc một quán, dish_options thuộc một món; category liên kết qua dish_category_links. restaurant_source_records có URL làm khóa nguồn, ngày quan sát và giá/giờ được công bố. Liên kết restaurant_id của một nguồn có thể NULL vì chưa xác minh ánh xạ; không tự ghép quán chỉ dựa tên gần giống.

### 5.4.5. ERD đánh giá có phiên bản

[[diagram:review-erd]]

Đây là khu vực cần transaction chặt nhất. FK ghép của current_version_no bảo đảm pointer không trỏ sang review khác; constraint được hoãn đến cuối transaction để có thể insert root rồi version. Các bảng ảnh, moderation và contribution dùng khóa version để luôn biết nội dung nào được nói tới. review_events là nhật ký sự kiện nghiệp vụ; audit_events là nhật ký thay đổi rộng hơn, không nên dùng một bảng thay cho cả hai ngữ nghĩa.

### 5.4.6. ERD danh sách cá nhân và kế hoạch

[[diagram:lists-erd]]

saved_restaurants là danh sách muốn thử riêng tư; favorite_restaurants là quán ruột có thể công khai theo từng mục; favorite_dishes chọn món nên thử trong đúng quán. visit_plans không là đặt bàn: không có actor chủ quán xác nhận và không bảo đảm chỗ ngồi. Tổng số người chỉ là thông tin dự định, không phải thống kê hiện diện.

### 5.4.7. ERD kiểm duyệt và thông báo

[[diagram:moderation-erd]]

content_reports nhận báo cáo nhắm một review hoặc lời giới thiệu quán ruột; moderation_actions lưu thao tác và lý do; notifications chứa thông báo in-app có dedupe_key; audit_events ghi dấu thay đổi. CHECK num_nonnulls giới hạn mục tiêu hợp lệ và trigger đối chiếu action với mục tiêu report. Service vẫn phải kiểm tra actor có quyền admin và viết đủ action/notification trong cùng transaction.

### 5.4.8. Chuẩn hóa và dữ liệu dẫn xuất

Lược đồ quan hệ sau tổng hợp PK/FK từ database đã thực thi. Khóa và CHECK đầy đủ có trong từ điển dữ liệu; không thêm quan hệ chỉ tồn tại trong ý tưởng UI.

[[relational-schema]]

Schema hiện hành gồm 30 bảng nghiệp vụ và 8 view sau migration 010. Giờ mở cửa và nhóm món của quán được tách thành restaurant_opening_intervals và restaurant_food_groups. favorite_dishes chỉ lưu khóa danh sách và món; trigger bảo đảm cùng quán. Người yêu cầu xét lại được suy ra từ chủ đánh giá. visit_plans giữ snapshot lịch sử nhưng không lưu expires_at; hàm plan_expires_at tính hạn khi đọc. Hành động kiểm duyệt tách thông tin chung, liên kết báo cáo và đích trực tiếp. Giá công bố và thời điểm kiểm tra được đọc từ bản ghi nguồn qua FK. Các phụ thuộc dư đã xác định được phân rã; với tập phụ thuộc nghiệp vụ hiện hành, mô hình dữ liệu gốc phù hợp 3NF. View có thể tổng hợp JSON và số liệu để phục vụ API.

### Kiểm chứng phụ thuộc hàm sau phân rã

| Quan hệ | Phụ thuộc đã loại bỏ | Mô hình hiện hành |
|---|---|---|
| favorite_dishes | favorite_id hoặc dish_id xác định restaurant_id | Chỉ giữ khóa danh sách/món và position; trigger đối chiếu quán |
| review_reconsideration_requests | review_id xác định requested_by | Lấy người yêu cầu qua reviews.user_id |
| visit_plans | Ba dữ kiện thời gian xác định expires_at | Tính bằng plan_expires_at; không lưu cột dẫn xuất |
| restaurants | Danh sách giờ và nhóm món trong một ô | Hai quan hệ con với các giá trị nguyên tử |
| moderation_actions | report_id xác định đích kiểm duyệt | Tách quan hệ xử lý báo cáo và đích trực tiếp |

Các thuộc tính mô tả trong những quan hệ đã phân rã phụ thuộc đầy đủ vào khóa ứng viên của quan hệ tương ứng. Snapshot thời lượng và giờ đóng cửa của kế hoạch là dữ kiện lịch sử, không phụ thuộc cấu hình hiện tại của quán. Giá công bố được đọc từ bản ghi nguồn; JSON của view chỉ là cách đóng gói phản hồi API. Kiểm định áp dụng cho tập phụ thuộc nghiệp vụ đã xác định, không suy luận từ khóa UUID hoặc từ việc dữ liệu thử nghiệm chưa có lỗi.


Một số dữ liệu cố ý chụp snapshot: thời lượng/giờ đóng của kế hoạch và phiên bản/ảnh đánh giá. Chúng không phải dư thừa vô nghĩa, vì cần tái hiện sự kiện theo thời điểm xảy ra dù cấu hình hiện tại thay đổi. Projection tháng là dữ liệu dẫn xuất có chủ đích phục vụ thống kê; phải có quy tắc tái dựng và giữ nhất quán bằng transaction/trigger.

### 5.4.9. Khóa, ràng buộc và chỉ mục

FK dùng RESTRICT cho phần lớn dữ liệu có lịch sử để tránh xóa dây chuyền. Quan hệ món nên thử dùng FK riêng và trigger đối chiếu quán; không lưu restaurant_id dư trong favorite_dishes. Partial unique index biểu diễn một owner, một review root theo đối tượng và một kế hoạch planned mỗi user. FK được lập index theo các đường truy cập quan trọng; các index theo user/thời gian, restaurant/closing_at_snapshot và arrival_at và hàng chờ report phục vụ các truy vấn đã dự kiến.

Hiệu quả chỉ mục được đánh giá bằng EXPLAIN (ANALYZE, BUFFERS), số lượng dòng và phân bố giá trị trên tập dữ liệu triển khai. Bộ lập kế hoạch có thể lựa chọn quét tuần tự đối với bảng nhỏ hoặc điều kiện ít chọn lọc. Phạm vi thực nghiệm giai đoạn 1 chưa bao gồm benchmark tải lớn hoặc đo lường nhiều kết nối đồng thời.

### 5.4.10. View và projection công khai

| View | Vai trò | Dữ liệu cần bảo vệ |
| --- | --- | --- |
| restaurant_price_ranges | Min/max giá lựa chọn còn bán | Không công khai giá của lựa chọn đã tắt |
| current_rating_stats | Sao hiện tại và số tác giả hợp lệ | Không trả body hoặc danh tính riêng |
| monthly_rating_stats | Sao theo đóng góp từng tháng | Không suy ra lịch sử riêng từ catalog |
| restaurant_planned_counts | Tổng party_size lịch còn hiệu lực | Không trả user_id, giờ đến từng người |
| restaurant_catalog | Quán active, ảnh ready, category, giờ mở hiện tại | Không trả người tạo/cập nhật quán |
| api_restaurant_catalog | JSON theo Restaurant contract, một hàng/quán đủ menu | Chỉ field tường minh, không SELECT * từ dữ liệu cá nhân |



## 5.5. Bảo mật, migration và truy xuất nguồn gốc

### 5.5.1. Migration có kiểm soát

| Tệp | Nội dung | Tính chất |
| --- | --- | --- |
| 001_phase1.sql | 24 bảng nghiệp vụ, FK/CHECK/index/trigger, 4 view tổng hợp | Khởi tạo cấu trúc gốc |
| 002_catalog.sql | public_slug, data_source, restaurant_catalog | Giữ liên kết quán công khai và dữ liệu đọc |
| 003_restaurant_sources.sql | Bảng ghi nguồn thông tin công bố | Bổ sung provenance |
| 004_supabase_catalog_security.sql | Nguồn gắn quán, imported_at, verification_status, view API, RLS/quyền đọc | Hoàn thiện đường đọc và đóng truy cập riêng |
| 005_reader_role_membership.sql | Membership tường minh cho migration role để kiểm tra reader | Hỗ trợ SET ROLE trên Supabase không phải superuser |
| seed-demo.sql | 6 quán, 13 món/lựa chọn từ fixture | Dữ liệu minh họa, không seed sao/kế hoạch |
| import-restaurant-sources.sql | 4 bản ghi nguồn có sẵn trong repository | Không tự xác minh/ghép thành quán thật |

Runner dùng checksum SHA-256, bảng ledger trong schema riêng foodmap_meta và advisory lock để tránh hai tiến trình áp migration đồng thời. Mỗi migration và bản ghi ledger commit trong cùng transaction. Chạy lại với checksum không đổi bỏ qua migration đã áp; nếu file đã áp bị sửa, runner dừng thay vì che giấu sai lệch. Seed bỏ qua slug đã tồn tại để giữ chỉnh sửa; upsert nguồn không thay bằng bản quan sát cũ hơn.

Nếu Supabase trước đó chỉ có schema foodmap và bảng nguồn được nhập riêng, runner giữ bảng đó sau khi đối chiếu cấu trúc/constraint, rồi tạo phần còn lại. Nếu phát hiện schema ứng dụng có users nhưng không có ledger, runner từ chối tự nhận là tương thích; cần kiểm kê/đối chiếu trước. Không có DROP SCHEMA, TRUNCATE, reset dữ liệu hay chế độ “xóa để làm lại”.

### 5.5.2. Chiến lược quyền truy cập

Toàn bộ 30 bảng nghiệp vụ bật RLS. PUBLIC, anon, authenticated và service_role không được cấp truy cập vào schema ứng dụng qua các grant của migration. Browser không dùng database secret hoặc truy vấn schema foodmap trực tiếp. Các bảng user, token, phiên, kế hoạch và lịch sử vẫn đóng; chưa có policy cho API người dùng chưa hiện thực.

Backend đọc qua role foodmap_catalog_reader: chỉ USAGE schema và SELECT api_restaurant_catalog. View cố ý chạy với quyền owner trong schema riêng, có security_barrier và projection field công khai tường minh, để reader không cần quyền đọc base table. Đây là lựa chọn tin cậy có phạm vi hẹp, không phải view tùy ý được expose qua Data API. Không được thêm field nhạy cảm vào view hay expose schema foodmap cho anon mà không đánh giá lại bảo mật.

Công cụ provision có thể tạo login foodmap_backend kế thừa quyền đọc trên view, giới hạn kết nối và statement timeout; ghi password sinh ngẫu nhiên vào .env cục bộ, không in ra terminal/báo cáo. DIRECT_URL dành cho migration; DATABASE_URL của ứng dụng nên là credential ít quyền. Không dùng tài khoản postgres/owner làm credential runtime lâu dài. Xác minh đường kết nối runtime và kiểm tra negative privilege là điều kiện hoàn tất deployment.

### 5.5.3. An toàn truy vấn và vận hành

Catalog query có placeholder tham số và không lắp tên bảng từ input. Database error được ánh xạ 503 chung để không rò SQL, host, user hoặc password. Pool giới hạn 5 kết nối mỗi instance, có timeout kết nối và statement; khi ứng dụng tắt phải đóng pool. Chính sách TLS cần xác minh chứng chỉ theo cấu hình Supabase, không chữa lỗi bằng rejectUnauthorized=false.

Mật khẩu nghiệp vụ được xử lý bằng hàm băm tại dịch vụ xác thực. Token được lưu dưới dạng băm, kèm thời hạn và trạng thái sử dụng hoặc thu hồi. Tài khoản kỹ thuật tạo dữ liệu ban đầu sử dụng giá trị sentinel và email miền .invalid, không có khả năng đăng nhập. Tài khoản quản trị được khởi tạo theo quy trình bootstrap riêng. Thông tin xác thực được lưu tách biệt với tài liệu kỹ thuật và mã nguồn công khai.

### 5.5.4. Nguồn dữ liệu và tính trung thực

6 quán demo và 13 món được nhập từ fixture để tái lập kiểm thử. 4 bản ghi nguồn là các URL thông tin đã lưu trong dự án, có ngày quan sát; chúng chưa tự cung cấp đủ tọa độ, menu, ảnh và quyền sử dụng để chuyển thành catalog đã xác minh. Migration mới thêm restaurant_id nullable và verification_status, giữ rõ khoảng cách giữa “có nguồn” và “đã kiểm chứng”.

Không seed rating, review hoặc visit plan giả. Số sao 0/số review 0 phản ánh chưa có đánh giá hợp lệ, không có nghĩa quán được chấm 0 sao. crowd=NULL vì giai đoạn 1 không có bảng báo độ đông. Ảnh mẫu nằm trong public assets; cần rà soát quyền ảnh trước khi phát hành dữ liệu thật. Mạng đường dẫn xuất OpenStreetMap phải giữ attribution và nghĩa vụ giấy phép ODbL đã ghi trong tệp LICENSE đi kèm.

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

Giao diện desktop giữ map và danh sách cạnh nhau để hỗ trợ so sánh; khi màn hình nhỏ, bố cục xếp giúp nội dung đọc được. Chọn/hover quán làm nổi marker; marker được phân cụm khi cần. Drawer/modal dùng primitive hỗ trợ accessibility; request có AbortController để hủy khi unmount hoặc retry thay request cũ. Trạng thái lỗi cần có nội dung có thể hành động và nút Thử lại.

Một số chức năng nâng cao trong FoodMap đang dùng localStorage. Điều này chỉ lưu trạng thái trên browser hiện tại, không chứng minh đã xác thực, phân quyền hoặc đồng bộ nhiều thiết bị. Báo cáo đánh giá chúng như nguyên mẫu giao diện, đồng thời chỉ ra schema tương ứng và công việc nối backend còn lại.

[[screenshots]]

## 6.3. Kiểm thử thực tế

[[test-results]]

## 6.4. Giới hạn của bằng chứng và khả năng tái lập

PGlite chạy PostgreSQL trong tiến trình kiểm thử, hỗ trợ xác minh nhiều ràng buộc/trigger thật, nhưng không thay kiểm tra TLS, DNS, pooler Supabase, nhiều kết nối đồng thời hoặc quyền của tài khoản runtime thực tế trên cloud. Test repository bằng mock chỉ kiểm tra contract lỗi/parameter; test HTTP + PGlite bổ sung việc thực thi SQL nhưng vẫn không kiểm tra mạng tới Supabase. Chỉ khi có tệp bằng chứng deployment sau kết nối/verify thành công mới được kết luận đã ghi và kiểm chứng cloud.

Chưa có stress test, kiểm thử xâm nhập độc lập, kiểm thử hai người sửa review đồng thời trên hai kết nối production hoặc diễn tập khôi phục backup. Không đưa các hạng mục này vào cột “đã đạt”. Các use case chưa có API ghi được truy vết tới schema và test SQL, không tự nâng trạng thái thành đạt end-to-end.

[[cloud-status]]

## 6.7. Hạn chế và hướng phát triển

| Hạn chế/rủi ro | Tác động | Hướng xử lý |
| --- | --- | --- |
| Credential/CA Supabase có thể hết hiệu lực | Mất kết nối dù migration đã áp thành công | Quản lý secret, CA/hostname verification, chạy lại verify khi đổi môi trường |
| API xác thực/RBAC và API ghi chưa có | Schema chưa thành tính năng hoàn chỉnh | Triển khai theo UC04-13 và test authorization đa người dùng |
| UI localStorage khác mô hình server | Mất đồng bộ giữa thiết bị, chưa có bảo đảm ownership | Thay bằng API có auth, version/idempotency và migration state local |
| Thời gian đi/chờ chưa là quan sát thật | Có thể gây kỳ vọng sai khi lọc thời gian | Contract nullable, tính tuyến đúng, diễn đạt “ước tính” |
| Nguồn quán chưa được khảo sát đầy đủ | Không thể gắn verified tùy ý | Xác minh tọa độ/menu/ảnh/giờ, ghi provenance và người duyệt |
| Giờ mở một khoảng cùng ngày | Không biểu diễn quán nhiều ca/qua đêm | Đặc tả lịch mở tuần và ngoại lệ, migration bổ sung |
| Nhiều quyết định retention/khôi phục còn mở | Nguy cơ xử lý lịch sử sai kỳ vọng | Chốt nghiệp vụ trước khi mở API tương ứng |
| Chưa benchmark/stress/restore drill | Chưa có cơ sở cam kết production scale | Định nghĩa SLO, chạy tải và diễn tập phục hồi |

Hướng phát triển gồm hoàn thiện kiểm soát quyền sở hữu đối tượng, kiểm thử giao dịch đồng thời, xác minh dữ liệu quán và đánh giá khả năng phục hồi. Hiệu năng và tính sẵn sàng được đánh giá theo các mục tiêu SLO xác định cho môi trường triển khai.

# 7. TÀI LIỆU THAM KHẢO

[R0] Bùi Quang Hưng. MULTI-TENANT POS MANAGEMENT SYSTEM. GR2_HUST_2025.1, nhánh hungdz, commit 7947eac503f38e7067ddd861b037402c08752571. Tài liệu tham khảo về cấu trúc trình bày và tổ chức hồ sơ dự án. https://github.com/Gnuhq26/GR2_HUST_2025.1/tree/7947eac503f38e7067ddd861b037402c08752571

[P1] Mã nguồn HUST FoodMap trong repository: README.md; apps/web; apps/api; packages/contracts; database/001-005 và các công cụ kiểm thử. Trạng thái phân tích tại lần xuất báo cáo.

[P2] Tài liệu yêu cầu nội bộ: doc/farse 1.md; doc/db.md; doc/schema-design.md; VERIFICATION.md. Các mục chưa chốt được giữ nguyên về bản chất trong báo cáo.

[R1] Supabase. Connect to your database. https://supabase.com/docs/guides/database/connecting-to-postgres - tham chiếu lựa chọn kết nối/pooler và xác minh TLS.

[R2] Supabase. Row Level Security. https://supabase.com/docs/guides/database/postgres/row-level-security - tham chiếu cơ chế RLS và quyền truy cập.

[R3] PostgreSQL. Constraints. https://www.postgresql.org/docs/current/ddl-constraints.html - tham chiếu CHECK, UNIQUE và foreign key.

[R4] PostgreSQL. CREATE VIEW. https://www.postgresql.org/docs/current/sql-createview.html - tham chiếu security_barrier và ngữ nghĩa quyền của view.

[R5] OMG. Unified Modeling Language 2.5.1. https://www.omg.org/spec/UML/2.5.1/About-UML - ký pháp use case và sơ đồ tương tác.

[R6] OpenStreetMap contributors. Copyright and License. https://www.openstreetmap.org/copyright ; Open Data Commons ODbL 1.0. https://opendatacommons.org/licenses/odbl/1-0/ - áp dụng attribution cho mạng đường dẫn xuất đi kèm dự án.

[R7] npm registry và security advisories được ghi trong output/database/npm-audit.json hoặc npm-audit-final.json. Trạng thái audit chỉ có ý nghĩa tại thời điểm ghi bằng chứng, không bảo đảm không tồn tại lỗ hổng chưa công bố.

[R8] PGlite. Filesystems và API: dataDir và dumpDataDir. https://pglite.dev/docs/filesystems ; https://pglite.dev/docs/api . Snapshot local tái dựng từ seed không là full backup của Supabase.

# PHỤ LỤC A. ĐẶC TẢ USE CASE CHI TIẾT

## A.1. Ranh giới hệ thống

Sơ đồ dưới gom các use case gần nhau để đọc được trên trang A4. Đường nối biểu diễn actor tham gia, không phải luồng dữ liệu hoặc thứ tự thực thi. Điều kiện đăng nhập/xác minh được ghi trong tiền điều kiện của từng use case; không mặc định mọi hành động đều “include đăng nhập” vì một phiên hợp lệ có thể đã tồn tại.



## A.2. Danh mục và trạng thái use case

| Mã | Use case | Trạng thái hiện thực |
| --- | --- | --- |
| UC01 | Tìm và lọc quán | UI/API đọc catalog đã có |
| UC02 | Xem chi tiết quán và menu | UI/API đã có |
| UC03 | Xem vị trí và đường đi bộ | UI có mạng đường cục bộ, giới hạn phạm vi |
| UC04 | Đăng ký/đăng nhập/xác minh | Schema có; API xác thực chưa có |
| UC05 | Quản lý hồ sơ | Schema có; giao diện/API hồ sơ chưa hoàn chỉnh |
| UC06 | Viết/sửa/xóa đánh giá | Schema và quy tắc SQL có; API ghi chưa có |
| UC07 | Xem điểm sao và tổng hợp tháng | View SQL có; biểu đồ/luồng API đầy đủ chưa có |
| UC08 | Lưu quán và quán ruột | UI thử nghiệm local; schema riêng tư có |
| UC09 | Tạo/sửa/hủy kế hoạch ghé | UI local; trigger và schema SQL có; chưa đồng bộ server |
| UC10 | Xem số người có kế hoạch | View SQL tổng hợp có; không phải đo độ đông |
| UC11 | Quản lý quán và menu | Schema có; UI/API admin chưa có |
| UC12 | Báo cáo và kiểm duyệt nội dung | Schema có; workflow API chưa có |
| UC13 | Quản lý tài khoản và quyền admin | Schema có; service RBAC chưa có |
| UC14 | Triển khai và kiểm tra catalog DB | Công cụ và kiểm thử local có; trạng thái cloud theo bằng chứng |

[[usecases]]

# PHỤ LỤC B. TỪ ĐIỂN DỮ LIỆU VẬT LÝ

[[dictionary]]

# PHỤ LỤC C. YÊU CẦU VÀ MA TRẬN TRUY VẾT

## C.1. Căn cứ phân tích

Nguồn phân tích gồm README, tài liệu phạm vi `doc/farse 1.md`, thiết kế `doc/db.md` và `doc/schema-design.md`, mã nguồn Next.js/NestJS, hợp đồng dữ liệu dùng chung và các migration SQL. Kiến trúc triển khai sử dụng PostgreSQL trên Supabase; kiểm thử dữ liệu cục bộ được thực hiện bằng PGlite. Các chính sách nghiệp vụ chưa xác định được tổng hợp trong phụ lục.

## C.2. Yêu cầu chức năng

| Mã | Yêu cầu | Actor | Mức ưu tiên |
| --- | --- | --- | --- |
| FR01 | Xem quán, menu, giá và vị trí trên bản đồ | Khách | Bắt buộc |
| FR02 | Tìm tên quán/món/địa chỉ với tiếng Việt không dấu | Khách | Bắt buộc |
| FR03 | Lọc theo nhóm món, ngân sách, mở cửa và sắp xếp | Khách | Bắt buộc |
| FR04 | Chọn quán đồng bộ giữa marker và danh sách | Khách | Bắt buộc |
| FR05 | Xem đường đi bộ trong phạm vi mạng đường cục bộ | Khách | Nên có |
| FR06 | Đăng ký, xác minh email, đăng nhập và đặt lại mật khẩu | Thành viên | Bắt buộc ở thiết kế đầy đủ |
| FR07 | Quản lý hồ sơ công khai không lộ email | Thành viên | Bắt buộc ở thiết kế đầy đủ |
| FR08 | Tạo/sửa/xóa logic đánh giá quán hoặc món | Thành viên xác minh | Bắt buộc |
| FR09 | Lưu lịch sử phiên bản và ảnh của đánh giá | Tác giả/hệ thống | Bắt buộc |
| FR10 | Tổng hợp sao hiện tại và đóng góp sao theo tháng | Hệ thống | Bắt buộc |
| FR11 | Quản lý danh sách quán đã lưu riêng tư | Thành viên | Bắt buộc |
| FR12 | Quản lý quán ruột, quyền công khai và món nên thử | Thành viên | Bắt buộc |
| FR13 | Tạo/sửa/hủy kế hoạch ghé trong ngày, số người 1-20 | Thành viên xác minh | Bắt buộc |
| FR14 | Công khai tổng số người có kế hoạch còn hiệu lực | Khách xem catalog | Bắt buộc |
| FR15 | Hủy kế hoạch và thông báo khi quán ngừng hoạt động | Hệ thống/admin | Bắt buộc |
| FR16 | Lập/cập nhật quán, món, lựa chọn giá và nhóm món | Admin | Bắt buộc |
| FR17 | Báo cáo vi phạm và xử lý có lý do/audit | Thành viên/admin | Bắt buộc |
| FR18 | Khóa tài khoản, cấp/gỡ admin theo vai trò | Admin/owner | Bắt buộc |
| FR19 | Theo dõi nguồn gốc và trạng thái xác minh thông tin | Admin/hệ thống | Bắt buộc khi dùng dữ liệu thật |
| FR20 | Catalog PostgreSQL, migration và kiểm tra triển khai | Backend/vận hành | Bắt buộc |

## C.3. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đánh giá |
| --- | --- | --- |
| NFR01 | Riêng tư theo nguyên tắc quyền tối thiểu | Thử đọc bảng nhạy cảm bằng catalog reader phải bị từ chối |
| NFR02 | Nhất quán giao dịch | Review gốc, version, ảnh và pointer phải commit cùng transaction |
| NFR03 | Khả năng khôi phục lỗi mạng | Timeout hữu hạn, HTTP 503 an toàn, UI có trạng thái thử lại |
| NFR04 | Khả năng bảo trì | Tách route/server loader/client feature/API/contracts; migration có phiên bản |
| NFR05 | Khả năng sử dụng trên nhiều kích thước màn hình | Desktop song song map-list; mobile bố cục xếp; kiểm tra UI trực tiếp |
| NFR06 | Truy xuất nguồn gốc thay đổi | Review append-only, moderation/audit có actor, thời điểm và lý do |
| NFR07 | Không làm giả dữ liệu thực tế | Zero khi chưa có sao; source=sample; không tạo lượt ghé minh họa thành số thật |
| NFR08 | Bảo mật cấu hình | URL backend nội bộ ở server; credential không trong NEXT_PUBLIC hay báo cáo |
| NFR09 | Tái lập kiểm thử | PostgreSQL tạm, dữ liệu kiểm thử xác định, tách bằng chứng local và cloud |
| NFR10 | Quản lý kết nối hữu hạn | Pool tối đa 5/backend instance, timeout kết nối và statement hữu hạn |

Mục tiêu thời gian phản hồi và số người dùng đồng thời chưa được đo/chốt bằng yêu cầu định lượng. Không dùng thời gian chạy build hay một request localhost làm bằng chứng hệ thống đáp ứng tải thực tế. Khi triển khai production cần thống nhất SLO, tập dữ liệu và kịch bản tải trước khi kết luận.

## C.4. Ma trận phân quyền nghiệp vụ

| Thao tác | Khách | Thành viên hợp lệ | Admin | Owner |
| --- | --- | --- | --- | --- |
| Xem quán/menu/tìm kiếm | Có | Có | Có | Có |
| Xem email, token của người khác | Không | Không | Không qua catalog | Không qua catalog |
| Ghi đánh giá của chính mình | Không | Xác minh email | Theo tư cách tác giả | Theo tư cách tác giả |
| Xem danh sách lưu/kế hoạch riêng | Không | Chỉ bản thân | Không mặc nhiên | Không mặc nhiên |
| Sửa quán/menu | Không | Không | Có | Có |
| Ẩn nội dung vi phạm | Không | Không | Có lý do | Có lý do |
| Sửa sao thay tác giả | Không | Không | Không | Không |
| Cấp/gỡ quyền admin | Không | Không | Không | Có |

Ma trận trên mô tả quyền nghiệp vụ mục tiêu. Trong thiết kế truy cập catalog, tài khoản đọc chỉ được cấp SELECT trên view công khai. RLS áp dụng nguyên tắc từ chối mặc định đối với các bảng riêng; quyền nghiệp vụ theo actor được thực thi tại tầng dịch vụ.

## C.5. Truy vết yêu cầu - mô hình - kiểm thử

[[traceability]]

# PHỤ LỤC D. QUY TẮC NGHIỆP VỤ VÀ VÒNG ĐỜI

## D.1. Danh mục quy tắc

| Mã | Quy tắc | Cơ chế hỗ trợ |
| --- | --- | --- |
| BR01 | Một email chuẩn hóa không phân biệt hoa/thường là duy nhất | Unique index lower(email), trim CHECK |
| BR02 | Tối đa một owner trong schema | Partial unique index role=owner; bảo vệ owner cuối cần service |
| BR03 | Một gốc review/người/đối tượng dù đã xóa logic | Hai partial unique index, không lọc deleted_at |
| BR04 | Review chỉ nhắm quán hoặc món, không đồng thời cả hai | CHECK đúng một FK khác NULL |
| BR05 | Điểm là bước nửa sao, từ 1 đến 5 | rating_units 2..10, hiển thị chia 2 |
| BR06 | Version tăng tuần tự và pointer thuộc đúng review | Trigger và FK ghép deferred |
| BR07 | Lịch sử và snapshot ảnh không sửa/xóa trực tiếp | Append-only trigger, ảnh thêm trong transaction tạo version |
| BR08 | Sửa riêng nội dung không tự là lượt chấm sao mới | rating_submitted và kiểm tra không đổi sao khi false |
| BR09 | Mỗi người đóng góp một bản chấm cho review trong tháng | PK/unique projection tháng theo review |
| BR10 | Điểm tháng cũ không mất chỉ vì tác giả xóa review | Projection tách trạng thái hiển thị; xử lý withdrawn có chủ đích |
| BR11 | Món nên thử phải thuộc đúng quán ruột | Foreign key ghép dish_id, restaurant_id |
| BR12 | Quán đã lưu luôn riêng tư; quán ruột mặc định riêng tư | Schema tách danh sách, visibility; cần service ownership khi mở API ghi |
| BR13 | Kế hoạch chỉ trong hôm nay theo Asia/Saigon | Trigger so sánh ngày và giờ |
| BR14 | Số người 1..20 là số cuối cùng, không cộng người tạo | CHECK party_size; comment nghiệp vụ |
| BR15 | Mỗi người chỉ một kế hoạch planned còn hiệu lực | Expire lịch cũ và partial unique index |
| BR16 | Hết hiệu lực không quá giờ đóng cửa | Snapshot duration và LEAST với closing_at_snapshot |
| BR17 | Quán ngừng hoạt động hủy lịch còn hiệu lực và thông báo | Trigger thay status, notification có dedupe_key |
| BR18 | Tổng công khai gồm mọi lịch chưa hết hạn, kể cả giờ đến tương lai | View restaurant_planned_counts |
| BR19 | Nguồn minh họa không được tự coi là đã xác minh | data_source và verification_status riêng |
| BR20 | Không lộ dữ liệu riêng qua catalog | View payload tường minh, reader chỉ SELECT view |

## D.2. Vòng đời kế hoạch

[[diagram:plan-state]]

Database giai đoạn 1 lưu ba trạng thái `planned`, `cancelled`, `expired`. View loại ngay lịch có hạn tính bởi `plan_expires_at(...) <= statement_timestamp()` kể cả khi bản ghi chưa được job cập nhật status. Khi tạo lịch mới, trigger có thể chuyển lịch planned đã hết hạn của tài khoản thành expired. Vì vậy “không còn hiệu lực” là điều kiện thời gian và trạng thái, không chỉ là một nhãn status.

Contracts có thêm các tên như travelling/arrived/left và UI local còn có trạng thái arrived phục vụ thử nghiệm. Đây là chênh lệch giữa ý tưởng mở rộng và schema giai đoạn 1; không được ghi các giá trị đó vào DB hiện tại. Cần thống nhất lại contract trước khi xây API kế hoạch đồng bộ.

## D.3. Vòng đời đánh giá

Một review root đại diện lâu dài cho quan hệ giữa người dùng và đối tượng. Mỗi lần tạo/sửa/tạo lại sinh một review_version mới; pointer hiện tại được đổi trong cùng transaction. Tác giả xóa logic không làm mất lịch sử và không tạo một root mới để né unique. Trạng thái kiểm duyệt độc lập với trạng thái xóa của tác giả, tránh việc sửa hoặc tạo lại làm nội dung đang bị ẩn tự xuất hiện.

Điểm hiện tại lấy từ version hiện tại của review còn hiển thị và có moderation eligible. Điểm tháng lấy từ projection đóng góp của tháng, không đơn giản truy ngược nội dung hiện tại rồi áp cho mọi tháng. Cách xử lý người dùng xóa trong tháng đang diễn ra và quy tắc khôi phục sau ẩn vẫn là quyết định sản phẩm cần chốt; service không được âm thầm chọn thay.

## D.4. Hoạt động xử lý tìm quán

[[diagram:discovery-activity]]

Khi tải lần đầu, Next.js server loader gọi NestJS; dữ liệu hợp lệ được truyền vào client feature. Trong phiên khám phá, bộ lọc chủ yếu áp trên catalog đã tải để map và danh sách phản hồi nhất quán. Khi tải ban đầu lỗi, giao diện hiển thị trạng thái có nút Thử lại, gọi API cùng nguồn thông qua proxy. Không xem lỗi database là lý do tự thay dữ liệu thật bằng fixture mà không báo người dùng.

## D.5. Các quyết định cần chốt

1. Giới hạn số ảnh mỗi đánh giá, kích thước tải lên và thời hạn lưu trữ ảnh.
2. Chính sách sao của tháng đang diễn ra khi user xóa; khôi phục sau ẩn; tạo lại cùng tháng và xử lý version vi phạm.
3. Quyền khách xem hồ sơ/biểu đồ/đánh giá; quyền tài khoản chưa xác minh với thao tác không nhạy cảm.
4. Giờ qua nửa đêm, nhiều ca, ngày nghỉ ngoại lệ; thay giờ quán ảnh hưởng lịch cũ như thế nào.
5. Khóa/mở khóa tài khoản ảnh hưởng lịch, review và sao ra sao; xóa tài khoản và ẩn danh lịch sử.
6. Kiểm duyệt lời giới thiệu quán ruột: ẩn phần lời giới thiệu hay cả mục, và workflow xét lại.
7. SLO, tải mục tiêu, môi trường production, storage ảnh, sao lưu và thời hạn lưu thông báo/audit.

# PHỤ LỤC E. DANH MỤC HỒ SƠ KỸ THUẬT

| Hạng mục | Nội dung |
| --- | --- |
| Thông tin tác giả | Triệu Trường Giang, MSSV 20235700; giảng viên Nguyễn Linh Giang |
| Phân tích yêu cầu | Phạm vi, actor, yêu cầu chức năng và phi chức năng |
| Mô hình nghiệp vụ | Đặc tả use case, quy tắc và vòng đời thực thể |
| Thiết kế dữ liệu | ERD, lược đồ quan hệ, từ điển dữ liệu và ràng buộc |
| Thiết kế hệ thống | Kiến trúc, giao diện, hợp đồng API và phương án triển khai |
| Kiểm thử | Kịch bản, kết quả và ma trận truy vết |
| Triển khai | Migration, cấu hình môi trường và kiểm tra phân quyền |
| Tài liệu tham khảo | Nguồn kỹ thuật và đồ án tham khảo được trích dẫn |


## Mô hình dữ liệu sau chuẩn hóa

Schema hiện hành gồm 30 bảng nghiệp vụ và 8 view sau migration 010. Giờ mở cửa và nhóm món của quán được tách thành restaurant_opening_intervals và restaurant_food_groups. favorite_dishes chỉ lưu khóa danh sách và món; trigger bảo đảm cùng quán. Người yêu cầu xét lại được suy ra từ chủ đánh giá. visit_plans giữ snapshot lịch sử nhưng không lưu expires_at; hàm plan_expires_at tính hạn khi đọc. Hành động kiểm duyệt tách thông tin chung, liên kết báo cáo và đích trực tiếp. Giá công bố và thời điểm kiểm tra được đọc từ bản ghi nguồn qua FK. Các phụ thuộc dư đã xác định được phân rã; với tập phụ thuộc nghiệp vụ hiện hành, mô hình dữ liệu gốc phù hợp 3NF. View có thể tổng hợp JSON và số liệu để phục vụ API.

Đặc tả hiện hành: `doc/schema-design.md` và `doc/database-3nf.md`. Áp dụng bằng `node scripts/migrate-normalization.mjs --apply`; kiểm tra trước bằng `--check`. Bộ nhập dữ liệu sử dụng các bảng con và ghi nguồn trước khi liên kết nhà hàng.
