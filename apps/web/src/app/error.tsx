"use client";
import { useLanguage } from "@/lib/language";

import { CatalogStatus } from "@/features/discovery/components/catalog-status";

export default function DiscoveryError({ reset }: { reset: () => void }) {
  const { t } = useLanguage();
  return (
    <CatalogStatus>
      <div role="alert">
        <h1>{t("地図を開けません")}</h1>
        <button className="primary-button" onClick={reset}>
          {t("再読み込み")}
        </button>
      </div>
    </CatalogStatus>
  );
}
