# Tài khoản và đánh giá thử nghiệm

API có sẵn 18 đánh giá minh họa (3/quán), gồm sao và nhận xét bằng lời, được nạp lại mỗi lần khởi động. Tác giả gắn nhãn “(mẫu)”; đây là nội dung hư cấu, không phải phản hồi thật. Đánh giá người dùng thử được lưu riêng và không ghi đè các mẫu này.

Mở `/` là vào Map. Khách tìm/lọc, xem chi tiết, đọc sao và nhận xét mà không cần tài khoản. Chỉ thao tác viết/sửa đánh giá yêu cầu đăng nhập; đăng nhập hoặc đăng ký xong sẽ mở lại biểu mẫu của đúng quán.

Email được chuẩn hóa trim/lowercase, phải hợp lệ và có đúng domain `sis.hust.edu.vn`; kiểm tra ở cả giao diện và API. Không chấp nhận domain con hoặc đuôi nối thêm. Mật khẩu 8–128 ký tự, lưu bằng scrypt có salt. Cookie phiên HttpOnly, SameSite=Lax, giới hạn 8 giờ; dùng Secure khi API chạy `NODE_ENV=production` trên HTTPS. Session không lưu trong localStorage; cờ `signedIn` cũ không cấp quyền.

**Đây là chức năng thử nghiệm:** tài khoản, phiên và đánh giá nằm trong bộ nhớ API, mất khi API khởi động lại; không dùng cho triển khai thật hoặc nhiều tiến trình. Chưa có gửi email/xác minh quyền sở hữu email. Không dùng mật khẩu email trường. Chỉ kiểm tra domain không chứng minh người dùng là sinh viên.

Đánh giá gồm sao 1–5, bước 0,5 và nhận xét tùy chọn tối đa 1000 ký tự. Mỗi tài khoản có một đánh giá hiện tại/quán; sửa cập nhật cùng bản ghi. Khách đọc được sao/nhận xét, nhưng không thấy email tác giả. Các đánh giá này tách biệt với số sao fixture minh họa trên card/map; không giả lập thành dữ liệu đã xác minh. Chưa có ảnh, lịch sử phiên bản, thống kê tháng hoặc kiểm duyệt.

| Endpoint | Quyền |
|---|---|
| `GET /api/auth/session` | Công khai; trả tài khoản hiện tại hoặc null |
| `POST /api/auth/register` | Email sinh viên hợp lệ; tạo tài khoản và phiên |
| `POST /api/auth/login` | Email sinh viên và mật khẩu đúng |
| `POST /api/auth/logout` | Thu hồi phiên và xóa cookie |
| `GET /api/restaurants/:id/reviews` | Công khai |
| `PUT /api/restaurants/:id/reviews/mine` | Cookie phiên hợp lệ; không nhận ID người viết từ client |

Các request thay đổi dữ liệu yêu cầu `X-Foodmap-Client: web`, được gửi bởi typed client qua same-origin `/api`; CORS chỉ cho phép các origin đã cấu hình. Backend giới hạn tần suất xác thực; không bật CORS wildcard hoặc đưa URL backend riêng vào `NEXT_PUBLIC_*`.

Lưu quán và kế hoạch cũ vẫn là dữ liệu thử riêng trên thiết bị, không cần đăng nhập. Không tự đưa chúng vào API hoặc gắn vào tài khoản mới.

Chạy `npm run dev` từ root rồi mở `http://localhost:5173`. Cần khởi động lại API đang chạy trước đó để nạp endpoint mới. Xác minh bằng `npm run typecheck`, `npm run build`, `npm test` và Playwright CLI.
