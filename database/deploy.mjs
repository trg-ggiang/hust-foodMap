// Uses local .env without printing credentials. No DROP/TRUNCATE or destructive reset.
import fs from 'node:fs';
import { createHash, randomBytes } from 'node:crypto';
import { parseEnv } from 'node:util';
import pg from 'pg';
const root = new URL('../',import.meta.url);
const envPath = new URL('apps/api/.env',root);
const env = {...parseEnv(fs.readFileSync(envPath,'utf8')), ...process.env};
const mode = process.argv[2] || '--plan';
if (!['--plan','--apply','--verify','--provision-reader'].includes(mode)) throw new Error('Use --plan | --apply | --verify | --provision-reader');
const client = new pg.Client({connectionString:env.DIRECT_URL||env.DATABASE_URL,connectionTimeoutMillis:12000,application_name:'foodmap-migration'});
const sqlFile = name => fs.readFileSync(new URL(name,import.meta.url),'utf8');
const query = async (sql,args=[]) => (await client.query(sql,args)).rows;
const exists = async name => (await query('select to_regclass($1) as name',[name]))[0].name !== null;
const output = new URL('output/database/',root);
fs.mkdirSync(output,{recursive:true});
const stripTransaction = sql => sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,'');
const migrations=['001_phase1.sql','002_catalog.sql','003_restaurant_sources.sql','004_supabase_catalog_security.sql','005_reader_role_membership.sql'];
async function verify() {
  const tables=await query("select tablename,rowsecurity from pg_tables where schemaname='foodmap' order by tablename");
  const expected=(await exists('foodmap.restaurant_opening_intervals'))?30:(await exists('foodmap.crowd_reports'))?26:25;
  if(tables.length!==expected||tables.some(t=>!t.rowsecurity)) throw new Error('Unexpected table count or a foodmap table without RLS');
  const counts=await query('select (select count(*) from foodmap.restaurants) as restaurants,(select count(*) from foodmap.dishes) as dishes,(select count(*) from foodmap.restaurant_source_records) as source_records,(select count(*) from foodmap.api_restaurant_catalog) as public_catalog');
  await client.query('begin');
  try {
    await client.query('set local role foodmap_catalog_reader');
    await query('select public_id,payload from foodmap.api_restaurant_catalog limit 1');
    const permissions=await query("select has_table_privilege(current_user,'foodmap.users','select') as users,has_table_privilege(current_user,'foodmap.auth_tokens','select') as tokens,has_table_privilege(current_user,'foodmap.restaurants','insert') as writes");
    if(Object.values(permissions[0]).some(Boolean)) throw new Error('Reader has excessive privileges');
  } finally { await client.query('rollback'); }
  const evidence={verifiedAt:new Date().toISOString(),target:new URL(env.DIRECT_URL||env.DATABASE_URL).hostname,tables,counts:counts[0],migrations:await query('select name,checksum,applied_at from foodmap_meta.applied_migrations order by name'),readerPrivacyVerified:true};
  fs.writeFileSync(new URL('supabase-deployment.json',output),JSON.stringify(evidence,null,2));
  console.log(JSON.stringify({verified:true,tables:tables.length,counts:counts[0],readerPrivacyVerified:true}));
}
try {
  await client.connect();
  if(mode==='--plan') {
    console.log(JSON.stringify({connected:true,mode,tables:await query("select table_schema,table_name from information_schema.tables where table_schema in ('foodmap','foodmap_meta') and table_type='BASE TABLE' order by 1,2"),migrations}));
  } else if(mode==='--apply') {
    await query("select pg_advisory_lock(hashtext('hust-foodmap:migrations'))");
    try {
      if(await exists('foodmap.users') && !await exists('foodmap_meta.applied_migrations')) throw new Error('Existing application schema has no migration ledger; inspect and reconcile before adoption.');
      if(!await exists('foodmap.users')) {
        const prior=await query("select tablename from pg_tables where schemaname='foodmap' and tablename<>'restaurant_source_records'");
        if(prior.length) throw new Error('Unrecognized existing foodmap tables; refusing a fresh installation into this schema.');
      }
      await client.query("create schema if not exists foodmap_meta; revoke all on schema foodmap_meta from public; create table if not exists foodmap_meta.applied_migrations(name text primary key,checksum text not null,applied_at timestamptz not null default now()); revoke all on foodmap_meta.applied_migrations from public;");
      for(const name of migrations) {
        const original=sqlFile(name), checksum=createHash('sha256').update(original).digest('hex');
        const applied=await query('select checksum from foodmap_meta.applied_migrations where name=$1',[name]);
        if(applied.length) { if(applied[0].checksum!==checksum) throw new Error('Migration checksum changed: '+name); console.log('Already applied: '+name);continue; }
        let sql=stripTransaction(original);
        if(name==='001_phase1.sql') {
          if(await exists('foodmap.users')) throw new Error('Existing application schema has no migration ledger. Compare/export it before adoption; refusing to overwrite.');
          // Preserve the independently imported provenance table, if it exists.
          sql=sql.replace('CREATE SCHEMA foodmap;','CREATE SCHEMA IF NOT EXISTS foodmap;');
        }
        if(name==='003_restaurant_sources.sql' && await exists('foodmap.restaurant_source_records')) {
          const columns=await query("select column_name,data_type from information_schema.columns where table_schema='foodmap' and table_name='restaurant_source_records'");
          const expected={source_url:'text',restaurant_name:'text',published_address:'text',observed_on:'date',listing_price_min_vnd:'integer',listing_price_max_vnd:'integer',published_hours:'text'};
          if(columns.length!==7||Object.entries(expected).some(([k,v])=>!columns.some(c=>c.column_name===k&&c.data_type===v))) throw new Error('Existing provenance table differs from migration003; manual reconciliation required');
          const constraints=await query("select contype,pg_get_constraintdef(oid) as definition from pg_constraint where conrelid='foodmap.restaurant_source_records'::regclass");
          const norm=s=>s.toLowerCase().replace(/::text/g,'').replace(/[\s()]/g,'');
          const required=["source_url~~'https://%'","btrim(restaurant_name)<>''","btrim(published_address)<>''","listing_price_min_vnd>=0","listing_price_max_vnd>=listing_price_min_vnd","listing_price_min_vndisnull=listing_price_max_vndisnull"];
          if(!constraints.some(c=>c.contype==='p'&&c.definition==='PRIMARY KEY (source_url)')||required.some(fragment=>!constraints.some(c=>c.contype==='c'&&norm(c.definition).includes(norm(fragment))))) throw new Error('Existing provenance constraints require review');
          sql=''; console.log('Validated and preserved existing provenance table');
        }
        await client.query('begin');
        try { if(sql.trim()) await client.query(sql); await client.query('insert into foodmap_meta.applied_migrations(name,checksum) values($1,$2)',[name,checksum]);await client.query('commit'); }
        catch(e){await client.query('rollback');throw e;}
        console.log('Applied: '+name);
      }
      // A non-login seed principal, never a usable account credential.
      if(!(await query("select id from foodmap.users where role='owner'")).length) await query("insert into foodmap.users(email,password_hash,display_name,role) values('system@foodmap.invalid','!disabled-system-principal','FoodMap technical seed owner','owner')");
      if(!(await query('select 1 from foodmap.restaurants limit 1')).length) {
        await client.query(sqlFile('seed-demo.sql'));
        await client.query(sqlFile('import-restaurant-sources.sql'));
      }
      await verify();
    } finally { await query("select pg_advisory_unlock(hashtext('hust-foodmap:migrations'))"); }
  } else if(mode==='--verify') await verify();
  else {
    await verify();
    if((await query("select 1 from pg_roles where rolname='foodmap_backend'")).length) throw new Error('foodmap_backend already exists; refusing to rotate its credential automatically');
    const password=randomBytes(32).toString('hex');
    await client.query('begin');
    try {
      await client.query(`CREATE ROLE foodmap_backend LOGIN PASSWORD ${client.escapeLiteral(password)} NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION INHERIT CONNECTION LIMIT 10`);
      await client.query('GRANT foodmap_catalog_reader TO foodmap_backend');
      await client.query("ALTER ROLE foodmap_backend SET statement_timeout='8s'");
      await client.query('commit');
    } catch(e) {await client.query('rollback');throw e;}
    const url=new URL(env.DATABASE_URL||env.DIRECT_URL);
    const priorUser=decodeURIComponent(url.username);
    url.username=priorUser.includes('.') ? 'foodmap_backend.'+priorUser.split('.').slice(1).join('.') : 'foodmap_backend';
    url.password=password;
    const runtime=new pg.Client({connectionString:url.toString(),connectionTimeoutMillis:12000});
    try {
      await runtime.connect();
      await runtime.query('select public_id from foodmap.api_restaurant_catalog limit 1');
      const rights=(await runtime.query("select has_table_privilege(current_user,'foodmap.users','select') as private_read")).rows[0];
      if(rights.private_read) throw new Error('Runtime login unexpectedly reads private users');
    } finally {await runtime.end().catch(()=>{});}
    // Retain DIRECT_URL solely for migration; application uses restricted login.
    const old=fs.readFileSync(envPath,'utf8');
    const replacement='DATABASE_URL='+url.toString();
    fs.writeFileSync(envPath,/^DATABASE_URL=.*$/m.test(old)?old.replace(/^DATABASE_URL=.*$/m,replacement):old+'\n'+replacement+'\n');
    console.log('Restricted backend login created; DATABASE_URL saved locally without displaying it. DIRECT_URL remains migration-only.');
  }
} catch(e) {
  console.error(JSON.stringify({success:false,code:e.code||null,message:String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]')}));process.exitCode=1;
} finally {await client.end().catch(()=>{});}
