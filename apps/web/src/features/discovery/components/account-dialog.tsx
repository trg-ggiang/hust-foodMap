"use client";

import { useEffect, useRef, useState } from "react";
import type { StudentUser } from "@hust-foodmap/contracts";
import { isStudentEmail, normalizeStudentEmail } from "@hust-foodmap/contracts/student-email";
import { Modal } from "@/components/primitives";
import { loginStudent, registerStudent, logoutStudent } from "@/lib/api";

export function AccountDialog({ open, user, onOpenChange, onAuthenticated, onLogout }: {
  open: boolean; user: StudentUser | null;
  onOpenChange: (value: boolean) => void;
  onAuthenticated: (user: StudentUser) => void; onLogout: () => void;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  useEffect(() => {
    generation.current++;
    setError(""); setPassword(""); setConfirmation(""); setBusy(false);
    if (open) setMode("login");
  }, [open]);

  function changeMode() {
    setMode(value => value === "login" ? "register" : "login");
    setError(""); setPassword(""); setConfirmation("");
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    if (!isStudentEmail(email)) { setError("Chỉ chấp nhận email có đuôi @sis.hust.edu.vn."); return; }
    if (mode === "register" && password !== confirmation) { setError("Mật khẩu xác nhận chưa khớp."); return; }
    const current = generation.current;
    setBusy(true);
    try {
      const input = { email: normalizeStudentEmail(email), password };
      const result = mode === "register" ? await registerStudent({ ...input, displayName: displayName.trim() }) : await loginStudent(input);
      // Sync the actual cookie session even if the dialog was dismissed while waiting.
      if (result.user) onAuthenticated(result.user);
    } catch (error) {
      if (generation.current === current) setError(error instanceof Error ? error.message : "Không kết nối được. Hãy thử lại.");
    } finally {
      if (generation.current === current) setBusy(false);
    }
  }
  async function logout() {
    setBusy(true); setError("");
    try { await logoutStudent(); onLogout(); }
    catch { setError("Chưa đăng xuất được. Hãy thử lại."); }
    finally { setBusy(false); }
  }

  return <Modal open={open} onOpenChange={value => { if (!busy) onOpenChange(value); }}
    title={user ? "Tài khoản sinh viên" : mode === "login" ? "Đăng nhập" : "Đăng ký"}
    description="Bạn có thể khám phá bản đồ và đọc đánh giá mà không cần đăng nhập.">
    <p className="helper trial-notice">Tài khoản và đánh giá thử nghiệm được lưu tạm đến khi API khởi động lại. Chưa gửi email xác minh quyền sở hữu; không dùng mật khẩu email trường.</p>
    {user ? <div className="account-content">
      <h3>{user.displayName}</h3><p>{user.email}</p>
      <button className="secondary-button" disabled={busy} onClick={logout}>{busy ? "Đang đăng xuất…" : "Đăng xuất"}</button>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div> : <form className="student-form" onSubmit={submit}>
      {mode === "register" && <label>Tên hiển thị<input name="displayName" autoComplete="nickname" value={displayName} onChange={e => setDisplayName(e.target.value)} required minLength={1} maxLength={60} disabled={busy} /></label>}
      <label>Email sinh viên<input name="email" type="email" autoComplete="email" placeholder="sinhvien@sis.hust.edu.vn" value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} disabled={busy} aria-describedby="student-email-help" /></label>
      <small id="student-email-help" className="helper">Chỉ chấp nhận email @sis.hust.edu.vn.</small>
      <label>Mật khẩu<input name="password" type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={e => setPassword(e.target.value)} required minLength={8} maxLength={128} disabled={busy} /></label>
      {mode === "register" && <label>Xác nhận mật khẩu<input name="confirmation" type="password" autoComplete="new-password" value={confirmation} onChange={e => setConfirmation(e.target.value)} required minLength={8} maxLength={128} disabled={busy} /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="primary-button" type="submit" disabled={busy}>{busy ? "Đang xử lý…" : mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</button>
      <button className="text-button" type="button" disabled={busy} onClick={changeMode}>{mode === "login" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập"}</button>
      <button className="text-button" type="button" disabled={busy} onClick={() => onOpenChange(false)}>Tiếp tục khám phá</button>
    </form>}
  </Modal>;
}
