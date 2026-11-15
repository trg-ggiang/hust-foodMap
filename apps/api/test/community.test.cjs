require("reflect-metadata");
const { before, after, test } = require("node:test");
const assert = require("node:assert/strict");
const { createApp } = require("../dist/create-app");
let app, base, cookie, user;
const password = "FoodMap-test-only-2026";
async function request(path, method = "GET", body, session = cookie, client = true) {
  return fetch(`${base}/api${path}`, {
    method,
    headers: {
      ...(client && method !== "GET" ? { "X-Foodmap-Client": "web" } : {}),
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(session ? { Cookie: session } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
}
before(async () => {
  app = await createApp(); app.useLogger(false); await app.listen(0, "127.0.0.1"); base = await app.getUrl();
});
after(async () => app?.close());

test("Guests browse restaurants and read reviews, but cannot write or forge a session", async () => {
  assert.equal((await request("/restaurants", "GET", undefined, null)).status, 200);
  const response = await request("/restaurants/com/reviews", "GET", undefined, null);
  const initial = await response.json();
  assert.equal(initial.source, "trial");
  assert.equal(initial.data.length, 3);
  const catalog = await request("/restaurants", "GET", undefined, null).then(r => r.json());
  for (const restaurant of catalog.data) {
    const reviews = await request(`/restaurants/${restaurant.id}/reviews`, "GET", undefined, null).then(r => r.json());
    assert.equal(reviews.data.length, 3);
    assert.ok(reviews.data.every(review => review.source === "sample" && review.restaurantId === restaurant.id && review.comment.length > 20 && review.rating >= 1 && review.rating <= 5));
  }
  assert.equal((await request("/restaurants/missing/reviews", "GET", undefined, null)).status, 404);
  for (const session of [null, "foodmap_session=forged", "signedIn=true"]) {
    assert.equal((await request("/restaurants/com/reviews/mine", "PUT", { rating: 4, comment: "Khách không được ghi" }, session)).status, 401);
  }
});

test("Student domain restrictions apply to both registration and login at the API", async () => {
  for (const email of ["user@gmail.com", "user@hust.edu.vn", "user@fake.sis.hust.edu.vn", "user@sis.hust.edu.vn.evil.com", "user@@sis.hust.edu.vn", "@sis.hust.edu.vn"]) {
    for (const action of ["register", "login"]) {
      const response = await request(`/auth/${action}`, "POST", { email, password, ...(action === "register" ? { displayName: "Sinh viên" } : {}) }, null);
      assert.equal(response.status, 400, `${action}: ${email}`);
    }
  }
  const response = await request("/auth/register", "POST", { email: "  Student@SIS.HUST.EDU.VN  ", password, displayName: " Sinh viên A " }, null);
  assert.equal(response.status, 201);
  cookie = response.headers.get("set-cookie").split(";")[0];
  assert.match(response.headers.get("set-cookie"), /HttpOnly/);
  assert.match(response.headers.get("set-cookie"), /SameSite=Lax/);
  assert.match(response.headers.get("set-cookie"), /Path=\/api/);
  const result = await response.json(); user = result.user;
  assert.equal(user.email, "student@sis.hust.edu.vn");
  assert.equal(user.displayName, "Sinh viên A");
  assert.equal(result.source, "trial");
  assert.equal(result.password, undefined); assert.equal(result.hash, undefined);
  assert.deepEqual((await request("/auth/session").then(r => r.json())).user, user);
  assert.equal((await request("/auth/register", "POST", { email: user.email, password, displayName: "Duplicate" })).status, 409);
});

test("Writing and editing retain one review per user with stars and written comments", async () => {
  let response = await request("/restaurants/com/reviews/mine", "PUT", { rating: 4.5, comment: "  Cơm ngon, phục vụ nhanh.\nGiá phù hợp sinh viên.  " });
  assert.equal(response.status, 200);
  let result = await response.json(); let mine = result.data.find(review => review.author.id === user.id); const id = mine.id;
  assert.equal(mine.comment, "Cơm ngon, phục vụ nhanh.\nGiá phù hợp sinh viên.");
  assert.equal(mine.rating, 4.5);
  assert.equal(mine.source, "trial");
  assert.equal(mine.author.email, undefined);
  response = await request("/restaurants/com/reviews/mine", "PUT", { rating: 3.5, comment: "Đã sửa: giờ trưa hơi đông." });
  result = await response.json();
  mine = result.data.find(review => review.author.id === user.id);
  assert.equal(result.data.length, 4); assert.equal(mine.id, id);
  assert.equal(mine.rating, 3.5);
  assert.equal(result.data.filter(review => review.source === "sample").length, 3);
  const publicReviews = await request("/restaurants/com/reviews", "GET", undefined, null).then(r => r.json());
  assert.equal(publicReviews.data.find(review => review.author.id === user.id).comment, "Đã sửa: giờ trưa hơi đông.");
  const second = await request("/auth/register", "POST", { email: "second@sis.hust.edu.vn", password, displayName: "Sinh viên B" }, null);
  const secondCookie = second.headers.get("set-cookie").split(";")[0];
  result = await request("/restaurants/com/reviews/mine", "PUT", { rating: 5, comment: "" }, secondCookie).then(r => r.json());
  assert.equal(result.data.length, 5);
  assert.equal(result.data.find(review => review.author.id === user.id).rating, 3.5);
});

test("Review validation and CSRF protections cannot be bypassed by direct calls", async () => {
  for (const body of [{ rating: 0, comment: "" }, { rating: 6, comment: "" }, { rating: 4.2, comment: "" }, { rating: "5", comment: "" }, { rating: 4, comment: "a".repeat(1001) }, { rating: 4, comment: "", author: { id: "victim" } }]) {
    assert.equal((await request("/restaurants/com/reviews/mine", "PUT", body)).status, 400);
  }
  assert.equal((await request("/restaurants/com/reviews/mine", "PUT", { rating: 4, comment: "" }, cookie, false)).status, 403);
  assert.equal((await request("/auth/login", "POST", { email: user.email, password }, null, false)).status, 403);
  assert.equal((await request("/restaurants/missing/reviews/mine", "PUT", { rating: 4, comment: "" })).status, 404);
});

test("Login checks passwords, rotates cookies, and logout revokes authenticated writes", async () => {
  for (const email of [user.email, "unknown@sis.hust.edu.vn"]) {
    const response = await request("/auth/login", "POST", { email, password: "wrong-pass" }, null);
    assert.equal(response.status, 401);
    assert.equal((await response.json()).message, "Email hoặc mật khẩu không đúng.");
  }
  const previous = cookie;
  const login = await request("/auth/login", "POST", { email: user.email, password });
  assert.equal(login.status, 200);
  cookie = login.headers.get("set-cookie").split(";")[0];
  assert.notEqual(cookie, previous);
  assert.equal((await request("/auth/session", "GET", undefined, previous).then(r => r.json())).user, null);
  assert.equal((await request("/auth/logout", "POST")).status, 200);
  assert.equal((await request("/auth/session").then(r => r.json())).user, null);
  assert.equal((await request("/restaurants/com/reviews/mine", "PUT", { rating: 5, comment: "" })).status, 401);
});

test("Concurrent registration for one normalized email creates only one account", async () => {
  const input = { email: "race@sis.hust.edu.vn", password, displayName: "Concurrent" };
  const results = await Promise.all([request("/auth/register", "POST", input, null), request("/auth/register", "POST", input, null)]);
  assert.deepEqual(results.map(result => result.status).sort(), [201, 409]);
});
