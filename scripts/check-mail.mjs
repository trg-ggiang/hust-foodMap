import nodemailer from "nodemailer";
const user = process.env.GMAIL_USER?.trim();
const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s/g, "");
if (!user || !pass) {
  console.error(
    "Thiếu GMAIL_USER hoặc GMAIL_APP_PASSWORD trong môi trường API.",
  );
  process.exitCode = 1;
} else {
  const transport = nodemailer.createTransport({
    service: "gmail",
    auth: { user, pass },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
  try {
    await transport.verify();
    console.log("SMTP xác thực thành công. Chưa gửi thư.");
  } catch (error) {
    console.error(
      error.responseCode === 535
        ? "Gmail 535. Kiểm tra tài khoản gửi và thay mật khẩu ứng dụng trong môi trường API."
        : "SMTP không kết nối được. " + (error.code || "UNKNOWN"),
    );
    process.exitCode = 1;
  } finally {
    transport.close();
  }
}
