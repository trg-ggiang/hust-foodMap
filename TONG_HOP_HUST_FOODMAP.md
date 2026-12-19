# HUST FoodMap — Tổng hợp công việc và bàn giao kỹ thuật

**Ngày tổng hợp 14/12/2026 · Dự án GR2 · Bách – Kinh – Xây**

Tài liệu này tổng hợp các yêu cầu, quyết định, thay đổi, kết quả kiểm thử và phần còn dang dở trong cuộc trao đổi. Nguồn đối chiếu gồm nội dung chat, bảng tiến độ 15 task, mã nguồn, file đầu ra, Git và truy vấn chỉ đọc trên Supabase. Với phần đầu cuộc trao đổi thiếu nhật ký thao tác, tài liệu chỉ ghi những gì còn kiểm chứng được. Các mốc trong bảng tiến độ là thông tin do nhóm cung cấp.

**Kết luận nghiệm thu.** Ứng dụng đã build và chạy thử cục bộ với Supabase. Danh mục công khai có 13 quán. Có 54 bản ghi từ Excel/CSV được lưu kèm ảnh, trong đó 3 bản ghi gắn với quán đã có và 51 bản ghi còn chờ xử lý. Đăng ký có bước OTP nhưng Gmail từ chối xác thực ở lần thử gần nhất. Chưa có bằng chứng triển khai toàn bộ ứng dụng lên một URL công khai.

| Cần tìm nhanh | Vị trí |
|---|---|
| Bản làm việc | `D:\HUST 2026.1\GR2\hust_foodmap` |
| Bản code đã lưu | Nhánh cục bộ `feature/foodmap-mvp`, commit `77c69c5` |
| Trạng thái Git khi lập tài liệu | Đang ở `master` chưa có commit. Nhánh tích hợp tồn tại riêng. Xem mục 12 trước khi thao tác Git. |
| Trang chính, đăng nhập, quản trị | [Khám phá](http://localhost:3001/) · [Đăng nhập](http://localhost:3001/dang-nhap) · [Quản trị](http://localhost:3001/admin) khi máy chủ local đang chạy |
| Lỗi chặn đăng ký thật | Gmail SMTP trả `EAUTH 535` |
| Lỗi kiểm thử bổ sung | `scripts/verify-application.mjs` lỗi cú pháp ở dòng 15 |
| Báo cáo học phần | [PDF GR2 LaTeX](output/pdf/HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX.pdf) · [Mã nguồn LaTeX](output/pdf/HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX_source.zip) |
| Hướng dẫn vận hành ngắn | [MVP.md](MVP.md) |

## Mục lục

1. [Diễn biến công việc](#m01)
2. [Thư mục dự án và dọn dẹp](#m02)
3. [Kiến trúc và cách chạy](#m03)
4. [Supabase và chuẩn hóa database](#m04)
5. [Threads, CSV, Excel và dữ liệu mẫu](#m05)
6. [Giao diện khám phá, đăng nhập và nhận diện](#m06)
7. [Gmail, đăng ký và phiên đăng nhập](#m07)
8. [Trang admin và phân quyền từng quán](#m08)
9. [Đánh giá, độ đông, bộ lọc và quán thay thế](#m09)
10. [Đối chiếu 15 task](#m10)
11. [Kiểm thử và lỗi đã phát hiện](#m11)
12. [Git, triển khai và báo cáo LaTeX](#m12)
13. [Kịch bản demo và việc cần làm tiếp](#m13)
14. [Phụ lục dữ liệu quán và API](#m14)

<a id="m01"></a>
## 1. Diễn biến công việc

| Giai đoạn | Yêu cầu hoặc vấn đề | Kết quả và quyết định |
|---|---|---|
| 1 | Có hai bản HUST FoodMap ở hai cấp thư mục | Xác định bản trong GR2 là nơi thực hiện công việc. Giữ riêng bản cùng tầng với GR2 để đối chiếu. |
| 2 | Đánh giá độ hoàn thiện, cấu trúc và database | Đối chiếu mô hình Next.js, NestJS, hợp đồng API chung, lớp truy cập Postgres, dữ liệu thật và dữ liệu dùng thử. |
| 3 | Supabase bị pause hoặc dashboard không thấy bảng | Kiểm tra lại kết nối và dữ liệu qua API, SQL và quyền đọc. Các bảng nghiệp vụ ở schema `foodmap`. Không đủ bằng chứng để quy toàn bộ sự cố ban đầu cho việc pause. |
| 4 | Thu thập gợi ý quán từ Threads | Dùng nội dung người dùng dán làm đầu mối. Giữ nguồn và phân biệt địa chỉ xác định được với mô tả chung. |
| 5 | Tự thêm, sửa và quản lý quán | Có trang `/admin`, quản lý nguồn nháp, ảnh, vị trí, giá, giờ, trạng thái và số điện thoại. |
| 6 | Viết lại báo cáo ở output bằng LaTeX | Có PDF theo mẫu GR2, file ZIP mã nguồn và bản báo cáo ITSS. |
| 7 | Dọn file trùng, ảnh và đầu ra tạm | Có thư mục lưu riêng cùng manifest. Phân biệt với hai bản source code. |
| 8 | Giao diện mobile gần với trải nghiệm tìm món trên ShopeeFood | Mobile ưu tiên danh sách và thao tác chọn quán. Desktop giữ danh sách cạnh bản đồ. |
| 9 | Làm lại đăng nhập, giới hạn email HUST, điều chỉnh nút và logo | Dùng biểu mẫu chung, đặt nút quay về trước logo, đưa chuyển chế độ xuống dưới, sử dụng logo người dùng cung cấp. |
| 10 | Nhập toàn bộ hai file quán, bỏ mock | Đối chiếu hai nguồn, lưu 54 dòng và 54 JPEG, bỏ 6 quán mẫu và 13 món mẫu sau khi kiểm tra liên kết. |
| 11 | So với sheet 15 task | Phát hiện khoảng cách giữa tiến độ tự báo cáo và code. Làm rõ Task 9 chỉ cần hiển thị số điện thoại. |
| 12 | Hoàn thiện MVP | Bổ sung OTP, review ảnh và điểm thành phần, độ đông có thời gian và phân quyền, số điện thoại, gợi ý thay thế, kiểm thử và hướng dẫn demo. |
| 13 | Kiểm tra có gửi thư thật được chưa | Biến môi trường có giá trị, Google từ chối đăng nhập SMTP. Chưa gửi thành công email OTP thật. |
| 14 | Lập tài liệu tổng hợp | Kiểm tra lại cây thư mục, Git, các log, số liệu Supabase và tập hợp vào file này. Không thay đổi dữ liệu trong lần lập tài liệu. |

<a id="m02"></a>
## 2. Thư mục dự án và dọn dẹp

### 2.1. Ba thư mục dễ nhầm

| Đường dẫn tương đối từ `D:\HUST 2026.1` | Vai trò | Bằng chứng |
|---|---|---|
| `GR2\hust_foodmap` | Bản làm việc chính | Có `apps/web/src/app/admin`, `dang-nhap`, module tài khoản, quản trị, thư mục data, migration đến 015 và script kiểm thử MVP. |
| `hust_foodmap` | Bản khác cùng tầng với GR2 | Có các module `community` và `restaurants`. Cây route được kiểm tra chưa có `admin` và `dang-nhap`. Migration đánh số trong thư mục database chỉ đến 003. |
| `GR2\hust_foodmap-cleanup-20261208-211541` | Bản lưu các mục đã tách ra khi dọn dẹp | Có `manifest.json`, cache Next.js, đầu ra thử nghiệm và các mục tạm. Không dùng để chạy npm. |

Những khác biệt trên dựa vào cấu trúc hiện còn trên máy. Chưa có đối chiếu từng dòng của mọi file giữa hai bản source. Đặc biệt, bản ngoài GR2 có module riêng, vì vậy không nên xóa cả thư mục chỉ dựa vào tên gần giống nhau.

### 2.2. Kết quả dọn dẹp

Manifest của thư mục cleanup liệt kê **61 mục, tổng cộng 3.703 file và 385.023.269 byte**, khoảng 367,2 MiB. Đây là dung lượng cộng theo manifest, không chứng minh ổ đĩa đã giải phóng từng đó dung lượng. Thư mục lưu vẫn còn trên máy.

- Các mục được ghi nhận có `.next`, `.playwright-cli`, `.ua`, `tsconfig.tsbuildinfo`, một số đường dẫn trong data, database, output, scripts và tmp.
- Cache và ảnh tối ưu có thể xuất hiện lại khi build. Thấy lại tên thư mục sau khi chạy app chưa đủ để kết luận còn hai bản source.
- Giữ ảnh quán đang được tham chiếu, logo, icon, migration, các file cần để build, báo cáo PDF và bản sao dữ liệu trước khi xóa mock.
- `.gitignore` loại file môi trường, dependency, cache, build, output, ảnh sinh tự động và bản lưu `data/*.tar.gz`. Không đưa thông tin kết nối vào tài liệu hoặc commit.
- Ảnh và log trong `output/` là bằng chứng cục bộ. Người chỉ nhận repository có thể không mở được các liên kết đó.

<a id="m03"></a>
## 3. Kiến trúc và cách chạy

### 3.1. Thành phần

| Thành phần | Công nghệ và trách nhiệm |
|---|---|
| [apps/web](apps/web/) | Next.js App Router, React, TypeScript. Route và layout giữ phía server. Phần tương tác tìm kiếm, bản đồ, form, modal ở client. |
| [apps/api](apps/api/) | NestJS, DTO kiểm tra dữ liệu, tài khoản, quản trị, nhà hàng, ảnh, kết nối Postgres và gửi OTP bằng Nodemailer. |
| [packages/contracts](packages/contracts/) | Kiểu dữ liệu dùng chung và logic nhóm món. Giúp hai ứng dụng dùng cùng tên trường. |
| [database](database/) | PostgreSQL trên Supabase, SQL migration, view công khai có giới hạn, hàm nghiệp vụ và phân quyền. |
| [scripts](scripts/) | Triển khai migration, cấp quyền, kiểm tra dữ liệu, kiểm thử, tổng hợp báo cáo. |
| [data](data/) | Dữ liệu nguồn, danh mục đối chiếu và tài liệu dữ liệu cục bộ. |
| [output](output/) | Ảnh Playwright, log, bản sao trước dọn dữ liệu, PDF và mã nguồn báo cáo. |

### 3.2. Từ lúc mở trang đến khi có dữ liệu

1. [Bộ tải phía server](apps/web/src/lib/server/restaurants.ts) gọi API danh mục bằng địa chỉ nội bộ.
2. NestJS đọc dữ liệu giới hạn qua [CatalogRepository](apps/api/src/restaurants/catalog.repository.ts). Trạng thái đông và số điện thoại được ghép từ các view riêng.
3. Server chuyển dữ liệu đầu tiên cho giao diện khám phá. Bản đồ chỉ tải ở trình duyệt. Bản desktop giữ sidebar và map cùng lúc.
4. Khi người dùng thao tác, [API client](apps/web/src/lib/api.ts) và [client tài khoản](apps/web/src/lib/account.ts) gọi `/api` cùng origin. Next.js chuyển tiếp qua [next.config.ts](apps/web/next.config.ts).
5. Backend kiểm tra DTO, cookie, quyền và điều kiện nghiệp vụ trước khi cập nhật. Giao diện lấy lại trạng thái sau thao tác và làm mới định kỳ khi tab đang hiển thị.
6. Nếu database không phục vụ được, API báo lỗi. Không âm thầm thay bằng dữ liệu mẫu khiến người dùng tưởng dữ liệu thật đã trở lại.

### 3.3. Lệnh chạy từ thư mục gốc

Cần Node.js từ 22.12 và npm. Máy kiểm thử đã ghi nhận Node 22.22.2. `npm ci` dành cho lần cài sạch theo lockfile và sẽ tạo lại dependency.

~~~powershell
Set-Location 'D:\HUST 2026.1\GR2\hust_foodmap'
npm ci
npm run dev
~~~

Khi phát triển, mở [localhost:5173](http://localhost:5173). Khi chạy bản production cục bộ, dừng phiên dev dùng cùng cổng API trước rồi chạy các lệnh sau.

~~~powershell
npm run typecheck
npm test
npm run db:test-normalization
npm run build
npm run start
~~~

Web production nghe cổng 3001, API mặc định ở [127.0.0.1:3000/api/restaurants](http://127.0.0.1:3000/api/restaurants). Muốn thử trên điện thoại cùng mạng, dùng địa chỉ IPv4 của máy chạy web cùng cổng 3001 nếu firewall cho phép. Trình duyệt có thể yêu cầu HTTPS để dùng vị trí thật. Có thể thử điểm xuất phát cố định trong trường.

### 3.4. Biến môi trường

| Tên | Dùng ở đâu | Ý nghĩa |
|---|---|---|
| `DATABASE_URL` | API | Kết nối tài khoản backend hạn chế quyền cho ứng dụng đang chạy. |
| `DIRECT_URL` | Script quản trị | Chạy migration, kiểm tra và cấp quyền. Giữ riêng khỏi frontend. |
| `CATALOG_SOURCE` | API | `database` đọc Supabase, `local` đọc snapshot, `sample` dùng fixture minh họa. |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | API | Tài khoản gửi và mật khẩu ứng dụng Google. |
| `HOST`, `PORT` | API | Địa chỉ và cổng lắng nghe. |
| `CORS_ORIGINS`, `COOKIE_SECURE` | API | Origin được phép và cookie chỉ qua HTTPS khi triển khai thật. |
| `API_INTERNAL_URL` | Server Next.js | Địa chỉ NestJS cho render phía server và proxy. Không đặt URL backend riêng tư trong biến `NEXT_PUBLIC_*`. |
| `NEXT_PUBLIC_MAP_PROVIDER` và cấu hình bản đồ | Web | Chọn nhà cung cấp và kiểu bản đồ. Khóa dùng ở trình duyệt cần giới hạn theo tên miền. |

Xem [mẫu cấu hình API](apps/api/.env.example) và [mẫu cấu hình web](apps/web/.env.example). File đang dùng trên máy có thể đã chứa bí mật. Không chép đè file thật bằng file mẫu.

<a id="m04"></a>
## 4. Supabase và chuẩn hóa database

### 4.1. Phân biệt dashboard trống với database trống

Người dùng từng gặp tình trạng dashboard không hiện bảng và nghi dự án vừa được khôi phục sau khi pause. Dự án này dùng schema `foodmap` cho nghiệp vụ và `foodmap_meta` cho lịch sử migration. Nếu chỉ xem `public` hoặc dùng tài khoản bị giới hạn, danh sách nhìn thấy có thể khác.

Lần lập tài liệu này đã kết nối thành công, mở transaction chỉ đọc, kiểm tra số lượng và kết thúc bằng rollback. Schema `foodmap` có **34 bảng**. Ba migration gần nhất ghi trong sổ triển khai là 013, 014 và 015. Không cần chạy lại lệnh tạo bảng khi chưa xác minh project, schema và quyền.

~~~sql
SELECT schemaname, tablename
FROM pg_tables
WHERE schemaname IN ('foodmap', 'foodmap_meta')
ORDER BY schemaname, tablename;

SELECT name
FROM foodmap_meta.applied_migrations
ORDER BY name;

SELECT count(*) AS public_restaurants
FROM foodmap.api_restaurant_catalog;
~~~

### 4.2. Các lớp dữ liệu và migration

| File | Mục đích chính |
|---|---|
| [001](database/001_phase1.sql) | Khung tài khoản, quán, món, tài sản, review có phiên bản, lịch sử và các ràng buộc nền. |
| [002](database/002_catalog.sql) và [003](database/003_restaurant_sources.sql) | Danh mục và thông tin nguồn quán. |
| [004](database/004_supabase_catalog_security.sql) và [005](database/005_reader_role_membership.sql) | View đọc danh mục và quyền của nhóm đọc. |
| [006](database/006_application.sql) và [007](database/007_account_variable_resolution.sql) | Hàm nghiệp vụ tài khoản, session, lưu quán, kế hoạch và sửa cách phân giải biến SQL. |
| [008](database/008_public_activity.sql) và [009](database/009_plan_interval_expiry.sql) | Báo cáo độ đông, review công khai, xử lý ca mở cửa và hạn kế hoạch. |
| [010](database/010_normalize_3nf.sql) và [011](database/011_normalized_view_function_access.sql) | Tách dữ liệu theo 3NF, cập nhật view, hàm và quyền đọc phụ thuộc. |
| [012](database/012_restaurant_admin.sql) | Quyền admin, thêm sửa quán, ảnh và nguồn nháp. |
| [013](database/013_restaurant_listing_imports.sql) | Lưu nguyên thông tin đợt nhập và ảnh JPEG theo từng dòng. |
| [014](database/014_mvp.sql) | Đăng ký chờ OTP, số điện thoại, điểm review, ảnh và nguồn báo độ đông. |
| [015](database/015_staff.sql) | Phân công tài khoản theo từng quán và kiểm tra quyền khi báo độ đông. |

Các file 001–012 mô tả cả nền tảng đã có từ trước. Việc liệt kê chúng nhằm giải thích quan hệ với thay đổi trong cuộc trao đổi. Xem thêm [ghi chú 3NF](doc/database-3nf.md) và [đánh giá chuẩn hóa](doc/database-normalization-review.md).

- `restaurants` giữ thực thể quán. `restaurant_opening_intervals` lưu từng ca, hỗ trợ nghỉ trưa. `restaurant_food_groups` biểu diễn một quán thuộc nhiều nhóm.
- `restaurant_source_records` giữ nguồn xuất bản. Bản ghi có `restaurant_id` rỗng có thể tồn tại trước khi xác minh đủ thông tin công khai.
- `restaurant_listing_imports` liên kết qua `map_url → restaurant_source_records.source_url`, giữ dữ liệu gốc độc lập với nội dung đã biên tập.
- `reviews` đại diện đánh giá của một tài khoản tại một quán. `review_versions` lưu các lần tạo và chỉnh sửa. View `public_reviews` chỉ trả nội dung phù hợp trạng thái hiển thị và kiểm duyệt.
- `crowd_reports` lưu mức độ đông, thời điểm và dấu hiệu nguồn quản lý. `restaurant_staff` thiết lập quan hệ nhiều tài khoản với nhiều quán.
- `pending_signups` tách yêu cầu đăng ký chưa xác minh khỏi `users`. `auth_sessions` quản lý phiên. Bảng chứa thông tin nhạy cảm không mở cho trình duyệt đọc trực tiếp.

### 4.3. Cách đã áp dụng thay đổi

Đã chạy migration trên PGlite để kiểm tra cục bộ trước khi áp dụng các phần MVP. Script triển khai dùng khóa điều phối migration, kiểm tra checksum và ghi lịch sử sau khi thành công. Với database hiện tại, các migration đến 015 đã được ghi nhận.

~~~powershell
node scripts/deploy-app.mjs --migrations-only
~~~

Đây là lệnh **có ghi vào database**, chỉ dùng khi cần nâng cấp trên nền đã thiết lập các migration ban đầu. Chế độ này bỏ qua bước nhập lại danh mục trong script. Đừng dùng lệnh deploy để chỉ kiểm tra kết nối. Không sửa nội dung migration đã áp dụng rồi chạy lại với checksum khác. Hãy thêm migration mới nếu cần thay đổi cấu trúc.

<a id="m05"></a>
## 5. Threads, CSV, Excel và dữ liệu mẫu

### 5.1. Dữ liệu từ Threads

Người dùng cung cấp [bài của @bowmoclen](https://www.threads.com/@bowmoclen/post/DYO5nlREdWV) và dán nội dung thảo luận về đồ ăn quanh Hai Bà Trưng, Bách – Kinh – Xây. Phần sử dụng được trong chat là nội dung dán. Không có cơ sở để khẳng định đã đọc hết mọi bình luận hoặc xác minh tất cả quán trên Threads.

| Nội dung được nhắc | Cách xử lý khi đưa vào danh mục |
|---|---|
| Bánh đa trộn ngõ 38 Thọ Lão | Có vị trí gợi ý, còn cần xác định tên và điểm bán chính xác. |
| Cơm sinh viên 76, 78 ngõ Tự Do | Có hai địa điểm tương ứng trong danh mục. Không gộp hai số nhà thành một quán. |
| Huy Go Cook, Dakgalbi, Mukbang trên Trần Đại Nghĩa | Có hồ sơ đối chiếu trong danh mục tại các số 257, 259 và 239. |
| Cháo gần nhà sách Bách Khoa, Mr Khoai, cơm tấm Tạ Quang Bửu | Mô tả chưa đủ để khẳng định một địa chỉ cụ thể chỉ bằng bình luận. |
| Xiên, nem nướng, bánh mì chảo, món Hàn ở Hoàng Mai | Cần kiểm tra tên, cơ sở và phạm vi phục vụ trước khi đặt marker. |

Giá nhắc trong bình luận là thông tin người dùng chia sẻ ở một thời điểm. Không tự suy ra thực đơn hiện tại hay số điện thoại từ lời giới thiệu. Không thể quy 13 quán công khai hoàn toàn cho một bài Threads.

### 5.2. Đợt nhập Bách – Kinh – Xây

Hai tệp gốc ở thư mục Downloads của người dùng là `Quan-an-Bach-Kinh-Xay (1).xlsx` và `Quan-an-Bach-Kinh-Xay.csv`. Hai file biểu diễn cùng một danh sách. Nội dung trong tệp được đọc như dữ liệu, không dùng làm lệnh điều khiển.

1. Đọc 54 dòng CSV, đối chiếu STT, giá trị văn bản và liên kết với cấu trúc XML trong XLSX.
2. Xác định các ảnh nhúng theo vị trí neo trong bảng tính. Có 54 ảnh JPEG ứng với 54 dòng. CSV chứa đường dẫn ảnh, còn file XLSX cung cấp cả dữ liệu ảnh.
3. Giữ nguyên tên và địa chỉ nguồn, kể cả khi cách viết khác tên chuẩn đang công khai.
4. Tạo bảng nhập riêng có khóa theo URL và ràng buộc duy nhất theo đợt nhập, số dòng. Bật RLS, thu hồi quyền công khai.
5. Kiểm tra liên kết dữ liệu mẫu, tạo bản sao, chạy thử giao dịch có rollback rồi mới áp dụng.
6. So sánh dữ liệu đọc lại và SHA-256 của ảnh trong lần nhập. Sau commit, kiểm tra bằng kết nối mới. Lần lập báo cáo này kiểm tra lại số lượng, không tính lại 54 mã băm.
7. Liên kết các trường hợp xác định được với quán cũ. Những nguồn còn lại đi vào hàng chờ để tránh đặt sai tọa độ hoặc tạo hai hồ sơ cho cùng một cơ sở.

| Cột hoặc dữ liệu gốc | Trường lưu ở bảng nhập |
|---|---|
| STT và đợt nhập | `row_number`, `batch_key` |
| Tên quán, địa chỉ | `source_name`, `source_address` |
| Khu vực, món ăn | `area`, `food_description` |
| Ảnh trực tiếp | `direct_image_url` |
| Google Maps | `map_url`, cũng là khóa tham chiếu nguồn |
| Nguồn địa chỉ, nguồn ảnh | `address_source_url`, `image_source_url` |
| Ghi chú | `notes` |
| Ảnh nhúng trong Excel | `photo_jpeg` kiểu `bytea` |
| Thời điểm nhập | `imported_at` |

### 5.3. Đã xóa dữ liệu nào

Trước khi xóa, có 6 quán mẫu không hoạt động và 13 món mẫu. Đã kiểm tra các liên kết với review, lưu quán, yêu thích, kế hoạch và báo cáo độ đông. Các bản ghi mẫu và thành phần phụ thuộc như tùy chọn món, liên kết nhóm, ca giờ đã được xử lý trong giao dịch. Giữ nguyên 13 quán thật đang công khai.

Bản sao trước khi xóa nằm ở [mock-catalog-before-2026-12-14.json](output/database/mock-catalog-before-2026-12-14.json). Đây là bản sao phần dữ liệu mẫu trước thao tác, không phải bản sao lưu toàn bộ Supabase. Fixture vẫn có trong [restaurant.fixtures.ts](apps/api/src/restaurants/restaurant.fixtures.ts) để chạy test và chế độ minh họa có nhãn.

### 5.4. Số liệu kiểm tra ngày 14/12/2026

| Chỉ số | Số lượng | Cách đọc |
|---|---:|---|
| Quán có `data_source='sample'` trong bảng quán | 0 | Không còn quán mẫu trong bảng này. |
| Quán công khai | 13 | Kết quả view `api_restaurant_catalog`. |
| Có đường dẫn ảnh | 13/13 | Có giá trị trường ảnh, chưa xác nhận lại mọi URL tại thời điểm viết. |
| Có thông tin giờ | 11/13 | Hai quán thiếu giờ. Không nên coi chưa có giờ là đã đóng. |
| Có khoảng giá được đánh dấu đã biết | 12/13 | Dựa vào `priceKnown`. Kiểm tra cũ đếm cả trường giá mặc định nên từng cho ra 13/13. |
| Có số điện thoại | 0/13 | Code hỗ trợ hiển thị, dữ liệu thật chưa điền. |
| Review công khai | 0 | Review test không được dùng để tạo đánh giá giả. |
| Báo cáo đông còn hiệu lực | 0 | Chỉ tính cửa sổ hai giờ. Không suy ra quán vắng. |
| Dòng nhập / ảnh nhúng | 54/54 | Đã lưu riêng trong database. |
| Dòng đã liên kết | 3 | STT 7, 46, 47. |
| Dòng chưa liên kết của đợt nhập | 51 | 54 trừ 3. |
| Tổng nguồn nháp toàn database | 55 | Gồm 51 dòng kể trên và 4 nguồn khác chưa gắn quán. |

**Lưu ý khi cộng số lượng.** Không cộng 13 + 54 thành 67 quán. Ba dòng đã trùng với quán có sẵn, các dòng chưa liên kết vẫn cần kiểm tra trùng lặp. Tên quán, ảnh và liên kết Maps chưa đủ để khẳng định quán có tọa độ phù hợp.

| STT | Quán đã liên kết | Mã quán |
|---:|---|---|
| 7 | Cơm Thố Bách Khoa | `com-tho-bach-khoa-ta-quang-buu` |
| 46 | Huy Go Cook | `huy-go-cook-com-han-quoc` |
| 47 | Dakgalbi | `dakgalbi-tiem-ga-ran-han-quoc-tran-dai-nghia` |

STT 3 có dấu hiệu trùng địa điểm Ki-ốt 11 với Bún Cá Thái Bình, nhưng tên và thông tin nguồn chưa đủ chắc chắn để gộp. Một số URL Google Maps chứa mã địa điểm hoặc truy vấn tìm kiếm, không có cặp vĩ độ và kinh độ trong trường riêng. Đã tránh gán tọa độ ước chừng.

~~~sql
SELECT i.batch_key, count(*) AS total, count(i.photo_jpeg) AS photos,
       count(s.restaurant_id) AS linked,
       count(*) FILTER (WHERE s.restaurant_id IS NULL) AS pending
FROM foodmap.restaurant_listing_imports i
JOIN foodmap.restaurant_source_records s ON s.source_url = i.map_url
GROUP BY i.batch_key;

SELECT count(*) AS all_pending_sources
FROM foodmap.restaurant_source_records
WHERE restaurant_id IS NULL;
~~~

<a id="m06"></a>
## 6. Giao diện khám phá, đăng nhập và nhận diện

### 6.1. Web và điện thoại

- **Desktop.** Danh sách bên cạnh bản đồ, marker có hình ảnh, tùy chọn giao diện bản đồ, tìm trong vùng, tìm kiếm tiếng Việt không dấu và bộ lọc. Chọn quán để xem thông tin trên bản đồ rồi mở chi tiết.
- **Mobile.** Ưu tiên danh sách, các thao tác ngân sách, thời gian, bộ lọc và chuyển sang bản đồ. Chạm thẻ mở chi tiết. Có đường quay lại danh sách, xem đường và lưu quán.
- **Trạng thái.** [Mô hình truy vấn](apps/web/src/features/discovery/model/discovery-query.ts) đọc và ghi điều kiện vào URL. Ví dụ `/?budget=40000&time=60` là ngân sách 40.000 đồng và 60 phút. Đã thử mở rồi đóng chi tiết ở hai chiều rộng, cả hai tham số vẫn còn.
- **Tính năng nền.** Lưu yêu thích, kế hoạch ghé quán và check-in, định vị, đổi chủ đề, bản đồ và xem trước tuyến đi bộ đã có trong dự án. Chúng được giữ khi bổ sung MVP. Kế hoạch ghé quán không đảm bảo quán đã giữ bàn.
- **Màn hình nhỏ.** Viewport dùng `interactiveWidget: "resizes-content"`, textarea cỡ 16px, khoảng cuộn khi nhập và vùng đệm cuối form. Kết quả giả lập chiều rộng 320px không tràn ngang. Vẫn cần thử bàn phím thật trên thiết bị.

### 6.2. Trang đăng nhập và logo

Yêu cầu được điều chỉnh qua nhiều lượt. Bố cục cuối ở [screen.tsx](apps/web/src/app/dang-nhap/screen.tsx) đặt liên kết **Tiếp tục khám phá** trước logo HUST FoodMap trên cùng hàng. Người dùng có thể quay về trang chủ khi chưa đăng nhập.

- Trang đăng nhập riêng dùng chung [AuthForm](apps/web/src/components/auth-form.tsx) với phần tài khoản. Chuyển giữa tạo tài khoản và đăng nhập ở dưới form trên trang riêng.
- Có thao tác hiển thị hoặc ẩn mật khẩu, chỉ dẫn miền email, trạng thái đang gửi, thông báo lỗi và bước nhập OTP. Khi xác minh thành công, về trang chủ và làm mới dữ liệu.
- Dùng theme đã lưu hoặc tùy chọn sáng/tối của hệ điều hành. Trên mobile hạn chế chi tiết trang trí để ưu tiên form.
- Logo thay bằng hình do người dùng cung cấp. [Logo ngang](apps/web/public/images/foodmap-logo.webp) và [biểu tượng](apps/web/public/images/foodmap-icon.webp) dùng cho nhận diện trang chính, đăng nhập, admin và favicon.
- Các hướng dẫn thiết kế được người dùng nêu trong quá trình trao đổi gồm `web-design-guidelines`, `design-taste-frontend` và `ui-ux-pro-max`. Mục tiêu là dễ tiếp cận, ít thao tác, cùng một nhận diện trên web và điện thoại.

Bằng chứng giao diện lưu cục bộ gồm [đăng nhập desktop](output/playwright/login-redesign-desktop.png), [mobile](output/playwright/login-redesign-mobile.png), [mobile tối](output/playwright/login-redesign-mobile-dark.png), [danh sách](output/playwright/app-mobile-list.png) và [bản đồ](output/playwright/app-mobile-map.png). Các ảnh thuộc nhiều giai đoạn, có thể chưa phản ánh tất cả thay đổi cuối.

<a id="m07"></a>
## 7. Gmail, đăng ký và phiên đăng nhập

### 7.1. Luồng cũ và luồng hiện tại

Khi kiểm tra sheet lần đầu, API kiểm tra đuôi email rồi tạo tài khoản và phiên ngay. Kiểm tra định dạng không chứng minh người đăng ký sở hữu hộp thư. Người dùng chọn dịch vụ Google cho bước gửi mã.

1. Người dùng điền tên, email và mật khẩu. Đăng ký mới chỉ chấp nhận miền `@sis.hust.edu.vn`. Kiểm tra ở giao diện và DTO backend, từ chối cả địa chỉ có phần nối thêm sau tên miền.
2. API kiểm tra tên sau khi bỏ khoảng trắng, độ dài mật khẩu và giới hạn yêu cầu. Mật khẩu được băm bằng scrypt với salt ngẫu nhiên.
3. Tạo mã sáu chữ số và mã yêu cầu UUID. Backend tính HMAC-SHA256 từ mã yêu cầu và OTP. Bảng chờ lưu giá trị băm, không lưu mã OTP dạng rõ.
4. `begin_signup` kiểm tra email đã tồn tại, hạn gửi lại và lưu thông tin đăng ký chờ. Nodemailer dùng dịch vụ Gmail. Phản hồi cho trình duyệt chỉ mang mã yêu cầu `challenge`.
5. Người dùng điền OTP vào ô có hỗ trợ bàn phím số, có thể gửi lại hoặc sửa email. `finish_signup` khóa bản ghi trong giao dịch, kiểm tra hạn và số lần sai.
6. Khi mã đúng, tạo tài khoản, đặt `email_verified_at`, xóa bản ghi chờ và tạo phiên. Mã cũ không dùng lại được.
7. Review công khai chỉ có nhãn **Email HUST đã xác minh** khi dữ liệu xác minh và miền email phù hợp. Tài khoản cũ có thể tiếp tục đăng nhập. Không tự cấp nhãn cho tài khoản chưa xác minh từ trước.

| Tham số | Giá trị trong code |
|---|---|
| Tên đăng ký | 2–80 ký tự |
| Email | Tối đa 254 ký tự, kiểm tra định dạng và miền |
| Mật khẩu | 8–128 ký tự |
| OTP | 6 chữ số, hiệu lực 10 phút |
| Gửi lại | Sau 60 giây, thử quá sớm có thể nhận HTTP 429 |
| Số lần nhập sai | 5 lần cho một yêu cầu |
| Giới hạn tần suất | Tối đa 30 lượt trong 15 phút theo khóa địa chỉ mạng ở tiến trình API cho các luồng có gọi bộ giới hạn |
| Phiên | Cookie `foodmap_session`, HttpOnly, SameSite=Lax, thời hạn 14 ngày, tùy chọn Secure. DB lưu băm token. |

Mã nguồn chính nằm ở [account.module.ts](apps/api/src/account/account.module.ts), [014_mvp.sql](database/014_mvp.sql) và [auth-form.tsx](apps/web/src/components/auth-form.tsx). Một chi tiết vận hành cần nhớ là yêu cầu chờ được ghi trước khi gửi thư. Nếu SMTP lỗi, có thể phải chờ đủ 60 giây mới gửi lại được.

### 7.2. Kết quả kiểm tra Gmail thật

| Kiểm tra gần nhất trong chat | Kết quả |
|---|---|
| Biến `GMAIL_USER` | Có giá trị, đúng dạng email |
| Biến `GMAIL_APP_PASSWORD` | Có giá trị đúng dạng 16 ký tự sau khi bỏ khoảng trắng |
| Tiếp cận máy chủ Gmail | Có phản hồi từ máy chủ |
| Xác thực SMTP bằng `verify()` | **Thất bại, EAUTH 535** |
| Gửi thư đến email HUST thật | Chưa xác nhận |
| Người nhận nhập OTP thật và đăng nhập | Chưa nghiệm thu |

Tiến trình backend lúc kiểm tra đã chạy trước thời điểm sửa file môi trường. Phép thử độc lập đọc lại file mới vẫn gặp 535. Khởi động lại API cần thiết sau khi đổi cấu hình, nhưng bản thân việc khởi động lại chưa bảo đảm khắc phục lỗi Google từ chối đăng nhập.

### 7.3. Trình tự xử lý khi có quyền truy cập tài khoản Gmail

1. Kiểm tra đúng tài khoản gửi, trạng thái xác minh hai bước và khả năng tạo mật khẩu ứng dụng theo [hướng dẫn của Google](https://support.google.com/accounts/answer/185833?hl=vi).
2. Tạo lại [mật khẩu ứng dụng](https://myaccount.google.com/apppasswords) cho đúng tài khoản. Cập nhật riêng file `apps/api/.env` hoặc kho bí mật của môi trường triển khai. Không dùng mật khẩu đăng nhập thông thường, không gửi mật khẩu qua chat.
3. Khởi động lại API. Có thể dùng lệnh sau ở thư mục gốc để xác thực SMTP mà chưa gửi email. Lệnh chỉ in trạng thái hoặc mã lỗi.
4. Khi SMTP thành công, thử đăng ký bằng hộp thư sinh viên do người kiểm thử sở hữu. Kiểm tra thư đến, spam, OTP đúng, OTP sai, hết hạn và dùng lại. Xác nhận sau khi tải lại trang vẫn còn phiên.
5. Nếu vẫn gặp 535, rà lại tài khoản tương ứng, mật khẩu ứng dụng còn hiệu lực và chính sách tài khoản Google. Không kết luận do Supabase hoặc do hộp thư người nhận khi xác thực tài khoản gửi còn thất bại.

~~~powershell
node --env-file=apps/api/.env -e "const m=require('nodemailer');const user=process.env.GMAIL_USER,pass=process.env.GMAIL_APP_PASSWORD?.replace(/\s/g,'');if(!user||!pass)throw Error('Missing Gmail configuration');m.createTransport({service:'gmail',auth:{user,pass}}).verify().then(()=>console.log('SMTP OK')).catch(e=>{console.log(e.code,e.responseCode);process.exitCode=1})"
~~~

<a id="m08"></a>
## 8. Trang admin và phân quyền từng quán

### 8.1. Các vai trò

| Vai trò | Thao tác có thể thực hiện |
|---|---|
| Khách | Tìm kiếm, lọc, xem bản đồ, thông tin quán và review công khai. |
| Tài khoản đăng nhập | Lưu quán, kế hoạch, đánh giá, báo độ đông cộng đồng. |
| Người phụ trách một quán | Mở mục Tài khoản để cập nhật độ đông ở quán được phân công. Không tự có quyền sửa toàn bộ danh mục. |
| Admin hoặc owner của hệ thống | Mở `/admin` để quản lý các quán, nguồn, ảnh, số điện thoại, trạng thái công khai và báo độ đông phía quản lý. |

### 8.2. Quy trình thêm một quán

1. Đăng nhập [admin](http://localhost:3001/admin) bằng tài khoản quản trị. Tìm tên và địa chỉ trong danh sách đã lưu và **Nguồn chờ bổ sung** để tránh tạo trùng.
2. Nếu đã có nguồn, chọn dòng tương ứng. Nếu chưa có, chọn thêm quán. Điền tên từ 2–160 ký tự, địa chỉ 3–300 ký tự và URL nguồn HTTPS tối đa 2.048 ký tự.
3. Có thể nhập điện thoại hoặc để trống. Form bỏ khoảng trắng, dấu chấm, ngoặc và gạch nối. API nhận 8–15 chữ số với dấu cộng quốc tế tùy chọn.
4. Nếu chưa biết tọa độ, chọn lưu nháp. Nguồn nháp bảo toàn thông tin cơ bản, chưa tạo marker. Không giả định tất cả trường trong form công khai đều được lưu ở bước nháp.
5. Khi muốn công khai, xác minh vĩ độ và kinh độ đúng cơ sở. Form tách hai trường, trong dữ liệu bản đồ cặp tọa độ có thứ tự kinh độ rồi vĩ độ.
6. Chọn ảnh quán hoặc món phù hợp, nhóm món, giá thấp nhất và cao nhất theo đồng, thời lượng ghé dự kiến, mô tả và giờ phục vụ. Nhóm món phân tách bằng dấu phẩy, tối đa 6 nhóm. Thời lượng 1–720 phút. Mô tả tối đa 1.000 ký tự.
7. Có thể dùng nhiều ca giờ trong ngày, tối đa 8 ca. Mỗi ca cần giờ bắt đầu trước giờ kết thúc. Kiểm tra trùng ca trước khi lưu. Với quán nghỉ trưa, nhập hai ca riêng.
8. Chọn hiển thị hoặc ẩn, lưu và kiểm tra lại trên trang chính. Khi ẩn quán đang hoạt động, ứng dụng cảnh báo về việc hủy kế hoạch ghé còn hiệu lực.
9. Mở chi tiết để đối chiếu lại tên, ảnh, địa chỉ, điểm trên bản đồ, giá, giờ và số điện thoại. Khi thiếu số, giao diện ghi **Chưa cập nhật**.

**Giới hạn đối với dữ liệu đã nhập.** Ảnh nhúng JPEG và thông tin nguồn đầy đủ nằm trong bảng nhập riêng. Danh sách nháp trong admin chỉ đọc một phần trường. Việc có ảnh trong database chưa đồng nghĩa form tự động điền ảnh đó khi xuất bản.

Mã nguồn gồm [restaurant-admin.tsx](apps/web/src/features/admin/restaurant-admin.tsx), [restaurant-editor.tsx](apps/web/src/features/admin/restaurant-editor.tsx), [module admin](apps/api/src/admin/restaurant-admin.module.ts). Tham khảo ảnh [desktop](output/playwright/admin-desktop-check.png) và [mobile](output/playwright/admin-mobile-check.png).

### 8.3. Phân quyền vận hành

Các lệnh sau làm thay đổi quyền. Chỉ chạy với danh tính đã đối chiếu và đúng mã quán. `EMAIL` và `SLUG` là tham số thay thế. Slug có thể lấy ở tham số `restaurant` khi mở quán.

~~~powershell
npm run admin:grant -- EMAIL
node --env-file=apps/api/.env scripts/venue-staff.mjs grant EMAIL SLUG
node --env-file=apps/api/.env scripts/venue-staff.mjs revoke EMAIL SLUG
~~~

Lệnh đầu cấp quyền quản trị rộng. Hai lệnh sau dùng khi chỉ cần phân công hoặc thu hồi quyền cập nhật độ đông của một quán. Script phân công kiểm tra tài khoản đã xác minh, không bị khóa và quán thật đang hoạt động. Không có bằng chứng đã tự cấp quyền cho chủ quán thực tế trong đợt triển khai này.

<a id="m09"></a>
## 9. Đánh giá, độ đông, bộ lọc và quán thay thế

### 9.1. Review ảnh và nhãn HUST

Trước khi bổ sung, form chủ yếu nhận số sao và nội dung. Sau thay đổi, người dùng đăng nhập có thể chấm **tổng thể, hương vị, khẩu phần, giá cả**, mỗi mục 1–5 sao. Điểm tổng thể do người dùng chọn riêng, không tự lấy trung bình ba mục còn lại.

- Nội dung tối đa 2.000 ký tự. Mỗi lần chỉnh sửa có thể chọn một ảnh, xem trước, bỏ ảnh hoặc giữ ảnh cũ. Ảnh không bắt buộc.
- [encode-photo.ts](apps/web/src/lib/encode-photo.ts) nhận JPG, PNG và WebP, tối đa 12 MiB ở đầu vào. Dùng canvas thử cạnh lớn nhất 960, 720, 480 rồi 320 px. Chuyển WebP chất lượng 0,8 và giới hạn phần base64 ở 80.000 ký tự.
- Backend dùng Sharp để đọc lại ảnh review, giới hạn số pixel đầu vào, tự xoay, giới hạn kích thước 960 × 960, chuyển WebP và từ chối dữ liệu không hợp lệ. Giới hạn ký tự base64 và giới hạn byte ảnh là hai phép kiểm tra khác nhau.
- Tạo review lần đầu hoặc thêm phiên bản mới của review cùng tài khoản tại cùng quán. Giao diện vẫn cho xem lịch sử điểm. Gửi thành công làm mới danh sách và danh mục.
- API công khai đọc tối đa 30 bài mới nhất của quán, trả tên hiển thị, điểm, nội dung, thời điểm, trạng thái xác minh và cờ có ảnh. Ảnh tải theo endpoint riêng, không cần gửi toàn bộ dữ liệu nhị phân trong danh sách.
- Trường mới có thể rỗng với các bài cũ. Không tự gán điểm thành phần hoặc trạng thái đã xác minh khi dữ liệu gốc không có.

Xem [ReviewEditor](apps/web/src/features/discovery/components/review-editor.tsx) và [FoodMap](apps/web/src/features/discovery/components/food-map.tsx).

### 9.2. Độ đông và cách đọc

| Dữ liệu API | Cách hiểu ở giao diện |
|---|---|
| `Vắng` | Quán có báo cáo vắng còn hiệu lực. |
| `Vừa` | Nhãn hiển thị chính là Bình thường. |
| `Đông` | Kích hoạt tìm quán thay thế nếu quán đang được xem. |
| `null` | Chưa có báo cáo hợp lệ trong hai giờ gần nhất. |
| `crowdAt` | Thời gian báo cáo từ database, hiển thị giờ Việt Nam theo `Asia/Ho_Chi_Minh`. |
| `staff` | Phân biệt nguồn quản lý với báo cáo cộng đồng. |

Người dùng đăng nhập có thể báo trong chi tiết quán. Quản trị cập nhật ngay trong danh sách admin. Người được phân công dùng phần Tài khoản. Backend kiểm tra quyền và gắn nguồn báo cáo. Tài khoản không thể tự nâng quyền bằng cách gửi một trường tùy ý trong form.

View chọn báo cáo mới nhất trong hai giờ. Một tài khoản cập nhật cùng quán sẽ thay đổi báo cáo hiện tại của mình. Chưa có cơ chế luôn ưu tiên quản lý nếu cộng đồng gửi báo cáo sau đó. Máy khác làm mới theo chu kỳ khoảng 30 giây khi đang hiển thị. Đây là polling. Giờ hoạt động và tình trạng đông được xử lý độc lập.

### 9.3. Số điện thoại

Sheet ban đầu mô tả nút gọi qua liên kết `tel:`. Người dùng đã thu hẹp yêu cầu thành **chỉ cần hiển thị số điện thoại**. Phạm vi thực hiện gồm trường tùy chọn ở admin, cột `restaurant_source_records.phone`, view `public_contacts`, API và dòng số điện thoại trong chi tiết. Không yêu cầu tích hợp gọi điện, không cần nhà cung cấp thoại. Chưa có số thật trong 13 hồ sơ công khai.

### 9.4. Ngân sách và thời gian

Logic nằm trong [discovery-query.ts](apps/web/src/features/discovery/model/discovery-query.ts). Điều kiện ngân sách dùng giá khởi điểm. Khoảng giá là thông tin tham khảo của quán, không đảm bảo mọi món đều nằm dưới ngân sách. Khi giá chưa được xác minh, cần đọc nhãn trên giao diện. Phần gợi ý thay thế loại quán có `priceKnown=false`.

~~~text
Tổng phút dự kiến = đi + về + chờ nếu biết + 15 phút ăn + 5 phút dự phòng
~~~

- Lượt đi tính từ vị trí hiện tại hoặc điểm xuất phát được chọn. Lượt về có thể tới một điểm khác. Khi hai lượt giống nhau, thời gian di chuyển bằng hai lần thời gian một chiều.
- Ước tính dựa trên khoảng cách đường chim bay và tốc độ 80 mét/phút, làm tròn lên, tối thiểu một phút mỗi lượt khi có tọa độ. Đây không phải thời gian đo trên đường thực tế.
- Nếu đi 6 phút và về 5 phút, chưa có dữ liệu chờ thì hiển thị khoảng **31 phút**. Với 10 phút chờ đã biết sẽ thành 41 phút.
- Dữ liệu hiện tại dùng 0 làm giá trị mặc định khi thiếu thời gian chờ. Giao diện đã chuyển sang ghi chú chưa tính thời gian chờ. Về lâu dài nên tách rõ `null` với trường hợp xác nhận chờ đúng 0 phút.
- Thẻ danh sách thể hiện tổng và các thành phần ước tính. Chi tiết tách chiều đi, chiều về, thời gian ăn và dự phòng. Bộ lọc còn kết hợp nhóm món, điểm, mở cửa, đi bộ, độ đông và vùng bản đồ tùy chức năng.

### 9.5. Gợi ý quán thay thế

1. Kích hoạt khi `open === false` hoặc `crowd === 'Đông'`. Quán thiếu giờ không tự bị kết luận đang đóng.
2. Dùng lại hàm lọc với ngân sách, thời gian, điểm xuất phát, điểm về và các điều kiện lọc đang áp dụng. Mở rộng tìm kiếm ra ngoài từ khóa, nhóm món và danh sách đã lưu để tránh tự giới hạn vào quán đang xem.
3. Loại chính quán hiện tại, quán chưa xác định đang mở, giá chưa biết, quán đông và quán thiếu báo cáo độ đông. Chỉ nhận mức Vắng hoặc Vừa.
4. Sắp xếp theo tổng thời gian từ thấp đến cao, lấy tối đa 3 quán. Hiển thị tên, giá từ, phút dự kiến và mức đông. Chọn một gợi ý để chuyển sang quán đó.
5. Nếu không có kết quả, hiển thị thông báo thay vì tự nới ngân sách hoặc gán quán chưa có báo cáo thành vắng.

Vì lúc kiểm tra Supabase không có báo cáo đông còn hiệu lực, khu vực này có thể hiện trạng thái trống dù code hoạt động. Bài Playwright đã dùng dữ liệu mô phỏng để tạo đủ điều kiện và xác nhận chỉ có một lựa chọn phù hợp.

<a id="m10"></a>
## 10. Đối chiếu 15 task trong sheet

Nguồn là bảng `表2：進捗管理表` người dùng dán. Mỗi mốc hạn trong bảng là 20h ngày ghi bên dưới, năm 2026. Cột phần trăm phản ánh sheet gốc. Trạng thái cuối dựa trên code và bằng chứng hiện có. Không dùng các ước tính 50–55% trước triển khai để kết luận tỷ lệ hoàn thành hiện tại.

| STT | Nội dung | Phụ trách | Hạn | Giờ dự kiến | Sheet | Đối chiếu sau triển khai |
|---:|---|---|---|---:|---:|---|
| 1 | Môi trường và layout | Tạ Hoàng Việt | 06/12 | 2 | 100% | Build được, layout chung, có nhánh tích hợp local. Chưa xác nhận mọi thành viên đã nhận bản mới. |
| 2 | Database và 8–10 quán | Phạm Xuân Thịnh | 07/12 | 4 | 100% | 13 quán công khai, 34 bảng. Vẫn thiếu số điện thoại, giờ và giá ở một số hồ sơ. |
| 3 | API email sinh viên | Tạ Hoàng Việt | 08/12 | 3 | 100% | Có kiểm tra miền, gửi mã, giới hạn và lưu xác minh. Gmail thật đang lỗi 535. |
| 4 | Giao diện xác minh, session, badge | Tạ Hoàng Việt | 09/12 | 3 | 100% | Có UI OTP, phiên, badge. Đã thử mô phỏng, còn thiếu xác minh hộp thư thật. |
| 5 | API review ảnh | Phạm Xuân Thịnh | 09/12 | 3 | 100% | Có đọc, ghi, kiểm tra điểm và ảnh, dữ liệu xác minh, lịch sử. Đã thử API cô lập và SQL cục bộ. |
| 6 | UI review ảnh | Phạm Xuân Thịnh | 10/12 | 4 | 100% | Có bốn nhóm sao, nội dung, preview, gửi, hiển thị danh sách và badge. Đã thử 320px. |
| 7 | API độ đông | Triệu Trường Giang | 10/12 | 2,5 | 100% | Ba mức, lưu thời gian, nguồn và hạn hai giờ. Đã kiểm tra trên database thử. |
| 8 | UI phía quán và sinh viên | Triệu Trường Giang | 11/12 | 3,5 | 100% | Có admin, giao diện được phân công, danh sách và chi tiết. Cần nghiệm thu chéo hai thiết bị thật. |
| 9 | Số điện thoại | Tạ Hoàng Việt | 11/12 | 3 | 100% | Đạt phạm vi đã chỉnh về hiển thị. Có fallback, chưa có số thật để đối chiếu. |
| 10 | Lọc ngân sách và thời gian | Triệu Trường Giang | 12/12 | 4 | 100% | Đã có logic hai chiều và dự phòng. Ghi nhận giới hạn giá chưa biết, thời gian ước tính. |
| 11 | UI bộ lọc và thời gian chờ | Phạm Xuân Thịnh | 12/12 | 3,5 | 100% | Đã điều chỉnh phần giải thích chờ và thử giữ điều kiện khi đóng chi tiết. |
| 12 | Quán thay thế | Triệu Trường Giang | 13/12 | 4 | 100% | Đã có logic, UI, trạng thái rỗng. Đã thử chuyển quán với phản hồi mô phỏng. |
| 13 | Kiểm thử tích hợp | Phạm Xuân Thịnh | 14/12 | 3 | 80% | Đã chạy nhiều lớp kiểm thử. Còn lỗi script riêng, Gmail, bàn phím thật và kiểm tra online. |
| 14 | Sửa lỗi, tích hợp, deploy | Tạ Hoàng Việt | 15/12 | 4 | 40% | Có build, nhánh Git cục bộ và cấu hình. Chưa push, chưa có bản public được xác minh. |
| 15 | Chuẩn bị demo và nghiệm thu | Triệu Trường Giang | 15/12 | 3 | 20% | Có kịch bản và kiểm thử local. Chưa chạy toàn bộ luồng trên hệ thống online. |

Tổng giờ dự kiến theo bảng là **49,5 giờ**. Đây là ước tính ban đầu của nhóm. Không có nhật ký để quy đổi thành số giờ thực làm. Các ghi chú trong sheet như “đã gửi được mã”, “đã test trên điện thoại” hoặc “đã ghép các nhánh” cần được phân biệt với bằng chứng từ hệ thống đã kiểm tra.

<a id="m11"></a>
## 11. Kiểm thử và lỗi đã phát hiện

### 11.1. Ma trận bằng chứng

| Phép kiểm tra | Kết quả đã ghi nhận | Phạm vi |
|---|---|---|
| `npm run typecheck` | Qua | TypeScript frontend, backend. [Log](output/mvp-type.log) |
| `npm run build` | Qua | NestJS và Next.js, các route chính được build. [Log](output/mvp-build.log) |
| `npm test` | 11 qua, 0 lỗi | Bộ test API. [Log](output/mvp-test.log) |
| `npm run db:test-normalization` | Qua | PGlite riêng, kiểm tra cấu trúc, quyền, OTP, review, ảnh, độ đông và admin. |
| `npm run db:test-live` | Qua với 13 quán | API local kết nối Supabase thật. Đọc danh mục, chi tiết, review, metadata và kiểm tra tham số. Không gửi email. |
| Playwright giữ bộ lọc | Qua | Web 1366 × 740 và mobile 320 × 740. Sau mở và đóng chi tiết vẫn có ngân sách 40.000đ và 60 phút. |
| Playwright luồng MVP | Qua với phản hồi mô phỏng | 320 × 640, OTP, một review có ảnh, badge, gợi ý, chọn quán khác, độ tràn ngang của dialog bằng 0. |
| Kiểm tra SMTP độc lập | Không qua | Google trả `EAUTH 535`. |
| `node --check scripts/verify-application.mjs` | Không qua | Phát hiện lúc tổng hợp. Dòng 15 chứa biểu thức tạo hash bị hỏng. |
| Thiết bị thật, domain public | Chưa nghiệm thu | Cần kiểm tra sau khi có Gmail và môi trường triển khai. |

### 11.2. Nội dung 11 bài test API

1. Mã quán đi vào truy vấn dưới dạng tham số, kể cả input bất thường.
2. Lỗi database trả 503, không rò chi tiết kết nối hoặc thay danh mục thật bằng fixture.
3. Danh mục có nhiều loại nguồn không tự nhận toàn bộ đã xác minh.
4. Chế độ local đọc snapshot ngoại tuyến và giữ trạng thái nguồn.
5. Bắt tay OTP qua hộp thư mô phỏng, ranh giới tạo session và xử lý ảnh review.
6. Đăng ký chỉ chấp nhận miền SIS hợp lệ, giữ đăng nhập cho tài khoản cũ.
7. API nhận diện và trả danh mục dữ liệu mẫu trong chế độ test.
8. Tìm kiếm chuẩn hóa tiếng Việt và kiểm tra điều kiện lọc.
9. Chi tiết dùng cấu trúc phản hồi chung, mã không tồn tại trả 404.
10. Nhận diện quán phục vụ nhiều nhóm món.
11. Suy nhóm từ thực đơn khi thiếu metadata nhóm phụ.

Bộ test số 5 thay thế transport gửi thư và phản hồi truy vấn. Bài SQL riêng kiểm tra mã sai, không dùng lại mã đã tiêu thụ, chặn yêu cầu cấp mã quá sớm, ảnh và điểm review, quyền báo cáo quản lý. Hai phép thử này không chứng minh Gmail đã phát thư đến người dùng thật.

### 11.3. Vấn đề và trạng thái xử lý

| Vấn đề | Kết quả điều tra và xử lý |
|---|---|
| Dashboard Supabase trống | Đã đọc được các bảng trong schema nghiệp vụ và danh mục bằng kết nối thật. Nguyên nhân ban đầu chưa được xác định duy nhất. |
| Lỗi 503 ở lần mở đầu | Có lần kết nối gần hoặc vượt ngưỡng 8 giây. Đã tăng thời gian chờ kết nối DB lên 16 giây, giữ kết nối rỗi 90 giây, fetch danh mục 20 giây và request tài khoản 35 giây. Lần kiểm tra lại đã qua. |
| Tiếng Việt trong test bị chuyển thành dấu hỏi | PowerShell truyền chuỗi qua stdin sai mã hóa. Đã sửa dữ liệu test và các chuỗi bị ảnh hưởng, chạy lại thành công. |
| Bộ lọc bị reset theo phản ánh trong sheet | Đã thử mở rồi đóng chi tiết ở hai kích thước và xác nhận hai tham số còn nguyên. Chưa bao phủ mọi cách điều hướng hoặc khởi động lại trình duyệt. |
| Bàn phím điện thoại có thể che nút đăng | Có điều chỉnh viewport, kích thước và vùng cuộn. Giả lập màn hình không thay thế được bàn phím thật. |
| Script cũ mong đợi 6 quán mẫu | Đã cập nhật `verify-live-api.mjs` để kiểm tra danh mục thật và trường mới. |
| Lệnh khởi động kèm Playwright bị chặn | Đã chuyển sang chạy riêng lệnh npm và Playwright CLI. Các bài kiểm tra trình duyệt đã chạy được. |
| Script kiểm thử toàn ứng dụng bị hỏng | Khi sửa `verify-application.mjs` để chuẩn bị tài khoản thử, mã tạo chuỗi scrypt bị chèn nhầm và nhiều đoạn code bị lặp. `node --check` báo `Unexpected identifier 'GET'`. Chưa sửa trong lượt viết tài liệu. |
| Gmail 535 | Đang chờ xác thực hợp lệ của tài khoản gửi. Xem mục 7. |
| Docker | Có Docker CLI nhưng lần kiểm tra không kết nối được Docker Desktop Linux Engine. Bộ lệnh npm đã chạy độc lập. |

**Cảnh báo về `npm run app:test-live`.** Lệnh này trỏ tới script đang lỗi cú pháp nêu trên. Không dùng kết quả cũ của script làm bằng chứng cho bản mới. Khi sửa cần loại khối lặp, phục hồi đoạn băm mật khẩu, kiểm tra cách tạo tài khoản thử và chạy trên database kiểm thử tách biệt. Script có thao tác ghi và dọn dữ liệu. `npm run db:test-live` là bài kiểm tra đọc riêng đã qua.

### 11.4. Tái hiện kiểm tra giao diện

Khởi động web và API trước. Chạy tại thư mục gốc để đường dẫn ảnh test hợp lệ.

~~~powershell
npx @playwright/cli open http://127.0.0.1:3001
npx @playwright/cli run-code --filename scripts/mvp-filter-check.js
npx @playwright/cli run-code --filename scripts/mvp-browser-check.js
npx @playwright/cli close
~~~

[Bài kiểm tra bộ lọc](scripts/mvp-filter-check.js) dùng dữ liệu đọc thực. [Bài kiểm tra luồng MVP](scripts/mvp-browser-check.js) giới hạn origin local, đọc các quán làm nền, chặn thao tác ghi và mô phỏng phản hồi. Kết quả trong trình duyệt không làm tăng số review thật. File JavaScript dùng cho Playwright CLI cần giữ đúng định dạng biểu thức hàm bất đồng bộ.

<a id="m12"></a>
## 12. Git, triển khai và báo cáo LaTeX

### 12.1. Git

- Máy có thư mục dự án chưa có commit trên `master`. Lúc kiểm tra ban đầu, `git remote` không liệt kê remote cấu hình sẵn.
- Tìm thấy [trg-ggiang/hust-foodMap](https://github.com/trg-ggiang/hust-foodMap) qua GitHub. Tại lúc kiểm tra, nhánh từ xa được liệt kê là `main`, đầu nhánh `badad96`.
- Đã fetch để đối chiếu. Sử dụng index riêng ở `.git/mvp-local.index` để tập hợp code, cấu trúc database, script và dữ liệu nguồn cần thiết mà không đưa toàn bộ file đang nằm trong thư mục vào commit.
- Tạo commit `77c69c5`, nhánh `feature/foodmap-mvp`, cha là `badad96`. Thông điệp commit là `Integrate FoodMap MVP with student verification, photo reviews, venue reports and alternatives`.
- Thống kê tại lúc tạo commit là 106 file thay đổi, 7.018 dòng thêm, 510 dòng xóa so với nhánh cha. Phần chênh lệch bao gồm cả các thay đổi sẵn có của bản GR2.
- Đã kiểm tra danh sách file staging, không đưa file môi trường thật, bản sao Postgres hay đầu ra tạm vào commit. Chỉ file mẫu môi trường được theo dõi.
- Chưa push, chưa tạo pull request và chưa merge vào GitHub. File tổng hợp hiện tại được tạo sau commit trên. Không nên suy ra nhánh Git đã chứa tài liệu này.

**Lưu ý trước khi chuyển nhánh.** Working tree hiện nằm ở `master` chưa có commit, nhiều file hiện là untracked. Tránh lệnh reset cưỡng bức, clean hoặc checkout ghi đè file. Có thể đọc nhánh đã lưu bằng các lệnh sau mà không đổi nội dung thư mục.

~~~powershell
git status -sb
git branch -av
git log -2 --oneline feature/foodmap-mvp
git show --stat 77c69c5
git diff --stat badad96 77c69c5
~~~

### 12.2. Triển khai

Đã áp dụng migration lên Supabase từ xa và chạy production build cục bộ. Chưa có máy chủ ứng dụng hoặc tên miền HTTPS đã nghiệm thu. Phiên chạy localhost phụ thuộc vào máy và tiến trình hiện hành. Không dùng link localhost như đường dẫn bàn giao cho giảng viên truy cập từ xa.

Khi có môi trường triển khai, cần thiết lập phiên bản Node phù hợp, URL nội bộ của API, kết nối backend hạn chế quyền, cấu hình Gmail, cookie bảo mật và origin web chính xác. Chạy build, kiểm tra route chính, proxy ảnh và API, thử tài khoản mới, sau đó nghiệm thu hai thiết bị. Chỉ chuyển thông tin quản trị database cho quá trình migration cần thiết.

### 12.3. PDF và nguồn LaTeX

| Sản phẩm | Vị trí |
|---|---|
| Báo cáo cuối kỳ ITSS | [HUST_FoodMap_Bao_cao_cuoi_ky_ITSS.pdf](output/pdf/HUST_FoodMap_Bao_cao_cuoi_ky_ITSS.pdf) |
| Báo cáo theo mẫu GR2 bằng LaTeX | [HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX.pdf](output/pdf/HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX.pdf) |
| ZIP mã nguồn | [HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX_source.zip](output/pdf/HUST_FoodMap_Bao_cao_theo_mau_GR2_LaTeX_source.zip) |
| Nội dung biên soạn | [Báo cáo cuối kỳ](doc/bao-cao-cuoi-ky.md) và [báo cáo theo mẫu GR2](doc/bao-cao-theo-mau-gr2.md) |
| Script tạo báo cáo | [generate-final-report.py](scripts/generate-final-report.py) và [generate-gr2-report.py](scripts/generate-gr2-report.py) |

Các lệnh đã khai báo trong package là `npm run report:pdf` và `npm run report:gr2`. File báo cáo cũ được kiểm tra về sự tồn tại. Chưa biên dịch lại và kiểm tra từng trang sau các thay đổi OTP, review và quyền quán. Trước khi nộp cần rà lại số liệu, hình minh họa, trạng thái SMTP và đường dẫn triển khai. Một số mô tả sẵn có trong [APP_READY.md](APP_READY.md) và [VERIFICATION.md](VERIFICATION.md) thuộc giai đoạn trước.

<a id="m13"></a>
## 13. Kịch bản demo và việc cần làm tiếp

### 13.1. Hai luồng demo theo sheet

**Luồng A — Đăng ký và chia sẻ đánh giá**

1. Mở trang chủ ở desktop và điện thoại. Chỉ ra danh sách, bản đồ, tìm kiếm và bộ lọc.
2. Mở đăng nhập. Dùng sai miền để kiểm tra cảnh báo rồi chuyển sang hộp thư sinh viên thuộc quyền kiểm soát của người kiểm thử.
3. Sau khi Gmail hoạt động, nhận OTP thật, nhập mã, tải lại trang và xác nhận phiên.
4. Đặt ngân sách 40.000đ, quỹ thời gian 60 phút. Mở quán, chỉ ra giá, giờ, số điện thoại hoặc trạng thái thiếu số, ước tính đi và về.
5. Chấm đủ bốn mục, viết nhận xét, tải ảnh có quyền sử dụng. Xem trước và đăng trên hệ thống thử nghiệm. Kiểm tra badge, ảnh, nội dung, trạng thái sau reload.
6. Đóng chi tiết, kiểm tra ngân sách và thời gian còn được giữ.

**Luồng B — Quán cập nhật độ đông và sinh viên đổi quán**

1. Trên môi trường thử nghiệm chuẩn bị hai quán trong cùng khoảng giá, ít nhất một quán đang mở. Phân công tài khoản quản lý đúng quán.
2. Tài khoản quản lý cập nhật quán thứ nhất thành Đông, quán thứ hai có báo cáo Vắng hoặc Bình thường. Chỉ dùng dữ liệu tình huống ở môi trường thử.
3. Sinh viên kiểm tra trạng thái, nguồn, giờ cập nhật và giờ mở cửa riêng. Chờ làm mới hoặc tải lại nếu đang ở thiết bị thứ hai.
4. Mở quán đông, chọn gợi ý thay thế và xác nhận quán phù hợp ngân sách, thời gian, đang mở và có báo cáo mới.
5. Thử ca không còn lựa chọn để chứng minh thông báo rỗng. Kiểm tra thêm quyền bị từ chối khi người phụ trách cố quản lý quán ngoài phạm vi.

### 13.2. Danh sách bàn giao còn mở

| Ưu tiên | Việc cần làm | Tiêu chí hoàn tất |
|---|---|---|
| P0 | Xử lý Gmail 535 | Xác thực SMTP thành công, hộp thư thật nhận mã, dùng mã tạo phiên và badge đúng. |
| P0 | Sửa script `verify-application.mjs` | Qua kiểm tra cú pháp, không còn khối lặp, kiểm tra tích hợp trên dữ liệu tách biệt, không phát thư đến người ngoài. |
| P0 | Chốt nhánh và triển khai ứng dụng | Rà diff, chọn nơi triển khai, push và tích hợp theo quy trình nhóm, có URL HTTPS truy cập từ thiết bị khác. |
| P0 | Nghiệm thu mobile | Có kiểm tra bàn phím thật, thao tác đăng ảnh và quay về danh sách giữ bộ lọc. |
| P1 | Bổ sung hồ sơ công khai | Xác minh 13 số điện thoại còn thiếu, 2 lịch mở cửa và 1 khoảng giá. Không điền số giả. |
| P1 | Xử lý nguồn chờ | Đối chiếu 51 dòng file nhập và 4 nguồn khác. Xác định tọa độ, ảnh, giá, giờ, khả năng trùng và trạng thái từng dòng. |
| P1 | Phân công và kiểm tra độ đông | Xác nhận đúng tài khoản được giao, kiểm thử trên hai thiết bị và kiểm tra sau khi báo cáo hết hiệu lực. |
| P1 | Chốt tài liệu thuyết trình | Cập nhật ảnh, sơ đồ, số liệu thật, link chạy và phân biệt demo với dữ liệu thật trong PDF. |

<a id="m14"></a>
## 14. Phụ lục dữ liệu quán và API

### A. Danh mục 13 quán đối chiếu

Tên và địa chỉ dưới đây lấy từ [data/real-restaurants.json](data/real-restaurants.json) trong dự án. Số lượng được đối chiếu với view công khai. Địa chỉ phản ánh nguồn lưu trong dự án, chưa xác minh lại ngoài thực địa.

| STT | Tên quán | Địa chỉ |
|---:|---|---|
| 1 | Cơm Thố Bách Khoa - Tạ Quang Bửu | 111 K2 Ngõ 48 Tạ Quang Bửu, P. Bách Khoa |
| 2 | Cô Khanh - Bún Cá | 101A K3 Bách Khoa, Ngõ 48 Tạ Quang Bửu |
| 3 | Nhà Ăn Bách Khoa | 3B Tạ Quang Bửu,Bách Khoa,Hai Bà Trưng,Hà Nội |
| 4 | Bánh Mì Như Ý - Trần Đại Nghĩa | 222 Trần Đại Nghĩa, P. Đồng Tâm |
| 5 | Bún Cá Thái Bình - Tạ Quang Bửu | 27 Kiot 11 Tạ Quang Bửu, P. Bách Khoa |
| 6 | Phúc Long Trần Đại Nghĩa | 69 Trần Đại Nghĩa, P. Bách Khoa |
| 7 | Cháo Bách Khoa - Lê Thanh Nghị | Đối Diện Ngõ 17 Lê Thanh Nghị |
| 8 | Cháo Sườn Bách Khoa - Tạ Quang Bửu | Ngõ 17 Tạ Quang Bửu |
| 9 | Quán Cơm 76 - Ngõ Tự Do | 76 Ngõ Tự Do, Trần Đại Nghĩa, P. Đồng Tâm |
| 10 | Cơm Sinh Viên 78 - Ngõ Tự Do | 78 Ngõ Tự Do, Trần Đại Nghĩa, P. Đồng Tâm |
| 11 | Huy Go Cook - Cơm Hàn Quốc | 257 Phố Trần Đại Nghĩa, P. Đồng Tâm |
| 12 | Dakgalbi - Tiệm Gà Rán Hàn Quốc - Trần Đại Nghĩa | 259 P. Trần Đại Nghĩa, P.Đồng Tâm |
| 13 | Mukbang - Đồ Ăn Hàn Quốc - Trần Đại Nghĩa | 239 Trần Đại Nghĩa, P. Đồng Tâm |

### B. Toàn bộ 54 dòng đã nhập

Tên, địa chỉ, khu vực và món ăn lấy từ bảng lưu bản gốc Excel/CSV theo STT. Cột cuối dùng thông tin liên kết trong database. Các URL và dữ liệu nhị phân không được nhúng lại để tránh làm file khó đọc. Có thể tra bản gốc qua `row_number`, `batch_key` và `map_url` trong bảng nhập. Trạng thái chờ có nghĩa là đã lưu nguồn, chưa gắn với hồ sơ quán.

| STT | Tên nguồn | Địa chỉ nguồn | Khu vực | Món ăn | Liên kết |
|---:|---|---|---|---|---|
| 1 | Mỳ chua cay Bách Khoa | 1 ngõ 27 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Mỳ chua cay | Chờ bổ sung |
| 2 | Tiệm chay HaNa | 113 nhà A1, ngõ 27 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Món chay | Chờ bổ sung |
| 3 | Bún cá chấm giòn | Ki-ốt 11, cạnh ngõ 27 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Bún cá | Chờ bổ sung |
| 4 | Bánh mì Tuấn Mai | K3B Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Bánh mì chảo | Chờ bổ sung |
| 5 | Hải Quẩy | 109 E7 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Quẩy nóng | Chờ bổ sung |
| 6 | Chè tự chọn 10K | 34 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Chè tự chọn | Chờ bổ sung |
| 7 | Cơm thố Bách Khoa | 111 K2, ngõ 48 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Cơm thố | Đã liên kết |
| 8 | Ốc Mèo Mun | 108 K6B, ngõ 48 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Ốc và hải sản | Chờ bổ sung |
| 9 | Mr Tom American | 108 K5, ngõ 48 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Hải sản Cajun | Chờ bổ sung |
| 10 | Ngọc Thạch Quán | 107 K6A, ngõ 48 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Chè và caramen | Chờ bổ sung |
| 11 | Cơm tấm Nam Phương | 111 E5 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Cơm tấm Sài Gòn | Chờ bổ sung |
| 12 | Vua Gà Tươi Đủ Món | 112 E5 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Các món gà | Chờ bổ sung |
| 13 | Lẩu gà lá é Thắng Béo | 111 E7 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Lẩu gà lá é | Chờ bổ sung |
| 14 | Bánh mì nướng muối ớt B5 | KTX B5, đối diện 3 Tạ Quang Bửu, Hà Nội | Tạ Quang Bửu | Bánh mì nướng | Chờ bổ sung |
| 15 | Hoa quả dầm 36 – Quán Dream | 16 ngõ 36 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Hoa quả dầm | Chờ bổ sung |
| 16 | Chick Garden | 40 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Chè, súp và đồ ăn vặt | Chờ bổ sung |
| 17 | Katy Lauly | 62 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Lẩu ly và đồ ăn vặt | Chờ bổ sung |
| 18 | Tiệm bánh ITT | 66 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Bánh ngọt | Chờ bổ sung |
| 19 | Popeyes | 104 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Gà rán | Chờ bổ sung |
| 20 | Lẩu Bee Phạm | 106 E3 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Lẩu | Chờ bổ sung |
| 21 | Kingkong Buffet | 108 E3 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Buffet lẩu nướng | Chờ bổ sung |
| 22 | Bún bò Minh Béo Đà Lạt | 110 E3 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Bún bò và hủ tiếu | Chờ bổ sung |
| 23 | Lotteria | 138 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Gà rán và burger | Chờ bổ sung |
| 24 | KFC | 170 Lê Thanh Nghị, Hà Nội | Lê Thanh Nghị | Gà rán | Chờ bổ sung |
| 25 | Paris Gâteaux | 2A Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bánh mì và bánh ngọt | Chờ bổ sung |
| 26 | Nama Sushi | 12 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Sushi và sashimi | Chờ bổ sung |
| 27 | KOMBO | 46 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Cơm niêu Singapore | Chờ bổ sung |
| 28 | Anh Hòa Bakery | 48 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bánh ngọt | Chờ bổ sung |
| 29 | Chewy Junior | 64 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bánh su kem | Chờ bổ sung |
| 30 | Mì cay Seoul | 91 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Mì cay Hàn Quốc | Chờ bổ sung |
| 31 | Bánh mì Vợ Ong Vàng | 96 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bánh mì | Chờ bổ sung |
| 32 | Umai29 | 129 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Cơm thịt nướng Nhật Bản | Chờ bổ sung |
| 33 | Maru Korean Food | 133 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Món Hàn Quốc | Chờ bổ sung |
| 34 | Lẩu Wang | 134 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Buffet lẩu | Chờ bổ sung |
| 35 | Gà tươi Mạnh Hoạch | 171 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Các món gà | Chờ bổ sung |
| 36 | Bún riêu Huyền Anh | 179 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bún riêu tóp mỡ | Chờ bổ sung |
| 37 | Quán Thương Béo | 7 ngõ 183 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Cháo canh và bánh bèo | Chờ bổ sung |
| 38 | Bếp Cô Nụ | 26 ngõ 183 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Bánh mì chảo | Chờ bổ sung |
| 39 | Bánh mì Chú Tiểu | 43 ngõ Tự Do, Hà Nội | Ngõ Tự Do | Bánh mì nướng muối ớt | Chờ bổ sung |
| 40 | Cơm tấm Bếp Nhà | 104 Y9, ngõ Tự Do, Hà Nội | Ngõ Tự Do | Cơm tấm | Chờ bổ sung |
| 41 | Aladdin Food | 106B Y9, ngõ Tự Do, Hà Nội | Ngõ Tự Do | Bánh mì chảo và bít tết | Chờ bổ sung |
| 42 | Tiệm Dũng Béo | 108 Y9, tập thể ĐH Kinh tế Quốc dân, Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Nem nướng Nha Trang | Chờ bổ sung |
| 43 | Guu Chicken | 107A, tổ 75, ngõ 213 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Cơm gà và gà rán | Chờ bổ sung |
| 44 | Phúc Vịt | 227 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Các món vịt | Chờ bổ sung |
| 45 | Ô BBQ | 241 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Cơm sườn Phố Cổ | Chờ bổ sung |
| 46 | Huy Go Cook | 257 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Món Hàn Quốc | Đã liên kết |
| 47 | Dakgalbi | 259 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Gà rán Hàn Quốc | Đã liên kết |
| 48 | Nhà hàng Thiên Ân | 305 Trần Đại Nghĩa, Hà Nội | Trần Đại Nghĩa | Các món gà | Chờ bổ sung |
| 49 | Bún bò Huế Thu Thùy | 18 Đại Cồ Việt, Hà Nội | Đại Cồ Việt | Bún bò Huế | Chờ bổ sung |
| 50 | Bánh xèo Hạnh Mai | 77 Đại Cồ Việt, Hà Nội | Đại Cồ Việt | Bánh xèo | Chờ bổ sung |
| 51 | Nhắng Nướng | 85 Đại Cồ Việt, Hà Nội | Đại Cồ Việt | Nướng tại bàn | Chờ bổ sung |
| 52 | DamBam BBQ | 97 Đại Cồ Việt, Hà Nội | Đại Cồ Việt | Thịt nướng Hàn Quốc | Chờ bổ sung |
| 53 | Lẩu dê Nhất Ly | 78 Giải Phóng, Hà Nội | Giải Phóng | Lẩu dê | Chờ bổ sung |
| 54 | Nem nướng Tâm Việt | 44 ngõ 205 Giải Phóng, Hà Nội | Giải Phóng | Nem nướng Nha Trang | Chờ bổ sung |

### C. Các endpoint chính

Tất cả đường dẫn dưới đây có tiền tố `/api`. Trình duyệt gọi cùng origin qua proxy. Các thao tác yêu cầu phiên được kiểm tra từ cookie.

| Phương thức | Đường dẫn | Mục đích |
|---|---|---|
| GET | `/restaurants` | Danh mục, truy vấn và thông tin nguồn |
| GET | `/restaurants/:id` | Chi tiết theo mã quán |
| GET | `/restaurants/:id/reviews` | Review công khai của quán |
| GET | `/review-photos/:id` | Ảnh của review được phép hiển thị |
| GET | `/restaurant-photos/:id` | Ảnh quán tải lên qua hệ thống |
| POST | `/auth/register` | Bắt đầu đăng ký hoặc yêu cầu gửi lại sau thời gian chờ |
| POST | `/auth/verify` | Xác minh challenge và OTP |
| POST | `/auth/login` | Đăng nhập |
| GET | `/auth/session` | Đọc phiên và dữ liệu tài khoản |
| POST | `/auth/logout` | Thu hồi phiên |
| PUT, DELETE | `/me/saved/:id` | Lưu hoặc bỏ lưu quán |
| PUT | `/me/reviews/:id` | Tạo hoặc sửa đánh giá theo mã quán |
| PUT | `/me/crowd/:id` | Gửi báo cáo độ đông cộng đồng |
| GET | `/me/venues` | Quán được phân công quản lý độ đông |
| PUT | `/admin/crowd/:id` | Cập nhật độ đông với quyền quản lý |
| GET, POST | `/admin/restaurants` | Đọc thư viện và lưu quán hoặc nguồn nháp |
| PUT, DELETE | `/me/plan` | Lập, đổi hoặc hủy kế hoạch |
| POST | `/me/plan/checkin` | Ghi nhận đã đến quán |

### D. Cách sử dụng tài liệu

Nếu bàn giao cho người phát triển tiếp, bắt đầu từ mục 3, 4, 7, 11 và 12. Nếu chuẩn bị thuyết trình, ưu tiên mục 5, 10 và 13. Nếu bổ sung quán, đối chiếu mục 8 và phụ lục B. Khi chia sẻ tài liệu ra ngoài, lưu ý các liên kết cục bộ phụ thuộc cây thư mục của dự án. Tài liệu không chứa giá trị mật khẩu, URL kết nối Postgres, token phiên hay mã OTP thật.
