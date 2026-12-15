import * as Dialog from "@radix-ui/react-dialog";
import Image from "./food-image";
import {
  X,
  Heart,
  Star,
  PersonSimpleWalk,
  Users,
  Clock,
} from "@phosphor-icons/react";
import { compactPrice, type Restaurant } from "@/lib/data";
export function Modal({
  title,
  description,
  open,
  onOpenChange,
  children,
}: {
  title: string;
  description?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className="modal-content"
          {...(!description ? { "aria-describedby": undefined } : {})}
        >
          <div className="modal-heading">
            <Dialog.Title>{title}</Dialog.Title>
            <Dialog.Close className="icon-button" aria-label="Đóng">
              <X size={22} />
            </Dialog.Close>
          </div>
          {description ? (
            <Dialog.Description className="muted">
              {description}
            </Dialog.Description>
          ) : null}
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function RestaurantFacts({ restaurant: r }: { restaurant: Restaurant }) {
  return (
    <div className="restaurant-facts">
      <strong className="price">
        {r.priceKnown===false?'Chưa có giá':`${compactPrice(r.price)} - ${compactPrice(r.maxPrice)}`}
      </strong>
      <span>
        <Star size={14} weight="fill" className="star" />
        {r.reviews ? <>{Number(r.rating).toFixed(1)} <small>({r.reviews})</small></>
          : r.sample?.rating ? <>{r.sample.rating.average.toFixed(1)} <small>({r.sample.rating.count} mẫu)</small></>
          : <small>Chưa có đánh giá</small>}
      </span>
      <span>
        <PersonSimpleWalk size={16} />
        {r.walk} phút
      </span>
    </div>
  );
}
export function RestaurantSidebarCard({
  restaurant: r,
  selected,
  saved,
  loading = "lazy",
  totalMinutes,
  onSelect,
  onSave,
  highlight,
  onHover,
}: {
  restaurant: Restaurant;
  selected: boolean;
  saved: boolean;
  loading?: "eager" | "lazy";
  totalMinutes: number;
  onSelect: () => void;
  onSave: () => void;
  highlight: import("@/features/discovery/components/restaurant-markers").SearchResultHighlightState;
  onHover: (id: string | null) => void;
}) {
  return (
    <article
      className={`restaurant-card ${selected ? "is-selected" : ""}`}
      data-restaurant-id={r.id}
      data-highlight={highlight}
      onMouseEnter={() => onHover(r.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(r.id)}
      onBlur={() => onHover(null)}
    >
      <button
        className="card-main"
        onClick={onSelect}
        aria-label={`Xem ${r.name}`}
        aria-pressed={selected}
      >
        <Image
          src={r.image}
          alt={`Ảnh quán ${r.name}`}
          width={104}
          height={106}
          sizes="104px"
          loading={loading}
          fetchPriority={loading === "eager" ? "high" : "auto"}
        />
        <div className="card-copy">
          <span className="card-category">{r.category}</span>
          <h2>{r.name}</h2>
          <RestaurantFacts restaurant={r} />
          <div className="card-status">
            <span className={r.hours?.length ? (r.open ? "open" : "closed-text") : undefined}>
              {r.hours?.length
                ? (r.open ? "Đang mở · " : "Đã đóng · ") + r.hours.map(pair => pair.join("–")).join(", ")
                : r.sample?.hours?.length
                  ? "Giờ mẫu · " + r.sample.hours.map(pair => pair.join("–")).join(", ")
                  : "Chưa có giờ mở cửa"}
            </span>
            <span className={r.crowd === "Đông" ? "busy" : ""}>
              {r.crowd==='Vừa'?'Bình thường':r.crowd ? r.crowd : "Chưa rõ độ đông"}
              {r.crowdAt&&' · '+new Date(r.crowdAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}
            </span>
          </div>
        </div>
      </button>
      <button
        className="save-button"
        aria-label={`${saved ? "Bỏ lưu" : "Lưu"} ${r.name}`}
        aria-pressed={saved}
        onClick={onSave}
      >
        <Heart size={18} weight={saved ? "fill" : "regular"} />
      </button>
      <div className="card-footer">
        <span>
          <span className="recommendation-reason">{r.reason}</span>
          <span className="card-meal-time">
            <Clock size={12} />
            ~{totalMinutes} phút · Đi về {totalMinutes-20-(r.wait||0)}′ · Ăn 15′ · Dự phòng 5′
            {!r.wait?' · Chưa tính chờ':' · Chờ '+r.wait+'′'}
          </span>
        </span>
        <span>
          <Users size={14} />
          {r.plans} dự định đến
        </span>
      </div>
    </article>
  );
}
