BEGIN;
SET LOCAL search_path=foodmap,pg_catalog;

CREATE TABLE pending_signups (
 email text PRIMARY KEY CHECK(email ~ '^[^@ ]+@sis[.]hust[.]edu[.]vn$'),
 challenge uuid UNIQUE NOT NULL, code_hash text NOT NULL, password_hash text NOT NULL,
 display_name text NOT NULL, sent_at timestamptz NOT NULL DEFAULT now(),
 failures smallint NOT NULL DEFAULT 0
);
ALTER TABLE pending_signups ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON pending_signups FROM PUBLIC,anon,authenticated;
CREATE FUNCTION begin_signup(mail text, challenge_id uuid, code_digest text, password_digest text, username text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=foodmap,pg_catalog AS $$
BEGIN
 DELETE FROM pending_signups WHERE sent_at < now()-interval '10 minutes';
 IF EXISTS(SELECT FROM users WHERE lower(email)=mail) THEN RAISE unique_violation; END IF;
 INSERT INTO pending_signups(email,challenge,code_hash,password_hash,display_name)
 VALUES(mail,challenge_id,code_digest,password_digest,username)
 ON CONFLICT(email) DO UPDATE SET challenge=excluded.challenge,code_hash=excluded.code_hash,
 password_hash=excluded.password_hash,display_name=excluded.display_name,sent_at=now(),failures=0
 WHERE pending_signups.sent_at < now()-interval '60 seconds';
 RETURN FOUND;
END $$;
CREATE FUNCTION finish_signup(challenge_id uuid,code_digest text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=foodmap,pg_catalog AS $$
DECLARE pending pending_signups%ROWTYPE; uid uuid;
BEGIN
 SELECT * INTO pending FROM pending_signups WHERE challenge=challenge_id FOR UPDATE;
 IF NOT FOUND OR pending.sent_at<=now()-interval '10 minutes' OR pending.failures>=5 THEN RETURN NULL; END IF;
 IF pending.code_hash IS DISTINCT FROM code_digest THEN
   UPDATE pending_signups SET failures=failures+1 WHERE challenge=challenge_id;
   RETURN NULL;
 END IF;
 uid:=app_register(pending.email,pending.password_hash,pending.display_name);
 UPDATE users SET email_verified_at=now() WHERE id=uid;
 DELETE FROM pending_signups WHERE challenge=challenge_id;
 RETURN uid;
END $$;
REVOKE ALL ON FUNCTION begin_signup(text,uuid,text,text,text),finish_signup(uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION begin_signup(text,uuid,text,text,text),finish_signup(uuid,text) TO foodmap_backend;
REVOKE EXECUTE ON FUNCTION app_register(text,text,text) FROM foodmap_backend;

ALTER TABLE restaurant_source_records ADD COLUMN phone text CHECK(phone ~ '^[+]?[0-9]{8,15}$');
ALTER TABLE review_versions
 ADD COLUMN taste smallint CHECK(taste BETWEEN 1 AND 5),
 ADD COLUMN portion smallint CHECK(portion BETWEEN 1 AND 5),
 ADD COLUMN value_score smallint CHECK(value_score BETWEEN 1 AND 5),
 ADD COLUMN photo bytea CHECK(octet_length(photo) BETWEEN 12 AND 80000);

CREATE VIEW public_contacts WITH (security_barrier=true) AS
 SELECT r.public_slug public_id,s.phone FROM restaurants r JOIN restaurant_source_records s ON r.source_url=s.source_url
 WHERE r.status='active' AND r.data_source<>'sample';
REVOKE ALL ON public_contacts FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public_contacts TO foodmap_catalog_reader;

CREATE OR REPLACE FUNCTION admin_catalog(p_hash text, p_input jsonb DEFAULT NULL) RETURNS jsonb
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
        SELECT r.id,r.public_slug AS slug,s.phone,r.name,r.address,r.status,r.latitude,r.longitude,r.description,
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
        'name',restaurant_name,'phone',phone,'address',published_address,'sourceUrl',source_url) ORDER BY restaurant_name)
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
    UPDATE restaurant_source_records SET phone=nullif(p_input->>'phone','') WHERE source_url=source;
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
  UPDATE restaurant_source_records SET restaurant_id=rid,phone=nullif(p_input->>'phone','') WHERE source_url=source;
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

CREATE OR REPLACE FUNCTION app_action(p_hash text,p_action text,p_input jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
DECLARE uid uuid; rid uuid; review_record reviews%ROWTYPE; plan_record visit_plans%ROWTYPE; ver integer; rating integer;
BEGIN
  SELECT u.id INTO uid FROM users u JOIN auth_sessions s ON s.user_id=u.id
  WHERE s.refresh_token_hash=p_hash AND s.revoked_at IS NULL AND s.expires_at>now() AND u.locked_at IS NULL;
  IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF p_action='logout' THEN
    UPDATE auth_sessions SET revoked_at=now() WHERE refresh_token_hash=p_hash;
    RETURN '{}'::jsonb;
  END IF;
  IF p_action IN ('save','unsave','review','plan') THEN
    SELECT id INTO rid FROM restaurants WHERE public_slug=p_input->>'restaurantId' AND status='active' AND data_source<>'sample';
    IF rid IS NULL THEN RAISE EXCEPTION 'Restaurant unavailable' USING ERRCODE='P0002'; END IF;
  END IF;
  -- Serialize mutations belonging to this account, including first review/plan creation.
  IF p_action<>'state' THEN PERFORM 1 FROM users WHERE id=uid FOR UPDATE; END IF;
  IF p_action='save' THEN
    INSERT INTO saved_restaurants(user_id,restaurant_id) VALUES(uid,rid) ON CONFLICT DO NOTHING;
  ELSIF p_action='unsave' THEN
    DELETE FROM saved_restaurants WHERE user_id=uid AND restaurant_id=rid;
  ELSIF p_action='review' THEN
    rating := (p_input->>'rating')::integer;
    IF rating NOT BETWEEN 1 AND 5 THEN RAISE EXCEPTION 'Rating must be 1..5' USING ERRCODE='23514'; END IF;
    SELECT * INTO review_record FROM reviews WHERE user_id=uid AND restaurant_id=rid FOR UPDATE;
    IF review_record.id IS NULL THEN
      INSERT INTO reviews(user_id,restaurant_id,current_version_no) VALUES(uid,rid,1) RETURNING * INTO review_record;
      ver:=1;
    ELSE
      IF review_record.moderation_state<>'visible' THEN RAISE EXCEPTION 'Review is under moderation' USING ERRCODE='23514'; END IF;
      ver:=review_record.current_version_no+1;
      UPDATE reviews SET current_version_no=ver,deleted_at=NULL WHERE id=review_record.id;
    END IF;
    INSERT INTO review_versions(review_id,version_no,rating_units,body,event_type,taste,portion,value_score,photo)
    VALUES(review_record.id,ver,rating*2,nullif(left(p_input->>'body',2000),''),CASE WHEN ver=1 THEN 'create' ELSE 'edit' END,
      (p_input->>'taste')::smallint,(p_input->>'portion')::smallint,(p_input->>'value')::smallint,
      CASE WHEN p_input ? 'photo' THEN decode(p_input->>'photo','base64')
        ELSE (SELECT photo FROM review_versions WHERE review_id=review_record.id AND version_no=ver-1) END);
  ELSIF p_action='plan' THEN
    UPDATE visit_plans SET status='expired' WHERE user_id=uid AND status='planned' AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot)<=now();
    SELECT * INTO plan_record FROM visit_plans WHERE user_id=uid AND status='planned' FOR UPDATE;
    IF plan_record.id IS NOT NULL AND plan_record.restaurant_id<>rid THEN RAISE EXCEPTION 'Cancel the existing plan first' USING ERRCODE='23505'; END IF;
    IF plan_record.id IS NULL THEN
      INSERT INTO visit_plans(user_id,restaurant_id,arrival_at,party_size)
      VALUES(uid,rid,(p_input->>'arrival')::timestamptz,(p_input->>'people')::smallint);
    ELSE
      UPDATE visit_plans SET arrival_at=(p_input->>'arrival')::timestamptz,party_size=(p_input->>'people')::smallint WHERE id=plan_record.id;
    END IF;
  ELSIF p_action='cancel' THEN
    UPDATE visit_plans SET status='cancelled',cancelled_at=now(),cancelled_by=uid,cancel_reason='Người dùng hủy'
    WHERE user_id=uid AND status='planned';
  ELSIF p_action='checkin' THEN
    UPDATE visit_plans SET checked_in_at=coalesce(checked_in_at,now()) WHERE user_id=uid AND status='planned' AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot)>now();
  ELSIF p_action<>'state' THEN
    RAISE EXCEPTION 'Unknown action' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object(
    'user',(SELECT jsonb_build_object('id',id,'email',email,'name',display_name,'emailVerified',email_verified_at IS NOT NULL) FROM users WHERE id=uid),
    'saved',coalesce((SELECT jsonb_agg(r.public_slug) FROM saved_restaurants s JOIN restaurants r ON r.id=s.restaurant_id WHERE s.user_id=uid),'[]'),
    'plan',(SELECT jsonb_build_object('id',p.id,'restaurantId',r.public_slug,'arrival',p.arrival_at,'people',p.party_size,'expires',extract(epoch FROM plan_expires_at(p.arrival_at,p.duration_minutes_snapshot,p.closing_at_snapshot))*1000,'status',CASE WHEN p.checked_in_at IS NULL THEN 'planned' ELSE 'arrived' END)
      FROM visit_plans p JOIN restaurants r ON r.id=p.restaurant_id WHERE p.user_id=uid AND p.status='planned' AND plan_expires_at(p.arrival_at,p.duration_minutes_snapshot,p.closing_at_snapshot)>now() LIMIT 1),
    'reviews',coalesce((SELECT jsonb_object_agg(r.public_slug,jsonb_build_object('rating',v.rating_units/2.0,'body',v.body,'taste',v.taste,'portion',v.portion,'value',v.value_score,'photoId',CASE WHEN v.photo IS NOT NULL THEN rev.id END,'history',(SELECT jsonb_agg(h.rating_units/2.0 ORDER BY h.version_no) FROM review_versions h WHERE h.review_id=rev.id)))
      FROM reviews rev JOIN restaurants r ON r.id=rev.restaurant_id JOIN review_versions v ON v.review_id=rev.id AND v.version_no=rev.current_version_no WHERE rev.user_id=uid AND rev.deleted_at IS NULL),'{}'));
END $$;

CREATE OR REPLACE VIEW public_reviews WITH (security_barrier=true) AS
SELECT rev.id,r.public_slug public_id,u.display_name author,v.rating_units/2.0 rating,v.body,v.created_at,
 v.taste,v.portion,v.value_score,v.photo,u.email_verified_at IS NOT NULL AND lower(u.email) LIKE '%@sis.hust.edu.vn' AS verified
FROM reviews rev JOIN restaurants r ON r.id=rev.restaurant_id JOIN users u ON u.id=rev.user_id
JOIN review_versions v ON v.review_id=rev.id AND v.version_no=rev.current_version_no
JOIN review_version_moderation m ON m.review_id=v.review_id AND m.version_no=v.version_no
WHERE rev.deleted_at IS NULL AND rev.moderation_state='visible' AND m.state='eligible'
AND r.status='active' AND r.data_source<>'sample';

ALTER TABLE crowd_reports ADD COLUMN staff boolean NOT NULL DEFAULT false;

CREATE OR REPLACE VIEW public_crowd WITH (security_barrier=true) AS
SELECT DISTINCT ON (r.public_slug) r.public_slug public_id,c.level,c.reported_at,c.staff
FROM restaurants r JOIN crowd_reports c ON c.restaurant_id=r.id
WHERE r.status='active' AND r.data_source<>'sample' AND c.reported_at>now()-interval '2 hours'
ORDER BY r.public_slug,c.reported_at DESC;

CREATE OR REPLACE FUNCTION report_crowd(p_hash text,p_slug text,p_level text,p_staff boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap,pg_catalog AS $$
DECLARE uid uuid;rid uuid;
BEGIN
  PERFORM app_action(p_hash,'state');
  SELECT user_id INTO uid FROM auth_sessions WHERE refresh_token_hash=p_hash AND revoked_at IS NULL AND expires_at>now();
  SELECT id INTO rid FROM restaurants WHERE public_slug=p_slug AND status='active' AND data_source<>'sample';
  IF uid IS NULL OR rid IS NULL THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='P0002'; END IF;
  IF p_staff AND NOT EXISTS(SELECT FROM users WHERE id=uid AND role IN ('admin','owner')) THEN
   RAISE insufficient_privilege;
  END IF;
  INSERT INTO crowd_reports(user_id,restaurant_id,level,staff) VALUES(uid,rid,p_level,p_staff)
  ON CONFLICT(user_id,restaurant_id) DO UPDATE SET level=excluded.level,staff=excluded.staff,reported_at=now();
  RETURN app_action(p_hash,'state');
END $$;

REVOKE ALL ON FUNCTION report_crowd(text,text,text,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION report_crowd(text,text,text,boolean) TO foodmap_backend;
CREATE OR REPLACE FUNCTION app_crowd(p_hash text,p_slug text,p_level text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=foodmap,pg_catalog AS $$
 SELECT report_crowd(p_hash,p_slug,p_level,false);
$$;
COMMIT;
