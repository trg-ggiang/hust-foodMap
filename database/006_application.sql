BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
ALTER TABLE restaurants ADD COLUMN source_url text CHECK (source_url LIKE 'https://%'),
  ADD COLUMN source_checked_at timestamptz,
  ADD COLUMN published_price_min integer CHECK (published_price_min >= 0),
  ADD COLUMN published_price_max integer CHECK (published_price_max >= published_price_min),
  ADD COLUMN opening_intervals jsonb,
  ADD COLUMN food_groups text[] NOT NULL DEFAULT '{}';
ALTER TABLE visit_plans ADD COLUMN checked_in_at timestamptz;

-- Local password accounts are usable without claiming that an email is verified.
-- Preserve every other plan invariant and make the identity policy explicit.
DO $change$ DECLARE definition text; BEGIN
  SELECT pg_get_functiondef('foodmap.validate_visit_plan()'::regprocedure) INTO definition;
  definition := replace(definition,' OR member.email_verified_at IS NULL','');
  definition := replace(definition,'verified, unlocked user','authenticated, unlocked user');
  EXECUTE definition;
END $change$;

CREATE FUNCTION app_credentials(p_email text) RETURNS TABLE(id uuid,password_hash text,locked boolean)
LANGUAGE sql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
  SELECT id,password_hash,locked_at IS NOT NULL FROM users WHERE lower(email)=lower(p_email) AND role='user';
$$;
CREATE FUNCTION app_register(p_email text,p_password text,p_name text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
DECLARE uid uuid; BEGIN
  INSERT INTO users(email,password_hash,display_name) VALUES(lower(btrim(p_email)),p_password,btrim(p_name)) RETURNING id INTO uid;
  RETURN uid;
END $$;
CREATE FUNCTION app_session(p_user uuid,p_hash text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
  INSERT INTO auth_sessions(user_id,refresh_token_hash,expires_at)
  SELECT id,p_hash,now()+interval '14 days' FROM users WHERE id=p_user AND locked_at IS NULL AND role='user';
$$;

CREATE FUNCTION app_action(p_hash text,p_action text,p_input jsonb DEFAULT '{}') RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap, pg_catalog AS $$
DECLARE uid uuid; rid uuid; rev reviews%ROWTYPE; p visit_plans%ROWTYPE; ver integer; rating integer;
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
    SELECT * INTO rev FROM reviews WHERE user_id=uid AND restaurant_id=rid FOR UPDATE;
    IF rev.id IS NULL THEN
      INSERT INTO reviews(user_id,restaurant_id,current_version_no) VALUES(uid,rid,1) RETURNING * INTO rev;
      ver:=1;
    ELSE
      IF rev.moderation_state<>'visible' THEN RAISE EXCEPTION 'Review is under moderation' USING ERRCODE='23514'; END IF;
      ver:=rev.current_version_no+1;
      UPDATE reviews SET current_version_no=ver,deleted_at=NULL WHERE id=rev.id;
    END IF;
    INSERT INTO review_versions(review_id,version_no,rating_units,body,event_type)
    VALUES(rev.id,ver,rating*2,nullif(left(p_input->>'body',2000),''),CASE WHEN ver=1 THEN 'create' ELSE 'edit' END);
  ELSIF p_action='plan' THEN
    UPDATE visit_plans SET status='expired' WHERE user_id=uid AND status='planned' AND expires_at<=now();
    SELECT * INTO p FROM visit_plans WHERE user_id=uid AND status='planned' FOR UPDATE;
    IF p.id IS NOT NULL AND p.restaurant_id<>rid THEN RAISE EXCEPTION 'Cancel the existing plan first' USING ERRCODE='23505'; END IF;
    IF p.id IS NULL THEN
      INSERT INTO visit_plans(user_id,restaurant_id,arrival_at,party_size)
      VALUES(uid,rid,(p_input->>'arrival')::timestamptz,(p_input->>'people')::smallint);
    ELSE
      UPDATE visit_plans SET arrival_at=(p_input->>'arrival')::timestamptz,party_size=(p_input->>'people')::smallint WHERE id=p.id;
    END IF;
  ELSIF p_action='cancel' THEN
    UPDATE visit_plans SET status='cancelled',cancelled_at=now(),cancelled_by=uid,cancel_reason='Người dùng hủy'
    WHERE user_id=uid AND status='planned';
  ELSIF p_action='checkin' THEN
    UPDATE visit_plans SET checked_in_at=coalesce(checked_in_at,now()) WHERE user_id=uid AND status='planned' AND expires_at>now();
  ELSIF p_action<>'state' THEN
    RAISE EXCEPTION 'Unknown action' USING ERRCODE='22023';
  END IF;
  RETURN jsonb_build_object(
    'user',(SELECT jsonb_build_object('id',id,'email',email,'name',display_name,'emailVerified',email_verified_at IS NOT NULL) FROM users WHERE id=uid),
    'saved',coalesce((SELECT jsonb_agg(r.public_slug) FROM saved_restaurants s JOIN restaurants r ON r.id=s.restaurant_id WHERE s.user_id=uid),'[]'),
    'plan',(SELECT jsonb_build_object('id',p.id,'restaurantId',r.public_slug,'arrival',p.arrival_at,'people',p.party_size,'expires',extract(epoch FROM p.expires_at)*1000,'status',CASE WHEN p.checked_in_at IS NULL THEN 'planned' ELSE 'arrived' END)
      FROM visit_plans p JOIN restaurants r ON r.id=p.restaurant_id WHERE p.user_id=uid AND p.status='planned' AND p.expires_at>now() LIMIT 1),
    'reviews',coalesce((SELECT jsonb_object_agg(r.public_slug,jsonb_build_object('rating',v.rating_units/2.0,'body',v.body,'history',(SELECT jsonb_agg(h.rating_units/2.0 ORDER BY h.version_no) FROM review_versions h WHERE h.review_id=rev.id)))
      FROM reviews rev JOIN restaurants r ON r.id=rev.restaurant_id JOIN review_versions v ON v.review_id=rev.id AND v.version_no=rev.current_version_no WHERE rev.user_id=uid AND rev.deleted_at IS NULL),'{}'));
END $$;

CREATE OR REPLACE VIEW api_restaurant_catalog WITH (security_barrier = true) AS
SELECT coalesce(r.public_slug,r.id::text) public_id,r.data_source,r.updated_at,
 jsonb_build_object('id',coalesce(r.public_slug,r.id::text),'name',r.name,
  'category',coalesce(r.food_groups[1],'Khác'),'categories',to_jsonb(r.food_groups),'address',r.address,
  'price',coalesce(r.published_price_min,prices.min_price_vnd,0),'maxPrice',coalesce(r.published_price_max,prices.max_price_vnd,0),
  'priceKnown',r.published_price_min IS NOT NULL OR prices.min_price_vnd IS NOT NULL,
  'rating',coalesce(stats.average_stars,0),'reviews',coalesce(stats.reviewer_count,0),'walk',0,'wait',0,
  'open',CASE WHEN r.opening_intervals IS NOT NULL THEN EXISTS(SELECT 1 FROM jsonb_array_elements(r.opening_intervals) t WHERE (now() AT TIME ZONE 'Asia/Saigon')::time >= (t->>0)::time AND (now() AT TIME ZONE 'Asia/Saigon')::time < (t->>1)::time) ELSE NULL END,
  'hours',r.opening_intervals,'crowd',NULL,'plans',coalesce(plans.planned_people,0),
  'coordinate',jsonb_build_array(r.longitude,r.latitude),'image',asset.storage_key,
  'reason',coalesce(r.description,''),'amenities','[]'::jsonb,'menu',coalesce(menu.items,'[]'),
  'sourceUrl',r.source_url,'sourceCheckedAt',r.source_checked_at,'dataSource',r.data_source) payload
FROM restaurants r JOIN media_assets asset ON asset.id=r.thumbnail_asset_id AND asset.state='ready'
LEFT JOIN restaurant_price_ranges prices ON prices.restaurant_id=r.id
LEFT JOIN current_rating_stats stats ON stats.restaurant_id=r.id
LEFT JOIN restaurant_planned_counts plans ON plans.restaurant_id=r.id
LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('name',d.name,'price',o.price_vnd) ORDER BY d.sort_order) items
 FROM dishes d JOIN dish_options o ON o.dish_id=d.id AND o.is_available WHERE d.restaurant_id=r.id AND d.status='available') menu ON true
WHERE r.status='active' AND r.data_source<>'sample';

REVOKE ALL ON FUNCTION app_credentials(text),app_register(text,text,text),app_session(uuid,text),app_action(text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_credentials(text),app_register(text,text,text),app_session(uuid,text),app_action(text,text,jsonb) TO foodmap_backend;
COMMENT ON FUNCTION app_action(text,text,jsonb) IS 'Backend-only, token-hash authenticated account mutations. No arbitrary user_id input. Sessions and hashes never returned.';
COMMIT;
