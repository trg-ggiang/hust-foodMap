import { useLanguage } from "@/lib/language";
import * as Dialog from "@radix-ui/react-dialog";
import Image from "./food-image";
import {
  X,
  Heart,
  Star,
  PersonSimpleWalk,
  Users,
  Snowflake,
  Car,
  Bag,
  Check,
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
  const { t } = useLanguage();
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
            <Dialog.Close className="icon-button" aria-label={t("閉じる")}>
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
  const { t } = useLanguage();
  return (
    <div className="restaurant-facts">
      <strong className="price">
        {r.priceKnown===false?t("価格未登録"):`${compactPrice(r.price)} - ${compactPrice(r.maxPrice)}`}
      </strong>
      <span>
        <Star size={14} weight="fill" className="star" />
        {r.reviews ? <>{Number(r.rating).toFixed(1)} <small>({r.reviews})</small></>
          : r.sample?.rating ? <>{r.sample.rating.average.toFixed(1)} <small>{t("（口コミ例 {0}件）", r.sample.rating.count)}</small></>
          : <small>{t("口コミなし")}</small>}
      </span>
      <span>
        <PersonSimpleWalk size={16} />
        {r.walk}{t("分")}
      </span>
    </div>
  );
}
const amenityIcons = new Map([
  ["Điều hòa", Snowflake],
  ["Chỗ để xe", Car],
  ["Mang về", Bag],
]);

export function VenueTags({ restaurant, showTime = false }: { restaurant: Restaurant; showTime?: boolean }) {
  const { t, catalogLabel, locale } = useLanguage();
  const { crowd, crowdAt, amenities } = restaurant;
  return (
    <span className="venue-tags">
      <span className="venue-tag crowd-tag" data-level={crowd ?? ""}>
        <Users size={15} weight="fill" />
        {crowd ? catalogLabel(crowd) : t("混雑状況不明")}
        {showTime && crowdAt && (
          <time dateTime={crowdAt}>
            {new Date(crowdAt).toLocaleTimeString(locale, {
              timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit",
            })}
          </time>
        )}
      </span>
      {amenities.map(name => {
        const Icon = amenityIcons.get(name) ?? Check;
        return (
          <span key={name} className="venue-tag">
            <Icon size={14} weight="bold" />{catalogLabel(name)}
          </span>
        );
      })}
    </span>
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
  const { t, catalogLabel, restaurantDisplayName } = useLanguage();
  return (
    <article
      className={`restaurant-card ${selected ? "is-selected" : ""}`}
      data-restaurant-id={r.id}
      data-highlight={highlight}
      onPointerEnter={event => {
        if (event.pointerType === "mouse") onHover(r.id);
      }}
      onPointerLeave={event => {
        if (event.pointerType === "mouse") onHover(null);
      }}
      onFocus={() => onHover(r.id)}
      onBlur={() => onHover(null)}
    >
      <button
        type="button"
        className="card-trigger"
        onClick={onSelect}
        aria-label={t("詳細：{0}", restaurantDisplayName(r.name))}
        aria-pressed={selected}
      >
        <div className="card-main">
          <Image
            src={r.image}
            alt={t("店舗写真：{0}", restaurantDisplayName(r.name))}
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
                  ? (r.open ? t("営業中 · ") : t("営業時間外 · ")) + r.hours.map(pair => pair.join("–")).join(", ")
                  : r.sample?.hours?.length
                    ? t("営業時間例 · ") + r.sample.hours.map(pair => pair.join("–")).join(", ")
                    : t("営業時間未登録")}
              </span>
            </div>
          </div>
          <VenueTags restaurant={r} showTime />
        </div>
        <div className="card-footer">
          <span>
            <span className="recommendation-reason">{r.reason}</span>
            <span className="card-meal-time">
              <Clock size={12} />
              ~{totalMinutes}{t("分 · 往復")} {totalMinutes-20-(r.wait||0)}{t("′分 · 食事15分 · 予備5分")}
              {!r.wait?t(" · 待ち時間を除く"):t(" · 待ち")+r.wait+t("分")}
            </span>
          </span>
          <span>
            <Users size={14} />
            {r.plans}{t("人が来店予定")}
          </span>
        </div>
      </button>
      <button
        type="button"
        className="save-button"
        aria-label={`${saved ? t("保存を解除") : t("保存")} ${restaurantDisplayName(r.name)}`}
        aria-pressed={saved}
        onClick={onSave}
      >
        <Heart size={18} weight={saved ? "fill" : "regular"} />
      </button>
    </article>
  );
}
