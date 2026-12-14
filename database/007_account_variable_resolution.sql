BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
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
    UPDATE visit_plans SET status='expired' WHERE user_id=uid AND status='planned' AND expires_at<=now();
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

COMMIT;
