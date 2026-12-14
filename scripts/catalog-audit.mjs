import pg from "pg";
import { mkdir, writeFile } from "node:fs/promises";
if (!process.env.DIRECT_URL) throw Error("DIRECT_URL required");
const db = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  connectionTimeoutMillis: 12000,
});
try {
  await db.connect();
  await db.query("BEGIN READ ONLY");
  const { rows: sources } = await db.query(`
 SELECT i.row_number, s.restaurant_name, s.published_address,s.source_url,
 i.food_description, octet_length(i.photo_jpeg)>3 AS has_photo,
 s.restaurant_id IS NOT NULL AS linked
 FROM foodmap.restaurant_source_records s
 LEFT JOIN foodmap.restaurant_listing_imports i ON i.map_url=s.source_url
 WHERE i.map_url IS NOT NULL OR s.restaurant_id IS NULL
 ORDER BY i.batch_key,i.row_number,s.restaurant_name`);
  const { rows: venues } = await db.query(`
 SELECT c.public_id,c.payload->>'name' AS name,c.payload->>'address' AS address,
 p.phone,c.payload->'hours' AS hours,c.payload->'priceKnown' AS price_known
 FROM foodmap.api_restaurant_catalog c LEFT JOIN foodmap.public_contacts p USING(public_id)
 ORDER BY c.public_id`);
  await db.query("ROLLBACK");
  await mkdir("output", { recursive: true });
  await writeFile(
    "output/catalog-audit.json",
    JSON.stringify({ checkedAt: new Date(), venues, sources }, null, 2),
  );
  console.log({
    venues: venues.length,
    missingPhone: venues.filter((v) => !v.phone).length,
    missingHours: venues.filter((v) => !v.hours?.length).length,
    missingPrice: venues.filter((v) => !v.price_known).length,
    photos: sources.filter((s) => s.has_photo).length,
    pending: sources.filter((s) => !s.linked).length,
  });
} finally {
  await db.end();
}
