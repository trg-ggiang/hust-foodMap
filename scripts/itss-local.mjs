import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import { sampleReviews, withClassData } from "../apps/api/dist/restaurants/restaurant-review.fixtures.js";

const host = "127.0.0.1";
const port = 3301;
const origin = `http://${host}:${port}`;
const catalogOrigin = "https://hust-food-map.vercel.app";
const response = await fetch(catalogOrigin + "/api/restaurants", {
  signal: AbortSignal.timeout(60000),
});
if (!response.ok) throw Error("Không tải được danh mục công khai");
const { data } = await response.json();
const rice = "com-tho-bach-khoa-ta-quang-buu";
const noodles = "bun-ca-thai-binh-ta-quang-buu";
const dishes = {
  "Ăn nhanh": "軽食セット", "Mì": "麺セット", "Ăn chay": "精進定食",
  "Bún & phở": "ブン", "Chè & tráng miệng": "チェー", "Hải sản": "海鮮丼",
  "Cơm": "日替わりご飯", "Gà": "チキンライス", "Lẩu & nướng": "焼き肉セット",
  "Món Nhật": "日替わり定食", "Món Hàn": "ビビンバ", "Đồ uống": "アイスティー",
};
const names = ["Minh Anh", "Hoàng Nam", "Thu Hà", "Hải Đăng", "Mai Linh", "Gia Huy"];
const db = new PGlite();
await db.exec("CREATE TABLE rehearsal (slug text PRIMARY KEY, venue jsonb, reviews jsonb)");
const photos = new Map();
const photoDir = new URL("../apps/web/public/itss-photos/", import.meta.url);
const galleries = JSON.parse(await readFile(new URL("../data/itss-photos/sources.json", import.meta.url), "utf8"));
const started = Date.now();
for (const [index, source] of data.entries()) {
  const row = withClassData(source);
  const isRice = row.id === rice;
  const isNoodles = row.id === noodles;
  const price = row.priceKnown === false || !row.price ? 30000 : row.price;
  const dish = isRice ? "土鍋ご飯" : isNoodles ? "魚のブン（Bún cá）" : dishes[row.category] || "日替わりセット";
  const reviews = sampleReviews(row).map((review, i) => {
    const person = (index + i) % names.length;
    const gallery = galleries[row.id];
    const item = gallery?.items[i];
    const photoPath = "/api/review-photos/" + review.id;
    if (item) photos.set(photoPath, "/itss-photos/" + item.file);
    else if (!gallery && i === 0) photos.set(photoPath, row.image);
    return {
      ...review,
      image: photos.has(photoPath) ? photoPath : null,
      body: item ? item.dish.trim() + " · " + review.body : review.body,
      author: names[person] + " · itss" + (person + 1) + "***@sis.hust.edu.vn",
      verified: false,
      hasPhoto: photos.has(photoPath),
      taste: review.rating,
      portion: i % 2 ? 4 : 5,
      value: review.rating,
      createdAt: new Date(started - (i + 1) * 86400000 - index * 60000).toISOString(),
    };
  });
  const venue = {
    ...row, sample: undefined, dataSource: "rehearsal",
    price, priceKnown: true, maxPrice: Math.max(row.maxPrice || 0, price),
    menu: row.menu?.length ? row.menu : [{ name: dish, price }],
    phone: row.phone || "000000" + String(index + 1).padStart(4, "0"),
    hours: row.hours?.length ? row.hours : [["09:00", "21:00"]],
    open: isRice || isNoodles ? true : row.open ?? true,
    staff: true,
    crowd: row.crowd ?? ["Vắng", "Bình thường", "Đông"][index % 3],
    crowdAt: new Date(started - (index % 12 + 1) * 60000).toISOString(),
    rating: Number((reviews.reduce((sum, item) => sum + item.rating, 0) / reviews.length).toFixed(1)),
    reviews: reviews.length,
  };
  if (isRice || isNoodles || !row.hours?.length) venue.hours = [["00:00", "23:59"]];
  await db.query("INSERT INTO rehearsal VALUES ($1,$2,$3)", [row.id, JSON.stringify(venue), JSON.stringify(reviews)]);
}

// Serve only this in-memory catalog. Never forward cookies, writes or account requests.
process.env.API_INTERNAL_URL = origin;
const webDir = fileURLToPath(new URL("../apps/web/", import.meta.url));
const next = createRequire(new URL("../apps/web/package.json", import.meta.url))("next");
const app = next({ dir: webDir, dev: false, hostname: host, port });
await app.prepare();
const handle = app.getRequestHandler();
async function serve(req, res) {
  const url = new URL(req.url, origin);
  const path = url.pathname;
  if (req.method !== "GET" && req.method !== "HEAD") return res.writeHead(405).end();
  if (path === "/" && !url.search) return res.writeHead(302, { Location: "/?budget=50000&time=30" }).end();
  if (!path.startsWith("/api/")) return handle(req, res);
  const send = (value) => res.writeHead(200, {
    "Content-Type": "application/json", "Cache-Control": "no-store",
  }).end(JSON.stringify(value));
  if (path === "/api/auth/session") return send({ user: null, saved: [], reviews: {}, plan: null });
  if (path === "/api/restaurants") {
    const { rows } = await db.query("SELECT venue FROM rehearsal ORDER BY (slug=$1) DESC, (slug=$2) DESC, slug", [rice, noodles]);
    // Replay the same reports each hour so a long rehearsal retains the A/B scenario.
    const offset = Math.floor((Date.now() - started) / 3600000) * 3600000;
    const venues = rows.map(({ venue }) => ({
      ...venue,
      crowdAt: new Date(Date.parse(venue.crowdAt) + offset).toISOString(),
    }));
    return send({ data: venues, source: "sample", updatedAt: new Date(started + offset) });
  }
  const match = path.match(/^\/api\/restaurants\/([^/]+)\/reviews$/);
  if (match) {
    const { rows } = await db.query("SELECT reviews FROM rehearsal WHERE slug=$1", [decodeURIComponent(match[1])]);
    if (rows.length) return send({ data: rows[0].reviews });
  }
  const image = photos.get(path) ?? path;
  if (/^\/itss-photos\/[\w-]+\.webp$/.test(image)) {
    const bytes = await readFile(new URL(image.slice("/itss-photos/".length), photoDir));
    return res.writeHead(200, { "Content-Type": "image/webp" }).end(bytes);
  }
  if (/^\/(api\/restaurant-photos|images\/restaurants)\/[\w.-]+$/.test(image)) {
    if (image.startsWith("/images/")) return res.writeHead(302, { Location: image }).end();
    const photo = await fetch(catalogOrigin + image);
    if (photo.ok && photo.headers.get("content-type")?.startsWith("image/")) {
      return res.writeHead(200, { "Content-Type": photo.headers.get("content-type") }).end(Buffer.from(await photo.arrayBuffer()));
    }
  }
  res.writeHead(404).end();
}
createServer((req, res) => {
  serve(req, res).catch(() => res.writeHead(503).end());
}).listen(port, host, () => console.log("ITSS local", origin, data.length));
