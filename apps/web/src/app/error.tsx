"use client";

import { CatalogStatus } from "@/features/discovery/components/catalog-status";

export default function DiscoveryError({ reset }: { reset: () => void }) {
  return (
    <CatalogStatus>
      <div role="alert">
        <h1>地図を開けません</h1>
        <button className="primary-button" onClick={reset}>
          再読み込み
        </button>
      </div>
    </CatalogStatus>
  );
}
