BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
CREATE TABLE crowd_reports (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE RESTRICT,
  level text NOT NULL CHECK(level IN ('Vắng','Vừa','Đông')),
  reported_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(user_id,restaurant_id)
);
CREATE INDEX crowd_reports_live_idx ON crowd_reports(restaurant_id,reported_at DESC);
ALTER TABLE crowd_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON crowd_reports FROM PUBLIC;

CREATE VIEW public_crowd WITH (security_barrier=true) AS
SELECT DISTINCT ON (r.public_slug) r.public_slug public_id,c.level,c.reported_at
FROM restaurants r JOIN crowd_reports c ON c.restaurant_id=r.id
WHERE r.status='active' AND r.data_source<>'sample' AND c.reported_at>now()-interval '2 hours'
ORDER BY r.public_slug,c.reported_at DESC;
CREATE VIEW public_reviews WITH (security_barrier=true) AS
SELECT rev.id,r.public_slug public_id,u.display_name author,v.rating_units/2.0 rating,v.body,v.created_at
FROM reviews rev JOIN restaurants r ON r.id=rev.restaurant_id JOIN users u ON u.id=rev.user_id
JOIN review_versions v ON v.review_id=rev.id AND v.version_no=rev.current_version_no
JOIN review_version_moderation m ON m.review_id=v.review_id AND m.version_no=v.version_no
WHERE rev.deleted_at IS NULL AND rev.moderation_state='visible' AND m.state='eligible'
AND r.status='active' AND r.data_source<>'sample';
REVOKE ALL ON public_crowd,public_reviews FROM PUBLIC;
GRANT SELECT ON public_crowd,public_reviews TO foodmap_catalog_reader;

CREATE FUNCTION app_crowd(p_hash text,p_slug text,p_level text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap,pg_catalog AS $$
DECLARE uid uuid;rid uuid;
BEGIN
  PERFORM app_action(p_hash,'state');
  SELECT user_id INTO uid FROM auth_sessions WHERE refresh_token_hash=p_hash AND revoked_at IS NULL AND expires_at>now();
  SELECT id INTO rid FROM restaurants WHERE public_slug=p_slug AND status='active' AND data_source<>'sample';
  IF uid IS NULL OR rid IS NULL THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='P0002'; END IF;
  INSERT INTO crowd_reports(user_id,restaurant_id,level) VALUES(uid,rid,p_level)
  ON CONFLICT(user_id,restaurant_id) DO UPDATE SET level=excluded.level,reported_at=now();
  RETURN app_action(p_hash,'state');
END $$;
REVOKE ALL ON FUNCTION app_crowd(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION app_crowd(text,text,text) TO foodmap_backend;

-- Apply split opening intervals to arrival checks (e.g. a restaurant's lunch break).
CREATE FUNCTION validate_plan_opening_interval() RETURNS trigger LANGUAGE plpgsql
SET search_path = foodmap,pg_catalog AS $$
DECLARE intervals jsonb;
BEGIN
 IF NEW.status<>'planned' THEN RETURN NEW; END IF;
 SELECT opening_intervals INTO intervals FROM restaurants WHERE id=NEW.restaurant_id;
 IF intervals IS NULL OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(intervals) h
   WHERE (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time >= (h->>0)::time
     AND (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time < (h->>1)::time) THEN
   RAISE EXCEPTION 'Arrival must be within published opening intervals' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION validate_plan_opening_interval() FROM PUBLIC;
CREATE TRIGGER visit_plans_opening_interval BEFORE INSERT OR UPDATE ON visit_plans
FOR EACH ROW EXECUTE FUNCTION validate_plan_opening_interval();
COMMIT;
