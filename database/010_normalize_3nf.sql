BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
SET LOCAL lock_timeout = '10s';

CREATE TABLE restaurant_opening_intervals (
 restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
 interval_no integer NOT NULL CHECK(interval_no>0),
 opens_at time NOT NULL, closes_at time NOT NULL,
 PRIMARY KEY(restaurant_id,interval_no), CHECK(opens_at<closes_at)
);
INSERT INTO restaurant_opening_intervals
 SELECT r.id,h.ordinality::integer,(h.value->>0)::time,(h.value->>1)::time
 FROM restaurants r CROSS JOIN LATERAL jsonb_array_elements(r.opening_intervals) WITH ORDINALITY h;
INSERT INTO restaurant_opening_intervals
 SELECT id,1,opening_time,closing_time FROM restaurants r
 WHERE opening_intervals IS NULL AND data_source='sample' AND opening_time<closing_time;
CREATE TABLE restaurant_food_groups (
 restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
 category_id uuid NOT NULL REFERENCES dish_categories(id) ON DELETE RESTRICT,
 sort_order integer NOT NULL CHECK(sort_order>=0),
 PRIMARY KEY(restaurant_id,category_id), UNIQUE(restaurant_id,sort_order)
);
INSERT INTO dish_categories(name)
 SELECT DISTINCT g FROM restaurants r CROSS JOIN LATERAL unnest(r.food_groups) g
 WHERE NOT EXISTS(SELECT 1 FROM dish_categories c WHERE lower(c.name)=lower(g));
INSERT INTO restaurant_food_groups
 SELECT r.id,c.id,min(g.ordinality)::integer-1 FROM restaurants r
 CROSS JOIN LATERAL unnest(r.food_groups) WITH ORDINALITY g(name,ordinality)
 JOIN dish_categories c ON lower(c.name)=lower(g.name) GROUP BY r.id,c.id;
CREATE INDEX restaurant_food_groups_category_idx ON restaurant_food_groups(category_id);

-- Serialize the common parent so concurrent edits cannot create overlapping hours.
CREATE FUNCTION validate_restaurant_interval() RETURNS trigger LANGUAGE plpgsql
SET search_path=foodmap,pg_catalog AS $$
BEGIN
 IF TG_OP='UPDATE' AND NEW.restaurant_id<>OLD.restaurant_id THEN
  RAISE EXCEPTION 'Create a new interval to change restaurant' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM restaurants WHERE id=NEW.restaurant_id FOR UPDATE;
 IF EXISTS(SELECT 1 FROM restaurant_opening_intervals h
  WHERE h.restaurant_id=NEW.restaurant_id AND h.interval_no<>NEW.interval_no
   AND NEW.opens_at<h.closes_at AND h.opens_at<NEW.closes_at) THEN
  RAISE EXCEPTION 'Opening intervals overlap' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER restaurant_interval_validate BEFORE INSERT OR UPDATE ON restaurant_opening_intervals
 FOR EACH ROW EXECUTE FUNCTION validate_restaurant_interval();

-- Preserve source timestamps; published source prices have one authoritative home.
ALTER TABLE restaurant_source_records ADD COLUMN checked_at timestamptz;
UPDATE restaurant_source_records s SET checked_at=r.source_checked_at FROM restaurants r WHERE r.source_url=s.source_url;
ALTER TABLE restaurants ADD CONSTRAINT restaurants_source_fk FOREIGN KEY(source_url)
 REFERENCES restaurant_source_records(source_url) ON DELETE RESTRICT;
CREATE INDEX restaurants_source_idx ON restaurants(source_url) WHERE source_url IS NOT NULL;

ALTER TABLE favorite_dishes DROP CONSTRAINT favorite_dishes_favorite_id_restaurant_id_fkey,
 DROP CONSTRAINT favorite_dishes_dish_id_restaurant_id_fkey;
ALTER TABLE favorite_dishes DROP COLUMN restaurant_id;
ALTER TABLE favorite_dishes ADD FOREIGN KEY(favorite_id) REFERENCES favorite_restaurants(id) ON DELETE RESTRICT,
 ADD FOREIGN KEY(dish_id) REFERENCES dishes(id) ON DELETE RESTRICT;
CREATE INDEX favorite_dishes_dish_idx ON favorite_dishes(dish_id);
CREATE FUNCTION validate_favorite_dish() RETURNS trigger LANGUAGE plpgsql SET search_path=foodmap,pg_catalog AS $$
DECLARE expected uuid; actual uuid;
BEGIN
 SELECT restaurant_id INTO STRICT expected FROM favorite_restaurants WHERE id=NEW.favorite_id FOR SHARE;
 SELECT restaurant_id INTO STRICT actual FROM dishes WHERE id=NEW.dish_id FOR SHARE;
 IF expected<>actual THEN RAISE EXCEPTION 'Dish belongs to a different restaurant' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER favorite_dishes_validate BEFORE INSERT OR UPDATE ON favorite_dishes FOR EACH ROW EXECUTE FUNCTION validate_favorite_dish();
CREATE FUNCTION guard_favorite_parent() RETURNS trigger LANGUAGE plpgsql SET search_path=foodmap,pg_catalog AS $$
BEGIN
 IF NEW.restaurant_id<>OLD.restaurant_id THEN
  RAISE EXCEPTION 'Restaurant identity is immutable; create a new record' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER dishes_restaurant_identity BEFORE UPDATE ON dishes FOR EACH ROW EXECUTE FUNCTION guard_favorite_parent();
CREATE TRIGGER favorite_restaurants_identity BEFORE UPDATE ON favorite_restaurants FOR EACH ROW EXECUTE FUNCTION guard_favorite_parent();
ALTER TABLE review_reconsideration_requests DROP COLUMN requested_by;

-- Separate report-driven targets from direct actions, preserving every action ID.
DROP TRIGGER moderation_actions_report_target ON moderation_actions;
DROP FUNCTION check_moderation_report_target();
CREATE TABLE moderation_action_reports (
 action_id uuid PRIMARY KEY REFERENCES moderation_actions(id) ON DELETE RESTRICT,
 report_id uuid NOT NULL REFERENCES content_reports(id) ON DELETE RESTRICT
);
CREATE INDEX moderation_action_reports_report_idx ON moderation_action_reports(report_id);
CREATE TABLE moderation_action_targets (
 action_id uuid PRIMARY KEY REFERENCES moderation_actions(id) ON DELETE RESTRICT,
 review_id uuid REFERENCES reviews(id) ON DELETE RESTRICT,
 favorite_id uuid REFERENCES favorite_restaurants(id) ON DELETE RESTRICT,
 target_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
 CHECK(num_nonnulls(review_id,favorite_id,target_user_id)=1)
);
CREATE INDEX moderation_action_targets_review_idx ON moderation_action_targets(review_id);
CREATE INDEX moderation_action_targets_favorite_idx ON moderation_action_targets(favorite_id);
CREATE INDEX moderation_action_targets_user_idx ON moderation_action_targets(target_user_id);
INSERT INTO moderation_action_reports SELECT id,report_id FROM moderation_actions WHERE report_id IS NOT NULL;
INSERT INTO moderation_action_targets SELECT id,review_id,favorite_id,target_user_id FROM moderation_actions WHERE report_id IS NULL;
ALTER TABLE moderation_actions DROP COLUMN report_id,DROP COLUMN review_id,DROP COLUMN favorite_id,DROP COLUMN target_user_id;
CREATE FUNCTION validate_moderation_action_relation() RETURNS trigger LANGUAGE plpgsql SET search_path=foodmap,pg_catalog AS $$
DECLARE aid uuid; verb text; reports integer; targets integer; account_target boolean;
BEGIN
 IF TG_TABLE_NAME='moderation_actions' THEN aid:=NEW.id;
 ELSE aid:=CASE WHEN TG_OP='DELETE' THEN OLD.action_id ELSE NEW.action_id END; END IF;
 SELECT action INTO STRICT verb FROM moderation_actions WHERE id=aid;
 SELECT count(*) INTO reports FROM moderation_action_reports WHERE action_id=aid;
 SELECT count(*),coalesce(bool_or(target_user_id IS NOT NULL),false) INTO targets,account_target FROM moderation_action_targets WHERE action_id=aid;
 IF reports+targets<>1 OR (verb IN ('lock','unlock') AND (reports<>0 OR NOT account_target))
  OR (verb IN ('hide','restore') AND account_target) THEN
  RAISE EXCEPTION 'Action requires exactly one compatible target relation' USING ERRCODE='23514'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER moderation_action_relation AFTER INSERT ON moderation_actions
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_moderation_action_relation();
CREATE CONSTRAINT TRIGGER moderation_report_relation AFTER INSERT OR UPDATE OR DELETE ON moderation_action_reports
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_moderation_action_relation();
CREATE CONSTRAINT TRIGGER moderation_target_relation AFTER INSERT OR UPDATE OR DELETE ON moderation_action_targets
 DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION validate_moderation_action_relation();
CREATE TRIGGER moderation_action_reports_immutable BEFORE UPDATE OR DELETE ON moderation_action_reports FOR EACH ROW EXECUTE FUNCTION reject_history_mutation();
CREATE TRIGGER moderation_action_targets_immutable BEFORE UPDATE OR DELETE ON moderation_action_targets FOR EACH ROW EXECUTE FUNCTION reject_history_mutation();

CREATE FUNCTION plan_expires_at(p_arrival timestamptz,p_duration smallint,p_closing timestamptz)
 RETURNS timestamptz LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path=pg_catalog AS $$
 SELECT least(p_arrival + p_duration * interval '1 minute',p_closing)
$$;
DROP VIEW api_restaurant_catalog;
DROP VIEW restaurant_catalog;
DROP VIEW restaurant_planned_counts;
ALTER TABLE visit_plans DROP COLUMN expires_at;
ALTER TABLE visit_plans ADD CONSTRAINT visit_plans_expiry_order CHECK(arrival_at<plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot));
CREATE INDEX visit_plans_live_restaurant_idx ON visit_plans(restaurant_id,closing_at_snapshot) WHERE status='planned';
CREATE INDEX visit_plans_live_arrival_idx ON visit_plans(arrival_at) WHERE status='planned';
DROP TRIGGER visit_plans_opening_interval ON visit_plans;
DROP FUNCTION validate_plan_opening_interval();
CREATE OR REPLACE FUNCTION validate_visit_plan() RETURNS trigger LANGUAGE plpgsql
SET search_path = foodmap, pg_catalog AS $$
DECLARE venue restaurants%ROWTYPE; member users%ROWTYPE;
  at_time timestamptz := statement_timestamp(); today date;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id <> OLD.user_id OR NEW.restaurant_id <> OLD.restaurant_id THEN
      RAISE EXCEPTION 'Cancel and create a new plan to change its owner or restaurant' USING ERRCODE = '23514';
    END IF;
    IF OLD.status <> 'planned' AND NEW.status = 'planned' THEN
      RAISE EXCEPTION 'Terminal plans cannot be reopened' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF NEW.status <> 'planned' THEN RETURN NEW; END IF;
  SELECT * INTO STRICT venue FROM restaurants WHERE id = NEW.restaurant_id FOR UPDATE;
  SELECT * INTO STRICT member FROM users WHERE id = NEW.user_id FOR UPDATE;
  IF venue.status <> 'active' OR member.locked_at IS NOT NULL THEN
    RAISE EXCEPTION 'Plan needs an active venue and authenticated, unlocked user' USING ERRCODE = '23514';
  END IF;
  today := (at_time AT TIME ZONE 'Asia/Saigon')::date;
  IF (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::date <> today OR NEW.arrival_at < at_time THEN
    RAISE EXCEPTION 'Arrival must be today, not in the past, and inside opening hours' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.duration_minutes_snapshot := venue.visit_duration_minutes;
    UPDATE visit_plans SET status = 'expired' WHERE user_id = NEW.user_id AND status = 'planned' AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot) <= at_time;
  ELSE
    NEW.duration_minutes_snapshot := OLD.duration_minutes_snapshot;
  END IF;
  SELECT min((today + h.closes_at) AT TIME ZONE 'Asia/Saigon') INTO NEW.closing_at_snapshot
    FROM restaurant_opening_intervals h
    WHERE h.restaurant_id=NEW.restaurant_id AND (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time >= h.opens_at
      AND (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time < h.closes_at;
  IF NEW.closing_at_snapshot IS NULL THEN
    RAISE EXCEPTION 'Arrival must be within published opening intervals' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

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
    INSERT INTO review_versions(review_id,version_no,rating_units,body,event_type)
    VALUES(review_record.id,ver,rating*2,nullif(left(p_input->>'body',2000),''),CASE WHEN ver=1 THEN 'create' ELSE 'edit' END);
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
    'reviews',coalesce((SELECT jsonb_object_agg(r.public_slug,jsonb_build_object('rating',v.rating_units/2.0,'body',v.body,'history',(SELECT jsonb_agg(h.rating_units/2.0 ORDER BY h.version_no) FROM review_versions h WHERE h.review_id=rev.id)))
      FROM reviews rev JOIN restaurants r ON r.id=rev.restaurant_id JOIN review_versions v ON v.review_id=rev.id AND v.version_no=rev.current_version_no WHERE rev.user_id=uid AND rev.deleted_at IS NULL),'{}'));
END $$;


CREATE VIEW restaurant_planned_counts AS
 SELECT r.id restaurant_id,coalesce(sum(p.party_size),0)::bigint planned_people FROM restaurants r
 LEFT JOIN visit_plans p ON p.restaurant_id=r.id AND p.status='planned'
 AND plan_expires_at(p.arrival_at,p.duration_minutes_snapshot,p.closing_at_snapshot)>statement_timestamp() GROUP BY r.id;
CREATE VIEW restaurant_catalog AS
SELECT r.id, coalesce(r.public_slug, r.id::text) AS public_id,
       r.name, r.address, r.latitude, r.longitude, r.description,
       r.data_source, r.updated_at, asset.storage_key AS thumbnail_key,
       hours.opening_time, hours.closing_time,
       (EXISTS(SELECT 1 FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id AND clock.local_time>=h.opens_at AND clock.local_time<h.closes_at)) AS is_open,
       prices.min_price_vnd, prices.max_price_vnd,
       coalesce(groups.names, ARRAY[]::text[]) AS categories
FROM restaurants r LEFT JOIN LATERAL (SELECT min(opens_at) opening_time,max(closes_at) closing_time FROM restaurant_opening_intervals WHERE restaurant_id=r.id) hours ON true
JOIN media_assets asset ON asset.id = r.thumbnail_asset_id AND asset.state = 'ready'
JOIN restaurant_price_ranges prices ON prices.restaurant_id = r.id
CROSS JOIN LATERAL (
  SELECT (statement_timestamp() AT TIME ZONE 'Asia/Saigon')::time AS local_time
) clock
LEFT JOIN LATERAL (
  SELECT array_agg(DISTINCT c.name ORDER BY c.name) AS names
  FROM dishes d
  JOIN dish_category_links link ON link.dish_id = d.id
  JOIN dish_categories c ON c.id = link.category_id AND c.is_active
  WHERE d.restaurant_id = r.id AND d.status = 'available'
    AND EXISTS (SELECT 1 FROM dish_options o WHERE o.dish_id = d.id AND o.is_available)
) groups ON true
WHERE r.status = 'active';

REVOKE ALL ON restaurant_catalog FROM PUBLIC;
CREATE OR REPLACE VIEW api_restaurant_catalog WITH (security_barrier = true) AS
SELECT coalesce(r.public_slug,r.id::text) public_id,r.data_source,r.updated_at,
 jsonb_build_object('id',coalesce(r.public_slug,r.id::text),'name',r.name,
  'category',coalesce(groups.names[1],'Khác'),'categories',coalesce(to_jsonb(groups.names),'[]'::jsonb),'address',r.address,
  'price',coalesce(source.listing_price_min_vnd,prices.min_price_vnd,0),'maxPrice',coalesce(source.listing_price_max_vnd,prices.max_price_vnd,0),
  'priceKnown',source.listing_price_min_vnd IS NOT NULL OR prices.min_price_vnd IS NOT NULL,
  'rating',coalesce(stats.average_stars,0),'reviews',coalesce(stats.reviewer_count,0),'walk',0,'wait',0,
  'open',CASE WHEN hours.intervals IS NOT NULL THEN EXISTS(SELECT 1 FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id AND (now() AT TIME ZONE 'Asia/Saigon')::time>=h.opens_at AND (now() AT TIME ZONE 'Asia/Saigon')::time<h.closes_at) ELSE NULL END,
  'hours',hours.intervals,'crowd',NULL,'plans',coalesce(plans.planned_people,0),
  'coordinate',jsonb_build_array(r.longitude,r.latitude),'image',asset.storage_key,
  'reason',coalesce(r.description,''),'amenities','[]'::jsonb,'menu',coalesce(menu.items,'[]'),
  'sourceUrl',r.source_url,'sourceCheckedAt',source.checked_at,'dataSource',r.data_source) payload
FROM restaurants r JOIN media_assets asset ON asset.id=r.thumbnail_asset_id AND asset.state='ready'
LEFT JOIN restaurant_source_records source ON source.source_url=r.source_url
LEFT JOIN LATERAL (SELECT array_agg(c.name ORDER BY g.sort_order) names FROM restaurant_food_groups g JOIN dish_categories c ON c.id=g.category_id WHERE g.restaurant_id=r.id) groups ON true
LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_array(to_char(h.opens_at,'HH24:MI'),to_char(h.closes_at,'HH24:MI')) ORDER BY h.interval_no) intervals FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id) hours ON true
LEFT JOIN restaurant_price_ranges prices ON prices.restaurant_id=r.id
LEFT JOIN current_rating_stats stats ON stats.restaurant_id=r.id
LEFT JOIN restaurant_planned_counts plans ON plans.restaurant_id=r.id
LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('name',d.name,'price',o.price_vnd) ORDER BY d.sort_order) items
 FROM dishes d JOIN dish_options o ON o.dish_id=d.id AND o.is_available WHERE d.restaurant_id=r.id AND d.status='available') menu ON true
WHERE r.status='active' AND r.data_source<>'sample';


ALTER TABLE restaurants DROP COLUMN opening_intervals,DROP COLUMN food_groups,
 DROP COLUMN opening_time,DROP COLUMN closing_time,DROP COLUMN published_price_min,
 DROP COLUMN published_price_max,DROP COLUMN source_checked_at;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['restaurant_opening_intervals','restaurant_food_groups','moderation_action_reports','moderation_action_targets'] LOOP
  EXECUTE format('ALTER TABLE foodmap.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('REVOKE ALL ON foodmap.%I FROM PUBLIC,anon,authenticated,service_role,foodmap_backend,foodmap_catalog_reader',t);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION validate_restaurant_interval(),validate_favorite_dish(),guard_favorite_parent(),validate_moderation_action_relation(),plan_expires_at(timestamptz,smallint,timestamptz) FROM PUBLIC;
GRANT SELECT ON api_restaurant_catalog TO foodmap_catalog_reader;
COMMENT ON TABLE restaurant_opening_intervals IS 'Daily opening intervals, one atomic interval per row; no overnight intervals.';
COMMENT ON TABLE restaurant_food_groups IS 'Source-based restaurant classification, independent of verified menu categories.';
COMMIT;
