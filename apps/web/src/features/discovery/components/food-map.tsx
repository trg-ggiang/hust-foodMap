"use client";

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
import { RestaurantSidebarCard, RestaurantFacts, Modal } from "@/components/primitives";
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
import type { PublicReview } from '@hust-foodmap/contracts';
import { defaultFilters as defaults, type Filters, getWalkingMinutes, getMealMinutes, selectDiscoveryRestaurants, getActiveFilterCount } from "../model/discovery-query";
const categories = [
  { name: "Tất cả", icon: ForkKnife },
  { name: "Cơm", icon: BowlFood },
  { name: "Bún & phở", icon: BowlFood },
  { name: "Ăn nhanh", icon: Hamburger },
  { name: "Ăn chay", icon: Leaf },
  { name: "Đồ uống", icon: Coffee },
];
export function FoodMap({ restaurants: initialRestaurants }: { restaurants: Restaurant[] }) {
  const [restaurants,setRestaurants] = useState(initialRestaurants);
  // Match public_crowd even when the next catalog refresh fails.
  useEffect(() => {
    const expiry = (r: Restaurant) => Date.parse(r.crowdAt ?? "") + 2 * 60 * 60 * 1000;
    const deadlines = restaurants.filter(r => r.crowd && r.dataSource !== "sample")
      .map(r => expiry(r) || 0);
    if (!deadlines.length) return;
    const delay = Math.max(0, Math.min(...deadlines) - Date.now());
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setRestaurants(rows => rows.map(r =>
        r.crowd && r.dataSource !== "sample" && !(expiry(r) > now)
          ? { ...r, crowd: null, crowdAt: null, staff: false }
          : r
      ));
    }, Math.min(delay, 2147483647));
    return () => window.clearTimeout(timer);
  }, [restaurants]);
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
    [accountOpen, setAccountOpen] = useState(false),
    [infoOpen, setInfoOpen] = useState(false);
  const [draftReturnOrigin, setDraftReturnOrigin] = useState(0),
    [bounds, setBounds] = useState<LngLatBounds | null>(null),
    [toast, setToast] = useState("");
  const [walkingRoute, setWalkingRoute] = useState<WalkingRoute | null>(null);
  const [routing, setRouting] = useState(false);
  const [publicReviews,setPublicReviews]=useState<PublicReview[]|null>(null);
  const [reviewError,setReviewError]=useState('');
  useEffect(()=>{
    if(!selected||!detailOpen)return;
    let active=true;setPublicReviews(null);setReviewError('');
    accountRequest<{data:NonNullable<typeof publicReviews>}>('restaurants/'+encodeURIComponent(selected)+'/reviews').then(result=>{if(active)setPublicReviews(result.data);}).catch(()=>{if(active){setPublicReviews([]);setReviewError('Chưa tải được đánh giá. Hãy đóng và mở lại chi tiết.');}});
    return()=>{active=false;};
  },[selected,detailOpen,account.reviews]);
  async function showWalkingRoute(destination: Restaurant) {
    setRouting(true);
    try {
      const { previewWalkingRoute } = await import("../model/walking-route");
      const route = await previewWalkingRoute(location.coordinate ?? origins[origin].coordinate, destination.coordinate);
      setWalkingRoute(route);
      if (matchMedia(PHONE_QUERY).matches) openMobileMap();
      setDetailOpen(false);
      document.getElementById("discovery-map")?.scrollIntoView({ block: "nearest" });
    } catch (error) {
      notify(error instanceof Error ? error.message : "Không tính được tuyến đi bộ.");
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
      notify("Kế hoạch đã hết hạn.");
      return;
    }
    const timer = setTimeout(() => {
      setPlan(null);
      notify("Kế hoạch đã hết hạn.");
    }, remaining);
    return () => clearTimeout(timer);
  }, [plan, notify]);
  const current = restaurants.find((r) => r.id === selected) ?? null;
  const phone = current?.phone?.replace(/[ .()-]/g, "");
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
    () => results.map((r) => ({ ...r, walk: originWalk(r) })),
    [results, originWalk],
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
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "instant" }));
  }
  function closeMobileMap() {
    setMobileMapOpen(false);
    requestAnimationFrame(() => window.scrollTo({ top: listScroll.current, behavior: "instant" }));
  }
  function selectRestaurant(id: string) {
    setSelected(id);
  }
  async function saveRestaurant(id:string) {
    if(!accountReady){notify('Đang khôi phục phiên đăng nhập. Vui lòng thử lại.');return;}
    if(!signedIn){setAccountOpen(true);return;}
    const removing=saved.includes(id);
    if(await mutate('me/saved/'+encodeURIComponent(id),removing?'DELETE':'PUT'))notify(removing?'Đã bỏ lưu quán.':'Đã lưu quán vào tài khoản.');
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
    if(ok){setPlanOpen(false);notify('Đã lưu kế hoạch vào tài khoản.');}
    else setPlanError('Chưa lưu được. Kiểm tra giờ mở cửa và kế hoạch đang hoạt động.');
  }
  async function cancelPlan(){if(await mutate('me/plan','DELETE'))notify('Đã hủy kế hoạch.');}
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
          Đến danh sách quán
        </a>
        <DiscoveryHeader view={view} savedCount={saved.length} planCount={plan ? 1 : 0}
          onNavigate={navigate} signedIn={signedIn}
          userName={account.user?.name} onSettings={() => setSettingsOpen(true)} onAccount={() => setAccountOpen(true)} />
        <main className="workspace" aria-label="Khám phá quán ăn">
          <aside
            className="discovery-panel"
            aria-label="Tìm và chọn quán ăn"
            tabIndex={0}
          >
            <div className="discovery-controls">
            <div className="discovery-intro">
              <div className="eyebrow">QUANH KHUÔN VIÊN HUST</div>
              <h1>
                {view === "saved"
                  ? "Quán ngon đã lưu"
                  : view === "plans"
                    ? "Kế hoạch đi ăn"
                    : "Hôm nay, ăn gì?"}
              </h1>
              <p>
                {view === "explore"
                  ? "Một bữa ngon, vừa túi tiền, kịp giờ lên lớp."
                  : view === "saved"
                    ? "Những lựa chọn bạn muốn quay lại."
                    : "Sắp xếp bữa ăn trước tiết học tiếp theo."}
              </p>
            </div>
            {view !== "plans" ? (
              <>
                <label className="mobile-search-label" htmlFor="discovery-search">Tìm quán hoặc món ăn</label>
                <div className="search-box">
                  <MagnifyingGlass size={21} />
                  <input
                    name="search"
                    id="discovery-search"
                    enterKeyHint="search"
                    aria-label="Tìm quán hoặc món ăn"
                    autoComplete="off"
                    placeholder="Tìm quán, món ăn…"
                    value={query}
                    onChange={(e) => { setQuery(e.target.value); setBounds(null); }}
                  onKeyDown={event => { if (event.key === 'Enter' && matchMedia(PHONE_QUERY).matches) event.currentTarget.blur(); }}
                  />
                  {query ? (
                    <button
                      className="icon-button"
                      aria-label="Xóa tìm kiếm"
                      onClick={() => setQuery("")}
                    >
                      <X size={18} />
                    </button>
                  ) : null}
                </div>
                <div className="quick-filters">
                  <button className={filters.budget < defaults.budget ? "chip selected" : "chip"}
                    aria-label="Chọn ngân sách" onClick={() => { setDraft(filters); setDraftReturnOrigin(returnOrigin); setFilterOpen(true); }}>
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
                    {filters.walk ? `≤ ${filters.walk} phút` : "Đi bộ"}
                  </button>
                  <button
                    className="chip filter-trigger"
                    aria-label="Mở bộ lọc"
                    onClick={() => {
                      setDraft(filters);
                      setDraftReturnOrigin(returnOrigin);
                      setFilterOpen(true);
                    }}
                  >
                    <SlidersHorizontal size={17} />
                    <span className="desktop-filter-label">{activeCount > 0 ? activeCount : "Lọc"}</span><span className="mobile-filter-label">Bộ lọc{activeCount>0?` (${activeCount})`:''}</span>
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
                    Đang mở
                  </button>
                  <button className="chip mobile-quick" aria-pressed={filters.budget === 50000}
                    onClick={() => setFilters({ ...filters, budget: filters.budget === 50000 ? defaults.budget : 50000 })}>
                    ≤ 50k
                  </button>
                  <button className="chip mobile-quick" aria-pressed={sort === "walk"}
                    onClick={() => setSort(sort === "walk" ? "match" : "walk")}>
                    Gần nhất
                  </button>
                  <button className="chip clear-filters" aria-label="Xóa tất cả bộ lọc" title="Xóa tất cả bộ lọc, giữ từ khóa tìm kiếm" disabled={activeCount === 0} onClick={clearFilters}><Trash size={17} /></button>
                </div>
            <div className="time-budget">
              <span className="time-budget-icon">
                <Clock size={20} />
              </span>
              <div>
                <strong>Bạn có bao nhiêu thời gian?</strong>
                <span>Tính cả đi bộ, chờ món, ăn và quay về</span>
              </div>
              <select
                name="availableTime"
                aria-label="Thời gian dành cho bữa ăn"
                value={filters.available}
                onChange={(e) =>
                  setFilters({ ...filters, available: Number(e.target.value) })
                }
              >
                <option value={0}>Không giới hạn</option>
                <option value={30}>30 phút</option>
                <option value={45}>45 phút</option>
                <option value={60}>60 phút</option>
                <option value={90}>90 phút</option>
              </select>
            </div>
                <div className="category-list" aria-label="Loại món ăn">
                  {categories.map((c) => (
                    <button
                      key={c.name}
                      aria-pressed={category === c.name}
                      className={
                        category === c.name ? "category active" : "category"
                      }
                      onClick={() => { setCategory(c.name); setBounds(null); }}
                    >
                      <c.icon size={17} />
                      {c.name}
                    </button>
                  ))}
                </div>
                <div className="results-heading">
                  <div>
                    <strong role="status" aria-live="polite" aria-atomic="true">{results.length} quán phù hợp{bounds ? " trong vùng bản đồ" : ""}</strong>
                    <span>{location.coordinate ? "Từ vị trí hiện tại · thời gian ước tính" : "Quanh HUST · chưa có vị trí của bạn"}</span>
                  </div>
                  <select
                    name="sort"
                    aria-label="Sắp xếp quán"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="match">Phù hợp nhất</option>
                    <option value="rating">Đánh giá cao</option>
                    <option value="price">Giá thấp nhất</option>
                    <option value="walk">Gần nhất</option>
                    <option value="fast">Nhanh nhất</option>
                  </select>
                  <button type="button" className="secondary-button mobile-map-action" aria-label="Xem bản đồ" onClick={openMobileMap}>
                    <MapPin size={16} aria-hidden="true" /> Bản đồ
                  </button>
                </div>
              </>
            ) : null}
            </div>
            <div className="results-list" id="results" tabIndex={-1}>
              {restaurants.some(r => r.dataSource === "sample") && (
                <p className="helper" role="status">Dữ liệu mẫu dùng thử. Giá, vị trí và độ đông chỉ để minh họa.</p>
              )}
              {view === "plans" ? (
                <div className="plan-panel">
                  {plan && plannedRestaurant ? (
                    <>
                      <span className="soft-badge">
                        Kế hoạch trên thiết bị
                      </span>
                      <h2>{plannedRestaurant.name}</h2>
                      <Image
                        src={plannedRestaurant.image}
                        width={340}
                        height={170}
                        sizes="400px"
                        alt="Ảnh quán từ nguồn công khai"
                      />
                      <p>
                        <Clock size={17} />
                        Dự kiến{" "}
                        {new Intl.DateTimeFormat("vi-VN", {
                          hour: "2-digit",
                          minute: "2-digit",
                          timeZone: "Asia/Ho_Chi_Minh",
                        }).format(new Date(plan.arrival))}
                      </p>
                      <p>
                        <Users size={17} />
                        {plan.people} người ·{" "}
                        {plan.status === "arrived" ? "Đã đến" : "Dự định đến"}
                      </p>
                      <button
                        className="primary-button"
                        disabled={plan.status === "arrived" || mutationBusy}
                        onClick={() => {
                          void mutate('me/plan/checkin','POST').then(ok=>{if(ok)notify('Đã ghi nhận bạn đánh dấu đến quán.');});
                        }}
                      >
                        <Check />{" "}
                        {plan.status === "arrived"
                          ? "Đã check-in"
                          : "Check-in tại quán"}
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
                        Chỉnh sửa kế hoạch
                      </button>
                      <button className="text-button" onClick={cancelPlan}>
                        Hủy kế hoạch
                      </button>
                      <p className="helper">
                        Kế hoạch không phải đặt bàn. Số người dự định đến không
                        thể hiện số khách thực tế.
                      </p>
                    </>
                  ) : (
                    <Empty
                      icon={<CalendarBlank size={35} />}
                      title="Chưa có kế hoạch đi ăn"
                      text="Chọn một quán, rồi nhấn “Tôi sẽ đến” để lên kế hoạch."
                      action={
                        <button
                          className="primary-button"
                          onClick={() => setView("explore")}
                        >
                          Khám phá quán ăn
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
                      if (matchMedia(PHONE_QUERY).matches) {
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
                      ? "Lưu lại quán bạn thích"
                      : "Chưa tìm thấy quán phù hợp"
                  }
                  text={
                    view === "saved" && !saved.length
                      ? "Nhấn biểu tượng trái tim để lưu quán và tìm lại dễ dàng."
                      : "Thử tăng ngân sách, thời gian hoặc chọn loại món khác."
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
                      {view === "saved" ? "Khám phá quán ăn" : "Xóa bộ lọc"}
                    </button>
                  }
                />
              )}
            </div>
            <div className="demo-notice"><Info size={16}/><span>Thông tin từ nguồn công khai.</span><button onClick={()=>setInfoOpen(true)}>Nguồn dữ liệu</button></div>
          </aside>
          <div className="map-workspace" id="discovery-map">
            <div className="mobile-map-toolbar"><button className="secondary-button" onClick={closeMobileMap}><ArrowRight size={18} style={{transform:'rotate(180deg)'}}/>Danh sách</button><button className="secondary-button" onClick={()=>{setDraft(filters);setDraftReturnOrigin(returnOrigin);setFilterOpen(true);}}><SlidersHorizontal size={18}/>Bộ lọc</button>{current&&<button className="primary-button" onClick={()=>setDetailOpen(true)}>Chi tiết quán</button>}</div>
            {walkingRoute && <div className="route-summary">
              <div role="status"><strong>Tuyến đi bộ · Xem trước</strong><br />
                {walkingRoute.metres} m · khoảng {Math.max(1, Math.ceil(walkingRoute.metres / 80))} phút trên mạng đường<br />
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
              </div>
              <button className="icon-button" aria-label="Ẩn tuyến đi bộ" onClick={() => setWalkingRoute(null)}><X size={18} /></button>
            </div>}
            {mapReady ? (
              <Suspense
                fallback={
                  <div className="map-region map-loading" role="status">
                    Đang tải bản đồ…
                  </div>
                }
              >
                <DiscoveryMap
                  theme={mapTheme}
                  walkingRoute={walkingRoute}
                  restaurants={mapRestaurants}
                  selected={selected}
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
                  onDetail={() => setDetailOpen(true)}
                  onClose={() => {setSelected(null);closeMobileMap();}}
                />
              </Suspense>
            ) : (
              <div className="map-region map-loading" role="status">
                Đang chuẩn bị bản đồ…
              </div>
            )}


            {!results.some((r) => r.id === selected) ? (
              <div className="map-hint">
                <span className="hint-icon">
                  <MapPin size={23} />
                </span>
                <div>
                  <strong>Một quán ngon đang ở rất gần</strong>
                  <span>Chọn ảnh món ăn trên bản đồ để khám phá quán.</span>
                </div>
              </div>
            ) : null}
          </div>
        </main>
        <Modal title="Cài đặt" description="Chọn giao diện hiển thị." open={settingsOpen} onOpenChange={setSettingsOpen}>
          <div className="appearance-settings">
            <fieldset>
              <legend>Nền bản đồ</legend>
              <div className="map-theme-options">
                {(["light", "dark"] as const).map(theme => (
                  <label key={theme} data-preview={theme}>
                    <input type="radio" name="map-theme" checked={mapTheme === theme} onChange={() => {
                      setMapTheme(theme);
                      try { localStorage.setItem("hust-foodmap:map-theme", theme); } catch {}
                    }} />
                    <span>{theme === "light" ? "Sáng" : "Tối"}</span>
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
              Giao diện tối cho ứng dụng
            </label>
          </div>
        </Modal>
        <Modal
          title="Tìm bữa ăn phù hợp"
          description="Chọn điều kiện phù hợp với ngân sách và lịch học của bạn."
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
              Ngân sách tối đa <strong>{money(draft.budget)}</strong>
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
            <div className="budget-presets" aria-label="Ngân sách gợi ý">
              {[30000, 50000, 70000, 100000].map(value => <button key={value} type="button" className={draft.budget === value ? "chip selected" : "chip"} aria-pressed={draft.budget === value} onClick={() => setDraft({ ...draft, budget: value })}>≤ {value / 1000}k</button>)}
            </div>
            <div className="form-grid">
              <label>
                Đi bộ tối đa
                <select
                  name="walkingTime"
                  value={draft.walk}
                  onChange={(e) =>
                    setDraft({ ...draft, walk: Number(e.target.value) })
                  }
                >
                  <option value={0}>Không giới hạn</option>
                  <option value={5}>5 phút</option>
                  <option value={10}>10 phút</option>
                  <option value={15}>15 phút</option>
                </select>
              </label>
              <label>
                Thời gian cả bữa
                <select
                  name="mealTime"
                  value={draft.available}
                  onChange={(e) =>
                    setDraft({ ...draft, available: Number(e.target.value) })
                  }
                >
                  {[0, 30, 45, 60, 90].map((n) => (
                    <option value={n} key={n}>
                      {n === 0 ? "Không giới hạn" : `${n} phút`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Điểm đánh giá
                <select
                  name="minimumRating"
                  value={draft.rating}
                  onChange={(e) =>
                    setDraft({ ...draft, rating: Number(e.target.value) })
                  }
                >
                  <option value={0}>Tất cả</option>
                  <option value={4.5}>Từ 4,5 sao</option>
                  <option value={4.7}>Từ 4,7 sao</option>
                </select>
              </label>
              <label>
                Tiện ích
                <select
                  name="amenity"
                  value={draft.amenity}
                  onChange={(e) =>
                    setDraft({ ...draft, amenity: e.target.value })
                  }
                >
                  <option value="">Tất cả</option>
                  {["Điều hòa", "Chỗ để xe", "Mang về"].map((a) => (
                    <option key={a}>{a}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Quay về
              <select
                name="returnOrigin"
                value={draftReturnOrigin}
                onChange={(e) => setDraftReturnOrigin(Number(e.target.value))}
              >
                {origins.map((o, i) => (
                  <option key={o.name} value={i}>
                    {o.name}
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
              Chỉ quán đang mở cửa
            </label>
            <label className="check-label">
              <input
                type="checkbox"
                disabled={!restaurants.some(r=>r.crowd!==null)}
                checked={draft.quiet}
                onChange={(e) =>
                  setDraft({ ...draft, quiet: e.target.checked })
                }
              />
              Quán có báo cáo vắng (chưa có báo cáo)
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => { setDraft({ ...defaults }); setDraftReturnOrigin(0); }}
              >
                Đặt lại
              </button>
              <button className="primary-button" type="submit">
                Xem {draftCount} quán phù hợp
                <Check size={18} />
              </button>
            </div>
          </form>
        </Modal>
        <Modal
          title={current?.name || "Chi tiết quán"}
          description="Thông tin công khai của quán. Giá và giờ có thể thay đổi."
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
                alt="Ảnh quán từ nguồn công khai"
              />
              <div className="mobile-restaurant-actions">
                <button type="button" className="primary-button" disabled={routing}
                  onClick={() => void showWalkingRoute(current)}>
                  <NavigationArrow size={17} aria-hidden="true" /> {routing ? "Đang tính tuyến…" : "Chỉ đường"}
                </button>
                <button type="button" className="secondary-button" aria-pressed={saved.includes(current.id)}
                  onClick={() => void saveRestaurant(current.id)}>
                  <Heart size={17} aria-hidden="true" /> {saved.includes(current.id) ? "Đã lưu" : "Lưu quán"}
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
                <span>Số điện thoại · {canCall ? current.phone : "Chưa cập nhật"}</span>
                {canCall && <a className="primary-button" href={`tel:${phone}`}>
                  <Phone size={17} aria-hidden="true" /> Gọi quán
                </a>}
              </div>
              <p className="helper">Giờ mở cửa · {current.hours?.length
                ? current.hours.map(h=>h.map(t=>t.slice(0,5)).join('–')).join(', ')
                : 'Chưa cập nhật'}</p>
              <div className="detail-status">
                <span className="soft-badge">
                  {current.open == null ? "Chưa có giờ công bố" : current.open ? "Đang mở theo giờ công bố" : "Ngoài giờ công bố"}
                </span>
                <span>
                  {current.crowd
                    ? `Độ đông: ${current.crowd==='Vừa'?'Bình thường':current.crowd}`
                    : "Chưa có báo cáo độ đông"}
                </span>
              </div>
              {current.crowdAt&&<p className="helper">{current.staff?'Quản lý quán':'Cộng đồng'} · Cập nhật lúc {new Date(current.crowdAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}</p>}
              {alternatives&&<section className="alternatives">
                <h3>Gợi ý quán thay thế</h3>
                {alternatives.length?alternatives.map(r=><button key={r.id} type="button" onClick={e=>{
                  e.currentTarget.closest('.restaurant-detail')?.scrollIntoView({block:'start'});selectRestaurant(r.id);
                }}><strong>{r.name}</strong><small>Từ {r.price.toLocaleString('vi-VN')}đ · ~{totalTime(r)} phút · {r.crowd==='Vắng'?'Vắng':'Bình thường'}</small></button>):
                <p className="helper">Chưa có quán đang mở phù hợp với bộ lọc và có báo cáo vắng hoặc bình thường.</p>}
              </section>}
              <div className="meal-summary">
                <strong>
                  <Clock size={19} />
                  {totalTime(current)} phút cho cả bữa ăn
                </strong>
                <p>
                  Đi {originWalk(current)}′ {current.wait>0?'+ chờ '+current.wait+'′ ':''}+ ăn 15′ + về{" "}
                  {getWalkingMinutes(current,returnOrigin)}
                  ′ + dự phòng 5′
                </p>
                <small>Ước tính từ khoảng cách, 15 phút ăn và 5 phút dự phòng. {current.wait>0?'':'Chưa bao gồm thời gian chờ vì chưa có dữ liệu.'}</small>
              </div>
              {current.sourceUrl&&<div className="source-card"><strong>Nguồn thông tin quán</strong><a href={current.sourceUrl} target="_blank" rel="noreferrer">Mở trang nguồn <ArrowRight size={16}/></a><small>Đối chiếu {current.sourceCheckedAt?new Date(current.sourceCheckedAt).toLocaleDateString('vi-VN'):''}. Khoảng giá tham khảo, không phải giá từng món.</small></div>}
              <h3>Thực đơn</h3>
              {!current.menu.length&&<p className="helper">Chưa có thực đơn chi tiết được xác nhận. Xem nguồn của quán để kiểm tra món và giá hiện tại.</p>}
              <div className="menu-list">
                {current.menu.map((d) => (
                  <div key={d.name}>
                    <span>{d.name}</span>
                    <strong>{money(d.price)}</strong>
                  </div>
                ))}
              </div>
              <div className="amenities">
                {current.amenities.map((a) => (
                  <span key={a}>
                    <Check size={13} />
                    {a}
                  </span>
                ))}
              </div>
              <h3>
                <Users size={18} />
                {current.plans} người dự định đến
              </h3>
              <p className="helper">
                Số lượt ghi nhận từ ứng dụng, không phải số khách thực tế. Cập nhật từ máy chủ mỗi 30 giây.
              </p>
              <h3>Đánh giá của sinh viên</h3>
              <p className="helper">
                Xu hướng 7 / 30 / 90 ngày: Chưa đủ dữ liệu.
              </p>
              {signedIn?<ReviewEditor key={account.user?.id+current.id+':'+(reviews[current.id]?.history.length??0)}
                saved={reviews[current.id]} busy={mutationBusy} submit={async body=>{
                  const ok=await mutate('me/reviews/'+encodeURIComponent(current.id),'PUT',body);
                  if(ok)notify('Đã lưu đánh giá của bạn.');
                  return ok;
                }}/>:<button className="secondary-button" onClick={()=>setAccountOpen(true)}>Đăng nhập để đánh giá</button>}
              <div className="public-reviews" aria-live="polite">
                {publicReviews===null?<p className="helper">Đang tải đánh giá…</p>:publicReviews.length?publicReviews.map(item=><article key={item.id}><div><strong>{item.author}</strong><span><Star size={14} weight="fill"/>{Number(item.rating).toFixed(1)}</span></div>{item.verified&&<small className="verified-review">✓ Email HUST đã xác minh</small>}
                  {item.taste&&<p>Hương vị {item.taste}/5 · Khẩu phần {item.portion}/5 · Giá cả {item.value}/5</p>}
                  {item.body&&<p>{item.body}</p>}
                  {item.hasPhoto&&<img loading="lazy" className="review-photo" alt={'Ảnh đánh giá của '+item.author} src={'/api/review-photos/'+item.id+'?v='+encodeURIComponent(item.createdAt)}/>}<small>{new Date(item.createdAt).toLocaleDateString('vi-VN')}</small></article>):<p className="helper">Chưa có nhận xét từ người dùng FoodMap.</p>}
                {reviewError&&<p role="alert" className="form-error">{reviewError}</p>}
              </div>
              <h3>Báo độ đông tại quán</h3><p className="helper">Chỉ báo khi bạn đang ở quán. Hiển thị báo cáo gần nhất trong 2 giờ.</p>
              <div className="crowd-actions">{(['Vắng','Bình thường','Đông'] as const).map(level=><button key={level} className="secondary-button" disabled={mutationBusy} onClick={()=>{if(!signedIn){setAccountOpen(true);return;}void mutate('me/crowd/'+encodeURIComponent(current.id),'PUT',{level}).then(ok=>{if(ok)notify('Đã gửi báo cáo độ đông: '+level);});}}>{level}</button>)}</div>
              <div className="detail-actions">
                <button
                  className="secondary-button desktop-save-action"
                  onClick={() => saveRestaurant(current.id)}
                >
                  <Heart
                    size={18}
                    weight={saved.includes(current.id) ? "fill" : "regular"}
                  />
                  {saved.includes(current.id) ? "Đã lưu" : "Lưu quán"}
                </button>
                <button
                  className="primary-button"
                  disabled={!current.open}
                  onClick={startPlan}
                >
                  Tôi sẽ đến
                  <ArrowRight size={18} />
                </button>
              </div>
              <button className="text-button desktop-walking-action" disabled={routing} onClick={() => void showWalkingRoute(current)}>
                <NavigationArrow size={17} aria-hidden="true" />
                {routing ? "Đang tính tuyến…" : "Xem tuyến đi bộ"}
              </button>
              <p className="helper">Đi từ {location.coordinate ? "vị trí của bạn" : origins[origin].name}. Tọa độ theo nguồn thông tin quán.</p>
              <a className="external-directions" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/dir/?api=1&destination=${current.coordinate[1]},${current.coordinate[0]}&travelmode=walking`}>Mở chỉ đường trên Google Maps <ArrowRight size={17}/></a>
            </div>
          ) : null}
        </Modal>
        <Modal
          title="Lên kế hoạch đi ăn"
          description="Lưu cùng tài khoản của bạn. Kế hoạch không phải đặt bàn."
          open={planOpen}
          onOpenChange={setPlanOpen}
        >
          <form className="plan-form" onSubmit={confirmPlan}>
            <div className="plan-restaurant">
              <ForkKnife size={24} />
              <div>
                <strong>{current?.name}</strong>
                <span>Không phải đặt bàn</span>
              </div>
            </div>
            <label>
              Dự kiến đến sau
              <select
                name="arrival"
                value={arrival}
                onChange={(e) => setArrival(e.target.value)}
              >
                <option value="5">5 phút</option>
                <option value="15">15 phút</option>
                <option value="30">30 phút</option>
                <option value="60">60 phút</option>
              </select>
            </label>
            <label>
              Số người, bao gồm bạn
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
                {planError}
              </p>
            ) : null}
            <p className="helper">
              Chỉ có một kế hoạch hoạt động. Kế hoạch hết hạn sau 60 phút từ giờ đến hoặc khi quán đóng cửa.
            </p>
            <button type="submit" className="primary-button" disabled={mutationBusy}>
              {plan?.restaurantId === current?.id
                ? "Cập nhật kế hoạch"
                : "Xác nhận kế hoạch"}
              <Check size={18} />
            </button>
          </form>
        </Modal>
        <Modal title={signedIn?'Tài khoản của bạn':'Chào bạn đến với FoodMap'} open={accountOpen} onOpenChange={setAccountOpen}>
          <AccountPanel state={account} onReport={()=>void refreshCatalog()} onChange={state=>{accountVersion.current++;setAccount(state);setAccountOpen(false);notify(state.user?'Đã đăng nhập. Chào '+state.user.name+'!':'Đã đăng xuất.');}}/>
          {!signedIn&&<a className="auth-page-link" href="/dang-nhap">Mở trang đăng nhập</a>}
        </Modal>
        <Modal title="Nguồn dữ liệu" description="Thông tin quán được tổng hợp từ các trang công khai, có liên kết đối chiếu tại từng quán." open={infoOpen} onOpenChange={setInfoOpen}>
          <div className="info-content"><p>Tên quán, địa chỉ, tọa độ, giờ và khoảng giá được lưu trong database cùng nguồn và ngày đối chiếu. Giá và giờ có thể thay đổi, hãy kiểm tra với quán trước khi đi.</p><p>Đánh giá và số người dự định đến chỉ lấy từ người dùng FoodMap. Dữ liệu được cập nhật lại mỗi 30 giây và sau thao tác. Ảnh quán lấy từ nguồn được dẫn ở phần chi tiết.</p><p>Thời gian đi bộ là ước tính từ khoảng cách; tuyến xem trước dùng dữ liệu đường OpenStreetMap. Kế hoạch không phải đặt bàn và thao tác đánh dấu đến không xác minh vị trí.</p></div>
        </Modal>
        <div
          className={`toast ${toast ? "visible" : ""}`}
          role="status"
          aria-live="polite"
        >
          {toast ? (
            <>
              <Info size={19} />
              <span>{toast}</span>
              <button aria-label="Đóng thông báo" onClick={() => setToast("")}>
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
