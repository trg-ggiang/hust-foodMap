import { useLanguage } from "@/lib/language";
import { useEffect, useMemo, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { WalkingRoute } from "../model/walking-route";
import { createPortal } from "react-dom";
import {
  MapRestaurantMarker,
  BUSY_PLAN_THRESHOLD,
  ActiveMapRestaurantMarker,
  searchResultHighlightState,
} from "./restaurant-markers";
import {
  Map as LibreMap,
  Marker,
  setWorkerUrl,
  LngLatBounds,
  type GeoJSONSource,
} from "maplibre-gl";
import {
  Plus,
  Minus,
  Crosshair,
  MagnifyingGlass,
  Stack,
  ArrowClockwise,
  ForkKnife,
} from "@phosphor-icons/react";
import {loadNetwork} from "../model/walking-route";
import { campusStyle, type MapTheme } from "@/lib/map-provider";
import { type Restaurant } from "@/lib/data";

interface Props {
  restaurants: Restaurant[];
  selected: string | null;
  theme: MapTheme;
  walkingRoute: WalkingRoute | null;
  userCoordinate: [number, number] | null;
  onLocate: () => void;
  locationMessage: string;
  onSelect: (id: string) => void;
  onBounds: (bounds: LngLatBounds) => void;
  onResetBounds: () => void;
  notify: (message: string) => void;
  hovered: string | null;
  searching: boolean;
  onHover: (id: string | null) => void;
  onDetail: () => void;
  onClose: () => void;
}
const labels = [
  {
    text: "ハノイ工科大学",
    at: [105.8477, 21.0073],
    kind: "campus-label",
  },
  {
    text: "Tạ Quang Bửu図書館",
    at: [105.847, 21.0057],
    kind: "building-label",
  },
  { text: "D9", at: [105.849, 21.0055], kind: "building-label" },
  { text: "C1", at: [105.846, 21.008], kind: "building-label" },
  { text: "ティエン湖", at: [105.8471, 21.0067], kind: "water-label" },
  { text: "統一公園", at: [105.8436, 21.0081], kind: "park-label" },
  { text: "Tạ Quang Bửu", at: [105.8446, 21.0032], kind: "street-label" },
  {
    text: "Trần Đại Nghĩa",
    at: [105.8505, 21.0081],
    kind: "street-label vertical",
  },
  { text: "Lê Thanh Nghị", at: [105.853, 21.0016], kind: "street-label" },
  {
    text: "Giải Phóng",
    at: [105.8448, 21.0059],
    kind: "street-label vertical",
  },
  { text: "BÁCH KHOA", at: [105.8527, 21.006], kind: "district-label" },
];
export default function DiscoveryMap({
  restaurants,
  selected,
  theme,
  walkingRoute,
  userCoordinate,
  onLocate,
  locationMessage,
  onSelect,
  onBounds,
  onResetBounds,
  notify,
  hovered,
  searching,
  onHover,
  onDetail,
  onClose,
}: Props) {
  const { t } = useLanguage();
  const camera = useRef<{ center: [number, number]; zoom: number } | null>(null);
  const focusKey = useRef<string | null>(null);
  const container = useRef<HTMLDivElement>(null),
    map = useRef<LibreMap | null>(null),
    loadedMap = useRef<LibreMap | null>(null),
    markers = useRef(
      new globalThis.Map<
        string,
        {
          marker: Marker;
          element: HTMLDivElement;
          id?: string;
          count?: number;
          clusterId?: number;
          coordinate: [number, number];
        }
      >(),
    ),
    originMarker = useRef<Marker | null>(null);
  const selectRef = useRef(onSelect);
  selectRef.current = onSelect;
  const [viewportKey, setViewportKey] = useState("");
  const [pins, setPins] = useState<
    Array<{
      key: string;
      element: HTMLDivElement;
      id?: string;
      count?: number;
      clusterId?: number;
      coordinate: [number, number];
    }>
  >([]);
  const restaurantById = useMemo(
    () => new globalThis.Map(restaurants.map((r) => [r.id, r])),
    [restaurants],
  );
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
      "loading",
    ),
    [layer, setLayer] = useState(false);
  useEffect(() => {
    if (!container.current) return;

    let m: LibreMap;
    setStatus("loading");
    setPins([]);
    setWorkerUrl("/maplibre-gl-worker.mjs");
    try {
      m = new LibreMap({
        container: container.current,
        style: campusStyle(theme),
        center: camera.current?.center ?? [105.8482, 21.0052],
        zoom: camera.current?.zoom ?? 15.9,
        minZoom: 13,
        maxZoom: 18,
        attributionControl: { compact: false },
        dragRotate: false,
        pitchWithRotate: false,
      });
    } catch {
      setStatus("error");
      return;
    }
    map.current = m;
    m.on("load", () => {
      void loadNetwork().then(({coords,edges})=>{
        if(map.current!==m)return;
        m.getSource<GeoJSONSource>("streets")?.setData({
          type:"MultiLineString",coordinates:edges.map(([a,b])=>[coords[a],coords[b]])
        });
      }).catch(()=>{if(map.current===m)setStatus("error");});
      loadedMap.current = m;
      setStatus("ready");
    });
    let hasLoaded = false;
    m.on("load", () => { hasLoaded = true; });
    m.on("error", () => {
      // Individual tile failures must not disable an already usable map.
      if (!hasLoaded) setStatus("error");
    });
    const observer = new ResizeObserver(() => {
      m.resize();
      setViewportKey(`${container.current?.clientWidth}:${container.current?.clientHeight}`);
    });
    observer.observe(container.current);
    return () => {
      observer.disconnect();
      camera.current = { center: m.getCenter().toArray(), zoom: m.getZoom() };
      m.remove();
      markers.current.clear();
      map.current = null;
      loadedMap.current = null;
    };
  }, [theme]);
  useEffect(() => {
    const instance = loadedMap.current;
    if (!instance || status !== "ready") return;
    const placeLabels = labels.map(({ text, kind, at }) => {
      const el = document.createElement("div");
      el.className = `map-label ${kind}`;
      el.textContent = t(text);
      return new Marker({ element: el })
        .setLngLat(at as [number, number])
        .addTo(instance);
    });
    return () => placeLabels.forEach(marker => marker.remove());
  }, [status, theme, t]);
  useEffect(() => {
    const m = map.current;
    // Fast Refresh can preserve "ready" while replacing the map instance.
    // Only attach data to the instance whose own load event has completed.
    if (!m || status !== "ready" || loadedMap.current !== m) return;
    const data = {
      type: "FeatureCollection" as const,
      features: restaurants.map((r) => ({
        type: "Feature" as const,
        properties: { id: r.id },
        geometry: { type: "Point" as const, coordinates: r.coordinate },
      })),
    };
    const source = m.getSource("foodmap-restaurants") as
      GeoJSONSource | undefined;
    if (source) source.setData(data);
    else {
      m.addSource("foodmap-restaurants", {
        type: "geojson",
        data,
        cluster: true,
        clusterRadius: 85,
        clusterMaxZoom: 14,
      });
      m.addLayer({
        id: "foodmap-points",
        type: "circle",
        source: "foodmap-restaurants",
        paint: { "circle-radius": 1, "circle-opacity": 0 },
      });
    }
    const reconcile = () => {
      if (!m.isSourceLoaded("foodmap-restaurants")) return;
      const wanted = new globalThis.Map<
        string,
        {
          id?: string;
          count?: number;
          clusterId?: number;
          coordinate: [number, number];
        }
      >();
      const eligible = new Set(restaurants.map((r) => r.id));
      for (const f of m.querySourceFeatures("foodmap-restaurants")) {
        if (f.geometry.type !== "Point") continue;
        const coordinate = f.geometry.coordinates as [number, number];
        if (!m.getBounds().contains(coordinate)) continue;
        const props = f.properties;
        if (props.cluster)
          wanted.set(`cluster-${props.cluster_id}`, {
            count: props.point_count,
            clusterId: props.cluster_id,
            coordinate,
          });
        else if (eligible.has(props.id))
          wanted.set(props.id, { id: props.id, coordinate });
      }
      for (const [key, entry] of markers.current) {
        if (!wanted.has(key)) {
          entry.marker.remove();
          markers.current.delete(key);
        }
      }
      for (const [key, entry] of wanted) {
        const existing = markers.current.get(key);
        if (existing) {
          existing.marker.setLngLat(entry.coordinate);
          Object.assign(existing, entry);
        } else {
          const element = document.createElement("div");
          element.className = "food-marker-host";
          const marker = new Marker({ element, anchor: "bottom" })
            .setLngLat(entry.coordinate)
            .addTo(m);
          markers.current.set(key, { ...entry, marker, element });
        }
      }
      setPins(
        Array.from(markers.current, ([key, entry]) => ({ key, ...entry })),
      );
    };
    m.on("idle", reconcile);
    m.on("moveend", reconcile);
    reconcile();
    return () => {
      m.off("idle", reconcile);
      m.off("moveend", reconcile);
    };
  }, [restaurants, status, theme]);
  useEffect(() => {
    for (const [key, entry] of markers.current)
      entry.element.style.zIndex =
        key === selected ? "20" : key === hovered ? "15" : "5";
  }, [selected, hovered, pins]);
  useEffect(() => {
    const r = restaurants.find((r) => r.id === selected);
    const m = map.current;
    const key = `${selected}:${viewportKey}`;
    if (!selected) focusKey.current = null;
    if (r && m && loadedMap.current === m && status === "ready" && focusKey.current !== key) {
      focusKey.current = key;
      m.easeTo({
        center: r.coordinate,
        zoom: Math.max(m.getZoom(), 15.9),
        offset: [0, 110],
        duration: 0,
      });
    }
  }, [selected, status, viewportKey]);
  useEffect(() => {
    if (!map.current || status !== "ready") return;
    originMarker.current?.remove();
    if (!userCoordinate) return;
    const el = document.createElement("div");
    el.className = "origin-marker";
    el.setAttribute("role", "img");
    el.innerHTML = "<span></span>";
    el.setAttribute("aria-label", t("出発地：現在地"));
    originMarker.current = new Marker({ element: el })
      .setLngLat(userCoordinate)
      .addTo(map.current);
  }, [userCoordinate, status, t]);
  useEffect(() => {
    const m = map.current;
    if (!m || loadedMap.current !== m || status !== "ready" || !walkingRoute) return;
    const coordinates = walkingRoute.coordinates;
    m.addSource("walking-route", { type: "geojson", data: {
      type: "Feature", properties: {},
      geometry: { type: "LineString", coordinates: coordinates.length === 1 ? [...coordinates, ...coordinates] : coordinates },
    } });
    m.addLayer({ id: "walking-route", type: "line", source: "walking-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#3285ef", "line-width": 5 },
    });
    const bounds = new LngLatBounds(coordinates[0], coordinates[0]);
    for (const point of coordinates) bounds.extend(point);
    m.fitBounds(bounds, { padding: 52, maxZoom: 17, duration: 0 });
    return () => {
      if (map.current !== m) return;
      if (m.getLayer("walking-route")) m.removeLayer("walking-route");
      if (m.getSource("walking-route")) m.removeSource("walking-route");
    };
  }, [walkingRoute, status, theme]);

  function locate() {
    if (!userCoordinate) { onLocate(); return; }
    map.current?.easeTo({ center: userCoordinate, zoom: 16, duration: 0 });
  }
  return (
    <section className="map-region" data-map-theme={theme} aria-label={t("HUST周辺の飲食店マップ")}>
      <div ref={container} className="map-canvas" />
      {pins.map((pin) =>
        createPortal(
          pin.id ? (
            (() => {
              const r = restaurantById.get(pin.id);
              if (!r) return null;
              return selected === r.id ? (
                <ActiveMapRestaurantMarker
                  restaurant={r}
                  onDetail={onDetail}
                  onClose={onClose}
                />
              ) : (
                <MapRestaurantMarker
                  restaurant={r}
                  highlight={searchResultHighlightState(
                    r.id,
                    selected,
                    hovered,
                    searching,
                  )}
                  onSelect={() => selectRef.current(r.id)}
                  onHover={onHover}
                />
              );
            })()
          ) : (
            <button
              className="food-cluster"
              aria-label={t("{0}件の店舗に拡大", pin.count)}
              onClick={async () => {
                const source = map.current?.getSource("foodmap-restaurants") as
                  GeoJSONSource | undefined;
                if (!source || pin.clusterId === undefined) return;
                const zoom = await source.getClusterExpansionZoom(
                  pin.clusterId,
                );
                map.current?.easeTo({
                  center: pin.coordinate,
                  zoom,
                  duration: 0,
                });
              }}
            >
              <span className="cluster-photos">
                <ForkKnife size={36} aria-hidden="true" />
              </span>
              <strong>{pin.count}{t("件")}</strong>
              <span>{t("拡大")}</span>
            </button>
          ),
          pin.element,
          pin.key,
        ),
      )}
      {status === "loading" ? (
        <div className="map-loading" role="status">
          {t("地図を読み込み中…")}
        </div>
      ) : null}
      {status === "error" ? (
        <div className="map-error" role="alert">
          <strong>{t("地図を読み込めません")}</strong>
          <button onClick={() => location.reload()}>
            <ArrowClockwise />
            {t("再読み込み")}
          </button>
        </div>
      ) : null}
      <div className="map-topline">
        <span className="area-badge">
          <span className="area-dot" />
          {t("ハノイ工科大学周辺")}
        </span>
        <span className="map-mode">
          {t("徒歩マップ")}
        </span>
      </div>
      {status === "ready" ? (
        <button
          className="search-area"
          onClick={() => {
            if (map.current) onBounds(map.current.getBounds());
          }}
        >
          <MagnifyingGlass size={16} aria-hidden="true" />
          {t("このエリアで検索")}
        </button>
      ) : null}
      <div className="map-controls">
        <div className="zoom-group">
          <button
            aria-label={t("拡大")}
            onClick={() => {
              map.current?.zoomIn({ duration: 0 });
            }}
          >
            <Plus />
          </button>
          <button
            aria-label={t("縮小")}
            onClick={() => {
              map.current?.zoomOut({ duration: 0 });
            }}
          >
            <Minus />
          </button>
        </div>
        <button aria-label={t("現在地")} title={t(locationMessage)} onClick={locate}>
          <Crosshair />
        </button>
        <button
          aria-label={t("HUST周辺に戻る")}
          onClick={() => {
            onResetBounds();
            map.current?.jumpTo({ center: [105.8482, 21.0052], zoom: 15.9 });
          }}
        >
          <ArrowClockwise />
        </button>
        <button
          aria-label={t("地図情報")}
          aria-expanded={layer}
          onClick={() => setLayer(!layer)}
        >
          <Stack />
        </button>
      </div>
      {layer ? (
        <div className="layer-info">
          <strong>{t("HUST周辺マップ")}</strong>
          <p>
            {t("徒歩ルート")}
          </p>
        </div>
      ) : null}
      <div className="map-legend">
        <span><i className="plan-swatch" data-demand="high" /> {BUSY_PLAN_THRESHOLD}{t("人以上")}</span>
        <span><i className="plan-swatch" data-demand="low" /> {t("{0}人未満", BUSY_PLAN_THRESHOLD)}</span>
        <span>{t("来店予定")}</span>
      </div>
    </section>
  );
}

