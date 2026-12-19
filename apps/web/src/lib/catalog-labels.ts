const labels: Readonly<Record<string, string>> = {
  "Tất cả": "すべて",
  "Cơm": "ご飯もの",
  "Bún & phở": "ブン・フォー",
  "Ăn nhanh": "軽食",
  "Ăn chay": "ベジタリアン",
  "Đồ uống": "飲み物",
  "Chè & tráng miệng": "チェー・デザート",
  "Lẩu & nướng": "鍋・焼き物",
  "Gà": "鶏料理",
  "Hải sản": "海鮮",
  "Món Việt": "ベトナム料理",
  "Món Nhật": "日本料理",
  "Món Hàn": "韓国料理",
  "Mì": "麺類",
  "Mỳ": "麺類",
  "Bánh mì": "バインミー",
  "Điều hòa": "冷房",
  "Chỗ để xe": "駐車可",
  "Mang về": "持ち帰り",
  "Vắng": "空いている",
  "Vừa": "普通",
  "Bình thường": "普通",
  "Đông": "混雑"
};

export function catalogLabel(value: string): string {
  return Object.hasOwn(labels, value) ? labels[value] : value;
}

// Localize dish names in venue headings while retaining the searchable brand name.
export function restaurantDisplayName(name: string): string {
  return name
    .replace(/^Bánh mì nướng muối ớt(?=\s|$)/iu, "唐辛子塩の焼きバインミー")
    .replace(/^Bánh mì(?=\s|$)/iu, "バインミー")
    .replace(/^M[ìỳ] chua cay(?=\s|$)/iu, "酸辣麺")
    .replace(/^M[ìỳ] cay(?=\s|$)/iu, "辛口麺")
    .replace(/^M[ìỳ](?=\s|$)/iu, "麺");
}
