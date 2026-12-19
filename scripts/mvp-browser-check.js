async (page) => {
  // Run with Playwright CLI on the local app. Intercept all writes and avoid sending real messages.
  const root = new URL(page.url()).origin;
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(root))
    throw Error("Local test only");
  const session = {
    user: {
      id: "test",
      name: "Local test",
      email: "test@sis.hust.edu.vn",
      emailVerified: true,
    },
    saved: [],
    plan: null,
    reviews: {},
  };
  const data = (
    await (await page.request.get(root + "/api/restaurants")).json()
  ).data.slice(0, 7);
  if (data.length < 7) throw Error("Need seven catalog rows for the test");
  const reports = [];
  let logged = false;
  const route = async (r) => {
    const req = r.request(),
      p = new URL(req.url()).pathname;
    if (p === "/api/auth/register")
      return r.fulfill({ json: { challenge: "test-only" } });
    if (p === "/api/auth/verify") {
      logged = true;
      return r.fulfill({ json: session });
    }
    if (p === "/api/auth/session")
      return r.fulfill({ json: logged ? session : { ...session, user: null } });
    if (p === "/api/restaurants")
      return r.fulfill({
        json: {
          data: data.map((item, i) => ({
            ...item,
            price: i === 4 ? 55000 : i === 5 ? 0 : 25000,
            priceKnown: i !== 5,
            wait: i === 6 ? 75 : 0,
            coordinate: [105.8474, 21.0042],
            open: i !== 2,
            crowd: i === 0 ? "Đông" : i === 1 ? "Bình thường" : "Vắng",
            crowdAt: new Date(
              Date.now() - (i === 3 ? 121 * 60000 : 0),
            ).toISOString(),
            dataSource: "unverified",
            sample: undefined,
            phone: i === 0 ? "+84 000 000 000" : null,
          })),
        },
      });
    if (p.endsWith("/reviews"))
      return r.fulfill({
        json: { data: p.includes(data[0].id) ? reports : [] },
      });
    if (p === "/api/review-photos/local")
      return r.fulfill({
        path: "apps/web/public/images/foodmap-icon.webp",
        contentType: "image/webp",
      });
    if (p.includes("/me/reviews/")) {
      const input = req.postDataJSON();
      if (!input.photo) throw Error("Missing upload");
      reports.push({
        ...input,
        id: "local",
        author: "Local test",
        verified: true,
        hasPhoto: true,
        createdAt: new Date().toISOString(),
      });
      session.reviews[p.split("/").pop()] = { ...input, history: [5] };
      return r.fulfill({ json: session });
    }
    if (req.method() !== "GET") return r.abort();
    return r.continue();
  };
  await page.route("**/api/**", route);
  try {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(root + "/dang-nhap");
    await page
      .getByRole("button", { name: "アカウント登録", exact: true })
      .click();
    await page.locator("[name=name]").fill("Local test");
    await page.locator("[name=email]").fill(session.user.email);
    await page.locator("[name=password]").fill("example-test-only");
    await page.locator(".auth-submit").click();
    await page.locator("[name=code]").fill("123456");
    await page.locator(".auth-submit").click();
    await page.waitForURL((url) => url.pathname === "/");
    await page.goto(root + "/?budget=40000&time=60");
    await page
      .locator(".card-status")
      .filter({ hasText: "混雑" })
      .first()
      .click();
    await page.locator(".review-form").waitFor({ timeout: 5000 });
    const call = page.getByRole("link", { name: "電話する" });
    if ((await call.getAttribute("href")) !== "tel:+84000000000")
      throw Error("Wrong phone target");
    if ((await page.locator(".card-main").count()) !== 4)
      throw Error("Unknown price, over-budget or slow restaurant included");
    if ((await page.locator(".alternatives button").count()) !== 1)
      throw Error("Expected only one open, quiet alternative");
    for (const row of await page.locator(".score-row").all())
      await row.locator("button").last().click();
    await page
      .locator(".review-form input")
      .setInputFiles("apps/web/public/images/foodmap-icon.webp");
    await page.locator(".review-form .review-photo").waitFor();
    await page.locator(".review-form textarea").fill("Local review test");
    await page.setViewportSize({ width: 320, height: 300 });
    await page.waitForFunction(
      () => {
        const rect = document
          .querySelector(".review-form .primary-button")
          .getBoundingClientRect();
        const field = document
          .querySelector(".review-form textarea")
          .getBoundingClientRect();
        return (
          rect.bottom <= innerHeight &&
          rect.top >= field.bottom &&
          field.top >= 0
        );
      },
      null,
      { timeout: 4000 },
    );
    await page.locator(".review-form .primary-button").click();
    await page.setViewportSize({ width: 320, height: 640 });
    await page.locator(".verified-review").waitFor({ timeout: 5000 });
    const image = page.locator(".public-reviews img");
    await image.scrollIntoViewIfNeeded();
    await image.evaluate((el) => el.decode());
    const overflow = await page
      .locator("[role=dialog]")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    if (overflow > 1) throw Error("Review dialog overflow");
    await page.locator(".alternatives button").click();
    await page.waitForURL(url => url.searchParams.get("restaurant") === data[1].id);
    await page.getByRole("dialog").waitFor({ timeout: 5000 });
    if (
      (await call.count()) ||
      !(await page.locator(".venue-contact").innerText()).includes(
        "未登録",
      )
    )
      throw Error("Missing phone fallback");
    await page.getByRole("button", { name: "閉じる", exact: true }).click();
    const params = new URL(page.url()).searchParams;
    if (params.get("budget") !== "40000" || params.get("time") !== "60")
      throw Error("Lost filters after switching restaurants");
    return {
      verified: logged,
      reviewCount: reports.length,
      overflow,
      alternative: true,
      phone: true,
      reducedViewport: true,
    };
  } finally {
    await page.unroute("**/api/**", route);
  }
}
