import fs from 'node:fs';
export async function importRealRestaurants(client,rows,root) {
 if(rows.length<3)throw Error('Insufficient real source records');
 await client.query('BEGIN');
 try {
  const owner=(await client.query("select id from foodmap.users where role='owner' limit 1")).rows[0].id;
  for(const row of rows) {
   const bytes=fs.statSync(new URL('apps/web/public'+row.image,root)).size;
   const asset=(await client.query("insert into foodmap.media_assets(uploaded_by,storage_key,mime_type,byte_size,state) values($1,$2,'image/webp',$3,'ready') on conflict(storage_key) do update set state='ready',byte_size=excluded.byte_size returning id",[owner,row.image,bytes])).rows[0].id;
   // Insert provenance first: restaurants now has a genuine FK to its primary source.
   await client.query(`insert into foodmap.restaurant_source_records(source_url,restaurant_name,published_address,observed_on,listing_price_min_vnd,listing_price_max_vnd,published_hours,checked_at)
    values($1,$2,$3,$4,$5,$6,$7,$8) on conflict(source_url) do update set restaurant_name=excluded.restaurant_name,published_address=excluded.published_address,observed_on=excluded.observed_on,listing_price_min_vnd=excluded.listing_price_min_vnd,listing_price_max_vnd=excluded.listing_price_max_vnd,published_hours=excluded.published_hours,checked_at=excluded.checked_at`,[row.sourceUrl,row.name,row.address,row.observedAt.slice(0,10),row.priceMin,row.priceMax,row.hours?.map(a=>a.join('-')).join(', ')??null,row.observedAt]);
   const id=(await client.query(`insert into foodmap.restaurants(name,address,latitude,longitude,thumbnail_asset_id,visit_duration_minutes,created_by,updated_by,public_slug,data_source,source_url)
    values($1,$2,$3,$4,$5,60,$6,$6,$7,'unverified',$8)
    on conflict(public_slug) do update set name=excluded.name,address=excluded.address,latitude=excluded.latitude,longitude=excluded.longitude,thumbnail_asset_id=excluded.thumbnail_asset_id,source_url=excluded.source_url,data_source='unverified',status='active' returning id`,[row.name,row.address,row.latitude,row.longitude,asset,owner,row.slug,row.sourceUrl])).rows[0].id;
   await client.query('update foodmap.restaurant_source_records set restaurant_id=$1 where source_url=$2',[id,row.sourceUrl]);
   await client.query('delete from foodmap.restaurant_opening_intervals where restaurant_id=$1',[id]);
   for(const [i,h] of (row.hours??[]).entries())await client.query('insert into foodmap.restaurant_opening_intervals values($1,$2,$3,$4)',[id,i+1,h[0],h[1]]);
   const category=(await client.query(`insert into foodmap.dish_categories(name) values($1) on conflict(lower(name)) do update set name=excluded.name returning id`,[row.category])).rows[0].id;
   await client.query('delete from foodmap.restaurant_food_groups where restaurant_id=$1',[id]);
   await client.query('insert into foodmap.restaurant_food_groups values($1,$2,0)',[id,category]);
  }
  await client.query("update foodmap.restaurants set status='inactive' where data_source='sample' and status='active'");
  await client.query('COMMIT');
 } catch(e){await client.query('ROLLBACK');throw e;}
}
