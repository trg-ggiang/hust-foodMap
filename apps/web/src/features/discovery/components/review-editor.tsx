import { useEffect, useRef, useState } from "react";
import type { AccountState } from "@hust-foodmap/contracts";
import { encodePhoto } from "@/lib/encode-photo";

const labels = {
  rating: "Tổng thể",
  taste: "Hương vị",
  portion: "Khẩu phần",
  value: "Giá cả",
};
export function ReviewEditor({
  saved,
  busy,
  submit,
}: {
  saved?: AccountState["reviews"][string];
  busy: boolean;
  submit: (body: unknown) => Promise<boolean | undefined>;
}) {
  const [scores, setScores] = useState({
    rating: saved?.rating ?? 0,
    taste: saved?.taste ?? 0,
    portion: saved?.portion ?? 0,
    value: saved?.value ?? 0,
  });
  const [error, setError] = useState("");
  const [encoding, setEncoding] = useState(false);
  const [photo, setPhoto] = useState<string | null>();
  const comment = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    const field = comment.current;
    const dialog = field?.closest<HTMLElement>(".modal-content");
    if (!field || !dialog || !viewport) return;
    // Some mobile browsers shrink only the visual viewport when typing.
    const fit = () => {
      dialog.style.setProperty("--visible-height", viewport.height + "px");
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      dialog.style.setProperty("--keyboard-inset", inset + "px");
    };
    const reveal = () => {
      fit();
      if (document.activeElement === field && window.innerWidth < 768)
        field.scrollIntoView({ block: "center", behavior: "instant" });
    };
    fit();
    field.addEventListener("focus", reveal);
    viewport.addEventListener("resize", reveal);
    viewport.addEventListener("scroll", fit);
    return () => {
      field.removeEventListener("focus", reveal);
      viewport.removeEventListener("resize", reveal);
      viewport.removeEventListener("scroll", fit);
      dialog.style.removeProperty("--visible-height");
      dialog.style.removeProperty("--keyboard-inset");
    };
  }, []);
  const preview = photo
    ? "data:image/webp;base64," + photo
    : photo === undefined && saved?.photoId
      ? "/api/review-photos/" + saved.photoId + "?v=" + saved.history.length
      : null;
  return (
    <form
      className="review-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (encoding || busy) return;
        if (Object.values(scores).includes(0)) {
          setError("Chọn từ 1 đến 5 sao cho cả bốn mục.");
          return;
        }
        setError("");
        const body = String(new FormData(e.currentTarget).get("body")).trim();
        if (!(await submit({ ...scores, body, photo })))
          setError("Chưa lưu được đánh giá. Hãy thử lại.");
      }}
    >
      {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => (
        <div
          className="score-row"
          role="group"
          aria-label={labels[key]}
          key={key}
        >
          <span>{labels[key]}</span>
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              type="button"
              aria-label={labels[key] + " " + n + " sao"}
              aria-pressed={scores[key] === n}
              data-lit={n <= scores[key]}
              onClick={() => setScores({ ...scores, [key]: n })}
            >
              ★
            </button>
          ))}
        </div>
      ))}
      <label>
        Chia sẻ trải nghiệm
        <textarea
          ref={comment}
          name="body"
          rows={3}
          defaultValue={saved?.body ?? ""}
          maxLength={2000}
          placeholder="Món nào đáng thử?"
        />
      </label>
      <label>
        Ảnh món ăn hoặc không gian
        <input
          disabled={encoding || busy}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            setEncoding(true);
            setError("");
            try {
              setPhoto(await encodePhoto(file));
            } catch (err) {
              setError((err as Error).message);
            } finally {
              setEncoding(false);
            }
          }}
        />
      </label>
      {preview && (
        <>
          <img
            className="review-photo"
            alt="Xem trước ảnh đánh giá"
            src={preview}
          />
          <button
            type="button"
            className="secondary-button"
            onClick={() => setPhoto(null)}
          >
            Bỏ ảnh
          </button>
        </>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button
        className="primary-button"
        disabled={busy || encoding}
        onMouseDown={(event) => {
          // Keep the keyboard and submit target stable until click fires.
          if (document.activeElement === comment.current) event.preventDefault();
        }}
      >
        {encoding
          ? "Đang xử lý ảnh…"
          : saved
            ? "Cập nhật đánh giá"
            : "Đăng đánh giá"}
      </button>
      {saved && (
        <small>Lịch sử điểm của bạn · {saved.history.join(" → ")}</small>
      )}
    </form>
  );
}
