"use client";
import { useLanguage } from "@/lib/language";
import type { ReactNode } from "react";

export function CatalogStatus({ children }: { children: ReactNode }) {
  return (
    <main className="api-status">
      <a className="brand" href="/">
        HUST FoodMap
      </a>
      {children}
    </main>
  );
}

export function CatalogLoading() {
  const { t } = useLanguage();
  return (
    <CatalogStatus>
      <p role="status">{t("店舗を読み込み中…")}</p>
    </CatalogStatus>
  );
}
