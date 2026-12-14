import fs from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';
const env = parseEnv(fs.readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8'));
const client = new pg.Client({ connectionString: env.DIRECT_URL, connectionTimeoutMillis: 15000 });
try {
  await client.connect();
  await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const q = async sql => (await client.query(sql)).rows;
  const result = {
    inspectedAt: new Date().toISOString(),
    tables: await q("SELECT c.relname AS name,c.relrowsecurity AS rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='foodmap' AND c.relkind='r' ORDER BY 1"),
    columns: await q("SELECT table_name,column_name,data_type,is_nullable,column_default FROM information_schema.columns WHERE table_schema='foodmap' ORDER BY table_name,ordinal_position"),
    constraints: await q("SELECT c.relname AS table_name,p.conname,p.contype,pg_get_constraintdef(p.oid) AS definition FROM pg_constraint p JOIN pg_class c ON c.oid=p.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='foodmap' ORDER BY 1,2"),
    indexes: await q("SELECT tablename,indexname,indexdef FROM pg_indexes WHERE schemaname='foodmap' ORDER BY 1,2"),
    views: await q("SELECT viewname,definition FROM pg_views WHERE schemaname='foodmap' ORDER BY 1"),
    triggers: await q("SELECT c.relname AS table_name,t.tgname,pg_get_triggerdef(t.oid) AS definition,pg_get_functiondef(t.tgfoid) AS function_definition FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='foodmap' AND NOT t.tgisinternal ORDER BY 1,2"),
    checks: await q(`SELECT
      (SELECT count(*) FROM foodmap.restaurants) restaurants,
      (SELECT count(*) FROM foodmap.restaurant_opening_intervals) opening_intervals,
      (SELECT count(*) FROM foodmap.restaurant_food_groups) restaurant_food_groups,
      (SELECT count(*) FROM foodmap.restaurants r WHERE source_url IS NOT NULL AND NOT EXISTS(SELECT 1 FROM foodmap.restaurant_source_records s WHERE s.source_url=r.source_url)) missing_source_records,
      (SELECT count(*) FROM foodmap.favorite_dishes f JOIN foodmap.favorite_restaurants p ON p.id=f.favorite_id JOIN foodmap.dishes d ON d.id=f.dish_id WHERE p.restaurant_id<>d.restaurant_id) favorite_restaurant_mismatches,
      (SELECT count(*) FROM information_schema.columns WHERE table_schema='foodmap' AND ((table_name='visit_plans' AND column_name='expires_at') OR (table_name='favorite_dishes' AND column_name='restaurant_id') OR (table_name='review_reconsideration_requests' AND column_name='requested_by') OR (table_name='restaurants' AND column_name IN ('opening_intervals','food_groups','opening_time','closing_time','published_price_min','published_price_max','source_checked_at')))) obsolete_columns,
      (SELECT count(*) FROM foodmap.api_restaurant_catalog) public_restaurants`),
  };
  await client.query('ROLLBACK');
  fs.mkdirSync(new URL('../output/database/',import.meta.url),{recursive:true});
  fs.writeFileSync(new URL('../output/database/normalization-audit.json',import.meta.url),JSON.stringify(result,null,2));
  console.log(JSON.stringify({tables:result.tables,views:result.views.map(v=>v.viewname),checks:result.checks}));
} catch(e) { console.error(JSON.stringify({failed:true,code:e.code ?? 'LOCAL_ERROR'})); process.exitCode=1; }
finally { await client.end().catch(()=>{}); }
