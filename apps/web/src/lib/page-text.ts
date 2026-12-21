import { vietnamese } from "./vi";

export type Language = "vi" | "ja";

export function pageText(pathname: string, language: Language) {
  const title = pathname === "/admin" ? "店舗管理 | HUST FoodMap"
    : pathname === "/dang-nhap" ? "ログイン | HUST FoodMap"
    : "HUST FoodMap | HUST周辺の飲食店";
  const description = "HUST周辺の飲食店を予算と所要時間で検索。";
  return language === "vi"
    ? { title: vietnamese[title], description: vietnamese[description] }
    : { title, description };
}
