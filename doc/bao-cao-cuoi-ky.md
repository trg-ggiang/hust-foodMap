# Tóm tắt dự án

HUST FoodMap hỗ trợ sinh viên tìm địa điểm ăn uống quanh Đại học Bách khoa Hà Nội bằng bản đồ, danh sách quán, giá món, nhóm món và thời gian di chuyển ước tính. Giá trị của hệ thống nằm ở việc đưa thông tin cần cho một quyết định ăn uống vào cùng một luồng: xác định nhu cầu, thu hẹp lựa chọn, xem vị trí và menu, rồi chuẩn bị một lần ghé quán. Sản phẩm không phải hệ thống đặt bàn có xác nhận của chủ quán.

Báo cáo trình bày quá trình phân tích và thiết kế hệ thống theo các nội dung: xác định vấn đề, khảo sát các bên liên quan, đặc tả yêu cầu và use case, quy tắc nghiệp vụ, mô hình dữ liệu, kiến trúc, hiện thực, kiểm thử và đánh giá.

Phạm vi phân tích tập trung vào thiết kế dữ liệu giai đoạn 1 và các kết quả kiểm thử tương ứng. Các yêu cầu, mô hình dữ liệu, thành phần ứng dụng và kết quả kiểm chứng được trình bày theo từng mức độ hiện thực.

[[status]]

## Danh mục thuật ngữ

| Thuật ngữ | Ý nghĩa trong dự án |
| --- | --- |
| Catalog | Tập quán, menu và thông tin công khai dùng để tìm kiếm/hiển thị |
| Fixture/sample | Dữ liệu minh họa xác định trước để thử nghiệm, không phải kết quả khảo sát thực địa |
| Provenance | Nguồn gốc thông tin: URL nguồn, ngày quan sát, nội dung và trạng thái xác minh |
| Review root/version | Gốc đánh giá duy nhất và các phiên bản nội dung nối tiếp của gốc đó |
| Projection | Dữ liệu dẫn xuất phục vụ đọc/tổng hợp, có thể tái tạo từ dữ liệu gốc hợp lệ |
| RLS | Row Level Security: cơ chế giới hạn truy cập dòng của PostgreSQL |
| Migration | Thay đổi schema có phiên bản, thực thi có kiểm soát và có kiểm tra lặp lại |
| Local trial | Chức năng thử nghiệm lưu trong trình duyệt, không đồng nghĩa tài khoản và đồng bộ server |

# 1. Vấn đề, mục tiêu và phạm vi

## 1.1. Bối cảnh bài toán

Sinh viên thường cần quyết định nơi ăn trong khoảng thời gian giữa các tiết học, với ngân sách và quãng đường giới hạn. Thông tin quán nằm rải rác trên mạng xã hội, bản đồ hoặc truyền miệng; tên món và mức giá không luôn đi kèm địa điểm, giờ mở cửa hay thông tin nhóm món. Một danh sách chỉ sắp theo điểm sao có thể không phù hợp với người chỉ có một khoảng nghỉ ngắn hoặc muốn ăn một món cụ thể.

Bài toán được phân tích từ nhu cầu tìm kiếm địa điểm ăn uống trong khu vực trường đại học và đặc điểm của hệ thống hiện hữu. Phương pháp nghiên cứu gồm phân tích yêu cầu, khảo sát mã nguồn, mô hình hóa và kiểm thử chức năng. Phạm vi đánh giá chưa bao gồm khảo sát định lượng hoặc thử nghiệm A/B.

## 1.2. Phát biểu vấn đề

Hệ thống cần hỗ trợ sinh viên tìm kiếm và so sánh các quán quanh HUST theo món ăn, giá và vị trí, đồng thời thể hiện nguồn gốc và mức độ xác minh thông tin. Mô hình tài khoản cần bảo đảm tính nhất quán, quyền riêng tư và khả năng truy vết lịch sử đối với đánh giá, danh sách cá nhân và kế hoạch ghé quán.

## 1.3. Mục tiêu và chỉ báo đánh giá

| Mã | Mục tiêu | Chỉ báo/tiêu chí có thể kiểm tra |
| --- | --- | --- |
| OBJ01 | Rút ngắn luồng tìm và xem quán | Người dùng tìm/lọc và mở chi tiết mà không phải rời trang bản đồ |
| OBJ02 | Đồng nhất thông tin giữa danh sách và map | Cùng tập ID sau lọc, chọn quán phản ánh lên marker và sidebar |
| OBJ03 | Minh bạch nguồn dữ liệu | Envelope có source; seed có nhãn sample; không sinh sao/độ đông giả trong DB |
| OBJ04 | Bảo toàn quy tắc nghiệp vụ dữ liệu | CHECK/FK/UQ/trigger và kiểm thử từ chối dữ liệu sai |
| OBJ05 | Bảo vệ dữ liệu cá nhân | Catalog reader không đọc users, auth_tokens, auth_sessions hoặc review riêng |
| OBJ06 | Có thể tái lập triển khai | Migration có checksum/ledger, seed lặp an toàn, lệnh verify và bằng chứng |

Các chỉ báo trên là tiêu chí thiết kế hoặc kiểm thử. Chưa có đo lường người dùng thực tế để kết luận thời gian tìm quán giảm bao nhiêu phần trăm. Đánh giá hiệu năng ở chương kiểm thử cũng không thay thế benchmark trên hạ tầng production.

## 1.4. Các bên liên quan

| Bên liên quan | Nhu cầu | Trách nhiệm/giới hạn |
| --- | --- | --- |
| Khách chưa đăng nhập | Xem bản đồ, quán/menu, tìm kiếm | Không được truy cập dữ liệu tài khoản hay kế hoạch riêng |
| Thành viên | Lưu quán, quán ruột, đánh giá, kế hoạch | Quyền ghi nhạy cảm cần xác minh email và không bị khóa |
| Admin | Cập nhật quán/menu, xử lý báo cáo | Không sửa điểm sao hoặc nội dung đánh giá thay tác giả |
| Chủ hệ thống | Quản trị và cấp/gỡ admin | Luồng chuyển quyền owner cần kiểm soát riêng |
| Nhóm phát triển/vận hành | Chất lượng, bảo mật, sao lưu | Quản lý migration, credential và kiểm tra triển khai |
| Chủ quán | Nguồn thông tin bên ngoài | Chưa là actor thao tác trực tiếp; chưa có xác nhận đặt bàn |

## 1.5. Phạm vi và ngoài phạm vi

Phạm vi sản phẩm giai đoạn 1 gồm tài khoản, catalog quán/menu, đánh giá quán và món có phiên bản, quán đã lưu, quán ruột, kế hoạch ghé trong ngày, báo cáo vi phạm và thông báo trong app. Phạm vi hiện thực chạy được của bản mã nguồn hẹp hơn: khám phá catalog và bản đồ; các thao tác lưu/kế hoạch tại trình duyệt đang là thử nghiệm; nhánh đọc catalog PostgreSQL được bổ sung trong đợt hoàn thiện này.

Không đưa vào phạm vi: thanh toán, đặt chỗ cần chủ quán xác nhận, chủ quán tự quản lý menu, thu thập lịch sử vị trí người dùng, tự xác nhận đã đến/đã rời, thông báo email nghiệp vụ hay suy diễn số người có kế hoạch thành độ đông thực tế. Những trạng thái dự kiến rộng hơn trong shared contracts không tự mở rộng phạm vi database đã chốt.

# 2. Khảo sát hệ thống hiện hữu và yêu cầu

## 2.1. Căn cứ phân tích

Nguồn phân tích gồm README, tài liệu phạm vi `doc/farse 1.md`, thiết kế `doc/db.md` và `doc/schema-design.md`, mã nguồn Next.js/NestJS, hợp đồng dữ liệu dùng chung và các migration SQL. Kiến trúc triển khai sử dụng PostgreSQL trên Supabase; kiểm thử dữ liệu cục bộ được thực hiện bằng PGlite. Các chính sách nghiệp vụ chưa xác định được tổng hợp trong phụ lục.

## 2.2. Yêu cầu chức năng

| Mã | Yêu cầu | Actor | Mức ưu tiên |
| --- | --- | --- | --- |
| FR01 | Xem quán, menu, giá và vị trí trên bản đồ | Khách | Bắt buộc |
| FR02 | Tìm tên quán/món/địa chỉ với tiếng Việt không dấu | Khách | Bắt buộc |
| FR03 | Lọc theo nhóm món, ngân sách, mở cửa và sắp xếp | Khách | Bắt buộc |
| FR04 | Chọn quán đồng bộ giữa marker và danh sách | Khách | Bắt buộc |
| FR05 | Xem đường đi bộ trong phạm vi mạng đường cục bộ | Khách | Nên có |
| FR06 | Đăng ký, xác minh email, đăng nhập và đặt lại mật khẩu | Thành viên | Bắt buộc ở thiết kế đầy đủ |
| FR07 | Quản lý hồ sơ công khai không lộ email | Thành viên | Bắt buộc ở thiết kế đầy đủ |
| FR08 | Tạo/sửa/xóa logic đánh giá quán hoặc món | Thành viên xác minh | Bắt buộc |
| FR09 | Lưu lịch sử phiên bản và ảnh của đánh giá | Tác giả/hệ thống | Bắt buộc |
| FR10 | Tổng hợp sao hiện tại và đóng góp sao theo tháng | Hệ thống | Bắt buộc |
| FR11 | Quản lý danh sách quán đã lưu riêng tư | Thành viên | Bắt buộc |
| FR12 | Quản lý quán ruột, quyền công khai và món nên thử | Thành viên | Bắt buộc |
| FR13 | Tạo/sửa/hủy kế hoạch ghé trong ngày, số người 1-20 | Thành viên xác minh | Bắt buộc |
| FR14 | Công khai tổng số người có kế hoạch còn hiệu lực | Khách xem catalog | Bắt buộc |
| FR15 | Hủy kế hoạch và thông báo khi quán ngừng hoạt động | Hệ thống/admin | Bắt buộc |
| FR16 | Lập/cập nhật quán, món, lựa chọn giá và nhóm món | Admin | Bắt buộc |
| FR17 | Báo cáo vi phạm và xử lý có lý do/audit | Thành viên/admin | Bắt buộc |
| FR18 | Khóa tài khoản, cấp/gỡ admin theo vai trò | Admin/owner | Bắt buộc |
| FR19 | Theo dõi nguồn gốc và trạng thái xác minh thông tin | Admin/hệ thống | Bắt buộc khi dùng dữ liệu thật |
| FR20 | Catalog PostgreSQL, migration và kiểm tra triển khai | Backend/vận hành | Bắt buộc |

## 2.3. Yêu cầu phi chức năng

| Mã | Yêu cầu | Cách đánh giá |
| --- | --- | --- |
| NFR01 | Riêng tư theo nguyên tắc quyền tối thiểu | Thử đọc bảng nhạy cảm bằng catalog reader phải bị từ chối |
| NFR02 | Nhất quán giao dịch | Review gốc, version, ảnh và pointer phải commit cùng transaction |
| NFR03 | Khả năng khôi phục lỗi mạng | Timeout hữu hạn, HTTP 503 an toàn, UI có trạng thái thử lại |
| NFR04 | Khả năng bảo trì | Tách route/server loader/client feature/API/contracts; migration có phiên bản |
| NFR05 | Khả năng sử dụng trên nhiều kích thước màn hình | Desktop song song map-list; mobile bố cục xếp; kiểm tra UI trực tiếp |
| NFR06 | Truy xuất nguồn gốc thay đổi | Review append-only, moderation/audit có actor, thời điểm và lý do |
| NFR07 | Không làm giả dữ liệu thực tế | Zero khi chưa có sao; source=sample; không tạo lượt ghé minh họa thành số thật |
| NFR08 | Bảo mật cấu hình | URL backend nội bộ ở server; credential không trong NEXT_PUBLIC hay báo cáo |
| NFR09 | Tái lập kiểm thử | PostgreSQL tạm, dữ liệu kiểm thử xác định, tách bằng chứng local và cloud |
| NFR10 | Quản lý kết nối hữu hạn | Pool tối đa 5/backend instance, timeout kết nối và statement hữu hạn |

Mục tiêu thời gian phản hồi và số người dùng đồng thời chưa được đo/chốt bằng yêu cầu định lượng. Không dùng thời gian chạy build hay một request localhost làm bằng chứng hệ thống đáp ứng tải thực tế. Khi triển khai production cần thống nhất SLO, tập dữ liệu và kịch bản tải trước khi kết luận.

## 2.4. Ma trận phân quyền nghiệp vụ

| Thao tác | Khách | Thành viên hợp lệ | Admin | Owner |
| --- | --- | --- | --- | --- |
| Xem quán/menu/tìm kiếm | Có | Có | Có | Có |
| Xem email, token của người khác | Không | Không | Không qua catalog | Không qua catalog |
| Ghi đánh giá của chính mình | Không | Xác minh email | Theo tư cách tác giả | Theo tư cách tác giả |
| Xem danh sách lưu/kế hoạch riêng | Không | Chỉ bản thân | Không mặc nhiên | Không mặc nhiên |
| Sửa quán/menu | Không | Không | Có | Có |
| Ẩn nội dung vi phạm | Không | Không | Có lý do | Có lý do |
| Sửa sao thay tác giả | Không | Không | Không | Không |
| Cấp/gỡ quyền admin | Không | Không | Không | Có |

Ma trận trên mô tả quyền nghiệp vụ mục tiêu. Trong thiết kế truy cập catalog, tài khoản đọc chỉ được cấp SELECT trên view công khai. RLS áp dụng nguyên tắc từ chối mặc định đối với các bảng riêng; quyền nghiệp vụ theo actor được thực thi tại tầng dịch vụ.

## 2.5. Đối chiếu các đồ án công khai của sinh viên HUST

Các đồ án ITSS/HUST công khai trên GitHub được sử dụng làm tài liệu tham khảo về tổ chức hồ sơ phân tích và thiết kế. Đồ án AIMS nhóm 2, học kỳ 2024.2, tổ chức tài liệu theo các phần yêu cầu, phân tích, thiết kế, lập trình và kiểm thử. Phần Data Modeling trình bày ERD, lược đồ quan hệ, đặc tả bảng và SQL [H1].

Tài liệu Usecase Specifications của AIMS HUST phân chia đặc tả thành tiền điều kiện, hậu điều kiện, luồng chính, ngoại lệ và dữ liệu vào/ra [H2]. Cấu trúc này được áp dụng cho các nghiệp vụ tìm quán, đánh giá và lập kế hoạch của FoodMap.

| Nguồn | Điểm đối chiếu | Áp dụng có giới hạn |
| --- | --- | --- |
| AIMS nhóm 2 - ITSS 2024.2 [H1] | Yêu cầu, thiết kế, dữ liệu và test | Tổ chức mô hình, đặc tả vật lý và kết quả kiểm thử |
| AIMS Usecase Specifications [H2] | Cấu trúc đặc tả và I/O | Viết lại bằng miền nghiệp vụ FoodMap |
| Restaurant Recommendation Web - ITSS-2/HUST [H3] | MVP, mock và localStorage | Phân biệt nguyên mẫu UI với database đã kiểm chứng |
| Hust Pet Joy ITSS [H4] | Vai trò, công nghệ và hướng dẫn chạy | Trình bày ma trận phân quyền và quy trình tái lập môi trường |

Danh mục nguồn, URL và phiên bản commit được lưu trong doc/hust-reference-notes.md và phần tài liệu tham khảo.

# 3. Mô hình use case và đặc tả

## 3.1. Ranh giới hệ thống

Sơ đồ dưới gom các use case gần nhau để đọc được trên trang A4. Đường nối biểu diễn actor tham gia, không phải luồng dữ liệu hoặc thứ tự thực thi. Điều kiện đăng nhập/xác minh được ghi trong tiền điều kiện của từng use case; không mặc định mọi hành động đều “include đăng nhập” vì một phiên hợp lệ có thể đã tồn tại.

[[diagram:usecase]]

## 3.2. Danh mục và trạng thái use case

| Mã | Use case | Trạng thái hiện thực |
| --- | --- | --- |
| UC01 | Tìm và lọc quán | UI/API đọc catalog đã có |
| UC02 | Xem chi tiết quán và menu | UI/API đã có |
| UC03 | Xem vị trí và đường đi bộ | UI có mạng đường cục bộ, giới hạn phạm vi |
| UC04 | Đăng ký/đăng nhập/xác minh | Schema có; API xác thực chưa có |
| UC05 | Quản lý hồ sơ | Schema có; giao diện/API hồ sơ chưa hoàn chỉnh |
| UC06 | Viết/sửa/xóa đánh giá | Schema và quy tắc SQL có; API ghi chưa có |
| UC07 | Xem điểm sao và tổng hợp tháng | View SQL có; biểu đồ/luồng API đầy đủ chưa có |
| UC08 | Lưu quán và quán ruột | UI thử nghiệm local; schema riêng tư có |
| UC09 | Tạo/sửa/hủy kế hoạch ghé | UI local; trigger và schema SQL có; chưa đồng bộ server |
| UC10 | Xem số người có kế hoạch | View SQL tổng hợp có; không phải đo độ đông |
| UC11 | Quản lý quán và menu | Schema có; UI/API admin chưa có |
| UC12 | Báo cáo và kiểm duyệt nội dung | Schema có; workflow API chưa có |
| UC13 | Quản lý tài khoản và quyền admin | Schema có; service RBAC chưa có |
| UC14 | Triển khai và kiểm tra catalog DB | Công cụ và kiểm thử local có; trạng thái cloud theo bằng chứng |

[[usecases]]

# 4. Quy tắc nghiệp vụ và mô hình hành vi

## 4.1. Danh mục quy tắc

| Mã | Quy tắc | Cơ chế hỗ trợ |
| --- | --- | --- |
| BR01 | Một email chuẩn hóa không phân biệt hoa/thường là duy nhất | Unique index lower(email), trim CHECK |
| BR02 | Tối đa một owner trong schema | Partial unique index role=owner; bảo vệ owner cuối cần service |
| BR03 | Một gốc review/người/đối tượng dù đã xóa logic | Hai partial unique index, không lọc deleted_at |
| BR04 | Review chỉ nhắm quán hoặc món, không đồng thời cả hai | CHECK đúng một FK khác NULL |
| BR05 | Điểm là bước nửa sao, từ 1 đến 5 | rating_units 2..10, hiển thị chia 2 |
| BR06 | Version tăng tuần tự và pointer thuộc đúng review | Trigger và FK ghép deferred |
| BR07 | Lịch sử và snapshot ảnh không sửa/xóa trực tiếp | Append-only trigger, ảnh thêm trong transaction tạo version |
| BR08 | Sửa riêng nội dung không tự là lượt chấm sao mới | rating_submitted và kiểm tra không đổi sao khi false |
| BR09 | Mỗi người đóng góp một bản chấm cho review trong tháng | PK/unique projection tháng theo review |
| BR10 | Điểm tháng cũ không mất chỉ vì tác giả xóa review | Projection tách trạng thái hiển thị; xử lý withdrawn có chủ đích |
| BR11 | Món nên thử phải thuộc đúng quán ruột | Foreign key ghép dish_id, restaurant_id |
| BR12 | Quán đã lưu luôn riêng tư; quán ruột mặc định riêng tư | Schema tách danh sách, visibility; cần service ownership khi mở API ghi |
| BR13 | Kế hoạch chỉ trong hôm nay theo Asia/Saigon | Trigger so sánh ngày và giờ |
| BR14 | Số người 1..20 là số cuối cùng, không cộng người tạo | CHECK party_size; comment nghiệp vụ |
| BR15 | Mỗi người chỉ một kế hoạch planned còn hiệu lực | Expire lịch cũ và partial unique index |
| BR16 | Hết hiệu lực không quá giờ đóng cửa | Snapshot duration và LEAST với closing_at_snapshot |
| BR17 | Quán ngừng hoạt động hủy lịch còn hiệu lực và thông báo | Trigger thay status, notification có dedupe_key |
| BR18 | Tổng công khai gồm mọi lịch chưa hết hạn, kể cả giờ đến tương lai | View restaurant_planned_counts |
| BR19 | Nguồn minh họa không được tự coi là đã xác minh | data_source và verification_status riêng |
| BR20 | Không lộ dữ liệu riêng qua catalog | View payload tường minh, reader chỉ SELECT view |

## 4.2. Vòng đời kế hoạch

[[diagram:plan-state]]

Database giai đoạn 1 lưu ba trạng thái `planned`, `cancelled`, `expired`. View loại ngay lịch có hạn tính bởi `plan_expires_at(...) <= statement_timestamp()` kể cả khi bản ghi chưa được job cập nhật status. Khi tạo lịch mới, trigger có thể chuyển lịch planned đã hết hạn của tài khoản thành expired. Vì vậy “không còn hiệu lực” là điều kiện thời gian và trạng thái, không chỉ là một nhãn status.

Contracts có thêm các tên như travelling/arrived/left và UI local còn có trạng thái arrived phục vụ thử nghiệm. Đây là chênh lệch giữa ý tưởng mở rộng và schema giai đoạn 1; không được ghi các giá trị đó vào DB hiện tại. Cần thống nhất lại contract trước khi xây API kế hoạch đồng bộ.

## 4.3. Vòng đời đánh giá

Một review root đại diện lâu dài cho quan hệ giữa người dùng và đối tượng. Mỗi lần tạo/sửa/tạo lại sinh một review_version mới; pointer hiện tại được đổi trong cùng transaction. Tác giả xóa logic không làm mất lịch sử và không tạo một root mới để né unique. Trạng thái kiểm duyệt độc lập với trạng thái xóa của tác giả, tránh việc sửa hoặc tạo lại làm nội dung đang bị ẩn tự xuất hiện.

Điểm hiện tại lấy từ version hiện tại của review còn hiển thị và có moderation eligible. Điểm tháng lấy từ projection đóng góp của tháng, không đơn giản truy ngược nội dung hiện tại rồi áp cho mọi tháng. Cách xử lý người dùng xóa trong tháng đang diễn ra và quy tắc khôi phục sau ẩn vẫn là quyết định sản phẩm cần chốt; service không được âm thầm chọn thay.

## 4.4. Hoạt động xử lý tìm quán

[[diagram:discovery-activity]]

Khi tải lần đầu, Next.js server loader gọi NestJS; dữ liệu hợp lệ được truyền vào client feature. Trong phiên khám phá, bộ lọc chủ yếu áp trên catalog đã tải để map và danh sách phản hồi nhất quán. Khi tải ban đầu lỗi, giao diện hiển thị trạng thái có nút Thử lại, gọi API cùng nguồn thông qua proxy. Không xem lỗi database là lý do tự thay dữ liệu thật bằng fixture mà không báo người dùng.

# 5. Thiết kế dữ liệu và ERD

## 5.1. Quan điểm mô hình hóa

Mô hình dùng PostgreSQL với schema ứng dụng `foodmap`. Mỗi chi nhánh/địa điểm là một restaurant độc lập. Menu tách dishes và dish_options để một món có nhiều lựa chọn giá; nhóm món là quan hệ nhiều-nhiều. Tài khoản, phiên/token, lịch sử đánh giá và dữ liệu cá nhân nằm ngoài projection catalog công khai. Provenance tách khỏi catalog để việc có một URL nguồn không đồng nghĩa đã có tọa độ/menu/ảnh đủ để công khai một quán.

Khóa thực thể dùng UUID; khóa bảng nối là khóa ghép khi phù hợp. Giá VND dùng numeric(12,0), tọa độ dùng numeric(9,6), thời điểm dùng timestamptz. Ngày/tháng nghiệp vụ dùng Asia/Saigon. Không dùng float cho tiền và không lưu vị trí lịch sử của người dùng. Chính sách giờ mở ban đầu là một khoảng cùng ngày, opening_time < closing_time; chưa hỗ trợ nhiều ca hoặc qua nửa đêm.

## 5.2. ERD tổng quan theo phân hệ

[[diagram:domain-erd]]

Sáu phân hệ chia trách nhiệm, không phải sáu database độc lập. Các bảng dùng chung users, media_assets, restaurants và dishes tạo liên kết xuyên phân hệ. Các sơ đồ sau biểu diễn quan hệ chính và bội số để bảo đảm dễ đọc trên A4; danh sách FK, khóa ghép và CHECK đầy đủ có trong từ điển dữ liệu được trích từ PostgreSQL kiểm thử, tránh bỏ mất chi tiết trong sơ đồ tổng quan.

## 5.3. ERD tài khoản và media

[[diagram:identity-erd]]

users chứa hồ sơ và trạng thái tài khoản; auth_sessions chứa hash refresh token chứ không lưu token thô; auth_tokens tách mục đích xác minh email/đặt lại mật khẩu. media_assets giữ metadata và storage_key, không chứa byte ảnh. Có vòng FK hợp lệ giữa avatar của user và người upload media nên FK avatar được bổ sung sau khi hai bảng đã tồn tại. Danh tính Supabase Auth chưa được ánh xạ tự động vào users; không dùng auth.uid() với một khóa ứng dụng không có quan hệ đã thiết kế.

## 5.4. ERD quán, menu và nguồn dữ liệu

[[diagram:catalog-erd]]

restaurants lưu tọa độ, giờ mở, trạng thái và thời lượng ghé mặc định. dishes thuộc một quán, dish_options thuộc một món; category liên kết qua dish_category_links. restaurant_source_records có URL làm khóa nguồn, ngày quan sát và giá/giờ được công bố. Liên kết restaurant_id của một nguồn có thể NULL vì chưa xác minh ánh xạ; không tự ghép quán chỉ dựa tên gần giống.

## 5.5. ERD đánh giá có phiên bản

[[diagram:review-erd]]

Đây là khu vực cần transaction chặt nhất. FK ghép của current_version_no bảo đảm pointer không trỏ sang review khác; constraint được hoãn đến cuối transaction để có thể insert root rồi version. Các bảng ảnh, moderation và contribution dùng khóa version để luôn biết nội dung nào được nói tới. review_events là nhật ký sự kiện nghiệp vụ; audit_events là nhật ký thay đổi rộng hơn, không nên dùng một bảng thay cho cả hai ngữ nghĩa.

## 5.6. ERD danh sách cá nhân và kế hoạch

[[diagram:lists-erd]]

saved_restaurants là danh sách muốn thử riêng tư; favorite_restaurants là quán ruột có thể công khai theo từng mục; favorite_dishes chọn món nên thử trong đúng quán. visit_plans không là đặt bàn: không có actor chủ quán xác nhận và không bảo đảm chỗ ngồi. Tổng số người chỉ là thông tin dự định, không phải thống kê hiện diện.

## 5.7. ERD kiểm duyệt và thông báo

[[diagram:moderation-erd]]

content_reports nhận báo cáo nhắm một review hoặc lời giới thiệu quán ruột; moderation_actions lưu thao tác và lý do; notifications chứa thông báo in-app có dedupe_key; audit_events ghi dấu thay đổi. CHECK num_nonnulls giới hạn mục tiêu hợp lệ và trigger đối chiếu action với mục tiêu report. Service vẫn phải kiểm tra actor có quyền admin và viết đủ action/notification trong cùng transaction.

## 5.8. Chuẩn hóa và dữ liệu dẫn xuất

Lược đồ quan hệ sau tổng hợp PK/FK từ database đã thực thi. Khóa và CHECK đầy đủ có trong từ điển dữ liệu; không thêm quan hệ chỉ tồn tại trong ý tưởng UI.

[[relational-schema]]

Schema hiện hành gồm 30 bảng nghiệp vụ và 8 view sau migration 010. Giờ mở cửa và nhóm món của quán được tách thành restaurant_opening_intervals và restaurant_food_groups. favorite_dishes chỉ lưu khóa danh sách và món; trigger bảo đảm cùng quán. Người yêu cầu xét lại được suy ra từ chủ đánh giá. visit_plans giữ snapshot lịch sử nhưng không lưu expires_at; hàm plan_expires_at tính hạn khi đọc. Hành động kiểm duyệt tách thông tin chung, liên kết báo cáo và đích trực tiếp. Giá công bố và thời điểm kiểm tra được đọc từ bản ghi nguồn qua FK. Các phụ thuộc dư đã xác định được phân rã; với tập phụ thuộc nghiệp vụ hiện hành, mô hình dữ liệu gốc phù hợp 3NF. View có thể tổng hợp JSON và số liệu để phục vụ API.

### Kiểm chứng phụ thuộc hàm sau phân rã

| Quan hệ | Phụ thuộc đã loại bỏ | Mô hình hiện hành |
|---|---|---|
| favorite_dishes | favorite_id hoặc dish_id xác định restaurant_id | Chỉ giữ khóa danh sách/món và position; trigger đối chiếu quán |
| review_reconsideration_requests | review_id xác định requested_by | Lấy người yêu cầu qua reviews.user_id |
| visit_plans | Ba dữ kiện thời gian xác định expires_at | Tính bằng plan_expires_at; không lưu cột dẫn xuất |
| restaurants | Danh sách giờ và nhóm món trong một ô | Hai quan hệ con với các giá trị nguyên tử |
| moderation_actions | report_id xác định đích kiểm duyệt | Tách quan hệ xử lý báo cáo và đích trực tiếp |

Các thuộc tính mô tả trong những quan hệ đã phân rã phụ thuộc đầy đủ vào khóa ứng viên của quan hệ tương ứng. Snapshot thời lượng và giờ đóng cửa của kế hoạch là dữ kiện lịch sử, không phụ thuộc cấu hình hiện tại của quán. Giá công bố được đọc từ bản ghi nguồn; JSON của view chỉ là cách đóng gói phản hồi API. Kiểm định áp dụng cho tập phụ thuộc nghiệp vụ đã xác định, không suy luận từ khóa UUID hoặc từ việc dữ liệu thử nghiệm chưa có lỗi.


Một số dữ liệu cố ý chụp snapshot: thời lượng/giờ đóng của kế hoạch và phiên bản/ảnh đánh giá. Chúng không phải dư thừa vô nghĩa, vì cần tái hiện sự kiện theo thời điểm xảy ra dù cấu hình hiện tại thay đổi. Projection tháng là dữ liệu dẫn xuất có chủ đích phục vụ thống kê; phải có quy tắc tái dựng và giữ nhất quán bằng transaction/trigger.

## 5.9. Khóa, ràng buộc và chỉ mục

FK dùng RESTRICT cho phần lớn dữ liệu có lịch sử để tránh xóa dây chuyền. Quan hệ món nên thử dùng FK riêng và trigger đối chiếu quán; không lưu restaurant_id dư trong favorite_dishes. Partial unique index biểu diễn một owner, một review root theo đối tượng và một kế hoạch planned mỗi user. FK được lập index theo các đường truy cập quan trọng; các index theo user/thời gian, restaurant/closing_at_snapshot và arrival_at và hàng chờ report phục vụ các truy vấn đã dự kiến.

Hiệu quả chỉ mục được đánh giá bằng EXPLAIN (ANALYZE, BUFFERS), số lượng dòng và phân bố giá trị trên tập dữ liệu triển khai. Bộ lập kế hoạch có thể lựa chọn quét tuần tự đối với bảng nhỏ hoặc điều kiện ít chọn lọc. Phạm vi thực nghiệm giai đoạn 1 chưa bao gồm benchmark tải lớn hoặc đo lường nhiều kết nối đồng thời.

## 5.10. View và projection công khai

| View | Vai trò | Dữ liệu cần bảo vệ |
| --- | --- | --- |
| restaurant_price_ranges | Min/max giá lựa chọn còn bán | Không công khai giá của lựa chọn đã tắt |
| current_rating_stats | Sao hiện tại và số tác giả hợp lệ | Không trả body hoặc danh tính riêng |
| monthly_rating_stats | Sao theo đóng góp từng tháng | Không suy ra lịch sử riêng từ catalog |
| restaurant_planned_counts | Tổng party_size lịch còn hiệu lực | Không trả user_id, giờ đến từng người |
| restaurant_catalog | Quán active, ảnh ready, category, giờ mở hiện tại | Không trả người tạo/cập nhật quán |
| api_restaurant_catalog | JSON theo Restaurant contract, một hàng/quán đủ menu | Chỉ field tường minh, không SELECT * từ dữ liệu cá nhân |

[[dictionary]]

# 6. Kiến trúc và thiết kế thành phần

## 6.1. Kiến trúc tổng thể

[[diagram:architecture]]

Monorepo npm gồm apps/web (Next.js App Router, React), apps/api (NestJS) và packages/contracts. Route Next.js là Server Component; phần tương tác nằm trong client feature; MapLibre được tải động trên browser. Server loader chỉ biết URL backend nội bộ. Browser gọi cùng nguồn /api; rewrite phía Next.js chuyển tới NestJS, tránh phát tán URL database hoặc địa chỉ backend nội bộ qua biến NEXT_PUBLIC.

Trong backend, controller nhận DTO hợp lệ rồi gọi service; service áp bộ lọc chung trên Restaurant; repository đóng gói truy vấn PostgreSQL và DataEnvelope. Với DATABASE_URL, dữ liệu đọc từ view catalog. Không cấu hình DB hoặc chọn sample rõ ràng thì có thể chạy fixture phục vụ phát triển. Nếu đã chọn database mà truy vấn lỗi, trả 503 đã lược thông tin nhạy cảm thay vì trộn sang fixture.

## 6.2. Trách nhiệm module

| Thành phần | Trách nhiệm | Không nên đảm nhận |
| --- | --- | --- |
| app/page.tsx và server/restaurants.ts | Tải catalog theo request, truyền initial props | Quản lý localStorage hoặc secret phía client |
| CatalogClient | Loading/error/retry và vòng đời request | Đọc trực tiếp PostgreSQL |
| FoodMap/discovery components | Danh sách, chọn quán, map và chức năng thử nghiệm | Giả lập API ghi đã có trên server |
| discovery-query model/hook | Parse/serialize URL, lọc/sắp xếp, state | Bảo đảm phân quyền server |
| walking-route | Tìm tuyến trong mạng đường cục bộ | Cam kết chỉ đường toàn thành phố |
| RestaurantsController/DTO | HTTP, validation query, status | Nối trực tiếp connection string vào SQL |
| RestaurantsService | Luật đọc/lọc catalog và 404 | Trả credential hoặc DB error nguyên bản |
| CatalogRepository | Pool, query tham số hóa, mapping envelope, 503 | Quyết định quyền ghi review/plan chưa có |
| SQL/view | Toàn vẹn và projection an toàn | Thay thế toàn bộ xác thực/RBAC của service |

## 6.3. Sơ đồ lớp đường đọc catalog

[[diagram:class-model]]

Sơ đồ lớp tập trung vào những thành phần thực có trong đường đọc, không vẽ controller/service cho các chức năng ghi chưa xây. Controller phụ thuộc RestaurantsService qua dependency injection; service dùng CatalogRepository; repository quản lý pg.Pool và trả DataEnvelope. Restaurant là interface hợp đồng dùng chung, không phải ORM entity hoặc bảng được lưu nguyên một JSON tùy ý trong database.

## 6.4. Sequence tải catalog

[[diagram:catalog-sequence]]

Khác biệt so với kiến trúc chỉ fetch trên client là server có thể cung cấp catalog ngay trong lần render đầu. React cache gom việc gọi loader trong phạm vi phù hợp của render, không được hiểu là cache vĩnh viễn dữ liệu Supabase. fetch đặt no-store, route force-dynamic; build không cần kết nối API. Timeout hữu hạn giúp người dùng nhận trạng thái phục hồi thay vì chờ vô hạn.

## 6.5. Sequence ghi đánh giá - thiết kế cho bước tích hợp tiếp

[[diagram:review-sequence]]

Luồng này là hợp đồng thiết kế, chưa là endpoint đã triển khai. Với edit, service khóa review root trước khi chọn version_no kế tiếp; insert version, ảnh và event; cập nhật pointer; commit. Nếu ảnh, pointer hoặc contribution sai, rollback toàn bộ. Không dùng thao tác UPDATE review_versions để sửa lịch sử. Trường hợp concurrent edit cần xử lý conflict/retry và kiểm thử hai kết nối thật trước khi phát hành.

## 6.6. Transaction kế hoạch và xử lý cạnh tranh

Service dự kiến khóa theo cùng thứ tự quán → user → plan để giảm deadlock. Trigger kiểm tra tài khoản đã xác minh, chưa khóa, quán active, giờ đến hợp lệ và snapshot hết hạn. Unique planned bảo vệ trường hợp hai request cùng user lọt kiểm tra ứng dụng. PostgreSQL có thể vẫn trả lỗi cạnh tranh; service cần retry có giới hạn cho lỗi có thể retry, không retry mọi lỗi validation.

Khi admin ngừng hoạt động quán, thay status và hủy kế hoạch/thông báo là một transaction qua trigger. Đổi giờ đóng hoặc duration mặc định là nghiệp vụ khác; không tự diễn giải là hủy mọi lịch nếu yêu cầu chưa chốt. Không cho đổi restaurant_id của plan; muốn đổi quán phải hủy rồi tạo mới.

# 7. Thiết kế thuật toán, API và trải nghiệm

## 7.1. Tìm kiếm tiếng Việt và lọc nhóm món

Tên quán, category, các category phụ, địa chỉ và tên món được ghép để so khớp. Chuẩn hóa dùng Unicode NFD, bỏ dấu kết hợp, đổi đ/Đ thành d/D rồi lowercase. Cách này đáp ứng truy vấn “co hanh” tìm “cô Hạnh” mà không làm thay đổi dữ liệu lưu gốc. DTO giới hạn q và từ chối field không hỗ trợ; maxPrice phải là số không âm, openOnly nhận true/false đúng định dạng.

Một quán có thể thuộc nhiều nhóm món theo thành phần thực đơn. Chẳng hạn, quán chay phục vụ cơm rau củ và bún nấm được phân loại đồng thời vào Cơm, Ăn chay và Bún & phở. Thư viện food-groups cung cấp quy tắc dùng chung cho frontend và API. Thuật toán tìm kiếm thực hiện duyệt tuyến tính trên catalog; tối ưu full-text hoặc trigram thuộc hướng mở rộng khi quy mô dữ liệu tăng.

## 7.2. Đường đi bộ và ước tính thời gian

Mạng đường đi bộ lưu tọa độ [longitude, latitude] và cạnh vô hướng, dẫn xuất từ OpenStreetMap trong vùng nhỏ quanh HUST. Thuật toán chọn nút gần điểm đầu/cuối trong bán kính 90 m. A* ưu tiên g(n)+h(n), với chi phí và heuristic đều dùng cùng phép xấp xỉ khoảng cách mặt phẳng địa phương. Candidate set được quét để tìm điểm ưu tiên tốt nhất; đây không phải implementation heap tối ưu.

Trong trường hợp xấu, việc quét candidate có thể dẫn tới thành phần chi phí O(V²); dựng adjacency O(V+E), tìm nút gần O(V), bộ nhớ O(V+E). Báo cáo không ghi O((V+E)logV) vì mã hiện tại chưa dùng priority queue. Tuyến trả độ dài giữa các nút trên mạng, chưa cộng đoạn nối chính xác từ tọa độ đầu/cuối vào nút gần nhất. Nếu ngoài phạm vi hoặc mất kết nối mạng đường, cần thông báo hạn chế thay vì bịa tuyến.

Bộ lọc thời gian đi bộ với vị trí người dùng dùng khoảng cách Haversine đường chim bay chia 80 m/phút; đây là ước tính khác với tuyến A*. Khi không có vị trí, UI còn sử dụng trường walk theo dữ liệu minh họa. Bản DB không tạo walk/wait quan sát giả, đặt giá trị chưa có là 0 theo contract cũ. Vì vậy trước khi dùng bộ lọc thời gian làm cam kết thực tế cần chuẩn hóa contract sang giá trị nullable hoặc tính từ tọa độ gốc đáng tin cậy. Tổng thời gian bữa ăn cũng chỉ là heuristic, chưa có dữ liệu chờ tại quán.

## 7.3. Hợp đồng API hiện có

| Phương thức/route | Đầu vào | Kết quả chính | Lỗi đáng chú ý |
| --- | --- | --- | --- |
| GET /api/health | Không | status=ok, kiểm tra tiến trình | Không thay kiểm tra readiness DB |
| GET /api/restaurants | q, category, maxPrice, openOnly | DataEnvelope của danh sách Restaurant | 400 query sai; 503 DB không khả dụng |
| GET /api/restaurants/:id | public_id/slug | DataEnvelope của một Restaurant | 404 ID không có; 503 DB lỗi |

DataEnvelope gồm data, source và updatedAt. Source chỉ verified khi toàn tập trả về verified; nếu toàn sample thì sample; tập trộn không được gắn verified. ID truy vấn database là tham số $1, không nối từ chuỗi người dùng. Contract Restaurant hiện có rating/reviews/plans kiểu số, nên DB dùng 0 khi chưa có dữ liệu hợp lệ, không seed số sao để giao diện đẹp hơn.

API hiện chưa có POST/PATCH/DELETE nghiệp vụ cho tài khoản, review, favorites, plan hay admin. Phần đề xuất endpoint cho các chức năng đó là thiết kế tiếp theo, không phải danh sách API đã chạy: POST /auth/register, POST /reviews, POST /visit-plans, PATCH /visit-plans/:id, POST /reports và PATCH /admin/restaurants/:id. Cần đặc tả authorization, idempotency, version conflict và validation trước khi đưa vào triển khai.

## 7.4. Thiết kế UI và trạng thái lỗi

Giao diện desktop giữ map và danh sách cạnh nhau để hỗ trợ so sánh; khi màn hình nhỏ, bố cục xếp giúp nội dung đọc được. Chọn/hover quán làm nổi marker; marker được phân cụm khi cần. Drawer/modal dùng primitive hỗ trợ accessibility; request có AbortController để hủy khi unmount hoặc retry thay request cũ. Trạng thái lỗi cần có nội dung có thể hành động và nút Thử lại.

Một số chức năng nâng cao trong FoodMap đang dùng localStorage. Điều này chỉ lưu trạng thái trên browser hiện tại, không chứng minh đã xác thực, phân quyền hoặc đồng bộ nhiều thiết bị. Báo cáo đánh giá chúng như nguyên mẫu giao diện, đồng thời chỉ ra schema tương ứng và công việc nối backend còn lại.

[[screenshots]]

# 8. Hiện thực database và bảo mật Supabase

## 8.1. Migration có kiểm soát

| Tệp | Nội dung | Tính chất |
| --- | --- | --- |
| 001_phase1.sql | 24 bảng nghiệp vụ, FK/CHECK/index/trigger, 4 view tổng hợp | Khởi tạo cấu trúc gốc |
| 002_catalog.sql | public_slug, data_source, restaurant_catalog | Giữ liên kết quán công khai và dữ liệu đọc |
| 003_restaurant_sources.sql | Bảng ghi nguồn thông tin công bố | Bổ sung provenance |
| 004_supabase_catalog_security.sql | Nguồn gắn quán, imported_at, verification_status, view API, RLS/quyền đọc | Hoàn thiện đường đọc và đóng truy cập riêng |
| 005_reader_role_membership.sql | Membership tường minh cho migration role để kiểm tra reader | Hỗ trợ SET ROLE trên Supabase không phải superuser |
| seed-demo.sql | 6 quán, 13 món/lựa chọn từ fixture | Dữ liệu minh họa, không seed sao/kế hoạch |
| import-restaurant-sources.sql | 4 bản ghi nguồn có sẵn trong repository | Không tự xác minh/ghép thành quán thật |

Runner dùng checksum SHA-256, bảng ledger trong schema riêng foodmap_meta và advisory lock để tránh hai tiến trình áp migration đồng thời. Mỗi migration và bản ghi ledger commit trong cùng transaction. Chạy lại với checksum không đổi bỏ qua migration đã áp; nếu file đã áp bị sửa, runner dừng thay vì che giấu sai lệch. Seed bỏ qua slug đã tồn tại để giữ chỉnh sửa; upsert nguồn không thay bằng bản quan sát cũ hơn.

Nếu Supabase trước đó chỉ có schema foodmap và bảng nguồn được nhập riêng, runner giữ bảng đó sau khi đối chiếu cấu trúc/constraint, rồi tạo phần còn lại. Nếu phát hiện schema ứng dụng có users nhưng không có ledger, runner từ chối tự nhận là tương thích; cần kiểm kê/đối chiếu trước. Không có DROP SCHEMA, TRUNCATE, reset dữ liệu hay chế độ “xóa để làm lại”.

## 8.2. Chiến lược quyền truy cập

Toàn bộ 30 bảng nghiệp vụ bật RLS. PUBLIC, anon, authenticated và service_role không được cấp truy cập vào schema ứng dụng qua các grant của migration. Browser không dùng database secret hoặc truy vấn schema foodmap trực tiếp. Các bảng user, token, phiên, kế hoạch và lịch sử vẫn đóng; chưa có policy cho API người dùng chưa hiện thực.

Backend đọc qua role foodmap_catalog_reader: chỉ USAGE schema và SELECT api_restaurant_catalog. View cố ý chạy với quyền owner trong schema riêng, có security_barrier và projection field công khai tường minh, để reader không cần quyền đọc base table. Đây là lựa chọn tin cậy có phạm vi hẹp, không phải view tùy ý được expose qua Data API. Không được thêm field nhạy cảm vào view hay expose schema foodmap cho anon mà không đánh giá lại bảo mật.

Công cụ provision có thể tạo login foodmap_backend kế thừa quyền đọc trên view, giới hạn kết nối và statement timeout; ghi password sinh ngẫu nhiên vào .env cục bộ, không in ra terminal/báo cáo. DIRECT_URL dành cho migration; DATABASE_URL của ứng dụng nên là credential ít quyền. Không dùng tài khoản postgres/owner làm credential runtime lâu dài. Xác minh đường kết nối runtime và kiểm tra negative privilege là điều kiện hoàn tất deployment.

## 8.3. An toàn truy vấn và vận hành

Catalog query có placeholder tham số và không lắp tên bảng từ input. Database error được ánh xạ 503 chung để không rò SQL, host, user hoặc password. Pool giới hạn 5 kết nối mỗi instance, có timeout kết nối và statement; khi ứng dụng tắt phải đóng pool. Chính sách TLS cần xác minh chứng chỉ theo cấu hình Supabase, không chữa lỗi bằng rejectUnauthorized=false.

Mật khẩu nghiệp vụ được xử lý bằng hàm băm tại dịch vụ xác thực. Token được lưu dưới dạng băm, kèm thời hạn và trạng thái sử dụng hoặc thu hồi. Tài khoản kỹ thuật tạo dữ liệu ban đầu sử dụng giá trị sentinel và email miền .invalid, không có khả năng đăng nhập. Tài khoản quản trị được khởi tạo theo quy trình bootstrap riêng. Thông tin xác thực được lưu tách biệt với tài liệu kỹ thuật và mã nguồn công khai.

## 8.4. Nguồn dữ liệu và tính trung thực

6 quán demo và 13 món được nhập từ fixture để tái lập kiểm thử. 4 bản ghi nguồn là các URL thông tin đã lưu trong dự án, có ngày quan sát; chúng chưa tự cung cấp đủ tọa độ, menu, ảnh và quyền sử dụng để chuyển thành catalog đã xác minh. Migration mới thêm restaurant_id nullable và verification_status, giữ rõ khoảng cách giữa “có nguồn” và “đã kiểm chứng”.

Không seed rating, review hoặc visit plan giả. Số sao 0/số review 0 phản ánh chưa có đánh giá hợp lệ, không có nghĩa quán được chấm 0 sao. crowd=NULL vì giai đoạn 1 không có bảng báo độ đông. Ảnh mẫu nằm trong public assets; cần rà soát quyền ảnh trước khi phát hành dữ liệu thật. Mạng đường dẫn xuất OpenStreetMap phải giữ attribution và nghĩa vụ giấy phép ODbL đã ghi trong tệp LICENSE đi kèm.

# 9. Kiểm thử, kết quả và truy vết

## 9.1. Chiến lược kiểm thử nhiều lớp

Lớp thứ nhất kiểm tra toàn vẹn nghiệp vụ trực tiếp trên PostgreSQL tạm: dữ liệu hợp lệ được chấp nhận và trường hợp sai phải bị từ chối. Lớp thứ hai kiểm tra RLS, quyền reader, projection catalog và tính trung thực nguồn. Lớp thứ ba đi qua HTTP NestJS, service, repository và câu SQL chạy trên PGlite, giúp kiểm tra mapping và lỗi thực tế mà không ghi dữ liệu kiểm thử vào cloud.

Unit/HTTP tests có sẵn được giữ để kiểm tra fixture và tìm kiếm; bổ sung kiểm tra injection qua ID, redaction 503 và provenance của tập dữ liệu trộn. Typecheck/build kiểm tra hợp đồng giữa các workspace; audit dependency đánh giá rủi ro được registry báo tại thời điểm kiểm tra. Kiểm thử UI cục bộ và kiểm chứng Supabase được ghi riêng, không trộn kết quả local thành bằng chứng cloud.

[[test-results]]

## 9.2. Nhóm kịch bản tiêu biểu

| Nhóm | Trường hợp kiểm tra | Kỳ vọng |
| --- | --- | --- |
| Toàn vẹn user | Email trùng khác hoa/thường, role không hợp lệ | Bị từ chối bởi UQ/CHECK |
| Review | Root sai đối tượng, pointer sang review khác, version không tuần tự | Transaction không commit |
| Lịch sử | UPDATE/DELETE version hoặc thêm ảnh sau transaction | Bị trigger từ chối |
| Sao tháng | Sửa nội dung không chấm lại, chấm lại, xóa/ẩn | Projection đúng quy tắc đã hiện thực |
| Menu | Tắt option hoặc món | Giá/category catalog thay đổi theo dữ liệu còn bán |
| Kế hoạch | Ngày khác, quá khứ, ngoài giờ, user chưa xác minh | Bị từ chối |
| Kế hoạch | Gần đóng cửa, đổi duration mặc định | Expires bị cap và giữ snapshot |
| Ngừng quán | Đổi active→inactive khi có lịch | Hủy lịch, notification không lặp |
| Bảo mật đọc | Reader đọc users/auth_tokens hoặc ghi category | Permission denied |
| An toàn HTTP | ID chứa dấu nháy/OR true, query không biết | Không mở rộng kết quả; 404/400 đúng |
| DB không khả dụng | Query ném lỗi chứa secret | 503 chung, không lộ secret, không fixture fallback |
| Provenance | Tập sample/verified trộn | Không gắn toàn tập là verified |

## 9.3. Ma trận truy vết yêu cầu - thiết kế - kiểm thử

[[traceability]]

## 9.4. Giới hạn bằng chứng

PGlite chạy PostgreSQL trong tiến trình kiểm thử, hỗ trợ xác minh nhiều ràng buộc/trigger thật, nhưng không thay kiểm tra TLS, DNS, pooler Supabase, nhiều kết nối đồng thời hoặc quyền của tài khoản runtime thực tế trên cloud. Test repository bằng mock chỉ kiểm tra contract lỗi/parameter; test HTTP + PGlite bổ sung việc thực thi SQL nhưng vẫn không kiểm tra mạng tới Supabase. Chỉ khi có tệp bằng chứng deployment sau kết nối/verify thành công mới được kết luận đã ghi và kiểm chứng cloud.

Chưa có stress test, kiểm thử xâm nhập độc lập, kiểm thử hai người sửa review đồng thời trên hai kết nối production hoặc diễn tập khôi phục backup. Không đưa các hạng mục này vào cột “đã đạt”. Các use case chưa có API ghi được truy vết tới schema và test SQL, không tự nâng trạng thái thành đạt end-to-end.

# 10. Triển khai, cấu hình và hướng dẫn tái lập

## 10.1. Điều kiện và trình tự triển khai

[[diagram:deployment]]

Sơ đồ là phương án triển khai logic: browser giao tiếp với dịch vụ web, web gọi API nội bộ, API dùng pooler và database Supabase. Các node không chứng minh chúng đã được triển khai công khai. Bộ ảnh UI trong báo cáo chạy localhost bằng chế độ sample; trạng thái cloud được đối chiếu riêng ở mục 10.5.

1. Xác định đúng project Supabase, chủ sở hữu và môi trường. Kiểm kê schema/dữ liệu đang tồn tại bằng lệnh plan trước khi apply.
2. Lưu DIRECT_URL và DATABASE_URL vào apps/api/.env ở máy triển khai; không đưa secret vào Git hoặc frontend.
3. Chạy kiểm thử local và kiểm tra migration; chuẩn bị snapshot/backup bằng khả năng của môi trường trước khi áp lên DB có dữ liệu quan trọng.
4. Áp migration bằng db:deploy; seed demo có nhãn sample; nhập provenance riêng. Nếu schema không tương thích, dừng và đối chiếu, không reset.
5. Chạy db:verify để kiểm tra số bảng, RLS, catalog và quyền reader. Provision login backend giới hạn rồi kiểm tra lại bằng credential runtime.
6. Khởi động NestJS và Next.js. Kiểm tra GET catalog, detail, 404, lỗi DB và UI retry; health chỉ là liveness, không thay readiness.
7. Ghi lại timestamp/version migration, kết quả kiểm tra và thao tác rollback/khôi phục. Không đánh dấu hoàn tất chỉ vì SQL editor báo một câu lệnh thành công.

## 10.2. Lệnh tái lập

```text
npm install
npm run db:validate
npm test
npm run typecheck
npm run build
npm run db:plan
npm run db:deploy
npm run db:verify
npm run db:reader
npm run start
```

Database validation dùng dependency PGlite đã khai báo trong npm workspace. Kiểm thử HTTP với DB tạm chạy sau build API bằng `node database/validate-catalog-api.mjs`. Các lệnh cloud yêu cầu cấu hình đúng và quyền hợp lệ. CATALOG_SOURCE=sample chọn fixture; CATALOG_SOURCE=local đọc data/catalog.json; database dùng kết nối cloud, không tự fallback để che lỗi.

## 10.3. Cấu hình và quản lý secret

| Biến | Nơi dùng | Ý nghĩa |
| --- | --- | --- |
| DATABASE_URL | Chỉ backend | Pooler/runtime credential tối thiểu quyền |
| DIRECT_URL | Công cụ migration | Kết nối session/direct phục vụ DDL và advisory lock |
| CATALOG_SOURCE | Backend | sample cho fixture; local cho snapshot; database yêu cầu URL |
| DATA_DIR | Backend khi source=local | Thư mục catalog.json đã xuất, mặc định data/ của dự án |
| API_INTERNAL_URL | Next.js server | Địa chỉ NestJS nội bộ, không phát tán qua client |
| NEXT_PUBLIC_API_URL | Browser nếu cần | Endpoint công khai/proxy, tuyệt đối không phải DB URL |
| NEXT_PUBLIC_VIETMAP_TILEMAP_KEY | Browser map | Khóa phía client cần hạn chế domain/quota theo nhà cung cấp |
| PORT/HOST/CORS_ORIGINS | Backend | Bind và origin cho môi trường triển khai |

## 10.4. Sao lưu, phục hồi và thay đổi schema

Cần dùng backup/snapshot của Supabase phù hợp gói dịch vụ và diễn tập restore vào môi trường khác; báo cáo không khẳng định PITR đã bật khi chưa kiểm tra cấu hình dự án. Trước migration rủi ro, ghi rõ thời điểm, phạm vi, người chạy và kế hoạch phục hồi. Không coi sửa file SQL đã áp là rollback: ledger sẽ phát hiện checksum đổi; thay đổi tiếp theo phải là migration mới.

Các thao tác xóa dữ liệu hoặc thay constraint lớn cần migration riêng, kiểm tra tương thích ứng dụng cũ/mới và kế hoạch chuyển dữ liệu. Đối với API ghi review/plan trong tương lai, cần log lỗi không chứa PII/token, theo dõi pool saturation và lỗi transaction có thể retry. Việc tự động xóa dữ liệu lịch sử/ảnh phải theo chính sách retention đã được chốt, không triển khai bằng phỏng đoán.

[[cloud-status]]

# 11. Đánh giá, hạn chế và kế hoạch tiếp theo

## 11.1. Kết quả kỹ thuật

Kiến trúc hiện có tách rõ browser, Next.js server, API và database; catalog có đường đọc PostgreSQL với view an toàn, pool hữu hạn và truy vấn tham số hóa. Schema bao phủ các nhóm nghiệp vụ đã xác định, đặc biệt lịch sử review, projection sao theo tháng và snapshot kế hoạch. Bộ kiểm thử có cả trường hợp thành công lẫn trường hợp bắt buộc từ chối, thay vì chỉ kiểm tra CREATE TABLE chạy được.

Các thành phần triển khai giai đoạn 1 gồm migration bảo mật, view tổng hợp, liên kết nguồn dữ liệu, công cụ quản lý migration có checksum và khóa đồng thời, kiểm tra phân quyền, tầng truy cập dữ liệu và kiểm thử tích hợp SQL/HTTP. Trạng thái triển khai, kết quả build và kiểm tra thư viện phụ thuộc được tổng hợp trong hồ sơ kiểm thử.

## 11.2. Hạn chế và rủi ro còn lại

| Hạn chế/rủi ro | Tác động | Hướng xử lý |
| --- | --- | --- |
| Credential/CA Supabase có thể hết hiệu lực | Mất kết nối dù migration đã áp thành công | Quản lý secret, CA/hostname verification, chạy lại verify khi đổi môi trường |
| API xác thực/RBAC và API ghi chưa có | Schema chưa thành tính năng hoàn chỉnh | Triển khai theo UC04-13 và test authorization đa người dùng |
| UI localStorage khác mô hình server | Mất đồng bộ giữa thiết bị, chưa có bảo đảm ownership | Thay bằng API có auth, version/idempotency và migration state local |
| Thời gian đi/chờ chưa là quan sát thật | Có thể gây kỳ vọng sai khi lọc thời gian | Contract nullable, tính tuyến đúng, diễn đạt “ước tính” |
| Nguồn quán chưa được khảo sát đầy đủ | Không thể gắn verified tùy ý | Xác minh tọa độ/menu/ảnh/giờ, ghi provenance và người duyệt |
| Giờ mở một khoảng cùng ngày | Không biểu diễn quán nhiều ca/qua đêm | Đặc tả lịch mở tuần và ngoại lệ, migration bổ sung |
| Nhiều quyết định retention/khôi phục còn mở | Nguy cơ xử lý lịch sử sai kỳ vọng | Chốt nghiệp vụ trước khi mở API tương ứng |
| Chưa benchmark/stress/restore drill | Chưa có cơ sở cam kết production scale | Định nghĩa SLO, chạy tải và diễn tập phục hồi |

## 11.3. Lộ trình ưu tiên

Giai đoạn A là xác minh kết nối Supabase, áp migration và đưa runtime về login ít quyền; chỉ đóng hạng mục khi endpoint cloud và kiểm tra negative permission đạt. Giai đoạn B triển khai xác thực, ownership và review API trước, vì chúng là nền tảng cho kế hoạch, favorites và moderation. Giai đoạn C thay local trial bằng giao dịch server có idempotency/version và test đồng thời. Giai đoạn D mới mở rộng dữ liệu thực, lịch mở phức tạp, đo hiệu năng và triển khai giám sát.

## 11.4. Kết luận

HUST FoodMap tập trung thông tin quán ăn và hỗ trợ lựa chọn theo nhu cầu sinh viên. Thiết kế dữ liệu kết hợp ràng buộc toàn vẹn, lịch sử phiên bản và phân quyền truy cập. Ma trận truy vết liên kết yêu cầu với mô hình và kết quả kiểm thử, tạo cơ sở cho việc mở rộng và bảo trì hệ thống.

# Tài liệu tham khảo

[P1] Mã nguồn HUST FoodMap trong repository: README.md; apps/web; apps/api; packages/contracts; database/001-005 và các công cụ kiểm thử. Trạng thái phân tích tại lần xuất báo cáo.

[P2] Tài liệu yêu cầu nội bộ: doc/farse 1.md; doc/db.md; doc/schema-design.md; VERIFICATION.md. Các mục chưa chốt được giữ nguyên về bản chất trong báo cáo.

[R1] Supabase. Connect to your database. https://supabase.com/docs/guides/database/connecting-to-postgres - tham chiếu lựa chọn kết nối/pooler và xác minh TLS.

[R2] Supabase. Row Level Security. https://supabase.com/docs/guides/database/postgres/row-level-security - tham chiếu cơ chế RLS và quyền truy cập.

[R3] PostgreSQL. Constraints. https://www.postgresql.org/docs/current/ddl-constraints.html - tham chiếu CHECK, UNIQUE và foreign key.

[R4] PostgreSQL. CREATE VIEW. https://www.postgresql.org/docs/current/sql-createview.html - tham chiếu security_barrier và ngữ nghĩa quyền của view.

[R5] OMG. Unified Modeling Language 2.5.1. https://www.omg.org/spec/UML/2.5.1/About-UML - ký pháp use case và sơ đồ tương tác.

[R6] OpenStreetMap contributors. Copyright and License. https://www.openstreetmap.org/copyright ; Open Data Commons ODbL 1.0. https://opendatacommons.org/licenses/odbl/1-0/ - áp dụng attribution cho mạng đường dẫn xuất đi kèm dự án.

[R7] npm registry và security advisories được ghi trong output/database/npm-audit.json hoặc npm-audit-final.json. Trạng thái audit chỉ có ý nghĩa tại thời điểm ghi bằng chứng, không bảo đảm không tồn tại lỗ hổng chưa công bố.

[H1] AIMS Group 2, ITSS Software Development, 2024.2. README và G2_AIMS_Report.pdf, commit caee18e9b9526b6d24ff12b3148d13b877713ba7. https://github.com/lucasnhandang/ISD.ICT.20242-02 ; https://github.com/lucasnhandang/ISD.ICT.20242-02/blob/main/Analysis/Detailed%20Design/Data%20Modeling/G2_AIMS_Report.pdf

[H2] AIMS Usecase Specifications, HUST ISD.ICT.20211; commit 3e2587638b053f4dd60dc93b86d81621c31e80a5. https://github.com/ntmchau2202/ISD.ICT.20211-20184238.NguyenThiMinhChau/blob/master/requirement_analysis/specifications/Usecase_specifications.pdf

[H3] Restaurant Recommendation Web. README tự xác định ITSS-2/HUST; commit bf3d6a32fe3709c1f3bb84cab6126506db0cee23. https://github.com/DucBunny/Restaurant-Recommendation-Web

[H4] Hust Pet Joy ITSS. README, commit 39ccc37a916ad3190f527fd28b7531354f7db931. https://github.com/KhaiLe190904/G25_HustPetJoy_ITSS

[R8] PGlite. Filesystems và API: dataDir và dumpDataDir. https://pglite.dev/docs/filesystems ; https://pglite.dev/docs/api . Snapshot local tái dựng từ seed không là full backup của Supabase.

# Phụ lục A. Các quyết định nghiệp vụ cần chốt

1. Giới hạn số ảnh mỗi đánh giá, kích thước tải lên và thời hạn lưu trữ ảnh.
2. Chính sách sao của tháng đang diễn ra khi user xóa; khôi phục sau ẩn; tạo lại cùng tháng và xử lý version vi phạm.
3. Quyền khách xem hồ sơ/biểu đồ/đánh giá; quyền tài khoản chưa xác minh với thao tác không nhạy cảm.
4. Giờ qua nửa đêm, nhiều ca, ngày nghỉ ngoại lệ; thay giờ quán ảnh hưởng lịch cũ như thế nào.
5. Khóa/mở khóa tài khoản ảnh hưởng lịch, review và sao ra sao; xóa tài khoản và ẩn danh lịch sử.
6. Kiểm duyệt lời giới thiệu quán ruột: ẩn phần lời giới thiệu hay cả mục, và workflow xét lại.
7. SLO, tải mục tiêu, môi trường production, storage ảnh, sao lưu và thời hạn lưu thông báo/audit.

# Phụ lục B. Danh mục hồ sơ kỹ thuật

| Hạng mục | Nội dung |
| --- | --- |
| Thông tin tác giả | Triệu Trường Giang, MSSV 20235700; giảng viên Nguyễn Linh Giang |
| Phân tích yêu cầu | Phạm vi, actor, yêu cầu chức năng và phi chức năng |
| Mô hình nghiệp vụ | Đặc tả use case, quy tắc và vòng đời thực thể |
| Thiết kế dữ liệu | ERD, lược đồ quan hệ, từ điển dữ liệu và ràng buộc |
| Thiết kế hệ thống | Kiến trúc, giao diện, hợp đồng API và phương án triển khai |
| Kiểm thử | Kịch bản, kết quả và ma trận truy vết |
| Triển khai | Migration, cấu hình môi trường và kiểm tra phân quyền |
| Tài liệu tham khảo | Nguồn kỹ thuật và đồ án tham khảo được trích dẫn |


## Mô hình dữ liệu sau chuẩn hóa

Schema hiện hành gồm 30 bảng nghiệp vụ và 8 view sau migration 010. Giờ mở cửa và nhóm món của quán được tách thành restaurant_opening_intervals và restaurant_food_groups. favorite_dishes chỉ lưu khóa danh sách và món; trigger bảo đảm cùng quán. Người yêu cầu xét lại được suy ra từ chủ đánh giá. visit_plans giữ snapshot lịch sử nhưng không lưu expires_at; hàm plan_expires_at tính hạn khi đọc. Hành động kiểm duyệt tách thông tin chung, liên kết báo cáo và đích trực tiếp. Giá công bố và thời điểm kiểm tra được đọc từ bản ghi nguồn qua FK. Các phụ thuộc dư đã xác định được phân rã; với tập phụ thuộc nghiệp vụ hiện hành, mô hình dữ liệu gốc phù hợp 3NF. View có thể tổng hợp JSON và số liệu để phục vụ API.

Đặc tả hiện hành: `doc/schema-design.md` và `doc/database-3nf.md`. Áp dụng bằng `node scripts/migrate-normalization.mjs --apply`; kiểm tra trước bằng `--check`. Bộ nhập dữ liệu sử dụng các bảng con và ghi nguồn trước khi liên kết nhà hàng.
