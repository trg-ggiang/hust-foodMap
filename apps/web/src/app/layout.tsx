import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "./globals.css";
import "./food-map.css";
import "./application.css";

export const metadata: Metadata = {
  title: "HUST FoodMap | Ăn ngon, gần Bách khoa",
  description:
    "Tìm quán ăn quanh Bách khoa theo ngân sách và thời gian của bạn.",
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
    <html lang="vi">
      <body>
        {process.env.FOODMAP_DEMO === "true" && (
          <div className="demo-notice" role="status">
            Demo cục bộ · Dữ liệu minh họa · Không gửi email hoặc gọi số mẫu
          </div>
        )}
        {children}
      </body>
    </html>
  );
}
