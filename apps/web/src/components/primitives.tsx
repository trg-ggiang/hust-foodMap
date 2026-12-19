import { catalogLabel, restaurantDisplayName } from "@/lib/catalog-labels";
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
            <Dialog.Close className="icon-button" aria-label="閉じる">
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
        {r.priceKnown===false?'価格未登録':`${compactPrice(r.price)} - ${compactPrice(r.maxPrice)}`}
      </strong>
      <span>
        <Star size={14} weight="fill" className="star" />
        {r.reviews ? <>{Number(r.rating).toFixed(1)} <small>({r.reviews})</small></>
          : r.sample?.rating ? <>{r.sample.rating.average.toFixed(1)} <small>（口コミ例 {r.sample.rating.count}件）</small></>
          : <small>口コミなし</small>}
      </span>
      <span>
        <PersonSimpleWalk size={16} />
        {r.walk}分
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
        aria-label={`詳細：${restaurantDisplayName(r.name)}`}
        aria-pressed={selected}
      >
        <Image
          src={r.image}
          alt={`店舗写真：${restaurantDisplayName(r.name)}`}
          width={104}
          height={106}
          sizes="104px"
          loading={loading}
          fetchPriority={loading === "eager" ? "high" : "auto"}
        />
        <div className="card-copy">
          <span className="card-category">{catalogLabel(r.category)}</span>
          <h2>{restaurantDisplayName(r.name)}</h2>
          <RestaurantFacts restaurant={r} />
          <div className="card-status">
            <span className={r.hours?.length ? (r.open ? "open" : "closed-text") : undefined}>
              {r.hours?.length
                ? (r.open ? "営業中 · " : "営業時間外 · ") + r.hours.map(pair => pair.join("–")).join(", ")
                : r.sample?.hours?.length
                  ? "営業時間例 · " + r.sample.hours.map(pair => pair.join("–")).join(", ")
                  : "営業時間未登録"}
            </span>
            <span className={r.crowd === "Đông" ? "busy" : ""}>
              {r.crowd ? catalogLabel(r.crowd) : "混雑状況不明"}
              {r.crowdAt&&' · '+new Date(r.crowdAt).toLocaleTimeString('ja-JP',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}
            </span>
          </div>
        </div>
      </button>
      <button
        className="save-button"
        aria-label={`${saved ? "保存を解除" : "保存"} ${restaurantDisplayName(r.name)}`}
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
            ~{totalMinutes}分 · 往復 {totalMinutes-20-(r.wait||0)}′分 · 食事15分 · 予備5分
            {!r.wait?' · 待ち時間を除く':' · 待ち'+r.wait+'分'}
          </span>
        </span>
        <span>
          <Users size={14} />
          {r.plans}人が来店予定
        </span>
      </div>
    </article>
  );
}
