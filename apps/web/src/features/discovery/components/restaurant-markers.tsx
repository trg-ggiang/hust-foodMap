import { useLanguage, type Translate } from "@/lib/language";
import Image from "@/components/food-image";
import { Star, PersonSimpleWalk, X, ArrowRight } from "@phosphor-icons/react";
import { compactPrice, type Restaurant } from "@/lib/data";

export const BUSY_PLAN_THRESHOLD = 6;

function demandLabel(plans: number, t: Translate) {
  return t("{0}人が来店予定", plans);
}

function mapRating(restaurant: Restaurant, t: Translate) {
  if (restaurant.reviews) return Number(restaurant.rating).toFixed(1);
  const sample = restaurant.sample?.rating;
  return sample ? t("{0}（例）", sample.average.toFixed(1)) : null;
}

export type SearchResultHighlightState =
  "idle" | "match" | "hover" | "selected";
export function searchResultHighlightState(
  id: string,
  selected: string | null,
  hovered: string | null,
  searching: boolean,
): SearchResultHighlightState {
  return id === selected
    ? "selected"
    : id === hovered
      ? "hover"
      : searching
        ? "match"
        : "idle";
}
interface MarkerProps {
  restaurant: Restaurant;
  highlight: SearchResultHighlightState;
  onSelect: () => void;
  onHover: (id: string | null) => void;
}
export function MapRestaurantMarker({
  restaurant: r,
  highlight,
  onSelect,
  onHover,
}: MarkerProps) {
  const { t, restaurantDisplayName } = useLanguage();
  const rating = mapRating(r, t);
  return (
    <button
      className="food-pin"
      data-highlight={highlight}
      data-demand={r.plans >= BUSY_PLAN_THRESHOLD ? "high" : "low"}
      data-food-pin={r.id}
      aria-label={`${restaurantDisplayName(r.name)}, ${r.priceKnown === false ? t("価格未登録") : t("最低価格：") + compactPrice(r.price)}, ${rating ? t("評価 ") + rating : t("口コミなし")}, ${demandLabel(r.plans, t)}`}
      aria-pressed={false}
      onClick={onSelect}
      onMouseEnter={() => onHover(r.id)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(r.id)}
      onBlur={() => onHover(null)}
    >
      <span className="pin-thumbnail">
        <Image src={r.image} alt="" width={112} height={76} sizes="112px" />
      </span>
      <span className="food-pin-name">{restaurantDisplayName(r.name)}</span>
      <span className="food-pin-facts">
        <strong>{r.priceKnown === false ? t("価格未登録") : t("{0}〜", compactPrice(r.price))}</strong>
        <span>
          <Star size={11} weight="fill" />
          {rating ?? t("新着")}
        </span>
      </span>
    </button>
  );
}
export function ActiveMapRestaurantMarker({
  restaurant: r,
  onDetail,
  onClose,
}: {
  restaurant: Restaurant;
  onDetail: () => void;
  onClose: () => void;
}) {
  const { t, catalogLabel, restaurantDisplayName } = useLanguage();
  return (
    <article
      className="active-food-pin"
      data-demand={r.plans >= BUSY_PLAN_THRESHOLD ? "high" : "low"}
      data-food-pin={r.id}
      data-highlight="selected"
      aria-label={t("選択中：{0}", restaurantDisplayName(r.name))}
    >
      <span className="pin-thumbnail">
        <Image
          src={r.image}
          alt={t("店舗写真：{0}", restaurantDisplayName(r.name))}
          width={260}
          height={120}
          sizes="260px"
        />
      </span>
      <button
        className="active-pin-close"
        onClick={onClose}
        aria-label={t("選択を解除")}
      >
        <X size={16} />
      </button>
      <div className="active-pin-copy">
        <span className="active-pin-category">
          {catalogLabel(r.category)} · {r.open ? t("営業時間内") : r.hours ? t("営業時間外") : t("営業時間未登録")}
        </span>
        <h2>{restaurantDisplayName(r.name)}</h2>
        <span className="active-pin-category">{demandLabel(r.plans, t)}</span>
        <div className="active-pin-facts">
          <strong>{r.priceKnown === false ? t("価格未登録") : t("{0}〜", compactPrice(r.price))}</strong>
          <span>
            <Star size={14} weight="fill" />
            {mapRating(r, t) ?? t("口コミなし")}
          </span>
          <span>
            <PersonSimpleWalk size={16} />
            {r.walk}{t("分")}
          </span>
        </div>
        <button className="active-pin-detail" onClick={onDetail}>
          {t("詳細")} <ArrowRight size={16} />
        </button>
      </div>
    </article>
  );
}
