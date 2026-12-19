# Chạy FoodMap với Supabase

## Trên máy hiện tại

Đã cấu hình kết nối riêng trong `apps/api/.env`. Không chép đè, không đưa file này vào Git. Từ thư mục `hust_foodmap`:

```powershell
npm run build
npm start
```

Mở http://localhost:3001. Đăng ký tại http://localhost:3001/dang-nhap rồi dùng ngay. Development: `npm run dev`, mở http://localhost:5173. API mặc định nghe cổng 3000, chỉ trên loopback; Next.js chuyển tiếp các request `/api`. Web nghe trên `0.0.0.0`, nên điện thoại cùng mạng có thể mở `http://<IPv4-của-máy>:3001` khi firewall cho phép. Geolocation trên điện thoại cần HTTPS; nếu chưa có, dùng các điểm xuất phát trong trường và liên kết Google Maps.

## Các chức năng hiện có

- Khám phá, tìm không dấu, nhóm món, ngân sách, thời gian, điểm số, giờ mở cửa, sắp xếp và tìm trong vùng bản đồ.
- Đăng ký, đăng nhập, đăng xuất. Cookie HttpOnly, SameSite=Lax; token chỉ lưu dạng hash ở DB. Mật khẩu dùng scrypt. Tài khoản không được đánh dấu xác minh email giả.
- Lưu/bỏ lưu quán và xem lại sau tải trang hoặc đăng nhập trên thiết bị khác.
- Chấm điểm, sửa điểm có lịch sử, viết nhận xét và đọc nhận xét công khai. Không công khai email.
- Tạo/sửa/hủy một kế hoạch đang hoạt động, số người và giờ đến được kiểm tra ở DB. Hết hạn sau thời lượng ghé hoặc giờ đóng cửa. Đánh dấu đã đến là khai báo của người dùng, không xác minh GPS và không phải đặt bàn.
- Báo Vắng/Vừa/Đông, cập nhật báo cáo gần nhất và tự bỏ hiệu lực sau 2 giờ.
- Bản đồ đường phố, nền sáng/tối, vị trí, zoom, chọn quán, xem tuyến A* cục bộ và mở chỉ đường Google Maps.
- Điện thoại: mở thẳng danh sách, tìm và lọc ngay trên cùng màn hình. Chạm quán để mở chi tiết, hoặc bấm Xem bản đồ. Khi quay về danh sách, bộ lọc và vị trí cuộn được giữ. Desktop giữ sidebar và map đồng thời.

## Dữ liệu thực tế và giới hạn

13 địa điểm từ các trang công khai. `data/real-restaurants.json` lưu tên, địa chỉ, tọa độ, khoảng giá, nguồn ảnh và thời điểm đối chiếu. Huy Go Cook chưa có giờ phục vụ tại chỗ nhất quán giữa các nguồn. Mukbang chưa có khoảng giá đối chiếu được. Khoảng giá hiển thị theo listing. Khi thiếu thực đơn hoặc đánh giá, ứng dụng ghi rõ trạng thái dữ liệu và cung cấp liên kết nguồn.

Không cấu hình SMTP nên chưa có xác minh email hay khôi phục mật khẩu qua email. Không có hệ thống đặt bàn hoặc thanh toán. Dữ liệu hoạt động cập nhật bằng polling 30 giây, không dùng WebSocket. Tuyến A* chỉ dùng trong phạm vi mạng đường HUST; liên kết Google Maps vẫn có ở từng quán. Khi triển khai public HTTPS, bật `COOKIE_SECURE=true` và đặt `CORS_ORIGINS` theo domain thực tế.

## Triển khai database trên project mới

Đặt `DIRECT_URL` của tài khoản migration trong file riêng, TLS kiểm chứng CA. `DATABASE_URL` sử dụng role runtime ít quyền do script tạo, không dùng tài khoản postgres cho ứng dụng.

```powershell
npm run db:deploy
npm run db:reader
# Danh mục địa chỉ được lưu trong data/real-restaurants.json.
npm run app:deploy
npm run db:export
```

Migration 006-009 bổ sung API chức năng, nguồn/giờ theo nhiều khoảng, dữ liệu nhận xét công khai và báo độ đông. Kế hoạch không kéo dài qua giờ nghỉ giữa hai ca. 26 bảng đều bật RLS. Runtime chỉ đọc các view công khai và gọi các hàm đã cấp quyền. Các hàm ghi xác định chủ sở hữu từ session hash, không nhận user_id do browser gửi.

`data/catalog.json` là snapshot công khai, không chứa dữ liệu tài khoản. Các file `foodmap-fresh-install.sql` và `foodmap-local-postgres.tar.gz` là hiện vật demo cũ phục vụ báo cáo trước đây, không dùng để khởi tạo bản ứng dụng hiện tại. Không tự nhập lịch sử localStorage demo vào tài khoản thật.

## Kiểm chứng

```powershell
npm run typecheck
npm test
npm run build
npm run app:test-live
```

`app:test-live` dùng hai tài khoản kiểm thử riêng; kiểm tra lưu dữ liệu, lịch sử review, độ đông, kế hoạch, logout, CSRF, dữ liệu riêng giữa hai tài khoản và quyền runtime. Sau đó thu hồi session, vô hiệu hóa mật khẩu và ẩn review thử. Kết quả ở `output/application/live-checks.json`. Ảnh kiểm tra giao diện trong `output/playwright/app-*.png`.
# Database chuẩn hóa hiện hành

Schema Supabase đã áp dụng migration 010 và 011: 30 bảng, 8 view. Bốn bảng mới tách giờ mở cửa, nhóm món và liên kết kiểm duyệt; hạn kế hoạch được tính bằng hàm thay vì lưu cột dẫn xuất. API giữ hợp đồng phản hồi hiện có.

- Đặc tả: `doc/schema-design.md`, `doc/database-3nf.md`.
- Cài mới: `npm run db:deploy`, sau đó `npm run app:deploy`.
- Kiểm tra: `npm run db:test-normalization`, `npm run db:verify`, `npm run app:test-live` khi ứng dụng đang chạy.
- Bằng chứng bảo toàn dữ liệu: `output/database/normalization-deployment.json`.
