import {spawn} from 'node:child_process';
import fs from 'node:fs';
import assert from 'node:assert/strict';
const root=new URL('../',import.meta.url);
const child=spawn(process.execPath,['dist/main.js'],{cwd:new URL('apps/api/',root),env:{...process.env,CATALOG_SOURCE:'local',DATABASE_URL:'',PORT:'3002',HOST:'127.0.0.1'},stdio:['ignore','pipe','pipe']});
let logs='';child.stdout.on('data',b=>logs+=b);child.stderr.on('data',b=>logs+=b);
try {
  let response;
  for(let attempt=0;attempt<40;attempt++) {
    try {response=await fetch('http://127.0.0.1:3002/api/restaurants');break;}catch{await new Promise(r=>setTimeout(r,150));}
  }
  if(!response)throw new Error('Local API did not become available');
  const envelope=await response.json();assert.equal(response.status,200);assert.equal(envelope.data.length,6);
  const snapshot=JSON.parse(fs.readFileSync(new URL('data/catalog.json',root),'utf8'));
  assert.deepEqual(envelope,snapshot);
  const detail=await fetch('http://127.0.0.1:3002/api/restaurants/com').then(r=>r.json());assert.equal(detail.data.id,'com');
  assert.equal((await fetch('http://127.0.0.1:3002/api/restaurants/missing')).status,404);
  const evidence={checkedAt:new Date().toISOString(),passed:true,checks:4,mode:'local',networkDatabaseConfigured:false,restaurants:6,snapshotMatches:true};
  fs.writeFileSync(new URL('output/database/local-api.json',root),JSON.stringify(evidence,null,2));
  console.log('PASS: 4 offline local-snapshot HTTP checks, no database URL configured.');
} finally {child.kill();fs.writeFileSync(new URL('output/database/local-api.log',root),logs);}
