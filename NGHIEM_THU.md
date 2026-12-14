# Nghiệm thu 15 nhiệm vụ HUST FoodMap

Đối chiếu Bảng 2 ngày 14/12/2026. Kết quả cục bộ thuộc bản thường. Cổng 3101 dùng Supabase, cổng 3201 dùng PGlite trong bộ nhớ. Ảnh và báo cáo thử không được ghi vào danh mục thật.

| Task | Đã kiểm tra | Phần còn mở |
|---|---|---|
| 1 | Next.js, NestJS, hợp đồng dùng chung, trang chủ, đăng nhập và quản trị build được. | — |
| 2 | Schema qua migration 015. API trả 13 quán có ảnh, vượt mốc tối thiểu 8. | 13 quán thiếu số, 2 thiếu giờ, 1 thiếu giá. Chỉ điền khi có nguồn xác nhận. |
| 3 | Từ chối sai miền. Thử đăng ký, OTP, chống dùng lại mã và tạo tài khoản trong PGlite. Gmail chấp nhận xác thực SMTP. | Cần xác nhận thư đến hộp thư sinh viên thật. |
| 4 | Đã thử biểu mẫu, cookie phiên, tải lại và nhãn Email HUST đã xác minh. | Kiểm tra lại với mã nhận qua email thật. |
| 5 | API lưu và đọc điểm, lịch sử sửa, ảnh WebP và nhãn xác minh. Không lộ email qua danh sách đánh giá. | — |
| 6 | Kiểm tra chọn ảnh, xem trước, chấm điểm, đăng, hiển thị ngay và giải mã ảnh trong trình duyệt. | — |
| 7 | API nhận Đông, Bình thường, Vắng và từ chối mức lạ. Tương thích giá trị Vừa trong DB cũ. Mốc hết hạn là 2 giờ. | — |
| 8 | Hai phiên trình duyệt thử cập nhật một chạm, nguồn quản lý và thời gian Việt Nam tách khỏi lịch mở cửa. | — |
| 9 | Chi tiết có liên kết tel: đúng số và ẩn nút khi thiếu số. | Chưa mở trình gọi trên điện thoại thật. Không gọi số minh họa. |
| 10 | Tổng phút gồm đi, về, ăn 15 phút, dự phòng 5 phút và chờ nếu biết. Đã kiểm tra vượt ngân sách, thiếu giá, quá thời gian. | — |
| 11 | Có ghi chú chưa tính chờ, chi tiết thời gian và kết quả trống. Bộ lọc 40.000đ, 60 phút giữ nguyên tại 320px và 1366px. | — |
| 12 | Loại quán đóng, đông, báo cáo quá hạn, không rõ giá, quá ngân sách hoặc thời gian. Thử cả trường hợp không còn lựa chọn. | — |
| 13 | 11 bài API, 32 kiểm tra tích hợp, kiểm tra SQL và 3 kịch bản trình duyệt. Đã kiểm tra lại hai lỗi của nhóm bên dưới. | Thử bàn phím thật, liên kết gọi và OTP thật. |
| 14 | Đã tích hợp mã nguồn và chuẩn bị Dockerfile. | Cần môi trường chạy, cấu hình bí mật trên máy chủ, URL công khai và kiểm tra từ bên ngoài. |
| 15 | Có ba quán, ảnh, số minh họa, đánh giá, nhân viên và sinh viên trong bản demo riêng. | Nghiệm thu lại trên URL triển khai. |

## Tái hiện hai lỗi của Task 13

1. Mở trang chủ với `?budget=40000&time=60`. Chọn quán, mở chi tiết, đổi sang quán gợi ý rồi đóng. Kiểm tra cả hai tham số còn nguyên. Kịch bản dùng `scripts/mvp-filter-check.js` và `scripts/mvp-browser-check.js`.
2. Ở chiều rộng 320px, chọn ảnh, chấm đủ bốn mục, nhập nhận xét và thu chiều cao khả dụng còn 300px. Trước khi sửa, nút có thể dịch chuyển khi ô nhập mất tiêu điểm. Kịch bản thứ hai kiểm tra ô nhập và nút nằm trong vùng nhìn thấy, bấm một lần, chờ nhãn xác minh, giải mã ảnh và kiểm tra tràn ngang. Việc thu viewport mô phỏng bàn phím.

## Chạy thử tại lớp

Từ thư mục gốc sau khi cài dependency, dùng `npm run demo:local`. Mở [bản demo](http://127.0.0.1:3201/?budget=40000&time=60). Dừng tiến trình để xóa dữ liệu thử. Khởi động lại trước buổi trình bày để làm mới mốc hai giờ. Cổng 3200 và 3201 chỉ lắng nghe trên máy cục bộ.

- **Sinh viên.** Dùng tài khoản mẫu `sv@sis.hust.edu.vn` hoặc đăng ký tên mới trong bản demo. Hộp thư được mô phỏng, mã thử xuất hiện trong terminal chạy lệnh. Chọn Cơm trưa, xem ảnh và nhãn, sửa đánh giá kèm ảnh, kiểm tra số mẫu và chọn Bún cá. Bấm đóng, kiểm tra ngân sách và thời gian.
- **Quản lý.** Trong hồ sơ trình duyệt riêng, đăng nhập `quan@sis.hust.edu.vn`, mở Tài khoản. Chuyển Bún cá sang Đông. Sinh viên tải lại, mở Cơm trưa và kiểm tra thông báo hết gợi ý. Chuyển Bún cá sang Bình thường, tải lại và chọn quán thay thế. Bánh mì đang đóng nên bị loại.
- Cả hai tài khoản chỉ được tạo trong bộ nhớ, mật khẩu thử là `FoodMap-demo`. Không dùng thông tin này trên hệ thống thật. Không bấm gọi số giả. Dùng trình duyệt mới cho mỗi lần chạy kiểm thử tự động.

```sh
npx @playwright/cli open http://127.0.0.1:3201/dang-nhap
npx @playwright/cli run-code --filename scripts/demo-browser-check.js
npx @playwright/cli close
```

## Chuẩn bị triển khai

Dockerfile dùng Node 22. API nghe trên loopback 3000. Chỉ đưa cổng web 3001 ra proxy. Đặt DATABASE_URL của backend hạn chế quyền, GMAIL_USER, GMAIL_APP_PASSWORD và CORS_ORIGINS của web vào kho bí mật của môi trường chạy. Không đưa DIRECT_URL hoặc dữ liệu demo vào image. Dùng HTTPS cho cookie Secure. Sau khi triển khai, kiểm tra trang chủ, /dang-nhap, /admin, /api/health, /api/restaurants và ảnh qua cùng tên miền. Thử hai luồng trên bằng tài khoản được phép, chỉ tạo dữ liệu tình huống ở môi trường thử nghiệm.
