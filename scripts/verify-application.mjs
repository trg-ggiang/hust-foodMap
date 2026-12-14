import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initialize, PGlite } from "./test-db.mjs";
import { createRequire } from "node:module";
const nodemailer = createRequire(
  new URL("../apps/api/dist/create-app.js", import.meta.url),
)("nodemailer");
import { createApp } from "../apps/api/dist/create-app.js";
import { AccountService } from "../apps/api/dist/account/account.module.js";
import { CatalogRepository } from "../apps/api/dist/restaurants/catalog.repository.js";
delete process.env.DATABASE_URL;
delete process.env.CATALOG_SOURCE;
process.env.GMAIL_USER = "local@example.invalid";
process.env.GMAIL_APP_PASSWORD = "test-only";
const testPhoto = readFileSync(
  new URL("../apps/web/public/images/foodmap-icon.webp", import.meta.url),
).toString("base64");
const admin = new PGlite(),
  checks = [];
let cookie = "",
  message,
  base,
  app;
nodemailer.createTransport = () => ({
  sendMail: async (mail) => {
    message = mail;
  },
});
const email = "first@sis.hust.edu.vn",
  email2 = "second@sis.hust.edu.vn",
  password = "test-password";
async function testLogin(email, name) {
  const signup = await request("auth/register", "POST", {
    email,
    name,
    password,
  });
  assert.equal(signup.response.status, 201, signup.data.message);
  assert.equal(message.to, email);
  const code = message.text.match(/[0-9]{6}/)[0];
  return request("auth/verify", "POST", { ...signup.data, code });
}
async function request(path, method = "GET", input, overrides = {}) {
  const response = await fetch(base + "/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(cookie ? { Cookie: cookie } : {}),
      ...overrides,
    },
    body: method !== "GET" ? JSON.stringify(input ?? {}) : undefined,
  });
  const data = await response.json();
  return { response, data };
}
function check(name, fn) {
  fn();
  checks.push(name);
}
try {
  await initialize(admin);
  await admin.exec(
    "insert into foodmap.users(email,password_hash,display_name,role) values('owner@example.invalid','disabled','Owner','admin'); select foodmap.app_session(id,repeat('a',64)) from foodmap.users; SET ROLE foodmap_backend",
  );
  await admin.query("select foodmap.admin_catalog(repeat('a',64),$1::jsonb)", [
    JSON.stringify({
      name: "Test venue",
      address: "1 Hanoi",
      sourceUrl: "https://example.com/test",
      status: "active",
      latitude: 21,
      longitude: 105,
      duration: 45,
      priceMin: 20000,
      priceMax: 30000,
      categories: ["Cơm"],
      hours: [["00:00", "23:59"]],
      photo: testPhoto,
    }),
  ]);
  app = await createApp();
  app.useLogger(false);
  const pool = { query: admin.query.bind(admin), end: async () => {} };
  for (const service of [AccountService, CatalogRepository])
    app.get(service).pool = pool;
  await app.listen(0, "127.0.0.1");
  base = (await app.getUrl()) + "/api";
  let result = await request("restaurants");
  const catalog = result.data.data;
  assert.equal(catalog.length, 1);
  const rid = catalog[0].id;
  result = await request("me/saved/" + rid, "PUT");
  check("anonymous mutations rejected", () =>
    assert.equal(result.response.status, 401),
  );
  result = await testLogin(email, "Kiểm thử hệ thống");
  check("login sets HttpOnly SameSite cookie", () => {
    assert.equal(result.response.status, 201);
    assert.ok(result.response.headers.get("set-cookie")?.includes("HttpOnly"));
    assert.match(result.response.headers.get("set-cookie"), /SameSite=Lax/);
    assert.equal(result.data.user.emailVerified, true);
  });
  cookie = result.response.headers.get("set-cookie").split(";")[0];
  result = await request("me/saved/" + rid, "PUT");
  check("save persists on server", () =>
    assert.deepEqual(result.data.saved, [rid]),
  );
  result = await request("me/saved/" + rid, "PUT");
  check("save is idempotent", () => assert.equal(result.data.saved.length, 1));
  result = await request("auth/session");
  check("session reload retains account state", () =>
    assert.deepEqual(result.data.saved, [rid]),
  );
  result = await request("me/reviews/" + rid, "PUT", {
    taste: 4,
    portion: 4,
    value: 4,
    rating: 4,
    body: "Kiểm thử tự động, sẽ ẩn sau kiểm tra.",
  });
  check("review creates immutable first version", () => {
    assert.equal(result.response.status, 200);
    assert.deepEqual(result.data.reviews[rid].history, [4]);
  });
  result = await request("me/reviews/" + rid, "PUT", {
    taste: 4,
    portion: 4,
    value: 4,
    rating: 5,
    photo: testPhoto,
    body: "Kiểm thử chỉnh sửa, sẽ ẩn sau kiểm tra.",
  });
  check("editing review preserves history", () =>
    assert.deepEqual(result.data.reviews[rid].history, [4, 5]),
  );
  result = await request("restaurants/" + rid + "/reviews");
  check("public reviews expose chosen name and content, never email", () => {
    assert.ok(result.data.data.some((r) => r.author === "Kiểm thử hệ thống"));
    assert.ok(
      result.data.data.every((r) => !("email" in r) && !("user_id" in r)),
    );
  });
  const review = result.data.data[0];
  const photo = await fetch(base + "/review-photos/" + review.id);
  const bytes = Buffer.from(await photo.arrayBuffer());
  check("verified review photo is public WebP", () => {
    assert.ok(review.hasPhoto && review.verified);
    assert.equal(photo.status, 200);
    assert.equal(photo.headers.get("content-type"), "image/webp");
    assert.equal(bytes.toString("ascii", 8, 12), "WEBP");
  });
  result = await request("admin/crowd/" + rid, "PUT", { level: "Đông" });
  check("unassigned account cannot report as staff", () =>
    assert.equal(result.response.status, 403),
  );
  result = await request("me/crowd/" + rid, "PUT", { level: "Bình thường" });
  check("middle crowd level accepted", () =>
    assert.equal(result.response.status, 200),
  );
  result = await request("restaurants/" + rid);
  check("middle level round-trips with its timestamp", () => {
    assert.equal(result.data.data.crowd, "Bình thường");
    assert.ok(Date.parse(result.data.data.crowdAt));
  });
  result = await request("me/crowd/" + rid, "PUT", { level: "Không rõ" });
  check("reject unknown crowd levels", () =>
    assert.equal(result.response.status, 400),
  );
  result = await request("me/crowd/" + rid, "PUT", { level: "Vắng" });
  check("crowd report saved", () => assert.equal(result.response.status, 200));
  result = await request("restaurants/" + rid);
  check("catalog reads recent real crowd report", () =>
    assert.equal(result.data.data.crowd, "Vắng"),
  );
  await admin.exec("RESET ROLE");
  await admin.query(
    "INSERT INTO foodmap.restaurant_staff SELECT u.id, r.id FROM foodmap.users u CROSS JOIN foodmap.restaurants r WHERE u.email=$1 AND r.public_slug=$2",
    [email, rid],
  );
  await admin.exec("SET ROLE foodmap_backend");
  result = await request("me/venues");
  check("staff sees assigned venue", () =>
    assert.deepEqual(
      result.data.map((v) => v.slug),
      [rid],
    ),
  );
  result = await request("admin/crowd/" + rid, "PUT", { level: "Đông" });
  assert.equal(result.response.status, 200);
  const publicVenue = await fetch(base + "/restaurants/" + rid).then((r) =>
    r.json(),
  );
  check("another browser sees staff report without signing in", () => {
    assert.equal(publicVenue.data.crowd, "Đông");
    assert.equal(publicVenue.data.staff, true);
  });
  result = await request("me/reviews/" + rid, "PUT", {
    taste: 4,
    portion: 4,
    value: 4,
    rating: 9,
    body: "",
  });
  check("invalid ratings rejected", () =>
    assert.equal(result.response.status, 400),
  );
  result = await request("me/reviews/" + rid, "PUT", {
    taste: 4,
    portion: 4,
    value: 4,
    rating: 4,
    body: "",
    userId: "forged",
  });
  check("forged ownership fields rejected", () =>
    assert.equal(result.response.status, 400),
  );
  const open = catalog.find(
    (r) => r.open && r.hours?.some((h) => h[1] > "08:00"),
  );
  if (
    open &&
    new Date(Date.now() + 7 * 3600000).toISOString().slice(11, 16) < "23:56"
  ) {
    result = await request("me/plan", "PUT", {
      restaurantId: open.id,
      arrival: new Date(Date.now() + 2 * 60000).toISOString(),
      people: 2,
    });
    check("plan created with database expiry", () => {
      assert.equal(result.response.status, 200);
      assert.equal(result.data.plan.people, 2);
      assert.ok(result.data.plan.expires > Date.now());
    });
    const expiresTime = new Date(result.data.plan.expires).toLocaleTimeString(
      "en-GB",
      { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" },
    );
    const arrivalTime = new Date(result.data.plan.arrival).toLocaleTimeString(
      "en-GB",
      { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" },
    );
    const interval = open.hours.find(
      (h) => arrivalTime >= h[0] && arrivalTime < h[1],
    );
    check("plan expiry respects the current opening interval", () =>
      assert.ok(interval && expiresTime <= interval[1]),
    );
    result = await request("me/plan/checkin", "POST");
    check("check-in persists", () =>
      assert.equal(result.data.plan.status, "arrived"),
    );
    result = await request("me/plan", "DELETE");
    check("plan cancellation persists", () =>
      assert.equal(result.data.plan, null),
    );
  }
  result = await request("auth/logout", "POST");
  check("logout revokes session", () =>
    assert.equal(result.response.status, 201),
  );
  result = await request("me/saved/" + rid, "PUT");
  check("revoked cookie cannot write", () =>
    assert.equal(result.response.status, 401),
  );
  cookie = "";
  result = await request("auth/login", "POST", {
    email,
    password: "wrong-password",
  });
  check("wrong password rejected", () =>
    assert.equal(result.response.status, 401),
  );
  result = await request("auth/login", "POST", { email, password });
  check("login restores saved state", () =>
    assert.deepEqual(result.data.saved, [rid]),
  );
  cookie = result.response.headers.get("set-cookie").split(";")[0];
  result = await request(
    "me/saved/" + rid,
    "DELETE",
    {},
    { Origin: "https://attacker.invalid", "Sec-Fetch-Site": "cross-site" },
  );
  check("cross-site mutation rejected", () =>
    assert.equal(result.response.status, 403),
  );
  cookie = "";
  result = await testLogin(email2, "Kiểm thử cách ly");
  check("second account sees no first-account data", () => {
    assert.equal(result.response.status, 201);
    assert.deepEqual(result.data.saved, []);
    assert.deepEqual(result.data.reviews, {});
    assert.equal(result.data.plan, null);
  });
  cookie = result.response.headers.get("set-cookie").split(";")[0];
  result = await request("me/saved/" + rid, "DELETE");
  check("second account cannot remove first-account save", () =>
    assert.deepEqual(result.data.saved, []),
  );
  await admin.exec("RESET ROLE");
  const saved = (
    await admin.query(
      "select count(*) from foodmap.saved_restaurants s join foodmap.users u on u.id=s.user_id where u.email=$1",
      [email],
    )
  ).rows[0].count;
  check("ownership isolation verified in database", () =>
    assert.equal(Number(saved), 1),
  );
  const permissions = (
    await admin.query(
      "select has_table_privilege('foodmap_backend','foodmap.users','select') as private_read,has_table_privilege('foodmap_backend','foodmap.restaurants','insert') as catalog_write",
    )
  ).rows[0];
  check("runtime still cannot read private tables or write catalog", () =>
    assert.ok(Object.values(permissions).every((v) => !v)),
  );

  console.log("PASS", checks.length, "isolated application checks");
} finally {
  await app?.close();
  await admin.close();
}
