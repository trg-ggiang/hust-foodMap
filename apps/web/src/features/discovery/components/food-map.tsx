"use client";
import { useLanguage, LanguagePicker, type Translate } from "@/lib/language";

import dynamic from "next/dynamic";
import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Image from "@/components/food-image";
import { AccountPanel } from "@/components/auth-form";
import { accountRequest, guestAccount, type AccountState } from "@/lib/account";
import { loadRestaurants } from "@/lib/api";
import {
  IconContext,
  Phone,
  MapPin,
  MagnifyingGlass,
  Heart,
  CalendarBlank,
  ArrowRight,
  SlidersHorizontal,
  Clock,
  PersonSimpleWalk,
  ForkKnife,
  Check,
  X,
  Users,
  NavigationArrow,
  Star,
  Info,
  BowlFood,
  Hamburger,
  Coffee,
  Leaf,
  Wallet,
  Trash,
  GraduationCap,
  BookmarkSimple,
} from "@phosphor-icons/react";
import type { LngLatBounds } from "maplibre-gl";
import { VenueTags, RestaurantSidebarCard, RestaurantFacts, Modal } from "@/components/primitives";
import {
  origins,
  money,
  type Restaurant,
} from "@/lib/data";

import { searchResultHighlightState } from "./restaurant-markers";
import type { MapTheme } from "@/lib/map-provider";

import type { WalkingRoute } from "../model/walking-route";

const DiscoveryMap = dynamic(() => import("./discovery-map"), { ssr: false });
const PHONE_QUERY='(max-width: 767px), (max-width: 1023px) and (max-height: 500px)';

import { DiscoveryHeader, type DiscoveryView as View } from "./discovery-navigation";
import { useUserLocation } from "../hooks/use-user-location";
import { useDiscoveryQuery } from "../hooks/use-discovery-query";
import { ReviewEditor } from './review-editor';
import type { PublicReview, SampleRestaurantReview } from '@hust-foodmap/contracts';
import { defaultFilters as defaults, type Filters, getWalkingMinutes, getMealMinutes, selectDiscoveryRestaurants, getActiveFilterCount } from "../model/discovery-query";
const categories = [
  { name: "Tất cả", icon: ForkKnife },
  { name: "Cơm", icon: BowlFood },
  { name: "Bún & phở", icon: BowlFood },
  { name: "Ăn nhanh", icon: Hamburger },
  { name: "Ăn chay", icon: Leaf },
  { name: "Đồ uống", icon: Coffee },
];
// The rehearsal script prefixes a dish name to a fixture review. Leave user text intact.
function rehearsalReview(body: string, t: Translate) {
  const separator = " · ";
  const index = body.lastIndexOf(separator);
  if (index < 0) return t(body);
  const start = index + separator.length;
  return body.slice(0, start) + t(body.slice(start));
}

function ReviewCard({ item, rehearsal }: {
  item: PublicReview | SampleRestaurantReview;
  rehearsal: boolean;
}) {
  const { t, locale } = useLanguage();
  const fixture = "image" in item;
  const author = item.author ?? t("口コミ例");
  const image = fixture ? item.image
    : "/api/review-photos/" + item.id + "?v=" + encodeURIComponent(item.createdAt);
  const body = fixture ? [item.dish, t(item.body)].filter(Boolean).join(" · ")
    : rehearsal ? rehearsalReview(item.body, t) : item.body;

  return (
    <article>
      <div>
        <strong>{author}</strong>
        <span><Star size={14} weight="fill" />{Number(item.rating).toFixed(1)}</span>
      </div>
      {!fixture && !rehearsal && item.verified && (
        <small className="verified-review">{t("✓ HUSTメール認証済み")}</small>
      )}
      {item.taste && (
        <p>{t("味")} {item.taste}{t("/5 · 量")} {item.portion}{t("/5 · 価格")} {item.value}/5</p>
      )}
      {body && <p>{body}</p>}
      {item.hasPhoto !== false && image && (
        <img loading="lazy" decoding="async" className="review-photo" alt={t("口コミ写真：") + author} src={image} />
      )}
      <small>
        {item.createdAt && new Date(item.createdAt).toLocaleDateString(locale, { timeZone: "Asia/Ho_Chi_Minh" })}
        {(fixture || rehearsal) && item.author && <> · {t("口コミ例")}</>}
      </small>
    </article>
  );
}

export function FoodMap({ restaurants: initialRestaurants }: { restaurants: Restaurant[] }) {
  const { t, language, locale, catalogLabel, restaurantDisplayName } = useLanguage();
  const [catalog,setRestaurants] = useState(initialRestaurants);
  // Use the same names for search, filter previews, and the detail view.
  const restaurants = useMemo(() => language === "ja" ? catalog : catalog.map(row => ({
    ...row,
    reason: t(row.reason),
    menu: row.menu.map(item => ({ ...item, name: t(item.name) })),
  })), [catalog, language, t]);
  // Match public_crowd even when the next catalog refresh fails.
  useEffect(() => {
    const expiry = (r: Restaurant) => Date.parse(r.crowdAt ?? "") + 2 * 60 * 60 * 1000;
    const deadlines = catalog.filter(r => r.crowd && !r.sample?.crowd && r.dataSource !== "sample")
      .map(r => expiry(r) || 0);
    if (!deadlines.length) return;
    const delay = Math.max(0, Math.min(...deadlines) - Date.now());
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setRestaurants(rows => rows.map(r =>
        r.crowd && !r.sample?.crowd && r.dataSource !== "sample" && !(expiry(r) > now)
          ? { ...r, crowd: null, crowdAt: null, staff: false }
          : r
      ));
    }, Math.min(delay, 2147483647));
    return () => window.clearTimeout(timer);
  }, [catalog]);
  const [account,setAccount] = useState<AccountState>(guestAccount);
  const [accountReady,setAccountReady] = useState(false);
  const [mutationBusy,setMutationBusy] = useState(false);
  const accountVersion=useRef(0);
  const [mobileMapOpen,setMobileMapOpen] = useState(false);
  const listScroll = useRef(0);
  const saved=account.saved, plan=account.plan, reviews=account.reviews, signedIn=Boolean(account.user);
  const setPlan=(next:AccountState['plan'])=>setAccount(previous=>({...previous,plan:next}));
  const location = useUserLocation();
  const [mapReady, setMapReady] = useState(false);
  const { query, setQuery, category, setCategory, view, setView, sort, setSort,
    filters, setFilters, origin, returnOrigin, setReturnOrigin,
    selected, setSelected, state: queryState, navigationVersion } = useDiscoveryQuery(restaurants);
  const [draft, setDraft] = useState<Filters>(defaults),
    [filterOpen, setFilterOpen] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false),
    [planOpen, setPlanOpen] = useState(false),
    [accountOpen, setAccountOpen] = useState(false);
  const [draftReturnOrigin, setDraftReturnOrigin] = useState(0),
    [bounds, setBounds] = useState<LngLatBounds | null>(null),
    [toast, setToast] = useState("");
  const [walkingRoute, setWalkingRoute] = useState<(WalkingRoute & { destination: Restaurant }) | null>(null);
  const [routing, setRouting] = useState(false);
  const [sampleReviews, setSampleReviews] = useState<SampleRestaurantReview[]>([]);
  const [publicReviews,setPublicReviews]=useState<PublicReview[]|null>(null);
  const [reviewError,setReviewError]=useState('');
  useEffect(()=>{
    if(!selected||!detailOpen)return;
    let active=true;setPublicReviews(null);setSampleReviews([]);setReviewError('');
    accountRequest<{data:NonNullable<typeof publicReviews>;samples?:typeof sampleReviews}>('restaurants/'+encodeURIComponent(selected)+'/reviews').then(result=>{if(active){setPublicReviews(result.data);setSampleReviews(result.samples ?? []);}}).catch(()=>{if(active){setPublicReviews([]);setReviewError(t("口コミを読み込めません。"));}});
    return()=>{active=false;};
  },[selected,detailOpen,account.reviews]);
  async function showWalkingRoute(destination: Restaurant) {
    setRouting(true);
    try {
      const { previewWalkingRoute } = await import("../model/walking-route");
      const route = await previewWalkingRoute(location.coordinate ?? origins[origin].coordinate, destination.coordinate);
      setWalkingRoute({ ...route, destination });
      if (matchMedia(PHONE_QUERY).matches) openMobileMap();
      setDetailOpen(false);
      document.getElementById("discovery-map")?.scrollIntoView({ block: "nearest" });
    } catch (error) {
      notify(error instanceof Error ? error.message : t("徒歩ルートを検索できません。"));
    } finally {
      setRouting(false);
    }
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mapTheme, setMapTheme] = useState<MapTheme>("dark");
  const [dark, setDark] = useState(false),
    [arrival, setArrival] = useState("15"),
    [people, setPeople] = useState(1),
    [planError, setPlanError] = useState("");
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 5500);
  }, []);
  // Give the discovery list, fonts and first thumbnail priority over parsing the map engine.
  // The map is still loaded automatically; its UI remains in a labeled loading state.
  useEffect(() => {
    let disposed = false;
    const desktop=matchMedia(PHONE_QUERY);
    const resize=()=>{if(!desktop.matches)setMapReady(true);};
    desktop.addEventListener('change',resize);
    let idle: number | undefined;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    const thumbnail =
      document.querySelector<HTMLImageElement>(".card-main img");
    Promise.all([
      document.fonts.ready,
      thumbnail?.decode().catch(() => undefined),
    ]).then(() => {
      if (disposed) return;
      const mount = () => {
        if (!disposed && !matchMedia(PHONE_QUERY).matches) setMapReady(true);
      };
      if ("requestIdleCallback" in window)
        idle = window.requestIdleCallback(mount, { timeout: 1000 });
      else fallback = setTimeout(mount, 0);
    });
    return () => {
      disposed = true;
      desktop.removeEventListener('change',resize);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      if (fallback) clearTimeout(fallback);
    };
  }, []);
  const refreshCatalog=useCallback(async()=>{try{const result=await loadRestaurants();setRestaurants(result.data);}catch{}},[]);
  useEffect(()=>{
    let active=true;
    const refresh=async()=>{
      if(document.visibilityState==='hidden')return;
      const version=accountVersion.current;
      try{const state=await accountRequest('auth/session');if(active&&version===accountVersion.current)setAccount(state);}catch(e){if(active)notify((e as Error).message);}finally{if(active)setAccountReady(true);}
      void refreshCatalog();
    };
    void refresh(); const interval=setInterval(()=>void refresh(),30000);
    document.addEventListener('visibilitychange',refresh);
    try{
      const appTheme=localStorage.getItem('hust-foodmap:app-theme');
      setDark(appTheme?appTheme==='dark':matchMedia('(prefers-color-scheme: dark)').matches);
      const theme=localStorage.getItem('hust-foodmap:map-theme');if(theme==='light'||theme==='dark')setMapTheme(theme);
      // Old demo sessions are intentionally never imported into real accounts.
      localStorage.removeItem('hust-foodmap:v1');
    }catch{}
    return ()=>{active=false;clearInterval(interval);document.removeEventListener('visibilitychange',refresh);if(toastTimer.current)clearTimeout(toastTimer.current);};
  },[notify,refreshCatalog]);
  async function mutate(path:string,method:string,body?:unknown){
    if(mutationBusy)return;
    accountVersion.current++;
    setMutationBusy(true);
    try {const state=await accountRequest(path,method,body);setAccount(state);void refreshCatalog();return true;}
    catch(e){notify((e as Error).message);return false;}
    finally{setMutationBusy(false);}
  }
  useEffect(() => { setBounds(null); }, [query, category, origin, navigationVersion]);
  useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (
        event.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault();
        document
          .querySelector<HTMLInputElement>('input[name="search"]')
          ?.focus();

      }
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    if (!plan) return;
    const remaining = plan.expires - Date.now();
    if (remaining <= 0) {
      setPlan(null);
      notify(t("予定の期限が切れました。"));
      return;
    }
    const timer = setTimeout(() => {
      setPlan(null);
      notify(t("予定の期限が切れました。"));
    }, remaining);
    return () => clearTimeout(timer);
  }, [plan, notify, t]);
  const current = restaurants.find((r) => r.id === selected) ?? null;
  const contact = current?.phone || (current?.sample?.itss ? current.sample.phone : undefined);
  const phone = contact?.replace(/[ .()-]/g, "");
  const canCall = phone && /^\+?\d{8,15}$/.test(phone);
  const alternatives=current&&(current.crowd==='Đông'||current.open===false)
    ?selectDiscoveryRestaurants(restaurants,{...queryState,category:'Tất cả',view:'explore',query:'',sort:'fast',filters:{...filters,open:true}},{position:location.coordinate})
      .filter(r=>r.id!==current.id&&r.priceKnown!==false&&(r.crowd==='Vắng'||r.crowd==='Vừa'||r.crowd==='Bình thường')).slice(0,3)
    :null;
  const originWalk = useCallback((r: Restaurant) => getWalkingMinutes(r, origin, location.coordinate), [origin, location.coordinate]);
  const totalTime = useCallback((r: Restaurant) => getMealMinutes(r, origin, returnOrigin, location.coordinate), [origin, returnOrigin, location.coordinate]);
  const results = useMemo(
    () => selectDiscoveryRestaurants(restaurants, queryState, { savedIds: saved, bounds, position: location.coordinate }),
    [restaurants, queryState, saved, bounds, location.coordinate],
  );
  const mapRestaurants = useMemo(
    () => (walkingRoute ? [walkingRoute.destination] : results)
      .map((r) => ({ ...r, walk: originWalk(r) })),
    [walkingRoute, results, originWalk],
  );
  function navigate(nextView: View) {
    setView(nextView);
    setSelected(null);
    setMobileMapOpen(false);
  }
  function openMobileMap() {
    if (!mobileMapOpen) listScroll.current = window.scrollY;
    setMobileMapOpen(true);
    setMapReady(true);
    requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: "instant" });
      document.querySelector<HTMLButtonElement>(".mobile-map-toolbar button")?.focus({ preventScroll: true });
    });
  }
  function closeMobileMap() {
    setMobileMapOpen(false);
    requestAnimationFrame(() => {
      window.scrollTo({ top: listScroll.current, behavior: "instant" });
      document.querySelector<HTMLButtonElement>(".mobile-map-action")?.focus({ preventScroll: true });
    });
  }
  function selectRestaurant(id: string) {
    setSelected(id);
  }
  function openMapRestaurantDetails() {
    if (walkingRoute) setSelected(walkingRoute.destination.id);
    setDetailOpen(true);
  }
  async function saveRestaurant(id:string) {
    if(!accountReady){notify(t("ログインを確認中です。"));return;}
    if(!signedIn){setAccountOpen(true);return;}
    const removing=saved.includes(id);
    if(await mutate('me/saved/'+encodeURIComponent(id),removing?'DELETE':'PUT'))notify(removing?t("保存を解除しました。"):t("店舗を保存しました。"));
  }
  function reset() {
    setQuery("");
    setCategory("Tất cả");
    setFilters(defaults);
    setBounds(null);
  }
  function startPlan() {
    if (!signedIn) {
      setAccountOpen(true);
      return;
    }
    setPlanError("");
    setPeople(plan && plan.restaurantId === current?.id ? plan.people : 1);
    setArrival("15");
    setPlanOpen(true);
  }
  async function confirmPlan(event: React.FormEvent) {
    event.preventDefault();if(!current||mutationBusy)return;setPlanError('');
    const ok=await mutate('me/plan','PUT',{restaurantId:current.id,arrival:new Date(Date.now()+Number(arrival)*60000).toISOString(),people});
    if(ok){setPlanOpen(false);notify(t("予定を保存しました。"));}
    else setPlanError(t("予定を保存できません。営業時間と既存の予定を確認してください。"));
  }
  async function cancelPlan(){if(await mutate('me/plan','DELETE'))notify(t("予定を取り消しました。"));}
  const activeCount = getActiveFilterCount(filters) + Number(category !== "Tất cả") + Number(Boolean(bounds));
  const draftCount = selectDiscoveryRestaurants(restaurants, { ...queryState, filters: draft, returnOrigin: draftReturnOrigin }, { savedIds: saved, bounds, position: location.coordinate }).length;
  function clearFilters() {
    setFilters({ ...defaults }); setCategory("Tất cả"); setBounds(null); setSelected(null);
  }
  const plannedRestaurant = restaurants.find(
    (r) => r.id === plan?.restaurantId,
  );
  return (
    <IconContext.Provider
      value={{ size: 20, weight: "regular", "aria-hidden": true }}
    >
      <div className={`app-shell ${mobileMapOpen ? "mobile-map-open" : ""}`} data-view={view}>
        <a href="#results" className="skip-link">
          {t("店舗一覧へ")}
        </a>
        <DiscoveryHeader view={view} savedCount={saved.length} planCount={plan ? 1 : 0}
          onNavigate={navigate} signedIn={signedIn}
          userName={account.user?.name} onSettings={() => setSettingsOpen(true)} onAccount={() => setAccountOpen(true)} />
        <main className="workspace" aria-label={t("店舗を探す")}>
          <aside
            className="discovery-panel"
            aria-label={t("店舗検索")}
            tabIndex={0}
          >
            <div className="discovery-controls">
            <div className="discovery-intro">
              <div className="eyebrow">
                {t("HUST周辺")}
                {restaurants.some(r => r.sample?.itss || r.dataSource === "rehearsal") && <> · {t("サンプルデータ")}</>}
              </div>
              <h1>
                {view === "saved"
                  ? t("保存済みの店舗")
                  : view === "plans"
                    ? t("食事の予定")
                    : t("飲食店を探す")}
              </h1>
            </div>
            {view !== "plans" ? (
              <>
                <label className="mobile-search-label" htmlFor="discovery-search">{t("店名・料理名で検索")}</label>
                <div className="search-box">
                  <MagnifyingGlass size={21} />
                  <input
                    name="search"
                    id="discovery-search"
                    enterKeyHint="search"
                    aria-label={t("店名・料理名で検索")}
                    autoComplete="off"
                    placeholder={t("店名・料理名")}
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setBounds(null); }}
                  onKeyDown={event => { if (event.key === 'Enter' && matchMedia(PHONE_QUERY).matches) event.currentTarget.blur(); }}
                  />
                  {query ? (
                    <button
                      className="icon-button"
                      aria-label={t("検索をクリア")}
                      onClick={() => setQuery("")}
                    >
                      <X size={18} />
                    </button>
                  ) : null}
                </div>
                <div className="quick-filters">
                  <button
                    className="chip filter-trigger"
                    aria-label={t("絞り込みを開く")}
                    onClick={() => {
                      setDraft(filters);
                      setDraftReturnOrigin(returnOrigin);
                      setFilterOpen(true);
                    }}
                  >
                    <SlidersHorizontal size={17} />
                    <span className="desktop-filter-label">{activeCount > 0 ? activeCount : t("絞り込み")}</span><span className="mobile-filter-label">{t("絞り込み")}{activeCount>0?` (${activeCount})`:''}</span>
                  </button>
                  <button className={filters.budget < defaults.budget ? "chip budget-filter selected" : "chip budget-filter"}
                    aria-label={t("予算を選択")} onClick={() => { setDraft(filters); setDraftReturnOrigin(returnOrigin); setFilterOpen(true); }}>
                    <Wallet size={16} />≤ {filters.budget / 1000}k
                  </button>
                  <button
                    className={filters.walk > 0 ? "chip walk-filter selected" : "chip walk-filter"}
                    aria-pressed={filters.walk > 0}
                    onClick={() =>
                      setFilters({
                        ...filters,
                        walk: filters.walk > 0 ? 0 : 5,
                      })
                    }
                  >
                    <PersonSimpleWalk size={16} />
                    {filters.walk ? t("≤ {0}分", filters.walk) : t("徒歩")}
                  </button>
                  <button
                    className={
                      filters.open
                        ? "chip selected open-chip"
                        : "chip open-chip"
                    }
                    aria-pressed={filters.open}
                    onClick={() =>
                      setFilters({ ...filters, open: !filters.open })
                    }
                  >
                    <span className="status-dot" />
                    {t("営業中")}
                  </button>
                  <button className="chip clear-filters" aria-label={t("絞り込み条件をクリア")} title={t("絞り込み条件をクリア")} disabled={activeCount === 0} onClick={clearFilters}><Trash size={17} /></button>
                  <button type="button" className="primary-button mobile-map-action" aria-label={t("地図を表示")} aria-controls="discovery-map" onClick={openMobileMap}>
                    <MapPin size={16} aria-hidden="true" /> {t("地図")}
                  </button>
                </div>
            <div className="time-budget">
              <span className="time-budget-icon">
                <Clock size={20} />
              </span>
              <div>
                <strong>{t("食事に使える時間")}</strong>
                <span>{t("往復・待ち時間・食事込み")}</span>
              </div>
              <select
                name="availableTime"
                aria-label={t("食事に使える時間")}
                value={filters.available}
                onChange={(e) =>
                  setFilters({ ...filters, available: Number(e.target.value) })
                }
              >
                <option value={0}>{t("指定なし")}</option>
                <option value={30}>{t("30分")}</option>
                <option value={45}>{t("45分")}</option>
                <option value={60}>{t("60分")}</option>
                <option value={90}>{t("90分")}</option>
              </select>
            </div>
                <div className="category-list" aria-label={t("ジャンル")}>
                  {categories.map((c) => (
                    <button
                      key={catalogLabel(c.name)}
                      aria-pressed={category === c.name}
                      className={
                        category === c.name ? "category active" : "category"
                      }
                      onClick={() => { setCategory(c.name); setBounds(null); }}
                    >
                      <c.icon size={17} />
                      {catalogLabel(c.name)}
                    </button>
                  ))}
                </div>
                <div className="results-heading">
                  <div>
                    <strong role="status" aria-live="polite" aria-atomic="true">{results.length}{t("件")}{bounds ? t("（地図内）") : ""}</strong>
                    <span>{location.coordinate ? t("現在地からの目安") : t("HUST周辺")}</span>
                  </div>
                  <select
                    name="sort"
                    aria-label={t("並び替え")}
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="match">{t("おすすめ順")}</option>
                    <option value="rating">{t("評価順")}</option>
                    <option value="price">{t("価格の安い順")}</option>
                    <option value="walk">{t("近い順")}</option>
                    <option value="fast">{t("所要時間順")}</option>
                  </select>
                </div>
              </>
            ) : null}
            </div>
            <div className="results-list" id="results" tabIndex={-1}>
              {view === "plans" ? (
                <div className="plan-panel">
                  {plan && plannedRestaurant ? (
                    <>
                      <span className="soft-badge">
                        {t("来店予定")}
                      </span>
                      <h2>{restaurantDisplayName(plannedRestaurant.name)}</h2>
                      <Image
                        src={plannedRestaurant.image}
                        width={340}
                        height={170}
                        sizes="400px"
                        alt={t("店舗写真")}
                      />
                      <p>
                        <Clock size={17} />
                        {t("予定：")}{" "}
                        {new Intl.DateTimeFormat(locale, {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Ho_Chi_Minh",
                        }).format(new Date(plan.arrival))}
                      </p>
                      <p>
                        <Users size={17} />
                        {plan.people}{t("人 ·")}{" "}
                        {plan.status === "arrived" ? t("来店済み") : t("来店予定")}
                      </p>
                      <button
                        className="primary-button"
                        disabled={plan.status === "arrived" || mutationBusy}
                        onClick={() => {
                          void mutate('me/plan/checkin','POST').then(ok=>{if(ok)notify(t("来店を記録しました。"));});
                        }}
                      >
                        <Check />{" "}
                        {plan.status === "arrived"
                          ? t("来店済み")
                          : t("来店を記録")}
                      </button>
                      <button
                        className="secondary-button"
                        onClick={() => {
                          setSelected(plan.restaurantId);
                          setPeople(plan.people);
                          setArrival("15");
                          setPlanError("");
                          setPlanOpen(true);
                        }}
                      >
                        {t("予定を編集")}
                      </button>
                      <button className="text-button" onClick={cancelPlan}>
                        {t("予定を取り消す")}
                      </button>
                      <p className="helper">
                        {t("来店予定（予約不可）")}

                      </p>
                    </>
                  ) : (
                    <Empty
                      icon={<CalendarBlank size={35} />}
                      title={t("予定はありません")}
                      text={t("店舗詳細から予定を登録")}
                      action={
                        <button
                          className="primary-button"
                          onClick={() => setView("explore")}
                        >
                          {t("店舗を探す")}
                          <ArrowRight />
                        </button>
                      }
                    />
                  )}
                </div>
              ) : results.length ? (
                results.map((r, index) => (
                  <RestaurantSidebarCard
                    key={r.id}
                    restaurant={{ ...r, walk: originWalk(r) }}
                    selected={selected === r.id}
                    saved={saved.includes(r.id)}
                    loading={index === 0 ? "eager" : "lazy"}
                    totalMinutes={totalTime(r)}
                    highlight={searchResultHighlightState(
                      r.id,
                      selected,
                      hovered,
                      Boolean(query || category !== "Tất cả" || activeCount),
                    )}
                    onHover={setHovered}
                    onSelect={() => {
                      selectRestaurant(r.id);
                      if (matchMedia(PHONE_QUERY).matches || matchMedia("(pointer: coarse)").matches) {
                        setDetailOpen(true);
                      }
                    }}
                    onSave={() => saveRestaurant(r.id)}
                  />
                ))
              ) : (
                <Empty
                  icon={
                    view === "saved" ? (
                      <BookmarkSimple size={35} />
                    ) : (
                      <MagnifyingGlass size={35} />
                    )
                  }
                  title={
                    view === "saved" && !saved.length
                      ? t("保存済みの店舗はありません")
                      : t("条件に合う店舗がありません")
                  }
                  text={
                    view === "saved" && !saved.length
                      ? ""
                      : ""
                  }
                  action={
                    <button
                      className="secondary-button"
                      onClick={() => {
                        reset();
                        if (view === "saved") setView("explore");
                      }}
                    >
                      {" "}
                      {view === "saved" ? t("店舗を探す") : t("条件をクリア")}
                    </button>
                  }
                />
              )}
            </div>
          </aside>
          <div className="map-workspace" id="discovery-map">
            <div className="mobile-map-toolbar"><button className="secondary-button" onClick={closeMobileMap}><ArrowRight size={18} style={{transform:'rotate(180deg)'}}/>{t("一覧")}</button><button className="secondary-button" onClick={()=>{setDraft(filters);setDraftReturnOrigin(returnOrigin);setFilterOpen(true);}}><SlidersHorizontal size={18}/>{t("絞り込み")}</button>{(current || walkingRoute) && <button className="primary-button" onClick={openMapRestaurantDetails}>{t("店舗詳細")}</button>}</div>
            {walkingRoute && <div className="route-summary">
              <div role="status"><strong>{t("徒歩ルート")}</strong><br />
                {walkingRoute.metres} {t("m · 約")}{Math.max(1, Math.ceil(walkingRoute.metres / 80))}{t("分")}<br />
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
              </div>
              <button className="primary-button" onClick={() => setWalkingRoute(null)}>{t("到着しました")}</button>
            </div>}
            {mapReady ? (
              <Suspense
                fallback={
                  <div className="map-region map-loading" role="status">
                    {t("地図を読み込み中…")}
                  </div>
                }
              >
                <DiscoveryMap
                  theme={mapTheme}
                  walkingRoute={walkingRoute}
                  restaurants={mapRestaurants}
                  selected={walkingRoute?.destination.id ?? selected}
                  userCoordinate={location.coordinate}
                  locationMessage={location.message}
                  onLocate={location.request}
                  onSelect={(id) => {
                    selectRestaurant(id);
                    requestAnimationFrame(() =>
                      document
                        .querySelector(`[data-restaurant-id="${id}"]`)
                        ?.scrollIntoView({
                          block: "nearest",
                          behavior: matchMedia(
                            "(prefers-reduced-motion: reduce)",
                          ).matches
                            ? "instant"
                            : "smooth",
                        }),
                    );
                  }}
                  onBounds={setBounds}
                  onResetBounds={() => setBounds(null)}
                  notify={notify}
                  hovered={hovered}
                  onHover={setHovered}
                  searching={Boolean(
                    query || category !== "Tất cả" || activeCount,
                  )}
                  onDetail={openMapRestaurantDetails}
                  onClose={() => {setSelected(null);closeMobileMap();}}
                />
              </Suspense>
            ) : (
              <div className="map-region map-loading" role="status">
                {t("地図を準備中…")}
              </div>
            )}


            {!results.some((r) => r.id === selected) ? (
              <div className="map-hint">
                <span className="hint-icon">
                  <MapPin size={23} />
                </span>
                <div>
                  <strong>{t("店舗を選択")}</strong>
                </div>
              </div>
            ) : null}
          </div>
        </main>
        <Modal title={t("設定")} open={settingsOpen} onOpenChange={setSettingsOpen}>
          <div className="appearance-settings">
            <LanguagePicker />
            <fieldset>
              <legend>{t("地図の配色")}</legend>
              <div className="map-theme-options">
                {(["light", "dark"] as const).map(theme => (
                  <label key={theme} data-preview={theme}>
                    <input type="radio" name="map-theme" checked={mapTheme === theme} onChange={() => {
                      setMapTheme(theme);
                      try { localStorage.setItem("hust-foodmap:map-theme", theme); } catch {}
                    }} />
                    <span>{theme === "light" ? t("ライト") : t("ダーク")}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="app-theme-setting">
              <input type="checkbox" checked={dark} onChange={event => {
                const enabled = event.target.checked;
                setDark(enabled);
                try { localStorage.setItem("hust-foodmap:app-theme", enabled ? "dark" : "light"); } catch {}
              }} />
              {t("ダークモード")}
            </label>
          </div>
        </Modal>
        <Modal
          title={t("絞り込み")}

          open={filterOpen}
          onOpenChange={setFilterOpen}
        >
          <form
            className="filter-form"
            onSubmit={(e) => {
              e.preventDefault();
              setFilters(draft);
              setReturnOrigin(draftReturnOrigin);
              setFilterOpen(false);
            }}
          >
            <label>
              {t("予算上限")} <strong>{money(draft.budget, locale)}</strong>
              <input
                type="range"
                name="budget"
                min={20000}
                max={100000}
                step={5000}
                value={draft.budget}
                onChange={(e) =>
                  setDraft({ ...draft, budget: Number(e.target.value) })
                }
              />
              <span className="range-labels">
                <span>20k</span>
                <span>100k</span>
              </span>
            </label>
            <div className="budget-presets" aria-label={t("予算の候補")}>
              {[30000, 50000, 70000, 100000].map(value => <button key={value} type="button" className={draft.budget === value ? "chip selected" : "chip"} aria-pressed={draft.budget === value} onClick={() => setDraft({ ...draft, budget: value })}>≤ {value / 1000}k</button>)}
            </div>
            <div className="form-grid">
              <label>
                {t("徒歩時間の上限")}
                <select
                  name="walkingTime"
                  value={draft.walk}
                  onChange={(e) =>
                    setDraft({ ...draft, walk: Number(e.target.value) })
                  }
                >
                  <option value={0}>{t("指定なし")}</option>
                  <option value={5}>{t("5分")}</option>
                  <option value={10}>{t("10分")}</option>
                  <option value={15}>{t("15分")}</option>
                </select>
              </label>
              <label>
                {t("合計所要時間")}
                <select
                  name="mealTime"
                  value={draft.available}
                  onChange={(e) =>
                    setDraft({ ...draft, available: Number(e.target.value) })
                  }
                >
                  {[0, 30, 45, 60, 90].map((n) => (
                    <option value={n} key={n}>
                      {n === 0 ? t("指定なし") : t("{0}分", n)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t("評価")}
                <select
                  name="minimumRating"
                  value={draft.rating}
                  onChange={(e) =>
                    setDraft({ ...draft, rating: Number(e.target.value) })
                  }
                >
                  <option value={0}>{t("すべて")}</option>
                  <option value={4.5}>{t("★4.5以上")}</option>
                  <option value={4.7}>{t("★4.7以上")}</option>
                </select>
              </label>
              <label>
                {t("設備・サービス")}
                <select
                  name="amenity"
                  value={draft.amenity}
                  onChange={(e) =>
                    setDraft({ ...draft, amenity: e.target.value })
                  }
                >
                  <option value="">{t("すべて")}</option>
                  {["Điều hòa", "Chỗ để xe", "Mang về"].map((a) => (
                    <option key={a} value={a}>{catalogLabel(a)}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t("帰着地")}
              <select
                name="returnOrigin"
                value={draftReturnOrigin}
                onChange={(e) => setDraftReturnOrigin(Number(e.target.value))}
              >
                {origins.map((o, i) => (
                  <option key={o.name} value={i}>
                    {t(o.name)}
                  </option>
                ))}
              </select>
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={draft.open}
                onChange={(e) => setDraft({ ...draft, open: e.target.checked })}
              />
              {t("営業中のみ")}
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                checked={draft.quiet}
                onChange={(e) =>
                  setDraft({ ...draft, quiet: e.target.checked })
                }
              />
              {t("空いている店舗のみ")}
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => { setDraft({ ...defaults }); setDraftReturnOrigin(0); }}
              >
                {t("リセット")}
              </button>
              <button className="primary-button" type="submit">
                {draftCount}{t("件を表示")}
                <Check size={18} />
              </button>
            </div>
          </form>
        </Modal>
        <Modal
          title={current ? restaurantDisplayName(current.name) : t("店舗詳細")}

          open={detailOpen}
          onOpenChange={setDetailOpen}
        >
          {current ? (
            <div className="restaurant-detail">
              <Image
                className="detail-photo"
                src={current.image}
                width={480}
                height={210}
                sizes="480px"
                alt={t("店舗写真")}
              />
              <div className="mobile-restaurant-actions">
                <button type="button" className="primary-button" disabled={routing}
                  onClick={() => void showWalkingRoute(current)}>
                  <NavigationArrow size={17} aria-hidden="true" /> {routing ? t("ルートを検索中…") : t("ルート")}
                </button>
                <button type="button" className="secondary-button" aria-pressed={saved.includes(current.id)}
                  onClick={() => void saveRestaurant(current.id)}>
                  <Heart size={17} aria-hidden="true" /> {saved.includes(current.id) ? t("保存済み") : t("店舗を保存")}
                </button>
              </div>
              <RestaurantFacts
                restaurant={{ ...current, walk: originWalk(current) }}
              />
              <p className="address">
                <MapPin size={17} />
                {current.address}
              </p>
              <div className="venue-contact">
                <span>{t("電話番号 ·")} {canCall && current.phone ? current.phone
                  : current.sample?.phone ? t("{0} (サンプル)", current.sample.phone) : t("未登録")}</span>
                {canCall && <a className="primary-button" href={`tel:${phone}`}>
                  <Phone size={17} aria-hidden="true" /> {t("電話する")}
                </a>}
              </div>
              <p className="helper">{t("営業時間 ·")} {current.hours?.length
                ? current.hours.map(h=>h.map(t=>t.slice(0,5)).join('–')).join(', ')
                : current.sample?.hours?.length
                  ? t("{0} (営業時間例)", current.sample.hours.map(pair => pair.join("–")).join(", "))
                  : t("未登録")}</p>
              <div className="detail-status">
                <span className="soft-badge">
                  {current.open == null ? t("営業時間未登録") : current.open ? t("営業時間内") : t("営業時間外")}
                </span>
              </div>
              <VenueTags restaurant={current} />
              {current.crowdAt&&<p className="helper">{current.sample?.crowd ? t("混雑例") : current.staff ? t("店舗") : t("利用者")} {t("· 更新：")}{new Date(current.crowdAt).toLocaleTimeString(locale,{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}</p>}
              {alternatives&&<section className="alternatives">
                <h3>{t("ほかの候補")}</h3>
                {alternatives.length?alternatives.map(r=><button key={r.id} type="button" onClick={e=>{
                  e.currentTarget.closest('.restaurant-detail')?.scrollIntoView({block:'start'});selectRestaurant(r.id);
                }}><strong>{restaurantDisplayName(r.name)}</strong><small>{t("{0}〜", money(r.price, locale))} · ~{totalTime(r)}{t("分 ·")} {catalogLabel(r.crowd ?? '')}</small></button>):
                <p className="helper">{t("条件に合う候補はありません。")}</p>}
              </section>}
              <div className="meal-summary">
                <strong>
                  <Clock size={19} />
                  {totalTime(current)}{t("分（合計）")}
                </strong>
                <p>
                  {t("行き")}{originWalk(current)}{t("分")}{current.wait>0?t(" · 待ち")+current.wait+t("分"):''} {t("· 食事15分 · 帰り")}{" "}
                  {getWalkingMinutes(current,returnOrigin)}
                  {t("分 · 予備5分")}
                </p>
                <small>{current.wait>0?'':t("待ち時間は含みません。")}</small>
              </div>
              {current.reason&&<p className="helper">{current.reason}</p>}
              {current.menu.length>0&&<h3>{t("メニュー")}</h3>}
              {!current.menu.length&&!current.reason&&<p className="helper">{t("メニュー未登録")}</p>}
              <div className="menu-list">
                {current.menu.map((d) => (
                  <div key={d.name}>
                    <span>{d.name}</span>
                    <strong>{money(d.price, locale)}</strong>
                  </div>
                ))}
              </div>
              <h3>
                <Users size={18} />
                {current.plans}{t("人が来店予定")}
              </h3>
              <h3>{t("学生の口コミ")}</h3>
              {signedIn?<ReviewEditor key={account.user?.id+current.id+':'+(reviews[current.id]?.history.length??0)}
                saved={reviews[current.id]} busy={mutationBusy} submit={async body=>{
                  const ok=await mutate('me/reviews/'+encodeURIComponent(current.id),'PUT',body);
                  if(ok)notify(t("口コミを保存しました。"));
                  return ok;
                }}/>:<button className="secondary-button" onClick={()=>setAccountOpen(true)}>{t("ログインして投稿")}</button>}
              <div className="public-reviews" aria-live="polite">
                {publicReviews === null && <p className="helper">{t("口コミを読み込み中…")}</p>}
                {publicReviews?.length === 0 && !sampleReviews.length && !reviewError && (
                  <p className="helper">{t("口コミはありません。")}</p>
                )}
                {publicReviews && [...publicReviews, ...sampleReviews].map(item => (
                  <ReviewCard key={item.id} item={item} rehearsal={current.dataSource === "rehearsal"} />
                ))}
                {reviewError && <p role="alert" className="form-error">{t(reviewError)}</p>}
              </div>
              <h3>{t("混雑状況を報告")}</h3><p className="helper">{t("店内から報告（有効期限2時間）")}</p>
              <div className="crowd-actions">{(['Vắng','Bình thường','Đông'] as const).map(level=><button key={level} className="secondary-button" disabled={mutationBusy} onClick={()=>{if(!signedIn){setAccountOpen(true);return;}void mutate('me/crowd/'+encodeURIComponent(current.id),'PUT',{level}).then(ok=>{if(ok)notify(t("混雑状況を報告しました：")+catalogLabel(level));});}}>{catalogLabel(level)}</button>)}</div>
              <div className="detail-actions">
                <button
                  className="secondary-button desktop-save-action"
                  onClick={() => saveRestaurant(current.id)}
                >
                  <Heart
                    size={18}
                    weight={saved.includes(current.id) ? "fill" : "regular"}
                  />
                  {saved.includes(current.id) ? t("保存済み") : t("店舗を保存")}
                </button>
                <button
                  className="primary-button"
                  disabled={!current.open}
                  onClick={startPlan}
                >
                  {t("来店予定を登録")}
                  <ArrowRight size={18} />
                </button>
              </div>
              <button className="text-button desktop-walking-action" disabled={routing} onClick={() => void showWalkingRoute(current)}>
                <NavigationArrow size={17} aria-hidden="true" />
                {routing ? t("ルートを検索中…") : t("徒歩ルートを表示")}
              </button>
              <p className="helper">{t("出発地：")}{location.coordinate ? t("現在地") : t(origins[origin].name)}.</p>
            </div>
          ) : null}
        </Modal>
        <Modal
          title={t("来店予定を登録")}
          description={t("来店予定（予約不可）")}
          open={planOpen}
          onOpenChange={setPlanOpen}
        >
          <form className="plan-form" onSubmit={confirmPlan}>
            <div className="plan-restaurant">
              <ForkKnife size={24} />
              <div>
                <strong>{current && restaurantDisplayName(current.name)}</strong>
                <span>{t("予約不可")}</span>
              </div>
            </div>
            <label>
              {t("到着まで")}
              <select
                name="arrival"
                value={arrival}
                onChange={(e) => setArrival(e.target.value)}
              >
                <option value="5">{t("5分")}</option>
                <option value="15">{t("15分")}</option>
                <option value="30">{t("30分")}</option>
                <option value="60">{t("60分")}</option>
              </select>
            </label>
            <label>
              {t("人数（本人を含む）")}
              <input
                type="number"
                name="partySize"
                inputMode="numeric"
                min={1}
                max={10}
                value={people}
                onChange={(e) => setPeople(Number(e.target.value))}
                required
              />
            </label>
            {planError ? (
              <p className="form-error" role="alert">
                {t(planError)}
              </p>
            ) : null}
            <p className="helper">
              {t("有効な予定は1件。到着予定の60分後または閉店時に失効。")}
            </p>
            <button type="submit" className="primary-button" disabled={mutationBusy}>
              {plan?.restaurantId === current?.id
                ? t("予定を更新")
                : t("予定を確定")}
              <Check size={18} />
            </button>
          </form>
        </Modal>
        <Modal title={signedIn?t("アカウント"):t("FoodMapへようこそ")} open={accountOpen} onOpenChange={setAccountOpen}>
          <AccountPanel state={account} onReport={()=>void refreshCatalog()} onChange={state=>{accountVersion.current++;setAccount(state);setAccountOpen(false);notify(state.user?t("ログインしました：")+state.user.name+'!':t("ログアウトしました。"));}}/>
          {!signedIn&&<a className="auth-page-link" href="/dang-nhap">{t("ログインページを開く")}</a>}
        </Modal>
        <div
          className={`toast ${toast ? "visible" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast ? (
            <>
              <Info size={19} />
              <span>{t(toast)}</span>
              <button aria-label={t("通知を閉じる")} onClick={() => setToast("")}>
                <X size={17} />
              </button>
            </>
          ) : null}
        </div>
      </div>
    </IconContext.Provider>
  );
}
function Empty({
  icon,
  title,
  text,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  text: string;
  action: React.ReactNode;
}) {
  return (
    <div className="empty-state">
      <span className="empty-icon">{icon}</span>
      <h2>{title}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}
