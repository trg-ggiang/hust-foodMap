# HUST FoodMap - Next.js + React + NestJS

[Xem kết quả 15 nhiệm vụ và kịch bản demo cục bộ](NGHIEM_THU.md). Chạy thử tách biệt bằng `npm run demo:local`.

Bản ứng dụng hiện tại dùng Supabase, 13 quán lấy từ nguồn công khai và tài khoản thật. Hướng dẫn chi tiết và phạm vi đã kiểm thử: [MVP.md](MVP.md). Trang đăng nhập: `/dang-nhap`. Điện thoại mở danh sách trước, có nút riêng để xem bản đồ.

Ứng dụng tìm quán ăn cho sinh viên HUST. Frontend Next.js App Router và backend NestJS chạy độc lập trong npm workspace, dùng chung các kiểu dữ liệu TypeScript. React xử lý tìm kiếm, bộ lọc, sidebar và bản đồ tương tác.

## Cấu trúc

```text
apps/
  web/                      Next.js 16 + React 19 + MapLibre
    src/app/                Server route, layout, loading và error boundary
    src/features/discovery/ Components, query model, URL state hook
    src/components/         Các thành phần UI dùng chung
    src/lib/server/         Server-only catalog loader
    src/lib/                Typed API client, map provider, format dữ liệu
    public/images/          Ảnh minh họa món ăn
    scripts/                Tạo ảnh WebP responsive
  api/                      NestJS
    src/restaurants/        Module, controller, service, DTO, fixtures
    test/                   Kiểm thử HTTP bằng Node test runner
packages/
  contracts/                Restaurant, DataEnvelope và contract tương lai
```

## Chạy development

Yêu cầu Node.js 22.12+ và npm. Chạy từ thư mục `D:\GR2\hust_foodmap`:

```powershell
npm install
if (!(Test-Path apps/web/.env.local)) { Copy-Item apps/web/.env.example apps/web/.env.local }
if (!(Test-Path apps/api/.env)) { Copy-Item apps/api/.env.example apps/api/.env }
npm run dev
```

- Next.js: http://localhost:5173
- NestJS: http://localhost:3000/api/health

`npm run dev` chạy cả hai ứng dụng và theo dõi thay đổi. Có thể chạy riêng bằng `npm run dev:web` hoặc `npm run dev:api`. Cần cấu hình database trong `apps/api/.env`. Máy hiện tại đã có cấu hình, không chép đè file này. Không cấu hình DB sẽ báo lỗi kết nối, không tự chuyển sang dữ liệu mẫu.

## Build và kiểm thử

```powershell
npm run typecheck
npm test
npm run build
npm run preview
```

`npm run preview` hoặc `npm start` chạy NestJS và bản build Next.js tại http://localhost:3001. `npm run start:api` và `npm run start:web` chạy riêng từng dịch vụ. Khi triển khai, chạy Next.js bằng Node với `next start`; không dùng static hosting cho thư mục `.next`. Next.js chuyển tiếp `/api` đến NestJS qua cấu hình rewrites. Worker MapLibre và ảnh WebP responsive được chuẩn bị tự động trước dev/build.

Route trang chủ là Server Component, tải catalog từ NestJS khi có request và truyền dữ liệu vào client feature. Route dùng `force-dynamic`, build không yêu cầu API đang chạy. Module MapLibre tải riêng. Trên mobile, bản đồ tải khi người dùng mở bản đồ hoặc xem tuyến đi bộ. Dữ liệu tài khoản lưu DB; localStorage chỉ giữ giao diện. Có loading/error boundary và nút thử lại khi backend mất kết nối.

## Quản lý quán

Mở `/admin` để thêm, sửa, hiện hoặc ẩn quán. Tài khoản cần có quyền `owner` hoặc `admin`.
Trên máy quản trị có `DIRECT_URL`, cấp quyền cho một tài khoản FoodMap đã đăng ký bằng:

```powershell
npm run admin:grant -- email@example.com
```

Chọn **Chỉ lưu nguồn** nếu mới có tên, địa chỉ và liên kết. Quán xuất hiện trên bản đồ sau khi bổ sung tọa độ, nhóm món, ảnh và chọn **Hiển thị quán**. Các trường giá và giờ có thể để trống nếu chưa đối chiếu được. Migration `012_restaurant_admin.sql` nằm trong quy trình `npm run app:deploy`.

## API đang hoạt động

| Method | Endpoint | Chức năng |
|---|---|---|
| GET | `/api/health` | Trạng thái backend |
| GET | `/api/restaurants` | Danh sách quán |
| GET | `/api/restaurants/:id` | Chi tiết quán, trả 404 khi không tồn tại |
| GET | `/api/restaurants/:id/reviews` | Nhận xét công khai |
| POST | `/api/auth/register`, `/api/auth/login`, `/api/auth/logout` | Tài khoản và phiên |
| GET | `/api/auth/session` | Khôi phục dữ liệu tài khoản |
| PUT/DELETE | `/api/me/saved/:id` | Lưu/bỏ lưu quán |
| PUT | `/api/me/reviews/:id` | Điểm và nhận xét |
| PUT | `/api/me/crowd/:id` | Báo độ đông |
| PUT/DELETE | `/api/me/plan` | Tạo, sửa, hủy kế hoạch |
| POST | `/api/me/plan/checkin` | Đánh dấu đã đến |

Danh sách hỗ trợ `q`, `category`, `maxPrice`, `openOnly=true/false`. DTO và ValidationPipe từ chối query sai định dạng hoặc trường không hỗ trợ. Phản hồi dùng `{ data, source, updatedAt }`: fixture có source="sample" và updatedAt=null; catalog PostgreSQL giữ nguồn dữ liệu và mốc cập nhật từ database.

Next.js tải catalog từ API NestJS trên server, sau đó React tìm kiếm/lọc/sắp xếp trong bộ dữ liệu đã tải để sidebar và marker phản hồi nhanh. Có loading, timeout, lỗi và nút thử lại nếu API chưa hoạt động. Dữ liệu fixture chỉ nằm trong backend.

## Cấu hình

Frontend đọc `apps/web/.env.local`:

- Trình duyệt gọi API qua proxy cùng origin tại `/api`.
- `API_INTERNAL_URL`: địa chỉ NestJS chỉ dùng trên server, mặc định `http://127.0.0.1:3000`; dùng cho catalog loader và rewrites `/api`.
- `NEXT_PUBLIC_MAP_DARK_STYLE_URL`: VIETMAP dark vector style tương thích MapLibre, ưu tiên sử dụng.
- `NEXT_PUBLIC_MAP_STYLE_URL`: vector style thông thường; adapter chuyển các lớp map sang tông tối.
- `NEXT_PUBLIC_MAP_OFFLINE`: mặc định `false`, bật `true` để dùng khuôn viên minh họa khi demo ngoại tuyến.

Backend đọc `apps/api/.env`: `PORT`, `HOST`, `CORS_ORIGINS` (danh sách origin phân cách bằng dấu phẩy). Giá trị `NEXT_PUBLIC_*` được đưa vào bundle trình duyệt lúc build; chỉ dùng URL/key dành cho client với quyền phù hợp. Nếu chuyển từ bản Vite, đổi các biến `VITE_*` tương ứng sang `NEXT_PUBLIC_*` và `API_PROXY_TARGET` sang `API_INTERNAL_URL`.

## Giao diện và phạm vi hiện tại

Bộ lọc ngân sách hỗ trợ 20k–100k, bước 5k và các mức chọn nhanh. Nút thùng rác cạnh “Đang mở” xóa điều kiện lọc, nhóm món và vùng bản đồ, giữ nguyên từ khóa. Mặc định không giới hạn thời gian/đi bộ và không bật lọc đang mở; giới hạn ngân sách vẫn là 100k. Hộp lọc hiển thị số kết quả dự kiến trước khi áp dụng.

Điểm xuất phát dùng Geolocation sau khi được cấp quyền. Tọa độ chỉ giữ trong bộ nhớ. Cần HTTPS khi triển khai; localhost hỗ trợ development. Khi chưa có vị trí dùng các mốc trong trường. Thời gian đi/về ước tính theo khoảng cách ở 80 m/phút, không phải thời gian định tuyến thực tế.

Desktop giữ sidebar cuộn độc lập và bản đồ; hover/click đồng bộ hai chiều. Mobile hiện danh sách ngay, chạm quán để xem chi tiết và có nút Bản đồ riêng. Xem [quy ước thiết kế](design-system/foodmap-application.md).

Catalog sử dụng thông tin công khai có nguồn và ngày đối chiếu tại từng quán. Các quán sample cũ được ẩn khỏi catalog thật. Đăng ký/đăng nhập, lưu quán, đánh giá và nhận xét, báo độ đông, kế hoạch và đánh dấu đến lưu trong Supabase. Đồng bộ bằng polling 30 giây và cập nhật sau thao tác. `NEXT_PUBLIC_MAP_PROVIDER=openfreemap` dùng bản đồ đường phố OpenFreeMap. Thực đơn chưa có nguồn đáng tin cậy hiển thị trạng thái thiếu và liên kết đến quán. Tuyến A* chỉ hỗ trợ mạng đường cục bộ quanh HUST; có thêm liên kết Google Maps. Xem [MVP.md](MVP.md).

Xem [MVP.md](./MVP.md) để biết các kiểm thử và giới hạn. Script/ảnh kiểm tra trình duyệt nằm trong `output/playwright/` và được gitignore. Tham khảo cấu trúc framework tại [NestJS](https://docs.nestjs.com/first-steps) và [Next.js App Router](https://nextjs.org/docs/app/getting-started).
