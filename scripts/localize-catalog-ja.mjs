import pg from "pg";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const translations = {
  "Hoa quả dầm": "フルーツデザート",
  "Cơm gà và gà rán": "チキンライス・フライドチキン",
  "Bánh ngọt": "洋菓子",
  "Cơm thịt nướng Nhật Bản": "日本風焼肉丼",
  "Buffet lẩu": "鍋の食べ放題",
  "Lẩu ly và đồ ăn vặt": "カップ鍋・軽食",
  "Bánh mì chảo và bít tết": "鉄板バインミー・ステーキ",
  "Bánh mì nướng muối ớt": "唐辛子塩のトースト",
  "Các món gà": "鶏料理",
  "Bánh mì chảo": "鉄板バインミー",
  "Chè, súp và đồ ăn vặt": "チェー・スープ・軽食",
  "Nem nướng Nha Trang": "ニャチャン風豚つくね",
  "Bánh mì nướng": "焼きバインミー",
  "Hải sản Cajun": "ケイジャン風シーフード",
  "Nướng tại bàn": "卓上焼肉",
  "Cháo canh và bánh bèo": "チャオカイン麺・バインベオ",
  "Chè tự chọn": "セルフ式チェー",
  "Cơm tấm": "コムタム",
  "Cơm sườn Phố Cổ": "旧市街風豚リブご飯",
  "Bánh mì và bánh ngọt": "パン・洋菓子",
  "Chè và caramen": "チェー・プリン",
  "Bún bò và hủ tiếu": "牛肉ブン・フーティウ",
  "Món chay": "ベジタリアン料理",
  "Gà rán": "フライドチキン",
  "Sushi và sashimi": "寿司・刺身",
  "Gà rán và burger": "フライドチキン・バーガー",
  "Mỳ chua cay": "酸辣麺",
  "Lẩu": "鍋料理",
  "Cơm tấm Sài Gòn": "サイゴン風コムタム",
  "Mì cay Hàn Quốc": "韓国風辛口麺",
  "Thịt nướng Hàn Quốc": "韓国焼肉",
  "Buffet lẩu nướng": "鍋・焼肉の食べ放題",
  "Lẩu gà lá é": "ラエの葉入り鶏鍋",
  "Ốc và hải sản": "貝・海鮮",
  "Quẩy nóng": "揚げパン",
  "Bún bò Huế": "ブンボーフエ",
  "Món Hàn Quốc": "韓国料理",
  "Các món vịt": "鴨料理",
  "Bánh su kem": "シュークリーム",
  "Cơm niêu Singapore": "シンガポール風土鍋ご飯",
  "Bánh mì": "バインミー",
  "Bún cá": "魚のブン",
  "Bánh xèo": "バインセオ",
  "Bún riêu tóp mỡ": "揚げラード入りブンリウ",
  "Lẩu dê": "ヤギ鍋"
};
const env = (path) => parseEnv(readFileSync(path, "utf8"));
const runtime = env("apps/api/.env");
const directUrl = process.env.DIRECT_URL || (process.argv[2] && env(process.argv[2]).DIRECT_URL);
if (!runtime.DATABASE_URL || !directUrl) throw Error("DATABASE_URL and DIRECT_URL required");
const reader = new pg.Client({ connectionString: runtime.DATABASE_URL, connectionTimeoutMillis: 8000 });
const writer = new pg.Client({ connectionString: directUrl, connectionTimeoutMillis: 8000 });
const catalog = "SELECT public_id, payload FROM foodmap.api_restaurant_catalog ORDER BY public_id";
const vague = new Map([
  ["chao-bach-khoa-le-thanh-nghi", "Đối Diện Ngõ 17 Lê Thanh Nghị"],
  ["chao-suon-bach-khoa-ta-quang-buu", "Ngõ 17 Tạ Quang Bửu"],
]);
try {
  await reader.connect();
  await writer.connect();
  const live = (await reader.query(catalog)).rows;
  await writer.query("BEGIN");
  const rows = (await writer.query(catalog)).rows;
  if (!rows.length || JSON.stringify(live) !== JSON.stringify(rows))
    throw Error("The runtime and writer catalog differ");
  let hidden = 0;
  let updated = 0;
  for (const { public_id: id, payload } of rows) {
    const address = payload.address;
    if (vague.get(id) === address) {
      hidden += (await writer.query(
        "UPDATE foodmap.restaurants SET status='inactive' WHERE public_slug=$1 AND address=$2 AND status='active'",
        [id, address],
      )).rowCount;
      continue;
    }
    const suffix = " · Vị trí gần đúng";
    const reason = payload.reason || "";
    const description = reason.endsWith(suffix)
      ? translations[reason.slice(0, -suffix.length)] && translations[reason.slice(0, -suffix.length)] + " · 位置は目安"
      : translations[reason];
    const normalized = address.normalize("NFC").replace(/,\\s*/g, ", ").trim();
    if (description || normalized !== address) {
      updated += (await writer.query(
        "UPDATE foodmap.restaurants SET address=$2, description=CASE WHEN description=$3 THEN COALESCE($4, description) ELSE description END WHERE public_slug=$1 AND address=$5",
        [id, normalized, reason, description || null, address],
      )).rowCount;
    }
  }
  const after = (await writer.query(catalog)).rows;
  if (after.length !== rows.length - hidden) throw Error("Unexpected catalog count");
  await writer.query("COMMIT");
  console.log({ publicRestaurants: after.length, updated, hidden });
} catch (error) {
  await writer.query("ROLLBACK").catch(() => {});
  console.error(error.code || error.message);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([reader.end(), writer.end()]);
}
