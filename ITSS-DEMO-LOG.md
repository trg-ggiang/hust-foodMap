# Nhật ký dữ liệu ITSS · 21/12/2026

## API chính cho lớp

NestJS ghép dữ liệu từ `apps/api/src/restaurants/itss.json` theo mã quán. Ảnh nằm tại `apps/web/public/itss-photos/`. Chế độ lớp bật mặc định. Đặt `ITSS_MOCK=false` trên API và khởi động lại để quay về bộ dữ liệu trước đợt tích hợp này. Báo cáo độ đông thật được ưu tiên. Hai quán trong kịch bản được giả lập mở cả ngày.

Triển khai cả API và web. Kiểm tra `/api/restaurants` có `sample.itss` rồi mở `/?budget=50000&time=30`. Đã kiểm tra local qua cổng 5173 với 62 quán, 246 nhận xét mẫu, 92 ảnh món và 28 ảnh quán dự phòng. Bún Cá Thái Bình có 3 ảnh và nằm trong ba gợi ý từ Cơm Thố.

Chạy `npm run demo:itss` từ thư mục gốc, chờ dòng ITSS local rồi mở
[màn hình sinh viên](http://127.0.0.1:3301/?budget=50000&time=30).
Đây là bản diễn tập chỉ đọc trên máy quay. Cổng 5173 là ứng dụng thường.

## Dữ liệu

- Mỗi lần khởi động, script đọc danh mục công khai và tạo bảng rehearsal trong PGlite ở bộ nhớ. Dừng tiến trình sẽ xóa bảng. Cần mạng để lấy danh mục và ảnh từ máy chủ.
- Lần kiểm tra ngày 21/12 có 62 quán, 246 đánh giá được dựng và 120 đánh giá có ảnh. Mỗi quán có 3–5 bài.
- Đợt bổ sung ảnh gồm 92 ảnh thực đơn ShopeeFood cho 34 quán, trong đó 29 quán có ba ảnh riêng và 5 quán có một ảnh. 28 quán còn lại dùng ảnh đại diện ở bài đầu. Xem [nguồn theo quán và món](data/itss-photos/sources.json). Ảnh thực đơn minh họa cho bài dựng, không phải ảnh do tác giả bài viết tải lên.
- Cơm Thố dùng ảnh cơm xá xíu, cơm sườn sốt và cơm gà áp chảo. Bún Cá dùng ảnh bún cá, bún cá trộn đặc biệt và bánh đa đỏ đặc biệt. Giá 30.000đ trong kịch bản vẫn là giả định. Trang giao hàng hiển thị 55.000đ cho Bún Cá Thái Bình, có ghi cộng 5.000đ tiền hộp.
- Tên người viết, chuỗi email che một phần, điểm, nội dung và thời điểm đăng đều được dựng. Các tác giả này có verified=false. Giao diện hiển thị chung trong mục đánh giá người dùng. Không có dòng thông báo riêng trên màn hình.
- Số điện thoại thiếu được thay bằng số giả đầu 0000. Không dùng số đó để liên hệ. Món ăn và giá bổ sung là giả định theo nhóm món và giá khởi điểm, chưa đối chiếu với thực đơn thực tế.
- Báo cáo độ đông và vai trò phía quán được mô phỏng, lặp lại mỗi giờ. A và B có giờ mở cửa dựng cho buổi tập. Những quán khác lấy trạng thái tại thời điểm tải danh mục, bổ sung giờ nếu thiếu.
- Bản này không ghi vào Supabase. Đăng nhập, đăng bài, gửi OTP và báo độ đông trực tiếp cần môi trường kiểm thử có chức năng ghi.

## Cảnh quay

1. Mở cổng 3301. Điểm đi và về ban đầu là Cổng Parabol. Giữ ngân sách 50.000đ và 30 phút. Không nhấn định vị lại nếu đang ở nhà.
2. Chọn Cơm Thố Bách Khoa – Tạ Quang Bửu, mở chi tiết, xem mức đông và giờ cập nhật.
3. Trong ほかの候補 chọn Bún Cá Thái Bình – Tạ Quang Bửu. Xem giá 30.000đ, mức bình thường và 26 phút gồm đi 3, ăn 15, về 3, dự phòng 5. Chưa tính thời gian chờ.
4. Xem ảnh, nhận xét và chốt B. Khi thuyết trình, giới thiệu đây là tình huống diễn tập. Các nhận xét, email, giá món và trạng thái dựng không phải bằng chứng người thật đã tới quán.

Mã chuẩn bị dữ liệu nằm trong `scripts/itss-local.mjs`. Trang dùng chung giao diện Next.js. Mở trang gốc sẽ đặt sẵn hai điều kiện lọc.

## Kiểm tra giao diện tiếng Việt

- Chọn bánh răng → Tiếng Việt. Tùy chọn được lưu riêng theo tên máy chủ. Nếu chuyển giữa `localhost` và `127.0.0.1`, hãy chọn lại trên địa chỉ mới.
- Đã bổ sung bản dịch tên món, nhận xét dựng có tên món ở đầu, mô tả quán, thông báo lỗi và nhãn bản đồ. Giá, ngày và giờ theo ngôn ngữ đang chọn. Nội dung người dùng tự viết giữ nguyên. Email chứa mã xác minh vẫn bằng tiếng Nhật.
- Playwright đã mở cả 62 quán và kiểm tra 246 đánh giá trên từng bản local (5173 và 3301). Không phát hiện ký tự Nhật trong nội dung hiển thị được quét khi chọn tiếng Việt. Đã thử đổi qua lại trên bản đồ, tải lại trang và mở bộ lọc, gồm cả Điểm về.
- Đã kiểm tra giao diện quản trị, tài khoản quán và form đánh giá bằng phản hồi giả lập trong trình duyệt. Không ghi dữ liệu lên máy chủ.
