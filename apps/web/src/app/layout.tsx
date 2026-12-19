import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "./globals.css";
import "./food-map.css";
import "./application.css";

export const metadata: Metadata = {
  title: "HUST FoodMap | HUST周辺の飲食店",
  description:
    "HUST周辺の飲食店を予算と所要時間で検索。",
  icons: { icon: { url: "/images/foodmap-icon.webp", type: "image/webp", sizes: "96x96" } },
};

export const viewport: Viewport = {
  themeColor: "#18242d",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ja">
      <body>
        {process.env.FOODMAP_DEMO === "true" && (
          <div className="demo-notice" role="status">
            ローカルデモ · サンプルデータ
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
