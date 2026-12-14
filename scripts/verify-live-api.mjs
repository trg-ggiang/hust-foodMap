import assert from 'node:assert/strict';
const base='http://127.0.0.1:'+(process.env.PORT || 3000)+'/api/restaurants';
const get=async suffix=>{const r=await fetch(base+suffix);return {status:r.status,body:await r.json()};};
const all=await get('');
assert.equal(all.status,200);
assert.notEqual(all.body.source,'sample');
assert.ok(all.body.data.length>=8);
for(const row of all.body.data){
 assert.ok(row.id && row.name && row.image && row.address);
 assert.ok('phone' in row && 'crowdAt' in row);
 if(row.crowd)assert.ok(Date.parse(row.crowdAt));
}
const first=all.body.data[0];
assert.equal((await get('/'+first.id)).body.data.id,first.id);
assert.ok(Array.isArray((await get('/'+first.id+'/reviews')).body.data));
assert.equal((await get('/missing')).status,404);
assert.equal((await get('?unknown=x')).status,400);
assert.equal((await get('?maxPrice=-1')).status,400);
console.log('PASS: live catalog, details, reviews, metadata and validation',all.body.data.length);
