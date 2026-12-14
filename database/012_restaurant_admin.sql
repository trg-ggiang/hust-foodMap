BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;

CREATE TABLE restaurant_uploads (
  asset_id uuid PRIMARY KEY REFERENCES media_assets(id) ON DELETE CASCADE,
  bytes bytea NOT NULL CHECK (octet_length(bytes) BETWEEN 12 AND 60000)
);
ALTER TABLE restaurant_uploads ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON restaurant_uploads FROM PUBLIC;

-- Migration 010 replaced the stored expiry column with a derived value.
CREATE OR REPLACE FUNCTION cancel_plans_on_restaurant_closure() RETURNS trigger LANGUAGE plpgsql
SET search_path = foodmap, pg_catalog AS $$
DECLARE plan visit_plans%ROWTYPE; at_time timestamptz := statement_timestamp();
BEGIN
  IF OLD.status='active' AND NEW.status='inactive' THEN
    FOR plan IN UPDATE visit_plans SET status='cancelled',cancelled_at=at_time,
        cancelled_by=NEW.updated_by,cancel_reason='restaurant_inactive'
      WHERE restaurant_id=NEW.id AND status='planned'
        AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot)>at_time
      RETURNING * LOOP
      INSERT INTO notifications(recipient_id,kind,visit_plan_id,message,dedupe_key)
      VALUES(plan.user_id,'plan_cancelled',plan.id,'Quán ngừng hoạt động; kế hoạch đã được hủy.',
        'plan_cancelled:'||plan.id::text||':'||plan.user_id::text)
      ON CONFLICT(dedupe_key) DO NOTHING;
    END LOOP;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION app_credentials(p_email text)
RETURNS TABLE(id uuid,password_hash text,locked boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
  SELECT id,password_hash,locked_at IS NOT NULL FROM users WHERE lower(email)=lower(p_email);
$$;

CREATE OR REPLACE FUNCTION app_session(p_user uuid,p_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
  INSERT INTO auth_sessions(user_id,refresh_token_hash,expires_at)
  SELECT id,p_hash,now()+interval '14 days' FROM users WHERE id=p_user AND locked_at IS NULL;
$$;

CREATE FUNCTION admin_catalog(p_hash text, p_input jsonb DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
DECLARE
  actor uuid;
  target restaurants%ROWTYPE;
  rid uuid;
  photo uuid;
  photo_bytes bytea;
  source text;
  title text;
  location text;
  section jsonb;
  group_name text;
  group_id uuid;
  position integer;
BEGIN
  SELECT u.id INTO actor FROM auth_sessions s JOIN users u ON u.id=s.user_id
  WHERE s.refresh_token_hash=p_hash AND s.revoked_at IS NULL AND s.expires_at>now()
    AND u.locked_at IS NULL AND u.role IN ('owner','admin');
  IF actor IS NULL THEN
    IF EXISTS (SELECT 1 FROM auth_sessions s JOIN users u ON u.id=s.user_id
      WHERE s.refresh_token_hash=p_hash AND s.revoked_at IS NULL AND s.expires_at>now() AND u.locked_at IS NULL) THEN
      RAISE EXCEPTION 'Admin required' USING ERRCODE='42501';
    END IF;
    RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000';
  END IF;

  IF p_input IS NULL THEN
    RETURN jsonb_build_object(
      'restaurants',coalesce((SELECT jsonb_agg(to_jsonb(items) ORDER BY name) FROM (
        SELECT r.id,r.name,r.address,r.status,r.latitude,r.longitude,r.description,
          r.visit_duration_minutes AS "duration",r.source_url AS "sourceUrl",m.storage_key AS image,
          s.listing_price_min_vnd AS "priceMin",s.listing_price_max_vnd AS "priceMax",
          ARRAY(SELECT c.name FROM restaurant_food_groups g JOIN dish_categories c ON c.id=g.category_id
            WHERE g.restaurant_id=r.id ORDER BY g.sort_order) AS categories,
          ARRAY(SELECT jsonb_build_array(to_char(h.opens_at,'HH24:MI'),to_char(h.closes_at,'HH24:MI'))
            FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id ORDER BY h.interval_no) AS hours
        FROM restaurants r JOIN media_assets m ON m.id=r.thumbnail_asset_id
        LEFT JOIN restaurant_source_records s ON s.source_url=r.source_url
        WHERE r.data_source<>'sample'
      ) items),'[]'::jsonb),
      'drafts',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'name',restaurant_name,'address',published_address,'sourceUrl',source_url) ORDER BY restaurant_name)
        FROM restaurant_source_records WHERE restaurant_id IS NULL),'[]'::jsonb)
    );
  END IF;

  source := p_input->>'sourceUrl';
  title := btrim(p_input->>'name');
  location := btrim(p_input->>'address');
  IF title IS NULL OR char_length(title) NOT BETWEEN 2 AND 160
    OR location IS NULL OR char_length(location) NOT BETWEEN 3 AND 300
    OR source IS NULL OR source !~ '^https://[^[:space:]]+$' OR length(source)>2048 THEN
    RAISE EXCEPTION 'Invalid restaurant data' USING ERRCODE='22023';
  END IF;
  -- Keep duplicate detection and source linking consistent across administrators.
  PERFORM pg_advisory_xact_lock(hashtext('foodmap:admin-catalog'));
  IF p_input->>'id' IS NOT NULL THEN
    SELECT * INTO target FROM restaurants WHERE id=(p_input->>'id')::uuid AND data_source<>'sample' FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Unknown restaurant' USING ERRCODE='P0002'; END IF;
    rid := target.id;
  END IF;
  IF EXISTS (SELECT 1 FROM restaurants WHERE lower(name)=lower(title) AND lower(address)=lower(location)
    AND id IS DISTINCT FROM rid AND data_source<>'sample')
    OR EXISTS (SELECT 1 FROM restaurant_source_records WHERE source_url=source
      AND restaurant_id IS NOT NULL AND restaurant_id IS DISTINCT FROM rid) THEN
    RAISE EXCEPTION 'Duplicate catalog entry' USING ERRCODE='23505';
  END IF;

  IF p_input->>'status'='draft' THEN
    IF rid IS NOT NULL THEN RAISE EXCEPTION 'Invalid draft' USING ERRCODE='22023'; END IF;
    INSERT INTO restaurant_source_records(source_url,restaurant_name,published_address,observed_on,checked_at)
    VALUES(source,title,location,(now() AT TIME ZONE 'Asia/Saigon')::date,now())
    ON CONFLICT(source_url) DO UPDATE SET restaurant_name=excluded.restaurant_name,
      published_address=excluded.published_address,checked_at=excluded.checked_at;
    RETURN jsonb_build_object('status','draft');
  END IF;

  IF p_input->>'status' IS NULL OR p_input->>'status' NOT IN ('active','inactive')
    OR p_input->>'latitude' IS NULL OR p_input->>'longitude' IS NULL
    OR jsonb_array_length(coalesce(p_input->'categories','[]')) NOT BETWEEN 1 AND 6
    OR (p_input->>'priceMin' IS NULL) <> (p_input->>'priceMax' IS NULL) THEN
    RAISE EXCEPTION 'Missing publication data' USING ERRCODE='22023';
  END IF;

  photo := target.thumbnail_asset_id;
  IF nullif(p_input->>'photo','') IS NOT NULL THEN
    photo_bytes := decode(p_input->>'photo','base64');
    IF octet_length(photo_bytes) NOT BETWEEN 12 AND 60000
      OR substring(photo_bytes FROM 1 FOR 4)<>decode('52494646','hex')
      OR substring(photo_bytes FROM 9 FOR 4)<>decode('57454250','hex') THEN
      RAISE EXCEPTION 'Invalid WebP photo' USING ERRCODE='22023';
    END IF;
    photo := gen_random_uuid();
    INSERT INTO media_assets(id,uploaded_by,storage_key,mime_type,byte_size,state)
    VALUES(photo,actor,'/api/restaurant-photos/'||photo,'image/webp',octet_length(photo_bytes),'ready');
    INSERT INTO restaurant_uploads VALUES(photo,photo_bytes);
  END IF;
  IF photo IS NULL THEN RAISE EXCEPTION 'Missing photo' USING ERRCODE='22023'; END IF;

  INSERT INTO restaurant_source_records(source_url,restaurant_name,published_address,observed_on,
    checked_at,listing_price_min_vnd,listing_price_max_vnd)
  VALUES(source,title,location,(now() AT TIME ZONE 'Asia/Saigon')::date,now(),
    (p_input->>'priceMin')::integer,(p_input->>'priceMax')::integer)
  ON CONFLICT(source_url) DO UPDATE SET restaurant_name=excluded.restaurant_name,
    published_address=excluded.published_address,checked_at=excluded.checked_at,
    listing_price_min_vnd=excluded.listing_price_min_vnd,listing_price_max_vnd=excluded.listing_price_max_vnd;

  IF rid IS NULL THEN
    INSERT INTO restaurants(name,address,latitude,longitude,thumbnail_asset_id,description,visit_duration_minutes,
      created_by,updated_by,public_slug,data_source,source_url,status)
    VALUES(title,location,(p_input->>'latitude')::numeric,(p_input->>'longitude')::numeric,photo,
      nullif(p_input->>'description',''),(p_input->>'duration')::smallint,actor,actor,
      'quan-'||gen_random_uuid(),'unverified',source,p_input->>'status') RETURNING id INTO rid;
  ELSE
    UPDATE restaurants SET name=title,address=location,latitude=(p_input->>'latitude')::numeric,
      longitude=(p_input->>'longitude')::numeric,thumbnail_asset_id=photo,
      description=nullif(p_input->>'description',''),visit_duration_minutes=(p_input->>'duration')::smallint,
      source_url=source,updated_by=actor,status=p_input->>'status' WHERE id=rid;
  END IF;
  UPDATE restaurant_source_records SET restaurant_id=NULL WHERE restaurant_id=rid AND source_url<>source;
  UPDATE restaurant_source_records SET restaurant_id=rid WHERE source_url=source;
  DELETE FROM restaurant_opening_intervals WHERE restaurant_id=rid;
  position := 0;
  FOR section IN SELECT value FROM jsonb_array_elements(coalesce(p_input->'hours','[]')) LOOP
    position := position+1;
    INSERT INTO restaurant_opening_intervals VALUES(rid,position,(section->>0)::time,(section->>1)::time);
  END LOOP;
  DELETE FROM restaurant_food_groups WHERE restaurant_id=rid;
  position := 0;
  FOR group_name IN SELECT value FROM jsonb_array_elements_text(p_input->'categories') LOOP
    INSERT INTO dish_categories(name) VALUES(group_name)
    ON CONFLICT(lower(name)) DO UPDATE SET name=dish_categories.name RETURNING id INTO group_id;
    INSERT INTO restaurant_food_groups VALUES(rid,group_id,position);
    position := position+1;
  END LOOP;
  RETURN jsonb_build_object('id',rid,'status',p_input->>'status');
END $$;

CREATE FUNCTION restaurant_photo(p_asset uuid, p_hash text) RETURNS bytea
LANGUAGE sql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
  SELECT u.bytes FROM restaurant_uploads u WHERE u.asset_id=p_asset
    AND EXISTS (SELECT 1 FROM restaurants r WHERE r.thumbnail_asset_id=u.asset_id AND (
      r.status='active' OR EXISTS (
        SELECT 1 FROM auth_sessions s JOIN users member ON member.id=s.user_id
        WHERE s.refresh_token_hash=p_hash AND s.revoked_at IS NULL AND s.expires_at>now()
          AND member.locked_at IS NULL AND member.role IN ('owner','admin')
      )
    ));
$$;
REVOKE ALL ON FUNCTION admin_catalog(text,jsonb),restaurant_photo(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION admin_catalog(text,jsonb),restaurant_photo(uuid,text) TO foodmap_backend;
COMMIT;
