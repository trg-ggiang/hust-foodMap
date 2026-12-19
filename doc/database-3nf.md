# Mô hình database chuẩn hóa sau migration 010

## Phạm vi

Schema `foodmap` gồm 30 bảng nghiệp vụ và 8 view. Migration `010_normalize_3nf.sql` phân rã các phụ thuộc dư đã xác định trong lần kiểm định trước, bảo toàn định danh, bản ghi và snapshot lịch sử. Tập phụ thuộc hàm được xét theo khóa, constraint và quy tắc nghiệp vụ; kết luận chuẩn hóa không dựa riêng vào việc mỗi bảng có UUID.

## Quan hệ mới và nguồn dữ liệu chuẩn

| Quan hệ | Khóa | Thuộc tính phụ thuộc đầy đủ vào khóa |
|---|---|---|
| restaurant_opening_intervals | (restaurant_id, interval_no) | opens_at, closes_at |
| restaurant_food_groups | (restaurant_id, category_id); khóa thay thế (restaurant_id, sort_order) | sort_order |
| favorite_dishes | (favorite_id, dish_id) | position |
| review_reconsideration_requests | id | review_id, version_no, status và dữ kiện giải quyết yêu cầu |
| visit_plans | id | user_id, restaurant_id, party_size, arrival_at, snapshot và trạng thái/sự kiện |
| moderation_actions | id | actor_id, action, reason, created_at |
| moderation_action_reports | action_id | report_id |
| moderation_action_targets | action_id | một trong review_id, favorite_id, target_user_id |

Các quan hệ danh mục và nghiệp vụ còn lại giữ nguyên khóa hiện có. Thông tin chi tiết từng cột và FK được lấy từ schema sau triển khai, không dùng schema giai đoạn 1 làm bằng chứng cho phiên bản mới.

### Giờ mở cửa và nhóm món

Mỗi khoảng mở cửa trong ngày là một dòng riêng; mỗi nhóm món là một dòng nối với từ điển `dish_categories`. Giờ mở cửa chưa biết được thể hiện bằng việc không có dòng lịch, không tự gán mở cả ngày. Các khoảng cùng quán không chồng nhau. Lịch hiện tại áp dụng hằng ngày, chưa biểu diễn giờ qua đêm hoặc lịch khác nhau theo thứ.

Không lưu `opening_intervals`, `food_groups`, `opening_time`, `closing_time` ở bảng restaurants. View tổng hợp JSON/array cho API; đây là định dạng trình bày, không phải nhóm lặp trong bảng gốc. Phân loại quán từ nguồn độc lập với phân loại món trong thực đơn.

### Nguồn công bố

`restaurants.source_url` là FK đến bản ghi nguồn. Giá công bố và thời điểm kiểm tra được đọc từ `restaurant_source_records`; không còn bản sao giá và thời điểm này trong restaurants. Giá thực đơn vẫn thuộc dish_options và có ý nghĩa khác giá khoảng do trang nguồn công bố. Một URL giữ quan sát mới nhất; không tuyên bố bảng nguồn là kho lịch sử quan sát.

### Món trong danh sách quán ruột

Không lưu `restaurant_id` lặp trong favorite_dishes. FK riêng liên kết danh sách và món; trigger đối chiếu quán của hai bảng cha với khóa chia sẻ. Quan hệ quán của món/danh sách là bất biến; muốn chuyển quán phải tạo bản ghi mới. Vì vậy không còn FD một phần từ favorite_id hoặc dish_id đến thuộc tính restaurant_id trong bảng nối.

### Yêu cầu xét lại đánh giá

Không lưu requested_by vì người yêu cầu được xác định bởi chủ đánh giá. Khi đọc, JOIN reviews để lấy user_id; khi ghi, chức năng nghiệp vụ phải xác thực người gửi đúng chủ review. Giữ khóa ngoại phiên bản để yêu cầu luôn tham chiếu phiên bản có thật.

### Kế hoạch đi ăn

Giữ arrival_at, duration_minutes_snapshot và closing_at_snapshot. Không lưu expires_at trong visit_plans. Hàm thuần `plan_expires_at(arrival_at, duration_minutes_snapshot, closing_at_snapshot)` tính thời điểm hết hiệu lực:

```text
MIN(arrival_at + duration_minutes_snapshot phút, closing_at_snapshot)
```

API vẫn trả trường expires dưới dạng epoch mili giây. View đếm người và thao tác tạo, chỉnh sửa, check-in luôn dùng cùng hàm tính hạn. Không cần chờ job đổi status mới loại kế hoạch hết hạn. Snapshot giữ chính sách tại thời điểm lập/chỉnh lịch; không thay bằng cấu hình quán mới nhất khi đọc lịch cũ.

### Hành động kiểm duyệt

Bảng moderation_actions chỉ lưu sự kiện chung. Hành động xử lý báo cáo có dòng moderation_action_reports, đích suy ra từ content_reports. Hành động trực tiếp có dòng moderation_action_targets. Constraint trigger deferred yêu cầu đúng một loại quan hệ đích tại cuối giao dịch, đồng thời kiểm tra lock/unlock phải hướng đến tài khoản. Các quan hệ này là append-only như nhật ký gốc. Thông báo vẫn tham chiếu cùng ID hành động.

## Kiểm định và triển khai

- Preview thực thi migration trong giao dịch rồi ROLLBACK; đối chiếu số dòng từng bảng cũ, payload danh mục và hạn lịch trước/sau.
- Apply thực hiện trong một giao dịch, ghi checksum vào ledger cùng lần commit. Có lock timeout và khóa advisory chống chạy migration đồng thời.
- Cả bốn bảng mới bật RLS, không cấp quyền trực tiếp cho browser/runtime. Runtime tiếp tục dùng view công khai hẹp và hàm xác thực SECURITY DEFINER.
- Kiểm thử PostgreSQL cục bộ xác minh FK, lịch chồng nhau, món sai quán, tính bất biến bảng cha và tính toàn vẹn deferred của kiểm duyệt. Kiểm thử API xác minh tương thích định dạng phản hồi.

Với tập phụ thuộc đã xác định, các phản ví dụ 2NF/3NF trong kiểm định trước đã được phân rã. Payload audit JSON là sự kiện opaque; view tổng hợp và chỉ mục là mô hình đọc, không được dùng để khẳng định mọi mô hình JSON đều đạt 1NF. Các quy tắc mới trong tương lai phải tiếp tục được đánh giá theo khóa ứng viên và phụ thuộc hàm.

Migration 011 bổ sung EXECUTE cho hàm tính hạn thuần tới catalog reader. Quyền này cho phép đánh giá biểu thức trong view; không cấp quyền đọc trực tiếp các bảng mới. Chuỗi triển khai hiện hành gồm 11 migration.
