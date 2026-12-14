const { test } = require('node:test');
const assert = require('node:assert/strict');
const { CatalogRepository } = require('../dist/restaurants/catalog.repository');
function makeRepository(query) {
  const previous=process.env.CATALOG_SOURCE;
  process.env.CATALOG_SOURCE='sample';
  const repository=new CatalogRepository();
  if(previous===undefined) delete process.env.CATALOG_SOURCE; else process.env.CATALOG_SOURCE=previous;
  repository.pool={query,end:async()=>{}};
  return repository;
}
test('Database IDs remain parameter values, including hostile input',async()=>{
  const input="com' OR true --";
  const repository=makeRepository(async(sql,args)=>{
    assert.ok(sql.includes('WHERE c.public_id = $1'));
    assert.ok(!sql.includes(input));
    assert.deepEqual(args,[input]);
    return {rows:[]};
  });
  assert.equal((await repository.load(input)).data.length,0);
});
test('Database errors become 503 without exposing connection details or silently loading fixtures',async()=>{
  const repository=makeRepository(async()=>{throw new Error('password=private-secret postgres://sensitive');});
  await assert.rejects(()=>repository.load(),e=>e.getStatus()===503&&!JSON.stringify(e).includes('private-secret'));
});
test('Catalog provenance cannot label a mixed dataset as verified',async()=>{
  const repository=makeRepository(async()=>({rows:[
    {data_source:'verified',updated_at:new Date('2026-11-01'),payload:{id:'a'}},
    {data_source:'sample',updated_at:new Date('2026-11-02'),payload:{id:'b'}}
  ]}));
  const result=await repository.load();
  assert.equal(result.source,'unverified');
  assert.equal(result.updatedAt,'2026-11-02T00:00:00.000Z');
  assert.deepEqual(result.data.map(r=>r.id),['a','b']);
});
test('Local mode reads a persisted snapshot offline and preserves provenance',async()=>{
  const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'foodmap-local-test-'));
  const previous={source:process.env.CATALOG_SOURCE,dir:process.env.DATA_DIR};
  try {
    process.env.CATALOG_SOURCE='local';process.env.DATA_DIR=dir;
    fs.writeFileSync(path.join(dir,'catalog.json'),JSON.stringify({data:[{id:'a'},{id:'b'}],source:'sample',updatedAt:'2026-11-29T00:00:00Z'}));
    const repository=new CatalogRepository();
    assert.equal(repository.enabled,true);assert.equal(repository.pool,null);
    const result=await repository.load('b');assert.deepEqual(result.data,[{id:'b'}]);assert.equal(result.source,'sample');
    fs.writeFileSync(path.join(dir,'catalog.json'),'invalid-json');
    await assert.rejects(()=>repository.load(),e=>e.getStatus()===503&&!JSON.stringify(e).includes(dir));
    await repository.onModuleDestroy();
  } finally {
    if(previous.source===undefined)delete process.env.CATALOG_SOURCE;else process.env.CATALOG_SOURCE=previous.source;
    if(previous.dir===undefined)delete process.env.DATA_DIR;else process.env.DATA_DIR=previous.dir;
    fs.unlinkSync(path.join(dir,'catalog.json'));fs.rmdirSync(dir);
  }
});
