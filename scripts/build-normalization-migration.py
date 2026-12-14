"""Build migration 010 from versioned schema; no database access."""
from pathlib import Path
import re
root=Path(__file__).resolve().parents[1]
read=lambda p:(root/p).read_text(encoding='utf-8')
base=read('database/001_phase1.sql')
sql=r'''BEGIN;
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
CREATE TRIGGER moderation_action_reports_immutable BEFORE UPDATE OR DELETE ON moderation_action_reports FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER moderation_action_targets_immutable BEFORE UPDATE OR DELETE ON moderation_action_targets FOR EACH ROW EXECUTE FUNCTION reject_mutation();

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
'''
# The original append-only guard is named in the initial migration.
guard=re.search(r'CREATE FUNCTION (\w+)\(\) RETURNS trigger[^;]*?RAISE EXCEPTION',base,re.S)
# Use the actual guard referenced by append-only triggers.
name='reject_history_mutation'
sql=sql.replace('EXECUTE FUNCTION reject_mutation()',f'EXECUTE FUNCTION {name}()')
plan=read('database/009_plan_interval_expiry.sql')
plan=plan[plan.index('CREATE OR REPLACE FUNCTION'):plan.rindex('COMMIT;')]
plan=re.sub(r"\n    OR \(NEW.arrival_at AT TIME ZONE 'Asia/Saigon'\)::time < venue.opening_time\n    OR \(NEW.arrival_at AT TIME ZONE 'Asia/Saigon'\)::time >= venue.closing_time",'',plan)
plan=plan.replace('AND expires_at <= at_time','AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot) <= at_time')
plan=plan.replace("(h->>1)::time",'h.closes_at').replace("(h->>0)::time",'h.opens_at').replace('jsonb_array_elements(venue.opening_intervals) h','restaurant_opening_intervals h').replace("WHERE (NEW.arrival_at",'WHERE h.restaurant_id=NEW.restaurant_id AND (NEW.arrival_at')
plan=re.sub(r'  NEW.expires_at := .*?;\n','',plan)
sql+=plan
app=read('database/007_account_variable_resolution.sql')
app=app[app.index('CREATE OR REPLACE FUNCTION'):app.rindex('COMMIT;')]
app=app.replace('p.expires_at','plan_expires_at(p.arrival_at,p.duration_minutes_snapshot,p.closing_at_snapshot)')
app=app.replace("AND expires_at<=now()","AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot)<=now()")
app=app.replace("AND expires_at>now();\n  ELSIF p_action", "AND plan_expires_at(arrival_at,duration_minutes_snapshot,closing_at_snapshot)>now();\n  ELSIF p_action")
sql+=app
sql+='''
CREATE VIEW restaurant_planned_counts AS
 SELECT r.id restaurant_id,coalesce(sum(p.party_size),0)::bigint planned_people FROM restaurants r
 LEFT JOIN visit_plans p ON p.restaurant_id=r.id AND p.status='planned'
 AND plan_expires_at(p.arrival_at,p.duration_minutes_snapshot,p.closing_at_snapshot)>statement_timestamp() GROUP BY r.id;
'''
# Retain the legacy catalog view's shape, deriving its schedule from normalized rows.
catalog=read('database/002_catalog.sql')
catalog=catalog[catalog.index('CREATE VIEW restaurant_catalog'):catalog.index('COMMIT;')]
catalog=catalog.replace('r.opening_time','hours.opening_time').replace('r.closing_time','hours.closing_time')
catalog=catalog.replace('(clock.local_time >= hours.opening_time\n         AND clock.local_time < hours.closing_time)', '(EXISTS(SELECT 1 FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id AND clock.local_time>=h.opens_at AND clock.local_time<h.closes_at))')
catalog=catalog.replace('FROM restaurants r', 'FROM restaurants r LEFT JOIN LATERAL (SELECT min(opens_at) opening_time,max(closes_at) closing_time FROM restaurant_opening_intervals WHERE restaurant_id=r.id) hours ON true')
sql+=catalog
api=read('database/006_application.sql')
api=api[api.index('CREATE OR REPLACE VIEW api_restaurant_catalog'):api.index('REVOKE ALL ON FUNCTION app_credentials')]
api=api.replace('r.food_groups[1]','groups.names[1]').replace('to_jsonb(r.food_groups)',"coalesce(to_jsonb(groups.names),'[]'::jsonb)")
api=api.replace('r.published_price_min','source.listing_price_min_vnd').replace('r.published_price_max','source.listing_price_max_vnd')
api=api.replace('r.source_checked_at','source.checked_at')
api=api.replace("CASE WHEN r.opening_intervals IS NOT NULL THEN EXISTS(SELECT 1 FROM jsonb_array_elements(r.opening_intervals) t WHERE (now() AT TIME ZONE 'Asia/Saigon')::time >= (t->>0)::time AND (now() AT TIME ZONE 'Asia/Saigon')::time < (t->>1)::time) ELSE NULL END", "CASE WHEN hours.intervals IS NOT NULL THEN EXISTS(SELECT 1 FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id AND (now() AT TIME ZONE 'Asia/Saigon')::time>=h.opens_at AND (now() AT TIME ZONE 'Asia/Saigon')::time<h.closes_at) ELSE NULL END")
api=api.replace('r.opening_intervals','hours.intervals')
api=api.replace('LEFT JOIN restaurant_price_ranges', '''LEFT JOIN restaurant_source_records source ON source.source_url=r.source_url
LEFT JOIN LATERAL (SELECT array_agg(c.name ORDER BY g.sort_order) names FROM restaurant_food_groups g JOIN dish_categories c ON c.id=g.category_id WHERE g.restaurant_id=r.id) groups ON true
LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_array(to_char(h.opens_at,'HH24:MI'),to_char(h.closes_at,'HH24:MI')) ORDER BY h.interval_no) intervals FROM restaurant_opening_intervals h WHERE h.restaurant_id=r.id) hours ON true
LEFT JOIN restaurant_price_ranges''')
sql+=api
sql+='''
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
'''
(root/'database/010_normalize_3nf.sql').write_text(sql,encoding='utf-8')
print('Built migration 010_normalize_3nf.sql')
