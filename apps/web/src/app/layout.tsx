import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { requestLanguage } from "@/lib/server/language";
import { pageText } from "@/lib/page-text";
import { LanguageProvider } from "@/lib/language";
import "@fontsource/be-vietnam-pro/400.css";
import "@fontsource/be-vietnam-pro/600.css";
import "./globals.css";
import "./food-map.css";
import "./application.css";

export async function generateMetadata(): Promise<Metadata> {
  return {
    ...pageText("/", await requestLanguage()),
    icons: { icon: { url: "/images/foodmap-icon.webp", type: "image/webp", sizes: "96x96" } },
  };
}

export const viewport: Viewport = {
  themeColor: "#18242d",
  width: "device-width",
  initialScale: 1,
  interactiveWidget: "resizes-content",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const language = await requestLanguage();
  return (
    <html lang={language}>
      <body>
        <LanguageProvider initial={language}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
