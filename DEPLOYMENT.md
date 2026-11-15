# Deploy lên Render và Vercel

Kiến trúc: trình duyệt → Next.js trên Vercel → `/api` proxy → NestJS trên Render.
Catalog ban đầu được tải từ NestJS ở server. Không đưa địa chỉ backend vào biến `NEXT_PUBLIC_*`.

## 1. Đẩy repo lên GitHub

Commit và push các thay đổi cần deploy, gồm `package-lock.json`, `render.yaml` và
`apps/web/vercel.json`. Không commit `.env` hoặc `.env.local`.
Chạy từ thư mục gốc để kiểm tra:

```sh
npm ci
npm run typecheck
npm run build
npm test
```

## 2. Backend trên Render

Trong Render, chọn **New → Blueprint**, kết nối repo và chọn nhánh muốn deploy.
Render đọc `render.yaml` ở thư mục gốc. Giữ Root Directory trống để npm workspace
truy cập được `packages/contracts` và lockfile chung.

Cấu hình đã khai báo:

| Mục | Giá trị |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build -w @hust-foodmap/api` |
| Start Command | `npm run start:api` |
| Health Check | `/api/health` |
| HOST | `0.0.0.0` |
| NODE_ENV | `production` |
| Node | `22.14.0` |

Render tự cấp `PORT`; không cần đặt thủ công. Sau khi deploy, mở
`https://<ten-service>.onrender.com/api/health` và `/api/restaurants`.
Sao chép origin thực tế của service để cấu hình Vercel; tên miền có thể có hậu tố.

## 3. Frontend trên Vercel

Chọn **Add New → Project**, import cùng repo:

| Mục | Giá trị |
| --- | --- |
| Framework Preset | Next.js |
| Root Directory | `apps/web` |
| Include source files outside of the Root Directory in the Build Step | Bật |
| Node.js Version | 22.x |

`apps/web/vercel.json` cài dependencies từ gốc monorepo rồi build riêng web.
Giữ các lệnh trong file này, không dùng `npm run build` ở gốc repo cho Vercel.

Thêm Environment Variables cho Production và Preview nếu dùng preview deployments:

```dotenv
API_INTERNAL_URL=https://<ten-service>.onrender.com
NEXT_PUBLIC_API_URL=/api
NEXT_PUBLIC_MAP_OFFLINE=false
```

`API_INTERNAL_URL` là origin, không có `/api` ở cuối. Dùng URL HTTPS công khai của
Render vì Vercel không truy cập được hostname mạng nội bộ Render.
Không đặt `HOST`, `PORT` hoặc `NODE_ENV` thủ công trên Vercel.
Các biến `NEXT_PUBLIC_MAP_DARK_STYLE_URL` và `NEXT_PUBLIC_MAP_STYLE_URL` là tùy chọn;
để trống sẽ dùng bản đồ mặc định. Key trong URL map là key dành cho trình duyệt.

Chọn Deploy. Khi đổi `API_INTERNAL_URL`, cần **Redeploy** vì rewrites được tạo lúc build.
Browser gọi cùng origin `/api`, nên không cần thêm domain Vercel vào CORS để chạy
luồng hiện tại. Cookie đăng nhập thử cũng đi qua proxy cùng origin.

## 4. Kiểm tra sau deploy

- Mở `https://<project>.vercel.app/api/health`: phải trả JSON từ NestJS.
- Mở `/api/restaurants`: phải có catalog với nhãn dữ liệu mẫu.
- Mở trang chủ: kiểm tra danh sách quán, tìm kiếm, bộ lọc và marker bản đồ.
- Nếu thử tài khoản, dùng mật khẩu thử riêng; kiểm tra đăng nhập và đánh giá qua web.

Nếu `/api` lỗi 502/504, kiểm tra API trên Render đã chạy và `API_INTERNAL_URL`
đúng origin, sau đó redeploy Vercel. Gói Render Free có thể ngủ khi không hoạt động;
request đầu có thể chậm hoặc timeout. Mở health endpoint để đánh thức API rồi thử lại,
hoặc chọn gói luôn chạy khi cần phản hồi ổn định.

## Phạm vi dữ liệu

Đây vẫn là bản demo: catalog là fixtures; tài khoản, session và đánh giá thử nằm trong
RAM của một tiến trình API. Restart, redeploy hoặc service ngủ rồi khởi động lại sẽ
xóa dữ liệu thử. Chạy một instance; chưa dùng cho tài khoản thật hoặc dữ liệu cần lưu lâu dài.
Chưa cần tạo database để chạy bản hiện tại.

Lần kiểm tra local: typecheck đạt, build đạt, 11/11 test API đạt. Công cụ build
cảnh báo Next.js 16.4.0 có lỗ hổng bảo mật đã biết; cần cập nhật lên bản vá an toàn
và chạy lại các kiểm tra trước khi dùng production.

Tài liệu nền tảng: [Render Blueprint](https://render.com/docs/blueprint-spec),
[Render monorepo](https://render.com/docs/monorepo-support),
[Vercel monorepo](https://vercel.com/docs/monorepos/monorepo-faq).
