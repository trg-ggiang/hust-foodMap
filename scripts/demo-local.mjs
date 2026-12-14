import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { initialize, PGlite } from "./test-db.mjs";
import { createApp } from "../apps/api/dist/create-app.js";
import { AccountService } from "../apps/api/dist/account/account.module.js";
import { CatalogRepository } from "../apps/api/dist/restaurants/catalog.repository.js";

// Loopback-only rehearsal. Never load apps/api/.env or contact SMTP.
for (const key of ["DATABASE_URL", "DIRECT_URL", "CATALOG_SOURCE"])
  delete process.env[key];
Object.assign(process.env, {
  FOODMAP_DEMO: "true",
  GMAIL_USER: "demo@example.invalid",
  GMAIL_APP_PASSWORD: randomUUID(),
  COOKIE_SECURE: "false",
  CORS_ORIGINS: "http://127.0.0.1:3201",
});
const apiRequire = createRequire(
  new URL("../apps/api/dist/create-app.js", import.meta.url),
);
const sharp = apiRequire("sharp");
apiRequire("nodemailer").createTransport = () => ({
  sendMail: async ({ text }) =>
    console.log("Mã thử cục bộ (không gửi email):", text.match(/\d{6}/)[0]),
});
const db = new PGlite();
await initialize(db);
const app = await createApp();
app.useLogger(false);
const pool = { query: db.query.bind(db), end: async () => {} };
for (const service of [AccountService, CatalogRepository])
  app.get(service).pool = pool;
const q = async (sql, args = []) => (await db.query(sql, args)).rows[0];
await db.exec(
  "INSERT INTO foodmap.users(email,password_hash,display_name,role) VALUES('owner@example.invalid','disabled','Demo','admin'); SELECT foodmap.app_session(id,repeat('a',64)) FROM foodmap.users",
);
const password = await app.get(AccountService).password("FoodMap-demo");
for (const [key, name] of [
  ["quan", "Quản lý Demo"],
  ["sv", "Sinh viên Demo"],
]) {
  const id = randomUUID();
  await q("SELECT foodmap.begin_signup($1,$2,'demo',$3,$4)", [
    key + "@sis.hust.edu.vn",
    id,
    password,
    name,
  ]);
  const user = await q("SELECT foodmap.finish_signup($1,'demo') id", [id]);
  await q("SELECT foodmap.app_session($1,$2)", [
    user.id,
    key === "sv" ? "b".repeat(64) : "c".repeat(64),
  ]);
}
const venues = [
  ["Cơm trưa", "com-tho-bach-khoa-ta-quang-buu", "Đông"],
  ["Bún cá", "bun-ca-thai-binh-ta-quang-buu", "Vừa"],
  ["Bánh mì", "banh-mi-nhu-y-tran-dai-nghia", "Vắng"],
];
for (const [i, [name, file, level]] of venues.entries()) {
  const image = fileURLToPath(
    new URL(
      "../apps/web/public/images/restaurants/" + file + ".webp",
      import.meta.url,
    ),
  );
  const photo = (
    await sharp(image).resize(320).webp({ quality: 65 }).toBuffer()
  ).toString("base64");
  const input = {
    name: "[Demo] " + name,
    address: "Điểm minh họa " + (i + 1) + " quanh HUST",
    sourceUrl: "https://example.invalid/demo/" + i,
    status: "active",
    latitude: 21.0042 + i * 0.0006,
    longitude: 105.848 + i * 0.001,
    duration: 25,
    categories: [name.split(" ")[0]],
    priceMin: 25000,
    priceMax: 35000,
    hours: i === 2 ? [["00:00", "00:01"]] : [["00:00", "23:59"]],
    phone: i === 0 ? "0000000000" : null,
    photo,
  };
  const { entry } = await q(
    "SELECT foodmap.admin_catalog(repeat('a',64),$1::jsonb) entry",
    [JSON.stringify(input)],
  );
  const { slug } = await q(
    "SELECT public_slug slug FROM foodmap.restaurants WHERE id=$1",
    [entry.id],
  );
  await q(
    "INSERT INTO foodmap.restaurant_staff SELECT id,$1 FROM foodmap.users WHERE email='quan@sis.hust.edu.vn'",
    [entry.id],
  );
  await q("SELECT foodmap.report_crowd(repeat('c',64),$1,$2,true)", [
    slug,
    level,
  ]);
  if (!i)
    await q("SELECT foodmap.app_action(repeat('b',64),'review',$1::jsonb)", [
      JSON.stringify({
        restaurantId: slug,
        rating: 5,
        taste: 5,
        portion: 4,
        value: 5,
        photo,
        body: "[Demo] Cơm nóng, phần vừa đủ, giá hợp túi tiền.",
      }),
    ]);
}
await db.exec("SET ROLE foodmap_backend");
await app.listen(3200, "127.0.0.1");
const web = spawn(
  process.execPath,
  [
    apiRequire.resolve("next/dist/bin/next"),
    "dev",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3201",
  ],
  {
    cwd: new URL("../apps/web/", import.meta.url),
    stdio: "inherit",
    env: {
      ...process.env,
      API_INTERNAL_URL: "http://127.0.0.1:3200",
      FOODMAP_DEMO: "true",
    },
  },
);
console.log("Demo cục bộ http://127.0.0.1:3201/?budget=40000&time=60");
web.once("exit", async (code) => {
  await app.close();
  await db.close();
  process.exitCode = code ?? 0;
});
