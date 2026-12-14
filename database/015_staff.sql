BEGIN;
SET LOCAL search_path=foodmap,pg_catalog;
CREATE TABLE restaurant_staff (
 user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 restaurant_id uuid NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
 PRIMARY KEY(user_id,restaurant_id)
);
CREATE INDEX restaurant_staff_venue ON restaurant_staff(restaurant_id);
ALTER TABLE restaurant_staff ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON restaurant_staff FROM PUBLIC,anon,authenticated,foodmap_backend;

CREATE FUNCTION staff_venues(p_hash text) RETURNS TABLE(slug text,name text,address text)
LANGUAGE sql SECURITY DEFINER SET search_path=foodmap,pg_catalog AS $$
 SELECT r.public_slug::text,r.name::text,r.address::text FROM auth_sessions s
 JOIN users u ON u.id=s.user_id JOIN restaurant_staff rs ON rs.user_id=u.id
 JOIN restaurants r ON r.id=rs.restaurant_id
 WHERE s.refresh_token_hash=p_hash AND s.revoked_at IS NULL AND s.expires_at>now()
 AND u.locked_at IS NULL AND r.status='active' AND r.data_source<>'sample' ORDER BY r.name;
$$;
REVOKE ALL ON FUNCTION staff_venues(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION staff_venues(text) TO foodmap_backend;
CREATE OR REPLACE FUNCTION report_crowd(p_hash text,p_slug text,p_level text,p_staff boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = foodmap,pg_catalog AS $$
DECLARE uid uuid;rid uuid;
BEGIN
  PERFORM app_action(p_hash,'state');
  SELECT user_id INTO uid FROM auth_sessions WHERE refresh_token_hash=p_hash AND revoked_at IS NULL AND expires_at>now();
  SELECT id INTO rid FROM restaurants WHERE public_slug=p_slug AND status='active' AND data_source<>'sample';
  IF uid IS NULL OR rid IS NULL THEN RAISE EXCEPTION 'Unavailable' USING ERRCODE='P0002'; END IF;
  IF p_staff AND NOT EXISTS(SELECT FROM users WHERE id=uid AND role IN ('admin','owner'))
    AND NOT EXISTS(SELECT FROM restaurant_staff WHERE user_id=uid AND restaurant_id=rid) THEN
   RAISE insufficient_privilege;
  END IF;
  INSERT INTO crowd_reports(user_id,restaurant_id,level,staff) VALUES(uid,rid,p_level,p_staff)
  ON CONFLICT(user_id,restaurant_id) DO UPDATE SET level=excluded.level,staff=excluded.staff,reported_at=now();
  RETURN app_action(p_hash,'state');
END $$;

COMMIT;
