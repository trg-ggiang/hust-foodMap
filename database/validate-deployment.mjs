import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
const base = new URL('./',import.meta.url);
let checks = 0;
const query = async (sql, args=[]) => (await db.query(sql,args)).rows;
try {
  for (const name of ['001_phase1.sql','002_catalog.sql','003_restaurant_sources.sql']) await db.exec(fs.readFileSync(new URL(name,base),'utf8'));
  await db.exec("INSERT INTO foodmap.users(email,password_hash,display_name,role) VALUES ('system@foodmap.invalid','!disabled-system-principal','FoodMap seed principal','owner');");
  for (let i=0;i<2;i++) await db.exec(fs.readFileSync(new URL('seed-demo.sql',base),'utf8'));
  await db.exec(fs.readFileSync(new URL('import-restaurant-sources.sql',base),'utf8'));
  await db.exec(fs.readFileSync(new URL('004_supabase_catalog_security.sql',base),'utf8'));
  await db.exec(fs.readFileSync(new URL('005_reader_role_membership.sql',base),'utf8'));
  const tables = await query("select tablename,rowsecurity from pg_tables where schemaname='foodmap' order by tablename");
  assert.equal(tables.length,25); checks++;
  assert.ok(tables.every(t=>t.rowsecurity)); checks++;
  assert.equal(Number((await query('select count(*) as n from foodmap.restaurant_source_records'))[0].n),4); checks++;
  const catalog = await query('select * from foodmap.api_restaurant_catalog order by public_id');
  assert.equal(catalog.length,6); checks++;
  for (const row of catalog) {
    const r=row.payload;
    assert.equal(r.price, Math.min(...r.menu.map(m=>m.price))); checks++;
    assert.equal(r.maxPrice, Math.max(...r.menu.map(m=>m.price))); checks++;
    assert.equal(r.rating,0); assert.equal(r.reviews,0); assert.equal(r.plans,0); checks++;
    assert.equal(row.data_source,'sample'); assert.equal(r.crowd,null); checks++;
    assert.ok(r.coordinate[0]>100 && r.coordinate[1]<30); checks++;
    assert.ok(!/email|password|token|user_id/.test(JSON.stringify(r))); checks++;
  }
  assert.equal((await query("select * from foodmap.api_restaurant_catalog where public_id=$1",["com' OR true --"])).length,0); checks++;
  assert.equal((await query("select * from foodmap.api_restaurant_catalog where public_id=$1",['com'])).length,1); checks++;
  assert.equal((await query("select has_table_privilege('foodmap_catalog_reader','foodmap.users','SELECT') as allowed"))[0].allowed,false); checks++;
  assert.equal((await query("select has_table_privilege('foodmap_catalog_reader','foodmap.auth_sessions','SELECT') as allowed"))[0].allowed,false); checks++;
  assert.equal((await query("select has_table_privilege('foodmap_catalog_reader','foodmap.reviews','SELECT') as allowed"))[0].allowed,false); checks++;
  assert.equal((await query("select has_table_privilege('foodmap_catalog_reader','foodmap.api_restaurant_catalog','INSERT') as allowed"))[0].allowed,false); checks++;
  await db.exec('SET ROLE foodmap_catalog_reader');
  assert.equal((await query('select * from foodmap.api_restaurant_catalog')).length,6); checks++;
  for (const sql of ['select * from foodmap.users','select * from foodmap.auth_tokens',"insert into foodmap.dish_categories(name) values ('forbidden')"]) {
    await assert.rejects(()=>query(sql),e=>e.code==='42501'); checks++;
  }
  await db.exec('RESET ROLE');
  const metadata = {
    testedAt:new Date().toISOString(), engine:'PGlite disposable PostgreSQL', checks, tables:tables.length,
    columns:await query("select table_name,column_name,data_type,udt_name,is_nullable,column_default,character_maximum_length from information_schema.columns where table_schema='foodmap' order by table_name,ordinal_position"),
    constraints:await query("select c.conname,c.contype,c.conrelid::regclass::text as table_name,pg_get_constraintdef(c.oid) as definition from pg_constraint c join pg_namespace n on n.oid=c.connamespace where n.nspname='foodmap' order by table_name,conname"),
    indexes:await query("select tablename,indexname,indexdef from pg_indexes where schemaname='foodmap' order by tablename,indexname"),
    views:await query("select table_name,view_definition from information_schema.views where table_schema='foodmap' order by table_name"),
    triggers:await query("select event_object_table,trigger_name,event_manipulation,action_statement from information_schema.triggers where trigger_schema='foodmap' order by event_object_table,trigger_name"),
    catalog:catalog.map(r=>({public_id:r.public_id,source:r.data_source,payload:r.payload})),
    results:{allTablesRls:true,readerCatalogOnly:true,privateDataDenied:true,parameterizedId:true,sampleRatingsNotFabricated:true,sourceRecords:4},
  };
  fs.mkdirSync(new URL('../output/database/',base),{recursive:true});
  fs.writeFileSync(new URL('../output/database/local-validation.json',base),JSON.stringify(metadata,null,2));
  console.log(`PASS: ${checks} deployment/security checks; ${tables.length} tables; 6 demo restaurants; 4 provenance records.`);
} catch(e) { console.error('Deployment validation failed:',e.message,e.code||'');process.exitCode=1; }
finally { await db.close(); }
