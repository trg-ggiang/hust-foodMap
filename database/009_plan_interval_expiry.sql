BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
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
  IF (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::date <> today OR NEW.arrival_at < at_time
    OR (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time < venue.opening_time
    OR (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time >= venue.closing_time THEN
    RAISE EXCEPTION 'Arrival must be today, not in the past, and inside opening hours' USING ERRCODE = '23514';
  END IF;
  IF TG_OP = 'INSERT' THEN
    NEW.duration_minutes_snapshot := venue.visit_duration_minutes;
    UPDATE visit_plans SET status = 'expired' WHERE user_id = NEW.user_id AND status = 'planned' AND expires_at <= at_time;
  ELSE
    NEW.duration_minutes_snapshot := OLD.duration_minutes_snapshot;
  END IF;
  SELECT min((today + (h->>1)::time) AT TIME ZONE 'Asia/Saigon') INTO NEW.closing_at_snapshot
    FROM jsonb_array_elements(venue.opening_intervals) h
    WHERE (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time >= (h->>0)::time
      AND (NEW.arrival_at AT TIME ZONE 'Asia/Saigon')::time < (h->>1)::time;
  IF NEW.closing_at_snapshot IS NULL THEN
    RAISE EXCEPTION 'Arrival must be within published opening intervals' USING ERRCODE = '23514';
  END IF;
  NEW.expires_at := LEAST(NEW.arrival_at + make_interval(mins => NEW.duration_minutes_snapshot),NEW.closing_at_snapshot);
  RETURN NEW;
END;
$$;

COMMIT;
