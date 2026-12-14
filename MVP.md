# HUST FoodMap · Chạy thử và nghiệm thu

## Cấu hình

Dùng Node 22.12 trở lên và npm ci tại thư mục gốc. Lưu thông tin riêng trong apps/api/.env theo apps/api/.env.example. Khi nâng cấp database đã chạy migration 001–013, dùng lệnh sau với kết nối quản trị trên máy triển khai.

```sh
node scripts/deploy-app.mjs --migrations-only
npm run typecheck
npm test
npm run db:test-normalization
npm run build
npm run start
```

Web chạy ở http://localhost:3001 và NestJS ở http://127.0.0.1:3000. Khi triển khai trên một máy chủ, đặt proxy HTTPS phía trước cổng 3001. Giữ cổng API nội bộ. Đặt COOKIE_SECURE=true, CORS_ORIGINS bằng origin HTTPS của web, CATALOG_SOURCE=database và DATABASE_URL của tài khoản backend. Chỉ dùng DIRECT_URL cho tác vụ quản trị. Không chuyển file .env, bản sao database hay thông tin Gmail vào Git.

### Gmail

Đặt GMAIL_USER là địa chỉ Gmail gửi thư và GMAIL_APP_PASSWORD là mật khẩu ứng dụng của Google trong môi trường API. Khởi động lại API. Khi thiếu cấu hình, đăng ký mới sẽ báo lỗi. Tài khoản có sẵn vẫn đăng nhập được. Việc đăng nhập không tự cấp nhãn xác minh.

Đăng ký bằng hộp thư @sis.hust.edu.vn do người kiểm thử sở hữu. Mã có hiệu lực 10 phút, cho phép 5 lần thử và gửi lại sau 60 giây. Đăng ký chỉ tạo tài khoản sau khi mã đúng. Không cung cấp mã hoặc mật khẩu trong báo cáo.

### Quản lý độ đông

Quản trị viên có thể chọn mức độ đông ngay trong /admin. Để chỉ cho phép một tài khoản đã xác minh cập nhật một quán, dùng mã quán lấy từ tham số restaurant trên URL trang chi tiết. Thay EMAIL và SLUG bằng giá trị tương ứng.

```sh
node --env-file=apps/api/.env scripts/venue-staff.mjs grant EMAIL SLUG
node --env-file=apps/api/.env scripts/venue-staff.mjs revoke EMAIL SLUG
```

Người được phân công mở Tài khoản, chọn mức độ đông bên dưới tên quán. Báo cáo mới nhất hiển thị trong hai giờ. Máy khác làm mới sau tối đa khoảng 30 giây khi tab đang hiển thị và kết nối bình thường.

## Kịch bản demo

1. Trong /admin kiểm tra ảnh, nguồn, khoảng giá, giờ mở cửa và số điện thoại thật. Nếu chưa xác nhận số, để trống.
2. Tạo tài khoản sinh viên, nhập OTP, kiểm tra phiên sau khi tải lại.
3. Chọn ngân sách 40.000đ và 60 phút. Mở quán, kiểm tra giờ, số điện thoại và ước tính thời gian. Đóng chi tiết và kiểm tra lại cả hai bộ lọc.
4. Chấm điểm tổng thể, hương vị, khẩu phần và giá cả. Chọn một ảnh được phép sử dụng, xem trước, đăng rồi kiểm tra nhãn HUST, nội dung và ảnh.
5. Trên môi trường thử nghiệm, chọn quán đang đông hoặc đóng và một quán đang mở có báo cáo vắng hoặc bình thường trong cùng ngân sách. Mở gợi ý, đổi quán và kiểm tra lại điều kiện lọc. Không tạo báo cáo giả trên hệ thống thật.
6. Kiểm tra trên điện thoại thật khi mở bàn phím, màn hình nhỏ và desktop. Chạy lại với đường dẫn HTTPS sau khi deploy.

## Kiểm thử lặp lại

Dùng npm run db:test-live để đọc danh mục qua API local. npm run db:test-normalization kiểm tra migration trên PGlite tạm. npm test dùng hộp thư mô phỏng cho OTP. Hai bài Playwright sau chạy trên web local. Bài đầu dùng dữ liệu thật ở chế độ chỉ đọc. Bài thứ hai mô phỏng phản hồi đăng ký, review và trạng thái quán trong trình duyệt.

```sh
npx @playwright/cli open http://127.0.0.1:3001
npx @playwright/cli run-code --filename scripts/mvp-filter-check.js
npx @playwright/cli run-code --filename scripts/mvp-browser-check.js
npx @playwright/cli close
```


## Kiểm tra sau tích hợp ngày 14/12/2026

- Chạy `npm run mail:check` để xác thực Gmail mà không gửi thư. Đọc cấu hình từ môi trường hoặc `apps/api/.env`. Cần thử hộp thư sinh viên do nhóm kiểm soát để xác nhận thư đến.
- Chạy `npm run app:test` để dựng API trên cổng ngẫu nhiên, dùng PostgreSQL trong bộ nhớ và giả lập thư OTP. Lệnh cũ `npm run app:test-live` cũng chạy bài cô lập này. Không cần DIRECT_URL hay máy chủ đang chạy.
- Dùng `node --env-file=apps/api/.env scripts/catalog-audit.mjs` trên máy quản trị để xuất danh sách thiếu dữ liệu và nguồn chờ vào `output/catalog-audit.json`. Script dùng transaction chỉ đọc. Không cung cấp DIRECT_URL cho web.
- Khi chạy song song, giữ GR2 ở cổng 3000 và 3001. Trong bản thường, đặt `PORT=3100` ở `apps/api/.env` và `API_INTERNAL_URL=http://127.0.0.1:3100` ở `apps/web/.env.local` trước khi chạy `npm run build`, rồi chạy `npm run start:local`. Mở http://127.0.0.1:3101. Để kiểm tra API này trong PowerShell, chạy `$env:PORT=3100` rồi `npm run db:test-live`. Dùng hồ sơ trình duyệt riêng nếu cần thử hai tài khoản vì cookie có thể dùng chung giữa các cổng.
- Trước khi triển khai, xác nhận OTP thật, kiểm tra bàn phím và chọn ảnh trên điện thoại, phân công đúng nhân viên và thử hai thiết bị. Chưa có URL HTTPS công khai.
