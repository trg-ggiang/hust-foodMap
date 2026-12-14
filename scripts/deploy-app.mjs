import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {createHash} from 'node:crypto';
import pg from 'pg';
import {importRealRestaurants} from './import-real-restaurants.mjs';
const root=new URL('../',import.meta.url);
const env={...parseEnv(fs.readFileSync(new URL('apps/api/.env',root),'utf8')),...process.env};
const client=new pg.Client({connectionString:env.DIRECT_URL,connectionTimeoutMillis:15000,application_name:'foodmap-app-migration'});
try {
 await client.connect();
 await client.query("select pg_advisory_lock(hashtext('hust-foodmap:migrations'))");
 for(const name of ['006_application.sql','007_account_variable_resolution.sql','008_public_activity.sql','009_plan_interval_expiry.sql','010_normalize_3nf.sql','011_normalized_view_function_access.sql','012_restaurant_admin.sql','013_restaurant_listing_imports.sql','014_mvp.sql','015_staff.sql']) {
 const sql=fs.readFileSync(new URL('database/'+name,root),'utf8');const checksum=createHash('sha256').update(sql).digest('hex');
 const prior=(await client.query('select checksum from foodmap_meta.applied_migrations where name=$1',[name])).rows;
 if(prior.length && prior[0].checksum!==checksum)throw Error('Migration checksum mismatch');
 if(!prior.length){await client.query('begin');try {await client.query(sql.replace(/^BEGIN;\s*$/m,'').replace(/^COMMIT;\s*$/m,''));await client.query('insert into foodmap_meta.applied_migrations(name,checksum) values($1,$2)',[name,checksum]);await client.query('commit');}catch(e){await client.query('rollback');throw e;}}
 }
 if(process.argv.includes("--migrations-only")){console.log("Migrations applied");} else {
 const rows=JSON.parse(fs.readFileSync(new URL('data/real-restaurants.json',root),'utf8'));
 await importRealRestaurants(client,rows,root);
 const result=(await client.query('select count(*) from foodmap.api_restaurant_catalog')).rows[0];
 console.log(JSON.stringify({migration:'015_staff.sql',realRestaurants:Number(result.count),imported:rows.length}));
 // Runtime configuration stays private. Enforce database mode; disable illustrative map.
 const path=new URL('apps/api/.env',root);let content=fs.readFileSync(path,'utf8');
 content=/^CATALOG_SOURCE=.*$/m.test(content)?content.replace(/^CATALOG_SOURCE=.*$/m,'CATALOG_SOURCE=database'):content+'\nCATALOG_SOURCE=database\n';fs.writeFileSync(path,content);
 const web=new URL('apps/web/.env.local',root);if(fs.existsSync(web))fs.writeFileSync(web,fs.readFileSync(web,'utf8').replace(/^NEXT_PUBLIC_MAP_OFFLINE=.*$/m,'NEXT_PUBLIC_MAP_OFFLINE=false'));
 }
} catch(e) {console.error(JSON.stringify({failed:true,code:e.code||null,message:String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted]')}));process.exitCode=1;}
finally {await client.end();}
