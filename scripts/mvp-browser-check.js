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
  ).data.slice(0, 4);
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
            price: 25000,
            priceKnown: true,
            open: i !== 2,
            crowd: i === 0 ? "Đông" : "Vắng",
            crowdAt: new Date(Date.now() - (i === 3 ? 121 * 60000 : 0)).toISOString(),
            dataSource: "unverified",
            phone: "0900000000",
          })),
        },
      });
    if (p.endsWith("/reviews")) return r.fulfill({ json: { data: reports } });
    if (p.includes("/me/reviews/")) {
      const input = req.postDataJSON();
      if (!input.photo) throw Error("Missing upload");
      reports.push({
        ...input,
        id: "local",
        author: "Local test",
        verified: true,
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
      .getByRole("button", { name: "Tạo tài khoản", exact: true })
      .click();
    await page.locator("[name=name]").fill("Local test");
    await page.locator("[name=email]").fill(session.user.email);
    await page.locator("[name=password]").fill("example-test-only");
    await page.locator(".auth-submit").click();
    await page.locator("[name=code]").fill("123456");
    await page.locator(".auth-submit").click();
    await page.waitForURL((url) => url.pathname === "/");
    await page
      .locator(".card-status")
      .filter({ hasText: "Đông" })
      .first()
      .click();
    await page.locator(".review-form").waitFor({ timeout: 5000 });
    if ((await page.locator(".alternatives button").count()) !== 1)
      throw Error("Expected only one open, quiet alternative");
    for (const row of await page.locator(".score-row").all())
      await row.locator("button").last().click();
    await page.locator(".review-form textarea").fill("Local review test");
    await page
      .locator(".review-form input")
      .setInputFiles("apps/web/public/images/foodmap-icon.webp");
    await page.locator(".review-form .review-photo").waitFor();
    await page.locator(".review-form .primary-button").click();
    await page.locator(".verified-review").waitFor({ timeout: 5000 });
    const overflow = await page
      .locator("[role=dialog]")
      .evaluate((el) => el.scrollWidth - el.clientWidth);
    await page.locator(".alternatives button").click();
    await page
      .getByRole("dialog", { name: data[1].name })
      .waitFor({ timeout: 5000 });
    return {
      verified: logged,
      reviewCount: reports.length,
      overflow,
      alternative: true,
    };
  } finally {
    await page.unroute("**/api/**", route);
  }
}
