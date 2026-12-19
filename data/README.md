# Dữ liệu HUST FoodMap

Địa chỉ quán được lưu trực tiếp trong `real-restaurants.json` và trong danh mục PostgreSQL. Khi sửa quán đang phục vụ, cập nhật địa chỉ và tọa độ qua trang quản trị. Các URL Foody còn trong dữ liệu cũ phục vụ việc truy xuất nguồn tư liệu. API dùng địa chỉ đã lưu để hiển thị danh mục.

- `catalog.json`: snapshot catalog công khai đọc từ Supabase bằng login giới hạn quyền; giữ `source: sample`, không tạo review/plan giả.
- `source-records.json`: 4 bản ghi nguồn từ seed; chưa tự ánh xạ sang quán đã xác minh.
- `manifest.json`: số lượng, thời điểm xuất và checksum 5 migration.
- `foodmap-fresh-install.sql`: schema + seed cho một database trống. Không chạy lên schema ứng dụng đã triển khai; dùng migration runner cho cập nhật.
- `foodmap-local-postgres.tar.gz`: snapshot database PostgreSQL/PGlite cục bộ được tái tạo từ schema + seed; không chứa credential và **không phải backup toàn bộ Supabase**.

Chạy offline bằng `CATALOG_SOURCE=local`; backend đọc `data/catalog.json`, không mở kết nối cloud. Có thể đặt `DATA_DIR` nếu dùng vị trí khác. API local chỉ đọc, không cập nhật JSON hoặc database này qua các endpoint ghi chưa tồn tại.

`npm run db:export` cập nhật `catalog.json`, `source-records.json` và `manifest.json`. Các tệp SQL và archive ở trên là hiện vật demo cũ được giữ để tham khảo.
