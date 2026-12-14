import pg from "pg";
const [mode, email, slug] = process.argv.slice(2);
if (
  !["grant", "revoke"].includes(mode) ||
  !email ||
  !slug ||
  !process.env.DIRECT_URL
) {
  console.error(
    "node --env-file=apps/api/.env scripts/venue-staff.mjs grant|revoke email slug",
  );
  process.exit(1);
}
const db = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  connectionTimeoutMillis: 16000,
});
try {
  await db.connect();
  const result = await db.query(
    mode === "grant"
      ? `INSERT INTO foodmap.restaurant_staff(user_id,restaurant_id)
    SELECT u.id,r.id FROM foodmap.users u CROSS JOIN foodmap.restaurants r
    WHERE lower(u.email)=lower($1) AND r.public_slug=$2 AND u.locked_at IS NULL
    AND u.email_verified_at IS NOT NULL AND r.status='active' AND r.data_source<>'sample'
    ON CONFLICT DO NOTHING`
      : `DELETE FROM foodmap.restaurant_staff s USING foodmap.users u,foodmap.restaurants r
    WHERE s.user_id=u.id AND s.restaurant_id=r.id AND lower(u.email)=lower($1) AND r.public_slug=$2`,
    [email, slug],
  );
  console.log("Số phân quyền đã thay đổi", result.rowCount);
} catch (e) {
  console.error("Không cập nhật được quyền", e.code);
  process.exitCode = 1;
} finally {
  await db.end();
}
