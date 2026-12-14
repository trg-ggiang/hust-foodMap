// Export public catalog facts only. No accounts, sessions or private activity.
import fs from 'node:fs';
import {parseEnv} from 'node:util';
import pg from 'pg';
const root=new URL('../',import.meta.url),data=new URL('data/',root);
const env=parseEnv(fs.readFileSync(new URL('apps/api/.env',root),'utf8'));
const client=new pg.Client({connectionString:env.DATABASE_URL,connectionTimeoutMillis:12000});
try {
 await client.connect();
 const rows=(await client.query(`SELECT c.data_source,c.updated_at,c.payload || jsonb_build_object('crowd',crowd.level) payload FROM foodmap.api_restaurant_catalog c LEFT JOIN foodmap.public_crowd crowd ON crowd.public_id=c.public_id ORDER BY c.public_id`)).rows;
 const envelope={data:rows.map(r=>r.payload),source:'unverified',updatedAt:new Date().toISOString()};
 fs.writeFileSync(new URL('catalog.json',data),JSON.stringify(envelope,null,2));
 const sources=JSON.parse(fs.readFileSync(new URL('real-restaurants.json',data),'utf8'));
 fs.writeFileSync(new URL('source-records.json',data),JSON.stringify(sources.map(({sourceUrl,name,address,observedAt,imageSource})=>({sourceUrl,name,address,observedAt,imageSource})),null,2));
 const manifest={exportedAt:envelope.updatedAt,source:'public-listings',restaurants:rows.length,privateUserDataExported:false,files:['catalog.json','real-restaurants.json','source-records.json'],historicalDemoArtifacts:['foodmap-fresh-install.sql','foodmap-local-postgres.tar.gz'],databaseMigrations:9};
 fs.writeFileSync(new URL('manifest.json',data),JSON.stringify(manifest,null,2));
 console.log(JSON.stringify({exported:true,restaurants:rows.length,privateUserDataExported:false}));
} catch(e) {console.error(JSON.stringify({failed:true,code:e.code||null}));process.exitCode=1;}
finally{await client.end();}
