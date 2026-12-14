async (page) => {
  // Never exercise mutations outside the isolated rehearsal instance.
  const origin = "http://127.0.0.1:3201";
  if (new URL(page.url()).origin !== origin)
    throw Error("Open demo port 3201 first");
  await page.goto(origin + "/dang-nhap");
  await page.locator(".demo-notice").waitFor();
  const catalog = async () =>
    (await (await page.request.get(origin + "/api/restaurants")).json()).data;
  const rows = await catalog();
  if (rows.length !== 3 || !rows.every((r) => r.name.startsWith("[Demo]")))
    throw Error("Expected isolated demo data");
  const rice = rows.find((r) => r.name.endsWith("Cơm trưa"));
  const noodle = rows.find((r) => r.name.endsWith("Bún cá"));
  await page.locator("[name=email]").fill("quan@sis.hust.edu.vn");
  await page.locator("[name=password]").fill("FoodMap-demo");
  await page.locator(".auth-submit").click();
  await page.waitForURL((url) => url.pathname === "/", { timeout: 30000 });
  await page.setViewportSize({ width: 375, height: 720 });
  await page
    .locator(".account-button")
    .filter({ visible: true })
    .first()
    .click();
  const venue = page
    .locator(".account-profile section")
    .filter({ hasText: noodle.name });
  const change = async (level) => {
    await venue.getByRole("button", { name: level, exact: true }).click();
    await page
      .locator(".account-profile")
      .getByText(noodle.name + " · " + level, { exact: true })
      .waitFor({ timeout: 4000 });
  };
  const student = await page
    .context()
    .browser()
    .newPage({ viewport: { width: 375, height: 720 } });
  try {
    for (const level of ["Đông", "Bình thường"]) {
      await change(level);
      await student.goto(origin + "/?budget=40000&time=60");
      await student
        .locator(".card-main")
        .filter({ hasText: rice.name })
        .first()
        .click();
      const dialog = student.getByRole("dialog");
      await dialog.locator(".verified-review").waitFor();
      const photo = dialog.locator(".public-reviews img").first();
      await photo.scrollIntoViewIfNeeded();
      await photo.evaluate((el) => el.decode());
      if (level === "Đông") {
        await dialog.getByText(/Chưa có quán đang mở phù hợp/).waitFor();
      } else {
        await dialog
          .locator(".alternatives button")
          .filter({ hasText: noodle.name })
          .click();
        await dialog.getByText(/Độ đông: Bình thường/).waitFor();
        await dialog.getByText(/Quản lý quán · Cập nhật lúc/).waitFor();
      }
    }
    return {
      staff: true,
      independentStudent: true,
      photo: true,
      emptyAlternatives: true,
      switched: true,
    };
  } finally {
    await student.close();
  }
}
