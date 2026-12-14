# Database và catalog PostgreSQL

Schema hoàn chỉnh trong phạm vi dữ liệu giai đoạn 1 gồm **30 bảng nghiệp vụ, 8 view**, chưa tính bảng ledger `foodmap_meta.applied_migrations`. API đọc catalog đã có; API auth/review/plan/admin ghi chưa được triển khai. Không nhầm schema hỗ trợ chức năng với chức năng end-to-end đã có.

## Trạng thái Supabase

Đã triển khai thành công vào project Supabase người dùng chỉ định, áp đủ5 migration:30 bảng,6quán,13món,4bản ghi nguồn. Evidence `output/database/supabase-deployment.json`, `supabase-runtime.json` và `live-api.json` xác nhận RLS, credential runtime chỉ đọc, TLS/hostname và10 kiểm tra HTTP thực tế. Credential nằm trong `apps/api/.env`, không đưa vào báo cáo/data.

## Kiểm thử đã có

- `npm run db:validate`: 45 kiểm tra nghiệp vụ gốc + 50 kiểm tra deployment/security.
- `npm run build -w @hust-foodmap/api` rồi `node database/validate-catalog-api.mjs`: 12 kiểm tra HTTP NestJS → service → repository → SQL chạy trên PostgreSQL tạm.
- `npm test`: 9 kiểm tra API/repository, gồm chế độ snapshot local.
- `node scripts/verify-local-api.mjs`:4 kiểm tra HTTP offline, không cấu hình DB URL.
- Typecheck và build production đạt; Next.js được vá lên 16.4.6; audit cuối không báo lỗ hổng. Chi tiết có tại `output/database/final-checks.json`.

PGlite đã được khai báo trong npm workspace; chỉ cần npm install. Kiểm thử tạm không thay kiểm tra transport/TLS Supabase hoặc tải nhiều kết nối; các evidence remote được lưu riêng.

## Quy trình

1. Cấu hình `DIRECT_URL` (migration, session/direct) và `DATABASE_URL` (runtime) trong `apps/api/.env`. Không commit secret.
2. Chạy `npm run db:plan` để xem schema đang có. Backup/snapshot phù hợp trước khi áp vào DB có dữ liệu quan trọng.
3. Chạy `npm run db:deploy`. Runner dùng advisory lock, checksum SHA-256 và transaction cho từng migration + ledger.
4. `npm run db:verify` kiểm tra 30 bảng đều RLS, catalog và reader không có quyền private/write. Evidence remote lưu `output/database/supabase-deployment.json`.
5. `npm run db:reader` tạo login mới `foodmap_backend` kế thừa `foodmap_catalog_reader`, kiểm tra kết nối/quyền, rồi lưu runtime URL cục bộ mà không in mật khẩu. Không tự xoay credential nếu role đã tồn tại. Bước này cần quyền quản trị role.
6. Khởi động API và kiểm tra catalog HTTP bằng runtime credential. `/api/health` chỉ liveness, không phải readiness DB.

Runner bảo toàn bảng nguồn đã nhập riêng sau khi đối chiếu cột và constraint. Nếu phát hiện application schema không có ledger, hoặc cấu trúc không khớp, nó dừng để đối chiếu; không DROP/TRUNCATE/reset. Không chỉnh file migration đã áp: tạo migration mới.

## Đường đọc và quyền

Toàn bộ bảng `foodmap` bật RLS, không có policy mở dữ liệu user. Browser không truy cập trực tiếp schema này. Role reader chỉ USAGE schema và SELECT `api_restaurant_catalog`, không đọc users/token/phiên/review gốc, không ghi menu.

View owner-executed với security_barrier cố ý thu hẹp payload công khai; owner đọc base tables thay reader. Không expose view/schema cho anon/authenticated hoặc thêm field riêng vào payload mà không đánh giá lại. Đây là đường đọc private qua NestJS, không phải Supabase client authorization đã triển khai.

`DATABASE_URL` khiến API dùng DB mặc định; `CATALOG_SOURCE=sample` chọn fixture, `CATALOG_SOURCE=local` đọc `data/catalog.json` offline. `CATALOG_SOURCE=database` không có URL làm cấu hình lỗi. Query thất bại trả503 chung, không lộ SQL/credential và không âm thầm dùng fixture. Pool tối đa5 mỗi instance, connection/statement timeout8 giây, idle timeout30 giây.

## Dữ liệu

Seed gồm6 quán/13món từ fixture, source=sample, không seed sao/review/plan giả. Technical seed owner có sentinel không đăng nhập, email .invalid và chưa xác minh; không phải tài khoản admin dùng được. Nguồn gồm4 bản ghi đã lưu trong repository; không tự ánh xạ vào quán thật, không tự gắn verified. `restaurant_id` nullable cho tới khi được xác minh.

`npm run db:export` xuất catalog công khai, manifest, bản ghi nguồn, SQL khởi tạo và database PGlite bền vững trong `data/`. Archive seed local không phải full backup Supabase; không chứa dữ liệu tài khoản riêng hoặc credential. Xem `data/README.md`.

Contract cũ dùng số cho walk/wait/rating. DB đặt0 khi chưa có dữ liệu tương ứng và crowd=NULL. Không dùng các placeholder thời gian để cam kết thời gian đi/chờ thực tế. Cần nâng contract sang nullable hoặc tính đúng từ vị trí/tuyến trước khi phát hành.

## Báo cáo cuối kỳ

Nguồn nội dung: `doc/bao-cao-cuoi-ky.md`; đặc tả UC: `scripts/report_usecases.py`; thông tin bìa: `doc/report-metadata.json`.

`npm run report:pdf` xuất `output/pdf/HUST_FoodMap_Bao_cao_cuoi_ky_ITSS.pdf`. `python scripts/qa-report.py` render mọi trang để kiểm tra bố cục. Bằng chứng test/cloud được đọc khi xuất, không tự khẳng định cloud đã hoàn thành nếu thiếu evidence.


## Mô hình dữ liệu sau chuẩn hóa

Schema hiện hành gồm 30 bảng nghiệp vụ và 8 view sau migration 010. Giờ mở cửa và nhóm món của quán được tách thành restaurant_opening_intervals và restaurant_food_groups. favorite_dishes chỉ lưu khóa danh sách và món; trigger bảo đảm cùng quán. Người yêu cầu xét lại được suy ra từ chủ đánh giá. visit_plans giữ snapshot lịch sử nhưng không lưu expires_at; hàm plan_expires_at tính hạn khi đọc. Hành động kiểm duyệt tách thông tin chung, liên kết báo cáo và đích trực tiếp. Giá công bố và thời điểm kiểm tra được đọc từ bản ghi nguồn qua FK. Các phụ thuộc dư đã xác định được phân rã; với tập phụ thuộc nghiệp vụ hiện hành, mô hình dữ liệu gốc phù hợp 3NF. View có thể tổng hợp JSON và số liệu để phục vụ API.

Đặc tả hiện hành: `doc/schema-design.md` và `doc/database-3nf.md`. Áp dụng bằng `node scripts/migrate-normalization.mjs --apply`; kiểm tra trước bằng `--check`. Bộ nhập dữ liệu sử dụng các bảng con và ghi nguồn trước khi liên kết nhà hàng.
