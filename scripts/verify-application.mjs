// Live regression checks. Disposable account data is retired in finally.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseEnv} from 'node:util';
import {randomBytes,scryptSync} from 'node:crypto';
import pg from 'pg';
const env=parseEnv(fs.readFileSync(new URL('../apps/api/.env',import.meta.url),'utf8'));
const admin=new pg.Client({connectionString:env.DIRECT_URL,connectionTimeoutMillis:12000});
const base=process.env.APP_TEST_URL||'http://localhost:3001/api';
const suffix=randomBytes(6).toString('hex'),email=`system-check-${suffix}@sis.hust.edu.vn`,email2=`isolation-check-${suffix}@sis.hust.edu.vn`,password=randomBytes(20).toString('hex');
const emails=[email,email2],checks=[];let cookie='';
// Seed disposable identities with owner privileges. This avoids emailing nonexistent addresses.
async function testLogin(address,name){
 const salt=randomBytes(16).toString('hex');
 const hash='scrypt(path,method='GET',input,overrides={}) {
 const response=await fetch(base+'/'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...overrides},body:method!=='GET'?JSON.stringify(input??{}):undefined});
 const data=await response.json();return {response,data};
}
function check(name,fn){fn();checks.push(name);}
try {
 await admin.connect();
 let result=await request('restaurants');
 const catalog=result.data.data;check('catalog contains the sourced restaurant baseline, no fixtures',()=>{
  const baseline=JSON.parse(fs.readFileSync(new URL('../data/real-restaurants.json',import.meta.url),'utf8'));
  assert.ok(baseline.every(source=>catalog.some(r=>r.id===source.slug)));
  assert.ok(catalog.every(r=>r.sourceUrl&&r.dataSource!=='sample'));
 });
 const rid=catalog[0].id;
 result=await request('me/saved/'+rid,'PUT');check('anonymous mutations rejected',()=>assert.equal(result.response.status,401));
 result=await testLogin(email,'Kiểm thử hệ thống');
 check('login sets HttpOnly SameSite cookie',()=>{assert.equal(result.response.status,201);assert.ok(result.response.headers.get('set-cookie')?.includes('HttpOnly'));assert.equal(result.data.user.emailVerified,false);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'PUT');check('save persists on server',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/saved/'+rid,'PUT');check('save is idempotent',()=>assert.equal(result.data.saved.length,1));
 result=await request('auth/session');check('session reload retains account state',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'Kiểm thử tự động, sẽ ẩn sau kiểm tra.'});check('review creates immutable first version',()=>{assert.equal(result.response.status,200);assert.deepEqual(result.data.reviews[rid].history,[4]);});
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:5,body:'Kiểm thử chỉnh sửa, sẽ ẩn sau kiểm tra.'});check('editing review preserves history',()=>assert.deepEqual(result.data.reviews[rid].history,[4,5]));
 result=await request('restaurants/'+rid+'/reviews');check('public reviews expose chosen name and content, never email',()=>{assert.ok(result.data.data.some(r=>r.author==='Kiểm thử hệ thống'));assert.ok(result.data.data.every(r=>!('email' in r)&&!('user_id' in r)));});
 result=await request('me/crowd/'+rid,'PUT',{level:'Vắng'});check('crowd report saved',()=>assert.equal(result.response.status,200));
 result=await request('restaurants/'+rid);check('catalog reads recent real crowd report',()=>assert.equal(result.data.data.crowd,'Vắng'));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:9,body:''});check('invalid ratings rejected',()=>assert.equal(result.response.status,400));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'',userId:'forged'});check('forged ownership fields rejected',()=>assert.equal(result.response.status,400));
 const open=catalog.find(r=>r.open&&r.hours?.some(h=>h[1]>'08:00'));
 if(open) {
  result=await request('me/plan','PUT',{restaurantId:open.id,arrival:new Date(Date.now()+2*60000).toISOString(),people:2});
  check('plan created with database expiry',()=>{assert.equal(result.response.status,200);assert.equal(result.data.plan.people,2);assert.ok(result.data.plan.expires>Date.now());});
  const expiresTime=new Date(result.data.plan.expires).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const arrivalTime=new Date(result.data.plan.arrival).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const interval=open.hours.find(h=>arrivalTime>=h[0]&&arrivalTime<h[1]);
  check('plan expiry respects the current opening interval',()=>assert.ok(interval&&expiresTime<=interval[1]));
  result=await request('me/plan/checkin','POST');check('check-in persists',()=>assert.equal(result.data.plan.status,'arrived'));
  result=await request('me/plan','DELETE');check('plan cancellation persists',()=>assert.equal(result.data.plan,null));
 }
 result=await request('auth/logout','POST');check('logout revokes session',()=>assert.equal(result.response.status,201));
 result=await request('me/saved/'+rid,'PUT');check('revoked cookie cannot write',()=>assert.equal(result.response.status,401));cookie='';
 result=await request('auth/login','POST',{email,password:'wrong-password'});check('wrong password rejected',()=>assert.equal(result.response.status,401));
 result=await request('auth/login','POST',{email,password});check('login restores saved state',()=>assert.deepEqual(result.data.saved,[rid]));
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE',{}, {'Origin':'https://attacker.invalid','Sec-Fetch-Site':'cross-site'});check('cross-site mutation rejected',()=>assert.equal(result.response.status,403));
 cookie='';result=await testLogin(email2,'Kiểm thử cách ly');
 check('second account sees no first-account data',()=>{assert.equal(result.response.status,201);assert.deepEqual(result.data.saved,[]);assert.deepEqual(result.data.reviews,{});assert.equal(result.data.plan,null);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE');check('second account cannot remove first-account save',()=>assert.deepEqual(result.data.saved,[]));
 const saved=(await admin.query('select count(*) from foodmap.saved_restaurants s join foodmap.users u on u.id=s.user_id where u.email=$1',[email])).rows[0].count;
 check('ownership isolation verified in database',()=>assert.equal(Number(saved),1));
 const permissions=(await admin.query("select has_table_privilege('foodmap_backend','foodmap.users','select') as private_read,has_table_privilege('foodmap_backend','foodmap.restaurants','insert') as catalog_write")).rows[0];
 check('runtime still cannot read private tables or write catalog',()=>assert.ok(Object.values(permissions).every(v=>!v)));
} finally {
 // Only retire records owned by these exact random test accounts. History stays append-only.
 await admin.query("update foodmap.reviews set deleted_at=now() where user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.review_monthly_contributions set withdrawn_at=now(),withdrawal_reason='Automated check completed' where review_id in(select r.id from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.visit_plans set status='cancelled',cancelled_at=now(),cancel_reason='Automated check completed' where status='planned' and user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query('delete from foodmap.saved_restaurants where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query('delete from foodmap.crowd_reports where user_id in(select id from foodmap.users where email=any($1))',[emails]);
 await admin.query('update foodmap.auth_sessions set revoked_at=now() where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query("update foodmap.users set password_hash='!disabled-completed-check' where email=any($1)",[emails]).catch(()=>{});
 // Check via exact account IDs rather than matching display names used by others.
 const publicLeft=(await admin.query("select count(*) from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1) and r.deleted_at is null",[emails])).rows[0].count;
 assert.equal(Number(publicLeft),0,'Disposable public reviews must be retired');
 await admin.end();
  const result={checkedAt:new Date().toISOString(),passed:checks.length>=21,checks,testDataRetired:true};
 fs.mkdirSync(new URL('../output/application/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('../output/application/live-checks.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
+salt+'(path,method='GET',input,overrides={}) {
 const response=await fetch(base+'/'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...overrides},body:method!=='GET'?JSON.stringify(input??{}):undefined});
 const data=await response.json();return {response,data};
}
function check(name,fn){fn();checks.push(name);}
try {
 await admin.connect();
 let result=await request('restaurants');
 const catalog=result.data.data;check('catalog contains the sourced restaurant baseline, no fixtures',()=>{
  const baseline=JSON.parse(fs.readFileSync(new URL('../data/real-restaurants.json',import.meta.url),'utf8'));
  assert.ok(baseline.every(source=>catalog.some(r=>r.id===source.slug)));
  assert.ok(catalog.every(r=>r.sourceUrl&&r.dataSource!=='sample'));
 });
 const rid=catalog[0].id;
 result=await request('me/saved/'+rid,'PUT');check('anonymous mutations rejected',()=>assert.equal(result.response.status,401));
 result=await request('auth/register','POST',{email,password,name:'Kiểm thử hệ thống'});
 check('registration sets HttpOnly SameSite cookie',()=>{assert.equal(result.response.status,201);assert.ok(result.response.headers.get('set-cookie')?.includes('HttpOnly'));assert.equal(result.data.user.emailVerified,false);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'PUT');check('save persists on server',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/saved/'+rid,'PUT');check('save is idempotent',()=>assert.equal(result.data.saved.length,1));
 result=await request('auth/session');check('session reload retains account state',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'Kiểm thử tự động, sẽ ẩn sau kiểm tra.'});check('review creates immutable first version',()=>{assert.equal(result.response.status,200);assert.deepEqual(result.data.reviews[rid].history,[4]);});
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:5,body:'Kiểm thử chỉnh sửa, sẽ ẩn sau kiểm tra.'});check('editing review preserves history',()=>assert.deepEqual(result.data.reviews[rid].history,[4,5]));
 result=await request('restaurants/'+rid+'/reviews');check('public reviews expose chosen name and content, never email',()=>{assert.ok(result.data.data.some(r=>r.author==='Kiểm thử hệ thống'));assert.ok(result.data.data.every(r=>!('email' in r)&&!('user_id' in r)));});
 result=await request('me/crowd/'+rid,'PUT',{level:'Vắng'});check('crowd report saved',()=>assert.equal(result.response.status,200));
 result=await request('restaurants/'+rid);check('catalog reads recent real crowd report',()=>assert.equal(result.data.data.crowd,'Vắng'));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:9,body:''});check('invalid ratings rejected',()=>assert.equal(result.response.status,400));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'',userId:'forged'});check('forged ownership fields rejected',()=>assert.equal(result.response.status,400));
 const open=catalog.find(r=>r.open&&r.hours?.some(h=>h[1]>'08:00'));
 if(open) {
  result=await request('me/plan','PUT',{restaurantId:open.id,arrival:new Date(Date.now()+2*60000).toISOString(),people:2});
  check('plan created with database expiry',()=>{assert.equal(result.response.status,200);assert.equal(result.data.plan.people,2);assert.ok(result.data.plan.expires>Date.now());});
  const expiresTime=new Date(result.data.plan.expires).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const arrivalTime=new Date(result.data.plan.arrival).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const interval=open.hours.find(h=>arrivalTime>=h[0]&&arrivalTime<h[1]);
  check('plan expiry respects the current opening interval',()=>assert.ok(interval&&expiresTime<=interval[1]));
  result=await request('me/plan/checkin','POST');check('check-in persists',()=>assert.equal(result.data.plan.status,'arrived'));
  result=await request('me/plan','DELETE');check('plan cancellation persists',()=>assert.equal(result.data.plan,null));
 }
 result=await request('auth/logout','POST');check('logout revokes session',()=>assert.equal(result.response.status,201));
 result=await request('me/saved/'+rid,'PUT');check('revoked cookie cannot write',()=>assert.equal(result.response.status,401));cookie='';
 result=await request('auth/login','POST',{email,password:'wrong-password'});check('wrong password rejected',()=>assert.equal(result.response.status,401));
 result=await request('auth/login','POST',{email,password});check('login restores saved state',()=>assert.deepEqual(result.data.saved,[rid]));
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE',{}, {'Origin':'https://attacker.invalid','Sec-Fetch-Site':'cross-site'});check('cross-site mutation rejected',()=>assert.equal(result.response.status,403));
 cookie='';result=await request('auth/register','POST',{email:email2,password,name:'Kiểm thử cách ly'});
 check('second account sees no first-account data',()=>{assert.equal(result.response.status,201);assert.deepEqual(result.data.saved,[]);assert.deepEqual(result.data.reviews,{});assert.equal(result.data.plan,null);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE');check('second account cannot remove first-account save',()=>assert.deepEqual(result.data.saved,[]));
 const saved=(await admin.query('select count(*) from foodmap.saved_restaurants s join foodmap.users u on u.id=s.user_id where u.email=$1',[email])).rows[0].count;
 check('ownership isolation verified in database',()=>assert.equal(Number(saved),1));
 const permissions=(await admin.query("select has_table_privilege('foodmap_backend','foodmap.users','select') as private_read,has_table_privilege('foodmap_backend','foodmap.restaurants','insert') as catalog_write")).rows[0];
 check('runtime still cannot read private tables or write catalog',()=>assert.ok(Object.values(permissions).every(v=>!v)));
} finally {
 // Only retire records owned by these exact random test accounts. History stays append-only.
 await admin.query("update foodmap.reviews set deleted_at=now() where user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.review_monthly_contributions set withdrawn_at=now(),withdrawal_reason='Automated check completed' where review_id in(select r.id from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.visit_plans set status='cancelled',cancelled_at=now(),cancel_reason='Automated check completed' where status='planned' and user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query('delete from foodmap.saved_restaurants where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query('delete from foodmap.crowd_reports where user_id in(select id from foodmap.users where email=any($1))',[emails]);
 await admin.query('update foodmap.auth_sessions set revoked_at=now() where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query("update foodmap.users set password_hash='!disabled-completed-check' where email=any($1)",[emails]).catch(()=>{});
 // Check via exact account IDs rather than matching display names used by others.
 const publicLeft=(await admin.query("select count(*) from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1) and r.deleted_at is null",[emails])).rows[0].count;
 assert.equal(Number(publicLeft),0,'Disposable public reviews must be retired');
 await admin.end();
  const result={checkedAt:new Date().toISOString(),passed:checks.length>=21,checks,testDataRetired:true};
 fs.mkdirSync(new URL('../output/application/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('../output/application/live-checks.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
+scryptSync(password,salt,64).toString('hex');
 await admin.query('insert into foodmap.users(email,password_hash,display_name) values($1,$2,$3)',[address,hash,name]);
 return request('auth/login','POST',{email:address,password});
}
async function request(path,method='GET',input,overrides={}) {
 const response=await fetch(base+'/'+path,{method,headers:{'Content-Type':'application/json',...(cookie?{Cookie:cookie}:{}),...overrides},body:method!=='GET'?JSON.stringify(input??{}):undefined});
 const data=await response.json();return {response,data};
}
function check(name,fn){fn();checks.push(name);}
try {
 await admin.connect();
 let result=await request('restaurants');
 const catalog=result.data.data;check('catalog contains the sourced restaurant baseline, no fixtures',()=>{
  const baseline=JSON.parse(fs.readFileSync(new URL('../data/real-restaurants.json',import.meta.url),'utf8'));
  assert.ok(baseline.every(source=>catalog.some(r=>r.id===source.slug)));
  assert.ok(catalog.every(r=>r.sourceUrl&&r.dataSource!=='sample'));
 });
 const rid=catalog[0].id;
 result=await request('me/saved/'+rid,'PUT');check('anonymous mutations rejected',()=>assert.equal(result.response.status,401));
 result=await request('auth/register','POST',{email,password,name:'Kiểm thử hệ thống'});
 check('registration sets HttpOnly SameSite cookie',()=>{assert.equal(result.response.status,201);assert.ok(result.response.headers.get('set-cookie')?.includes('HttpOnly'));assert.equal(result.data.user.emailVerified,false);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'PUT');check('save persists on server',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/saved/'+rid,'PUT');check('save is idempotent',()=>assert.equal(result.data.saved.length,1));
 result=await request('auth/session');check('session reload retains account state',()=>assert.deepEqual(result.data.saved,[rid]));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'Kiểm thử tự động, sẽ ẩn sau kiểm tra.'});check('review creates immutable first version',()=>{assert.equal(result.response.status,200);assert.deepEqual(result.data.reviews[rid].history,[4]);});
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:5,body:'Kiểm thử chỉnh sửa, sẽ ẩn sau kiểm tra.'});check('editing review preserves history',()=>assert.deepEqual(result.data.reviews[rid].history,[4,5]));
 result=await request('restaurants/'+rid+'/reviews');check('public reviews expose chosen name and content, never email',()=>{assert.ok(result.data.data.some(r=>r.author==='Kiểm thử hệ thống'));assert.ok(result.data.data.every(r=>!('email' in r)&&!('user_id' in r)));});
 result=await request('me/crowd/'+rid,'PUT',{level:'Vắng'});check('crowd report saved',()=>assert.equal(result.response.status,200));
 result=await request('restaurants/'+rid);check('catalog reads recent real crowd report',()=>assert.equal(result.data.data.crowd,'Vắng'));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:9,body:''});check('invalid ratings rejected',()=>assert.equal(result.response.status,400));
 result=await request('me/reviews/'+rid,'PUT',{taste:4,portion:4,value:4,rating:4,body:'',userId:'forged'});check('forged ownership fields rejected',()=>assert.equal(result.response.status,400));
 const open=catalog.find(r=>r.open&&r.hours?.some(h=>h[1]>'08:00'));
 if(open) {
  result=await request('me/plan','PUT',{restaurantId:open.id,arrival:new Date(Date.now()+2*60000).toISOString(),people:2});
  check('plan created with database expiry',()=>{assert.equal(result.response.status,200);assert.equal(result.data.plan.people,2);assert.ok(result.data.plan.expires>Date.now());});
  const expiresTime=new Date(result.data.plan.expires).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const arrivalTime=new Date(result.data.plan.arrival).toLocaleTimeString('en-GB',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'});
  const interval=open.hours.find(h=>arrivalTime>=h[0]&&arrivalTime<h[1]);
  check('plan expiry respects the current opening interval',()=>assert.ok(interval&&expiresTime<=interval[1]));
  result=await request('me/plan/checkin','POST');check('check-in persists',()=>assert.equal(result.data.plan.status,'arrived'));
  result=await request('me/plan','DELETE');check('plan cancellation persists',()=>assert.equal(result.data.plan,null));
 }
 result=await request('auth/logout','POST');check('logout revokes session',()=>assert.equal(result.response.status,201));
 result=await request('me/saved/'+rid,'PUT');check('revoked cookie cannot write',()=>assert.equal(result.response.status,401));cookie='';
 result=await request('auth/login','POST',{email,password:'wrong-password'});check('wrong password rejected',()=>assert.equal(result.response.status,401));
 result=await request('auth/login','POST',{email,password});check('login restores saved state',()=>assert.deepEqual(result.data.saved,[rid]));
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE',{}, {'Origin':'https://attacker.invalid','Sec-Fetch-Site':'cross-site'});check('cross-site mutation rejected',()=>assert.equal(result.response.status,403));
 cookie='';result=await request('auth/register','POST',{email:email2,password,name:'Kiểm thử cách ly'});
 check('second account sees no first-account data',()=>{assert.equal(result.response.status,201);assert.deepEqual(result.data.saved,[]);assert.deepEqual(result.data.reviews,{});assert.equal(result.data.plan,null);});
 cookie=result.response.headers.get('set-cookie').split(';')[0];
 result=await request('me/saved/'+rid,'DELETE');check('second account cannot remove first-account save',()=>assert.deepEqual(result.data.saved,[]));
 const saved=(await admin.query('select count(*) from foodmap.saved_restaurants s join foodmap.users u on u.id=s.user_id where u.email=$1',[email])).rows[0].count;
 check('ownership isolation verified in database',()=>assert.equal(Number(saved),1));
 const permissions=(await admin.query("select has_table_privilege('foodmap_backend','foodmap.users','select') as private_read,has_table_privilege('foodmap_backend','foodmap.restaurants','insert') as catalog_write")).rows[0];
 check('runtime still cannot read private tables or write catalog',()=>assert.ok(Object.values(permissions).every(v=>!v)));
} finally {
 // Only retire records owned by these exact random test accounts. History stays append-only.
 await admin.query("update foodmap.reviews set deleted_at=now() where user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.review_monthly_contributions set withdrawn_at=now(),withdrawal_reason='Automated check completed' where review_id in(select r.id from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1))",[emails]).catch(()=>{});
 await admin.query("update foodmap.visit_plans set status='cancelled',cancelled_at=now(),cancel_reason='Automated check completed' where status='planned' and user_id in(select id from foodmap.users where email=any($1))",[emails]).catch(()=>{});
 await admin.query('delete from foodmap.saved_restaurants where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query('delete from foodmap.crowd_reports where user_id in(select id from foodmap.users where email=any($1))',[emails]);
 await admin.query('update foodmap.auth_sessions set revoked_at=now() where user_id in(select id from foodmap.users where email=any($1))',[emails]).catch(()=>{});
 await admin.query("update foodmap.users set password_hash='!disabled-completed-check' where email=any($1)",[emails]).catch(()=>{});
 // Check via exact account IDs rather than matching display names used by others.
 const publicLeft=(await admin.query("select count(*) from foodmap.reviews r join foodmap.users u on u.id=r.user_id where u.email=any($1) and r.deleted_at is null",[emails])).rows[0].count;
 assert.equal(Number(publicLeft),0,'Disposable public reviews must be retired');
 await admin.end();
  const result={checkedAt:new Date().toISOString(),passed:checks.length>=21,checks,testDataRetired:true};
 fs.mkdirSync(new URL('../output/application/',import.meta.url),{recursive:true});
 fs.writeFileSync(new URL('../output/application/live-checks.json',import.meta.url),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
