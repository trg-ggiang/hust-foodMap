"use client";

import { useCallback, useEffect, useRef, useState } from "react";
export type Coordinate = [number, number];
type LocationState = { status: "loading" | "ready" | "error"; coordinate: Coordinate | null; accuracy: number | null; message: string };

/** Position is held in memory only; never written to URLs or local storage. */
export function useUserLocation(useCampusOrigin = false) {
  const [state, setState] = useState<LocationState>({ status: "loading", coordinate: null, accuracy: null, message: "現在地を取得中…" });
  const watch = useRef<number | null>(null);
  const generation = useRef(0);
  const stop = useCallback(() => {
    generation.current++;
    if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    watch.current = null;
  }, []);
  const request = useCallback(() => {
    stop();
    const current = generation.current;
    if (!navigator.geolocation || !window.isSecureContext) {
      setState({ status: "error", coordinate: null, accuracy: null, message: "位置情報を利用できません。" });
      return;
    }
    setState({ status: "loading", coordinate: null, accuracy: null, message: "現在地を取得中…" });
    watch.current = navigator.geolocation.watchPosition(({ coords }) => {
      if (current !== generation.current) return;
      setState({ status: "ready", coordinate: [coords.longitude, coords.latitude], accuracy: coords.accuracy, message: "現在地" });
    }, (error) => {
      if (current !== generation.current) return;
      setState({ status: "error", coordinate: null, accuracy: null, message: error.code === 1
        ? "位置情報を許可してください。"
        : error.code === 3 ? "位置情報の取得がタイムアウトしました。" : "現在地を取得できません。" });
    }, { enableHighAccuracy: true, maximumAge: 15000, timeout: 12000 });
  }, [stop]);
  useEffect(() => {
    if (!useCampusOrigin) request();
    return stop;
  }, [request, stop, useCampusOrigin]);
  return { ...state, request };
}
