import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { PGlite } from '@electric-sql/pglite';
const require=createRequire(import.meta.url);
process.env.CATALOG_SOURCE='sample';
require('reflect-metadata');
const {createApp}=require('../apps/api/dist/create-app.js');
const {CatalogRepository}=require('../apps/api/dist/restaurants/catalog.repository.js');
const db=new PGlite(); let app; let checks=0;
try {
  for(const name of ['001_phase1.sql','002_catalog.sql','003_restaurant_sources.sql','004_supabase_catalog_security.sql','005_reader_role_membership.sql']) await db.exec(fs.readFileSync(new URL(name,import.meta.url),'utf8'));
  await db.exec("insert into foodmap.users(email,password_hash,display_name,role) values('integration@foodmap.invalid','!disabled','Integration owner','owner')");
  await db.exec(fs.readFileSync(new URL('seed-demo.sql',import.meta.url),'utf8'));
  app=await createApp();app.useLogger(false);
  // Executes repository SQL against real disposable PostgreSQL. This tests SQL,
  // mapping, DI, controller and HTTP; it does not test Supabase network transport.
  app.get(CatalogRepository).pool={query:(sql,args)=>db.query(sql,args),end:async()=>{}};
  await app.listen(0,'127.0.0.1');const base=await app.getUrl();
  const get=async route=>{const response=await fetch(base+'/api/restaurants'+route);return {status:response.status,body:await response.json()};};
  const all=await get(''); assert.equal(all.status,200); assert.equal(all.body.data.length,6);checks++;
  assert.equal(all.body.source,'sample');assert.ok(all.body.updatedAt);checks++;
  assert.ok(all.body.data.every(r=>r.rating===0&&r.reviews===0&&r.plans===0));checks++;
  const search=await get('?q=co%20hanh');assert.deepEqual(search.body.data.map(r=>r.id),['bun']);checks++;
  const rice=await get('?'+new URLSearchParams({category:'Cơm'}));assert.deepEqual(rice.body.data.map(r=>r.id).sort(),['chay','com']);checks++;
  const cheap=await get('?maxPrice=25000');assert.deepEqual(cheap.body.data.map(r=>r.id).sort(),['banh','cafe','chay']);checks++;
  const one=await get('/com');assert.equal(one.body.data.id,'com');assert.equal(one.body.source,'sample');checks++;
  assert.equal((await get('/missing')).status,404);checks++;
  assert.equal((await get('/'+encodeURIComponent("com' OR true --"))).status,404);checks++;
  assert.equal((await get('?unknown=x')).status,400);checks++;
  assert.equal((await get('?maxPrice=-1')).status,400);checks++;
  app.get(CatalogRepository).pool.query=async()=>{throw new Error('private database credential');};
  const failure=await get('');assert.equal(failure.status,503);assert.ok(!JSON.stringify(failure.body).includes('credential'));checks++;
  fs.mkdirSync(new URL('../output/database/',import.meta.url),{recursive:true});
  fs.writeFileSync(new URL('../output/database/api-integration.json',import.meta.url),JSON.stringify({testedAt:new Date().toISOString(),checks,passed:true,engine:'NestJS HTTP + repository SQL + disposable PGlite',cloudTransportTested:false},null,2));
  console.log(`PASS: ${checks} PostgreSQL-backed HTTP integration checks (local disposable engine).`);
} catch(e) {console.error('API integration failed:',e.message,e.code||'');process.exitCode=1;}
finally {await app?.close();await db.close();}
