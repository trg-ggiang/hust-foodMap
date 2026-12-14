import fs from 'node:fs';
import { parseEnv } from 'node:util';
import pg from 'pg';
const env = parseEnv(fs.readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8'));
const client = new pg.Client({ connectionString: env.DIRECT_URL || env.DATABASE_URL, connectionTimeoutMillis: 12000 });
try {
  await client.connect();
  const q = async sql => (await client.query(sql)).rows;
  const result = {
    inspectedAt: new Date().toISOString(),
    version: await q('select version(), current_database() as database'),
    tables: await q("select table_schema,table_name from information_schema.tables where table_schema in ('foodmap','public') and table_type='BASE TABLE' order by 1,2"),
    columns: await q("select table_name,column_name,data_type,is_nullable from information_schema.columns where table_schema='foodmap' order by table_name,ordinal_position"),
    rls: await q("select c.relname,c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='foodmap' and c.relkind='r' order by 1"),
  };
  fs.mkdirSync(new URL('../output/database/',import.meta.url),{recursive:true});
  fs.writeFileSync(new URL('../output/database/before-deployment.json',import.meta.url),JSON.stringify(result,null,2));
  console.log(JSON.stringify({connected:true,version:result.version[0].version,tables:result.tables,rls:result.rls}));
} catch(e) { console.error(JSON.stringify({connected:false,code:e.code,message:String(e.message).replace(/postgres(?:ql)?:\/\/[^\s]+/g,'[redacted connection]')})); process.exitCode=1; }
finally { await client.end().catch(()=>{}); }
