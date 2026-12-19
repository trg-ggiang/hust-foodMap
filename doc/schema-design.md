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


# Từ điển schema triển khai


## audit_events

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| actor_id | uuid | Không |
| action | text | Có |
| entity_type | text | Có |
| entity_id | uuid | Không |
| changes | jsonb | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((length(btrim(action)) > 0))`
- `FOREIGN KEY (actor_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((jsonb_typeof(changes) = 'object'::text))`
- `PRIMARY KEY (id)`

## auth_sessions

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| user_id | uuid | Có |
| refresh_token_hash | text | Có |
| expires_at | timestamp with time zone | Có |
| revoked_at | timestamp with time zone | Không |
| last_used_at | timestamp with time zone | Không |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((expires_at > created_at))`
- `PRIMARY KEY (id)`
- `CHECK ((length(refresh_token_hash) > 0))`
- `UNIQUE (refresh_token_hash)`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

## auth_tokens

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| user_id | uuid | Có |
| purpose | text | Có |
| token_hash | text | Có |
| expires_at | timestamp with time zone | Có |
| consumed_at | timestamp with time zone | Không |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((expires_at > created_at))`
- `PRIMARY KEY (id)`
- `CHECK ((purpose = ANY (ARRAY['verify_email'::text, 'reset_password'::text])))`
- `CHECK ((length(token_hash) > 0))`
- `UNIQUE (token_hash)`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

## content_reports

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| reporter_id | uuid | Có |
| review_id | uuid | Không |
| favorite_id | uuid | Không |
| reason_code | text | Có |
| details | text | Không |
| status | text | Có |
| resolved_by | uuid | Không |
| resolution_reason | text | Không |
| created_at | timestamp with time zone | Có |
| resolved_at | timestamp with time zone | Không |

Khóa và ràng buộc:

- `CHECK ((num_nonnulls(review_id, favorite_id) = 1))`
- `CHECK ((((status = 'pending'::text) AND (resolved_by IS NULL) AND (resolved_at IS NULL) AND (resolution_reason IS NULL)) OR ((status <> 'pending'::text) AND (resolved_by IS NOT NULL) AND (resolved_at IS NOT NULL) AND (resolution_reason IS NOT NULL) AND (length(btrim(resolution_reason)) > 0))))`
- `FOREIGN KEY (favorite_id) REFERENCES foodmap.favorite_restaurants(id) ON DELETE RESTRICT`
- `PRIMARY KEY (id)`
- `CHECK ((reason_code = ANY (ARRAY['spam'::text, 'offensive'::text, 'misinformation'::text, 'inappropriate_image'::text, 'other'::text])))`
- `FOREIGN KEY (reporter_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `FOREIGN KEY (resolved_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `FOREIGN KEY (review_id) REFERENCES foodmap.reviews(id) ON DELETE RESTRICT`
- `CHECK ((status = ANY (ARRAY['pending'::text, 'dismissed'::text, 'actioned'::text])))`

## crowd_reports

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| user_id | uuid | Có |
| restaurant_id | uuid | Có |
| level | text | Có |
| reported_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((level = ANY (ARRAY['Vắng'::text, 'Vừa'::text, 'Đông'::text])))`
- `PRIMARY KEY (user_id, restaurant_id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

## dish_categories

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| name | text | Có |
| sort_order | integer | Có |
| is_active | boolean | Có |

Khóa và ràng buộc:

- `CHECK (((name = btrim(name)) AND (length(name) > 0)))`
- `PRIMARY KEY (id)`
- `CHECK ((sort_order >= 0))`

## dish_category_links

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| dish_id | uuid | Có |
| category_id | uuid | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (category_id) REFERENCES foodmap.dish_categories(id) ON DELETE RESTRICT`
- `FOREIGN KEY (dish_id) REFERENCES foodmap.dishes(id) ON DELETE RESTRICT`
- `PRIMARY KEY (dish_id, category_id)`

## dish_options

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| dish_id | uuid | Có |
| name | text | Có |
| price_vnd | numeric | Có |
| is_available | boolean | Có |
| sort_order | integer | Có |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (dish_id) REFERENCES foodmap.dishes(id) ON DELETE RESTRICT`
- `UNIQUE (dish_id, name)`
- `CHECK (((name = btrim(name)) AND (length(name) > 0)))`
- `PRIMARY KEY (id)`
- `CHECK ((price_vnd >= (0)::numeric))`
- `CHECK ((sort_order >= 0))`

## dishes

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| restaurant_id | uuid | Có |
| name | text | Có |
| description | text | Không |
| image_asset_id | uuid | Có |
| status | text | Có |
| sort_order | integer | Có |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `UNIQUE (id, restaurant_id)`
- `FOREIGN KEY (image_asset_id) REFERENCES foodmap.media_assets(id) ON DELETE RESTRICT`
- `CHECK ((length(btrim(name)) > 0))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `CHECK ((sort_order >= 0))`
- `CHECK ((status = ANY (ARRAY['available'::text, 'discontinued'::text])))`

## favorite_dishes

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| favorite_id | uuid | Có |
| dish_id | uuid | Có |
| position | integer | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (dish_id) REFERENCES foodmap.dishes(id) ON DELETE RESTRICT`
- `FOREIGN KEY (favorite_id) REFERENCES foodmap.favorite_restaurants(id) ON DELETE RESTRICT`
- `PRIMARY KEY (favorite_id, dish_id)`
- `CHECK (("position" >= 0))`

## favorite_restaurants

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| user_id | uuid | Có |
| restaurant_id | uuid | Có |
| is_public | boolean | Có |
| introduction | text | Không |
| moderation_state | text | Có |
| hidden_reason | text | Không |
| hidden_by | uuid | Không |
| hidden_at | timestamp with time zone | Không |
| removed_at | timestamp with time zone | Không |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((((moderation_state = 'visible'::text) AND (hidden_at IS NULL) AND (hidden_by IS NULL) AND (hidden_reason IS NULL)) OR ((moderation_state = 'hidden'::text) AND (hidden_at IS NOT NULL) AND (hidden_by IS NOT NULL) AND (hidden_reason IS NOT NULL) AND (length(btrim(hidden_reason)) > 0))))`
- `FOREIGN KEY (hidden_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `UNIQUE (id, restaurant_id)`
- `CHECK ((moderation_state = ANY (ARRAY['visible'::text, 'hidden'::text])))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `UNIQUE (user_id, restaurant_id)`

## media_assets

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| uploaded_by | uuid | Không |
| storage_key | text | Có |
| mime_type | text | Có |
| byte_size | bigint | Có |
| width | integer | Không |
| height | integer | Không |
| state | text | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((byte_size > 0))`
- `CHECK ((height > 0))`
- `CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'image/webp'::text])))`
- `PRIMARY KEY (id)`
- `CHECK ((state = ANY (ARRAY['pending'::text, 'ready'::text, 'quarantined'::text])))`
- `CHECK ((length(btrim(storage_key)) > 0))`
- `UNIQUE (storage_key)`
- `FOREIGN KEY (uploaded_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((width > 0))`

## moderation_action_reports

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| action_id | uuid | Có |
| report_id | uuid | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (action_id) REFERENCES foodmap.moderation_actions(id) ON DELETE RESTRICT`
- `PRIMARY KEY (action_id)`
- `FOREIGN KEY (report_id) REFERENCES foodmap.content_reports(id) ON DELETE RESTRICT`
- `TRIGGER DEFERRABLE INITIALLY DEFERRED`

## moderation_action_targets

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| action_id | uuid | Có |
| review_id | uuid | Không |
| favorite_id | uuid | Không |
| target_user_id | uuid | Không |

Khóa và ràng buộc:

- `FOREIGN KEY (action_id) REFERENCES foodmap.moderation_actions(id) ON DELETE RESTRICT`
- `CHECK ((num_nonnulls(review_id, favorite_id, target_user_id) = 1))`
- `FOREIGN KEY (favorite_id) REFERENCES foodmap.favorite_restaurants(id) ON DELETE RESTRICT`
- `PRIMARY KEY (action_id)`
- `FOREIGN KEY (review_id) REFERENCES foodmap.reviews(id) ON DELETE RESTRICT`
- `FOREIGN KEY (target_user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `TRIGGER DEFERRABLE INITIALLY DEFERRED`

## moderation_actions

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| actor_id | uuid | Có |
| action | text | Có |
| reason | text | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `TRIGGER DEFERRABLE INITIALLY DEFERRED`
- `CHECK ((action = ANY (ARRAY['hide'::text, 'restore'::text, 'lock'::text, 'unlock'::text])))`
- `FOREIGN KEY (actor_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `PRIMARY KEY (id)`
- `CHECK ((length(btrim(reason)) > 0))`

## notifications

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| recipient_id | uuid | Có |
| kind | text | Có |
| visit_plan_id | uuid | Không |
| report_id | uuid | Không |
| moderation_action_id | uuid | Không |
| message | text | Có |
| read_at | timestamp with time zone | Không |
| dedupe_key | text | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((((kind = 'plan_cancelled'::text) AND (visit_plan_id IS NOT NULL) AND (report_id IS NULL) AND (moderation_action_id IS NULL)) OR ((kind = 'content_hidden'::text) AND (moderation_action_id IS NOT NULL) AND (visit_plan_id IS NULL) AND (report_id IS NULL)) OR ((kind = 'report_resolved'::text) AND (report_id IS NOT NULL) AND (visit_plan_id IS NULL) AND (moderation_action_id IS NULL))))`
- `CHECK ((length(dedupe_key) > 0))`
- `UNIQUE (dedupe_key)`
- `CHECK ((kind = ANY (ARRAY['plan_cancelled'::text, 'content_hidden'::text, 'report_resolved'::text])))`
- `CHECK ((length(btrim(message)) > 0))`
- `FOREIGN KEY (moderation_action_id) REFERENCES foodmap.moderation_actions(id) ON DELETE RESTRICT`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (recipient_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `FOREIGN KEY (report_id) REFERENCES foodmap.content_reports(id) ON DELETE RESTRICT`
- `FOREIGN KEY (visit_plan_id) REFERENCES foodmap.visit_plans(id) ON DELETE RESTRICT`

## restaurant_food_groups

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| restaurant_id | uuid | Có |
| category_id | uuid | Có |
| sort_order | integer | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (category_id) REFERENCES foodmap.dish_categories(id) ON DELETE RESTRICT`
- `PRIMARY KEY (restaurant_id, category_id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `UNIQUE (restaurant_id, sort_order)`
- `CHECK ((sort_order >= 0))`

## restaurant_opening_intervals

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| restaurant_id | uuid | Có |
| interval_no | integer | Có |
| opens_at | time without time zone | Có |
| closes_at | time without time zone | Có |

Khóa và ràng buộc:

- `CHECK ((opens_at < closes_at))`
- `CHECK ((interval_no > 0))`
- `PRIMARY KEY (restaurant_id, interval_no)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`

## restaurant_source_records

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| source_url | text | Có |
| restaurant_name | text | Có |
| published_address | text | Có |
| observed_on | date | Có |
| listing_price_min_vnd | integer | Không |
| listing_price_max_vnd | integer | Không |
| published_hours | text | Không |
| restaurant_id | uuid | Không |
| imported_at | timestamp with time zone | Có |
| verification_status | text | Có |
| checked_at | timestamp with time zone | Không |

Khóa và ràng buộc:

- `CHECK ((listing_price_max_vnd >= listing_price_min_vnd))`
- `CHECK (((listing_price_min_vnd IS NULL) = (listing_price_max_vnd IS NULL)))`
- `CHECK ((listing_price_min_vnd >= 0))`
- `PRIMARY KEY (source_url)`
- `CHECK ((btrim(published_address) <> ''::text))`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE SET NULL`
- `CHECK ((btrim(restaurant_name) <> ''::text))`
- `CHECK ((source_url ~~ 'https://%'::text))`
- `CHECK ((verification_status = ANY (ARRAY['unverified'::text, 'verified'::text, 'rejected'::text])))`

## restaurants

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| name | text | Có |
| address | text | Có |
| latitude | numeric | Có |
| longitude | numeric | Có |
| thumbnail_asset_id | uuid | Có |
| description | text | Không |
| visit_duration_minutes | smallint | Có |
| status | text | Có |
| created_by | uuid | Có |
| updated_by | uuid | Có |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |
| public_slug | text | Không |
| data_source | text | Có |
| source_url | text | Không |

Khóa và ràng buộc:

- `CHECK ((length(btrim(address)) > 0))`
- `FOREIGN KEY (created_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((data_source = ANY (ARRAY['sample'::text, 'unverified'::text, 'verified'::text])))`
- `CHECK (((latitude >= ('-90'::integer)::numeric) AND (latitude <= (90)::numeric)))`
- `CHECK (((longitude >= ('-180'::integer)::numeric) AND (longitude <= (180)::numeric)))`
- `CHECK ((length(btrim(name)) > 0))`
- `PRIMARY KEY (id)`
- `CHECK ((public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'::text))`
- `UNIQUE (public_slug)`
- `FOREIGN KEY (source_url) REFERENCES foodmap.restaurant_source_records(source_url) ON DELETE RESTRICT`
- `CHECK ((source_url ~~ 'https://%'::text))`
- `CHECK ((status = ANY (ARRAY['active'::text, 'inactive'::text])))`
- `FOREIGN KEY (thumbnail_asset_id) REFERENCES foodmap.media_assets(id) ON DELETE RESTRICT`
- `FOREIGN KEY (updated_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((visit_duration_minutes > 0))`

## review_events

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| review_id | uuid | Có |
| actor_id | uuid | Không |
| event_type | text | Có |
| version_no | integer | Không |
| reason | text | Không |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (actor_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((event_type = ANY (ARRAY['created'::text, 'edited'::text, 'deleted'::text, 'recreated'::text, 'hidden'::text, 'restored'::text])))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (review_id) REFERENCES foodmap.reviews(id) ON DELETE RESTRICT`
- `FOREIGN KEY (review_id, version_no) REFERENCES foodmap.review_versions(review_id, version_no) ON DELETE RESTRICT`

## review_monthly_contributions

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| review_id | uuid | Có |
| month_start | date | Có |
| version_no | integer | Có |
| withdrawn_at | timestamp with time zone | Không |
| withdrawal_reason | text | Không |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((((withdrawn_at IS NULL) AND (withdrawal_reason IS NULL)) OR ((withdrawn_at IS NOT NULL) AND (withdrawal_reason IS NOT NULL) AND (length(btrim(withdrawal_reason)) > 0))))`
- `CHECK ((EXTRACT(day FROM month_start) = (1)::numeric))`
- `PRIMARY KEY (review_id, month_start)`
- `FOREIGN KEY (review_id, version_no) REFERENCES foodmap.review_versions(review_id, version_no) ON DELETE RESTRICT`

## review_reconsideration_requests

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| review_id | uuid | Có |
| version_no | integer | Có |
| status | text | Có |
| resolved_by | uuid | Không |
| resolution_reason | text | Không |
| created_at | timestamp with time zone | Có |
| resolved_at | timestamp with time zone | Không |

Khóa và ràng buộc:

- `CHECK ((((status = 'pending'::text) AND (resolved_by IS NULL) AND (resolved_at IS NULL) AND (resolution_reason IS NULL)) OR ((status <> 'pending'::text) AND (resolved_by IS NOT NULL) AND (resolved_at IS NOT NULL) AND (resolution_reason IS NOT NULL) AND (length(btrim(resolution_reason)) > 0))))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (resolved_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `FOREIGN KEY (review_id, version_no) REFERENCES foodmap.review_versions(review_id, version_no) ON DELETE RESTRICT`
- `CHECK ((status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])))`

## review_version_images

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| review_id | uuid | Có |
| version_no | integer | Có |
| asset_id | uuid | Có |
| position | smallint | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (asset_id) REFERENCES foodmap.media_assets(id) ON DELETE RESTRICT`
- `PRIMARY KEY (review_id, version_no, asset_id)`
- `CHECK (("position" >= 0))`
- `FOREIGN KEY (review_id, version_no) REFERENCES foodmap.review_versions(review_id, version_no) ON DELETE RESTRICT`
- `UNIQUE (review_id, version_no, "position")`

## review_version_moderation

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| review_id | uuid | Có |
| version_no | integer | Có |
| state | text | Có |
| reason | text | Không |
| moderated_by | uuid | Không |
| moderated_at | timestamp with time zone | Không |

Khóa và ràng buộc:

- `CHECK (((state <> 'excluded'::text) OR ((reason IS NOT NULL) AND (length(btrim(reason)) > 0) AND (moderated_by IS NOT NULL) AND (moderated_at IS NOT NULL))))`
- `FOREIGN KEY (moderated_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `PRIMARY KEY (review_id, version_no)`
- `FOREIGN KEY (review_id, version_no) REFERENCES foodmap.review_versions(review_id, version_no) ON DELETE RESTRICT`
- `CHECK ((state = ANY (ARRAY['eligible'::text, 'excluded'::text])))`

## review_versions

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| review_id | uuid | Có |
| version_no | integer | Có |
| rating_units | smallint | Có |
| body | text | Không |
| event_type | text | Có |
| rating_submitted | boolean | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK (((event_type = 'edit'::text) OR rating_submitted))`
- `CHECK ((event_type = ANY (ARRAY['create'::text, 'edit'::text, 'recreate'::text])))`
- `PRIMARY KEY (review_id, version_no)`
- `CHECK (((rating_units >= 2) AND (rating_units <= 10)))`
- `FOREIGN KEY (review_id) REFERENCES foodmap.reviews(id) ON DELETE RESTRICT`
- `CHECK ((version_no > 0))`

## reviews

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| user_id | uuid | Có |
| restaurant_id | uuid | Không |
| dish_id | uuid | Không |
| current_version_no | integer | Có |
| deleted_at | timestamp with time zone | Không |
| moderation_state | text | Có |
| hidden_at | timestamp with time zone | Không |
| hidden_by | uuid | Không |
| hidden_reason | text | Không |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `CHECK ((num_nonnulls(restaurant_id, dish_id) = 1))`
- `CHECK ((((moderation_state = 'visible'::text) AND (hidden_at IS NULL) AND (hidden_by IS NULL) AND (hidden_reason IS NULL)) OR ((moderation_state = 'hidden'::text) AND (hidden_at IS NOT NULL) AND (hidden_by IS NOT NULL) AND (hidden_reason IS NOT NULL) AND (length(btrim(hidden_reason)) > 0))))`
- `FOREIGN KEY (id, current_version_no) REFERENCES foodmap.review_versions(review_id, version_no) DEFERRABLE INITIALLY DEFERRED`
- `CHECK ((current_version_no > 0))`
- `FOREIGN KEY (dish_id) REFERENCES foodmap.dishes(id) ON DELETE RESTRICT`
- `FOREIGN KEY (hidden_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `UNIQUE (id, user_id)`
- `CHECK ((moderation_state = ANY (ARRAY['visible'::text, 'hidden'::text])))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

## saved_restaurants

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| user_id | uuid | Có |
| restaurant_id | uuid | Có |
| created_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `PRIMARY KEY (user_id, restaurant_id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

## users

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| email | text | Có |
| password_hash | text | Có |
| display_name | text | Có |
| avatar_asset_id | uuid | Không |
| role | text | Có |
| email_verified_at | timestamp with time zone | Không |
| locked_at | timestamp with time zone | Không |
| locked_by | uuid | Không |
| lock_reason | text | Không |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |

Khóa và ràng buộc:

- `FOREIGN KEY (avatar_asset_id) REFERENCES foodmap.media_assets(id) ON DELETE RESTRICT`
- `CHECK ((((locked_at IS NULL) AND (locked_by IS NULL) AND (lock_reason IS NULL)) OR ((locked_at IS NOT NULL) AND (locked_by IS NOT NULL) AND (length(btrim(lock_reason)) > 0) AND (lock_reason IS NOT NULL))))`
- `CHECK ((length(btrim(display_name)) > 0))`
- `CHECK (((email = btrim(email)) AND (length(email) > 0)))`
- `FOREIGN KEY (locked_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((length(password_hash) > 0))`
- `PRIMARY KEY (id)`
- `CHECK ((role = ANY (ARRAY['owner'::text, 'admin'::text, 'user'::text])))`

## visit_plans

| Cột | Kiểu | Bắt buộc |
|---|---|---|
| id | uuid | Có |
| user_id | uuid | Có |
| restaurant_id | uuid | Có |
| party_size | smallint | Có |
| arrival_at | timestamp with time zone | Có |
| duration_minutes_snapshot | smallint | Có |
| closing_at_snapshot | timestamp with time zone | Có |
| status | text | Có |
| cancelled_at | timestamp with time zone | Không |
| cancelled_by | uuid | Không |
| cancel_reason | text | Không |
| created_at | timestamp with time zone | Có |
| updated_at | timestamp with time zone | Có |
| checked_in_at | timestamp with time zone | Không |

Khóa và ràng buộc:

- `FOREIGN KEY (cancelled_by) REFERENCES foodmap.users(id) ON DELETE RESTRICT`
- `CHECK ((((status <> 'cancelled'::text) AND (cancelled_at IS NULL) AND (cancelled_by IS NULL) AND (cancel_reason IS NULL)) OR ((status = 'cancelled'::text) AND (cancelled_at IS NOT NULL) AND (cancel_reason IS NOT NULL) AND (length(btrim(cancel_reason)) > 0))))`
- `CHECK ((duration_minutes_snapshot > 0))`
- `CHECK ((arrival_at < foodmap.plan_expires_at(arrival_at, duration_minutes_snapshot, closing_at_snapshot)))`
- `CHECK (((party_size >= 1) AND (party_size <= 20)))`
- `PRIMARY KEY (id)`
- `FOREIGN KEY (restaurant_id) REFERENCES foodmap.restaurants(id) ON DELETE RESTRICT`
- `CHECK ((status = ANY (ARRAY['planned'::text, 'cancelled'::text, 'expired'::text])))`
- `FOREIGN KEY (user_id) REFERENCES foodmap.users(id) ON DELETE RESTRICT`

Migration 011 bổ sung EXECUTE cho hàm tính hạn thuần tới catalog reader. Quyền này cho phép đánh giá biểu thức trong view; không cấp quyền đọc trực tiếp các bảng mới. Chuỗi triển khai hiện hành gồm 11 migration.
