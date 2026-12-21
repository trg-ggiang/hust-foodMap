require("reflect-metadata");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const nodemailer = require("nodemailer");
const { createApp } = require("../dist/create-app");
const { AccountService } = require("../dist/account/account.module");
const sharp = require("sharp");

test("Gmail OTP handshake, session boundaries and review uploads (isolated transport)", async (t) => {
  delete process.env.DATABASE_URL;
  process.env.CATALOG_SOURCE = "sample";
  process.env.GMAIL_USER = "test@example.invalid";
  process.env.GMAIL_APP_PASSWORD = "fake-test-secret";
  const app = await createApp();
  app.useLogger(false);
  t.after(() => app.close());
  let message, pending, last;
  t.mock.method(nodemailer, "createTransport", (options) => {
    assert.equal(options.service, "gmail");
    return {
      sendMail: async (mail) => {
        message = mail;
      },
    };
  });
  const accounts = app.get(AccountService);
  accounts.query = async (sql, args) => {
    if (sql.includes("begin_signup")) {
      pending = args;
      return [{ ok: true }];
    }
    if (sql.includes("finish_signup")) {
      if (!pending || pending[1] !== args[0] || pending[2] !== args[1])
        return [{ id: null }];
      pending = null;
      return [{ id: "student" }];
    }
    if (sql.includes("app_session")) return [];
    if (sql.includes("app_action")) {
      last = JSON.parse(args[2]);
      return [{ state: { user: { emailVerified: true } } }];
    }
    throw Error("Unexpected query");
  };
  await app.listen(0, "127.0.0.1");
  const url = await app.getUrl();
  const request = (path, input, cookie = "") =>
    fetch(url + "/api/" + path, {
      method: path.startsWith("me/") ? "PUT" : "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify(input),
    });
  const email = "student@sis.hust.edu.vn";
  const signup = await request("auth/register", {
    name: "Test",
    email,
    password: "test-password",
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.headers.get("set-cookie"), null);
  assert.equal(message.to, email);
  const data = await signup.json();
  assert.deepEqual(Object.keys(data), ["challenge"]);
  const code = message.text.match(/[0-9]{6}/)[0];
  assert.match(message.subject, /認証コード/);
  assert.ok(message.html.includes(`>${code}</strong>`));
  assert.match(message.html, /10分/);
  assert.notEqual(code, pending[2]);
  const verify = (code) => request("auth/verify", { ...data, code });
  assert.equal((await verify("000000")).status, 400);
  const result = await verify(code);
  assert.equal(result.status, 201);
  const cookie = result.headers.get("set-cookie");
  assert.match(cookie, /HttpOnly/);
  assert.equal((await verify(code)).status, 400);
  const review = { taste: 4, portion: 3, value: 5, rating: 4, body: "Good" };
  const photo = await sharp({
    create: { width: 20, height: 20, channels: 3, background: "red" },
  })
    .png()
    .toBuffer();
  const post = (photo) =>
    request("me/reviews/test", { ...review, photo }, cookie.split(";")[0]);
  assert.equal((await post("invalid")).status, 400);
  assert.equal((await post(photo.toString("base64"))).status, 200);
  assert.equal(
    (await sharp(Buffer.from(last.photo, "base64")).metadata()).format,
    "webp",
  );
  assert.equal(last.restaurantId, "test");
});
