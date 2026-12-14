# Supabase trust anchor công khai

`supabase-root-2021.crt` là CA công khai, không phải secret. Nguồn tải HTTPS:

https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt

Đã đối chiếu X.509 CA=true, subject `Supabase Root 2021 CA`; fingerprint SHA-256:

`80:70:25:AD:50:D4:ED:21:9D:2C:9C:7D:29:9C:00:4F:82:4E:B0:0C:F7:F6:5A:FE:F6:07:D0:7B:72:E6:CA:FA`

Kết nối dùng sslmode=verify-full và sslrootcert; evidence runtime xác nhận TLS authorized và hostname pooler. Không dùng rejectUnauthorized=false. Khi CA thay đổi, kiểm tra nguồn/chứng chỉ và cấu hình theo môi trường. Đường dẫn tuyệt đối trong .env hiện tại chỉ dùng trên máy này.
