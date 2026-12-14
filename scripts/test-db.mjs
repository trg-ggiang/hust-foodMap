import fs from "node:fs";
import { PGlite } from "@electric-sql/pglite";
export async function initialize(db) {
  await db.exec(
    "CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE ROLE foodmap_backend;",
  );
  for (const name of [
    "001_phase1.sql",
    "002_catalog.sql",
    "003_restaurant_sources.sql",
    "004_supabase_catalog_security.sql",
    "006_application.sql",
    "007_account_variable_resolution.sql",
    "008_public_activity.sql",
    "009_plan_interval_expiry.sql",
    "010_normalize_3nf.sql",
    "011_normalized_view_function_access.sql",
    "012_restaurant_admin.sql",
    "013_restaurant_listing_imports.sql",
    "014_mvp.sql",
    "015_staff.sql",
  ]) {
    await db.exec(
      fs.readFileSync(new URL("../database/" + name, import.meta.url), "utf8"),
    );
    console.log("Applied locally: " + name);
  }
  await db.exec("GRANT foodmap_catalog_reader TO foodmap_backend");
}
export { PGlite };
