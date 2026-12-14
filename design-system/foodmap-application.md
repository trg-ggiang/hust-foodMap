# FoodMap: giao diện sử dụng thực tế

Giữ thương hiệu hiện có: navy, điểm nhấn cam, font Be Vietnam Pro tự host, góc bo 12px. DESIGN_VARIANCE=5, MOTION_INTENSITY=3, VISUAL_DENSITY=5. Dùng Phosphor và Radix Dialog đã có. Trang đăng nhập hai cột trên desktop, một cột trên điện thoại. Không áp bố cục landing page vào màn hình khám phá.

## Thứ tự thao tác

- Điện thoại dưới 768px: tìm kiếm, bộ lọc, nhóm món, sắp xếp và danh sách là màn hình đầu. Chưa tải MapLibre. Chọn quán mở bản đồ, có Danh sách, Bộ lọc và Chi tiết. Điều hướng dưới: Khám phá, Đã lưu, Kế hoạch. Quay lại danh sách giữ bộ lọc.
- Desktop: sidebar và bản đồ đồng thời; hover và lựa chọn đồng bộ hai chiều. Cùng chức năng và API với mobile.
- Chi tiết: nguồn, giá, giờ, thực đơn nếu có, đánh giá và lịch sử, nhận xét, độ đông, lưu quán, kế hoạch và chỉ đường.
- Form: label trên input, autocomplete, cho phép dán mật khẩu, hiện/ẩn, loading và lỗi tại form.
- Light/dark dùng semantic tokens. Tôn trọng reduced motion và safe-area. Điều khiển chính tối thiểu 44px.

Không tự tạo số sao, lượt ghé, độ đông hoặc thực đơn. Giá/giờ/tọa độ lấy từ nguồn công khai, có liên kết đối chiếu. Ảnh thật lưu local và dẫn nguồn. Báo độ đông hết hiệu lực sau 2 giờ. Cập nhật 30 giây khi tab hiển thị và ngay sau thao tác.
