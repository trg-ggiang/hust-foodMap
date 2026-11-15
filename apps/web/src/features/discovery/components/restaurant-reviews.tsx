"use client";

import { useEffect, useRef, useState } from "react";
import type { RestaurantReview, StudentUser } from "@hust-foodmap/contracts";
import { ApiError, loadReviews, saveReview } from "@/lib/api";
import { Modal } from "@/components/primitives";

export function RestaurantReviews({ restaurantId, user, requestLogin }: {
  restaurantId: string; user: StudentUser | null;
  requestLogin: (resume: (user: StudentUser) => void) => void;
}) {
  const [reviews, setReviews] = useState<RestaurantReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const [discardOpen, setDiscardOpen] = useState(false);
  const original = useRef({ rating: 5, comment: "" });
  const alive = useRef(true);
  const openRequest = useRef(false);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError("");
    loadReviews(restaurantId, controller.signal).then(result => {
      if (!controller.signal.aborted) setReviews(result.data);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Chưa tải được đánh giá. Hãy thử lại.");
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [restaurantId, user?.id, retry]);

  const own = reviews.find(review => review.author.id === user?.id);
  async function openForUser(account: StudentUser) {
    if (openRequest.current) return;
    openRequest.current = true; setError("");
    try {
      const result = await loadReviews(restaurantId);
      if (!alive.current) return;
      setReviews(result.data);
      const previous = result.data.find(review => review.author.id === account.id);
      original.current = { rating: previous?.rating ?? 5, comment: previous?.comment ?? "" };
      setRating(original.current.rating); setComment(original.current.comment);
      setFormError(""); setMessage(""); setEditorOpen(true);
    } catch { if (alive.current) setError("Chưa mở được biểu mẫu đánh giá. Hãy thử lại."); }
    finally { openRequest.current = false; }
  }
  function begin() {
    if (user) void openForUser(user);
    else requestLogin(account => { if (alive.current) void openForUser(account); });
  }
  function closeEditor(value: boolean) {
    if (busy) return;
    if (!value && (comment !== original.current.comment || rating !== original.current.rating)) { setDiscardOpen(true); return; }
    setEditorOpen(value);
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setFormError("");
    try {
      const result = await saveReview(restaurantId, { rating, comment });
      if (!alive.current) return;
      setReviews(result.data); setEditorOpen(false);
      setMessage("Đã lưu sao và nhận xét của bạn trong phiên thử nghiệm.");
    } catch (error) {
      if (!alive.current) return;
      if (error instanceof ApiError && error.status === 401) {
        setEditorOpen(false);
        requestLogin(() => { if (alive.current) { setFormError(""); setEditorOpen(true); } });
      } else setFormError(error instanceof Error ? error.message : "Chưa lưu được. Nội dung vẫn được giữ để thử lại.");
    } finally { if (alive.current) setBusy(false); }
  }

  return <section className="restaurant-reviews" aria-label="Đánh giá của sinh viên">
    <h3>Đánh giá của sinh viên</h3>
    <p className="helper">Đánh giá thử nghiệm, tách biệt với số sao minh họa của quán. Mọi người đều có thể đọc sao và nhận xét; cần đăng nhập để viết.</p>
    {loading ? <p role="status">Đang tải đánh giá…</p> : error ? <div><p role="alert" className="form-error">{error}</p><button className="text-button" onClick={() => setRetry(value => value + 1)}>Thử tải lại đánh giá</button></div> : reviews.length ? <div className="review-list">
      {reviews.map(review => <article className="review-item" key={review.id}>
        <div className="review-heading"><strong>{review.author.displayName}{review.source === "sample" ? " (mẫu)" : review.author.id === user?.id ? " (bạn)" : ""}</strong><span aria-label={`${review.rating} trên 5 sao`}>★ {review.rating}/5</span></div>
        {review.comment ? <p className="review-comment">{review.comment}</p> : <p className="helper">Chỉ chấm sao, chưa có nhận xét.</p>}
        <small className="helper">{new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(review.updatedAt))}</small>
      </article>)}
    </div> : <p className="helper">Chưa có đánh giá thử nghiệm. Bạn có thể là người đầu tiên chia sẻ.</p>}
    <button className="secondary-button" onClick={begin}>{own ? "Sửa đánh giá của tôi" : "Viết đánh giá"}</button>
    {message && <p role="status">{message}</p>}
    <Modal open={editorOpen} onOpenChange={closeEditor} title={own ? "Sửa đánh giá" : "Viết đánh giá"} description="Chọn sao và thêm nhận xét nếu bạn muốn. Mỗi tài khoản có một đánh giá hiện tại cho mỗi quán.">
      <form className="student-form" onSubmit={submit}>
        <label>Số sao<select name="rating" value={rating} onChange={event => setRating(Number(event.target.value))} disabled={busy}>
          {Array.from({ length: 9 }, (_, i) => 1 + i * 0.5).map(value => <option key={value} value={value}>{value} sao</option>)}
        </select></label>
        <label>Nhận xét (không bắt buộc)<textarea name="comment" value={comment} onChange={event => setComment(event.target.value)} maxLength={1000} rows={5} disabled={busy} placeholder="Chia sẻ trải nghiệm về món ăn, giá cả hoặc phục vụ…" /></label>
        <small className="helper">{comment.length}/1000 ký tự · Sao là bắt buộc, nhận xét có thể để trống.</small>
        {formError && <p role="alert" className="form-error">{formError}</p>}
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={busy} onClick={() => closeEditor(false)}>Hủy</button><button className="primary-button" type="submit" disabled={busy}>{busy ? "Đang lưu…" : "Lưu đánh giá"}</button></div>
      </form>
    </Modal>
    <Modal open={discardOpen} onOpenChange={setDiscardOpen} title="Bỏ thay đổi?" description="Nhận xét và số sao chưa lưu sẽ bị bỏ.">
      <div className="modal-actions"><button className="secondary-button" onClick={() => setDiscardOpen(false)}>Tiếp tục viết</button><button className="primary-button" onClick={() => { setDiscardOpen(false); setEditorOpen(false); }}>Bỏ thay đổi</button></div>
    </Modal>
  </section>;
}
