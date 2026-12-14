import fs from 'node:fs';
import assert from 'node:assert/strict';
import {parseEnv} from 'node:util';
import {createHash} from 'node:crypto';
import pg from 'pg';
const root=new URL('../',import.meta.url),name='010_normalize_3nf.sql';
const env=parseEnv(fs.readFileSync(new URL('apps/api/.env',root),'utf8'));
const client=new pg.Client({connectionString:env.DIRECT_URL,connectionTimeoutMillis:15000});
const apply=process.argv.includes('--apply');
try {
 await client.connect();
 await client.query("select pg_advisory_lock(hashtext('hust-foodmap:migrations'))");
 const sql=fs.readFileSync(new URL('database/'+name,root),'utf8'),checksum=createHash('sha256').update(sql).digest('hex');
 const prior=(await client.query('select checksum from foodmap_meta.applied_migrations where name=$1',[name])).rows[0];
 if(prior){assert.equal(prior.checksum,checksum);console.log('Already applied: '+name);}
 else {
  await client.query('BEGIN');
  await client.query("SET LOCAL lock_timeout='10s'; SET LOCAL statement_timeout='60s'");
  const tables=(await client.query("select tablename from pg_tables where schemaname='foodmap' order by 1")).rows;
  const counts={};for(const t of tables)counts[t.tablename]=(await client.query(`select count(*)::int n from foodmap.${client.escapeIdentifier(t.tablename)}`)).rows[0].n;
  const catalog=async()=>(await client.query("select public_id,payload->'hours' hours,payload->'categories' categories,payload->'price' price,payload->'maxPrice' max_price,payload->'sourceCheckedAt' checked_at from foodmap.api_restaurant_catalog order by public_id")).rows;
  const before=await catalog();
  const expiries=(await client.query('select id,expires_at from foodmap.visit_plans order by id')).rows;
  await client.query(sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,''));
  const accessName='011_normalized_view_function_access.sql';
  const accessSql=fs.readFileSync(new URL('database/'+accessName,root),'utf8');
  await client.query(accessSql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,''));
  assert.deepEqual(await catalog(),before,'Public catalog changed during normalization');
  for(const [table,n] of Object.entries(counts))assert.equal((await client.query(`select count(*)::int n from foodmap.${client.escapeIdentifier(table)}`)).rows[0].n,n,'Row loss: '+table);
  assert.deepEqual((await client.query('select id,foodmap.plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot) expires_at from foodmap.visit_plans order by id')).rows,expiries,'Historical expiry changed');
  const rls=(await client.query("select count(*)::int n,bool_and(rowsecurity) protected from pg_tables where schemaname='foodmap'")).rows[0];
  assert.equal(rls.n,30);assert.equal(rls.protected,true);
  assert.equal((await client.query("select has_table_privilege('foodmap_backend','foodmap.restaurant_opening_intervals','select') allowed")).rows[0].allowed,false);
  await client.query('SET LOCAL ROLE foodmap_catalog_reader');
  assert.equal((await client.query('select public_id,payload from foodmap.api_restaurant_catalog')).rows.length,before.length);
  assert.equal((await client.query('select count(*)::int n from foodmap.api_restaurant_catalog')).rows[0].n,before.length);
  assert.equal((await client.query("select has_table_privilege(current_user,'foodmap.restaurant_opening_intervals','select') allowed")).rows[0].allowed,false);
  await client.query('RESET ROLE');
  if(apply)await client.query('insert into foodmap_meta.applied_migrations(name,checksum) values($1,$2)',[name,checksum]);
  if(apply)await client.query('insert into foodmap_meta.applied_migrations(name,checksum) values($1,$2)',[accessName,createHash('sha256').update(accessSql).digest('hex')]);
  await client.query(apply?'COMMIT':'ROLLBACK');
  const evidence={checkedAt:new Date().toISOString(),migration:name,applied:apply,checksum,originalTableCounts:counts,catalogPreserved:before.length,historicalExpiriesPreserved:expiries.length,tables:rls.n,allRls:rls.protected,restrictedRuntimeVerified:true};
  fs.mkdirSync(new URL('output/database/',root),{recursive:true});
  fs.writeFileSync(new URL(`output/database/normalization-${apply?'deployment':'preview'}.json`,root),JSON.stringify(evidence,null,2));
  console.log(JSON.stringify(evidence));
 }
}catch(e){await client.query('ROLLBACK').catch(()=>{});console.error(JSON.stringify({failed:true,code:e.code??null,message:String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted]')}));process.exitCode=1;}
finally {await client.end().catch(()=>{});}
