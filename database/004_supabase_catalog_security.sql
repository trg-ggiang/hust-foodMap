-- Backend-only Supabase deployment. No browser grants or user-data policies.
BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
SET LOCAL lock_timeout = '10s';

ALTER TABLE restaurant_source_records
  ADD COLUMN restaurant_id uuid REFERENCES restaurants(id) ON DELETE SET NULL,
  ADD COLUMN imported_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  ADD COLUMN verification_status text NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified','verified','rejected'));
CREATE INDEX restaurant_source_records_restaurant_idx
  ON restaurant_source_records(restaurant_id) WHERE restaurant_id IS NOT NULL;

-- A deliberately narrow owner-executed view is the only application entry point.
-- Its owner can read the RLS-protected base tables; the reader cannot. Never add
-- private user fields, review bodies, tokens or individual plans to this view.
CREATE VIEW api_restaurant_catalog WITH (security_barrier = true) AS
SELECT c.public_id, c.data_source, c.updated_at,
  jsonb_build_object(
    'id', c.public_id, 'name', c.name,
    'category', CASE WHEN 'Ăn chay' = ANY(c.categories) THEN 'Ăn chay'
      ELSE coalesce(c.categories[1], 'Khác') END,
    'categories', to_jsonb(c.categories), 'address', c.address,
    'price', c.min_price_vnd, 'maxPrice', c.max_price_vnd,
    'rating', coalesce(rating.average_stars, 0),
    'reviews', coalesce(rating.reviewer_count, 0),
    'walk', 0, 'wait', 0, 'open', c.is_open,
    'crowd', NULL, 'plans', coalesce(plans.planned_people, 0),
    'coordinate', jsonb_build_array(c.longitude, c.latitude),
    'image', c.thumbnail_key,
    'reason', coalesce(c.description, CASE WHEN c.data_source = 'sample'
      THEN 'Dữ liệu minh họa phục vụ kiểm thử và trình diễn.'
      ELSE 'Thông tin cần đối chiếu và xác minh tại quán.' END),
    'amenities', '[]'::jsonb, 'menu', menu.items
  ) AS payload
FROM restaurant_catalog c
LEFT JOIN current_rating_stats rating ON rating.restaurant_id = c.id
LEFT JOIN restaurant_planned_counts plans ON plans.restaurant_id = c.id
JOIN LATERAL (
  SELECT jsonb_agg(jsonb_build_object(
    'name', d.name || CASE WHEN o.name = 'Tiêu chuẩn' THEN '' ELSE ' - ' || o.name END,
    'price', o.price_vnd
  ) ORDER BY d.sort_order, d.id, o.sort_order, o.id) AS items
  FROM dishes d JOIN dish_options o ON o.dish_id = d.id AND o.is_available
  JOIN media_assets asset ON asset.id = d.image_asset_id AND asset.state = 'ready'
  WHERE d.restaurant_id = c.id AND d.status = 'available'
) menu ON menu.items IS NOT NULL
WHERE c.min_price_vnd IS NOT NULL AND c.max_price_vnd IS NOT NULL;

DO $security$
DECLARE entry record; role_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'foodmap_catalog_reader') THEN
    CREATE ROLE foodmap_catalog_reader NOLOGIN;
  END IF;
  FOR entry IN SELECT tablename FROM pg_tables WHERE schemaname = 'foodmap' LOOP
    EXECUTE format('ALTER TABLE foodmap.%I ENABLE ROW LEVEL SECURITY', entry.tablename);
  END LOOP;
  FOR role_name IN SELECT rolname FROM pg_roles
    WHERE rolname IN ('anon','authenticated','service_role','foodmap_catalog_reader') LOOP
    EXECUTE format('REVOKE ALL ON SCHEMA foodmap FROM %I', role_name);
    EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA foodmap FROM %I', role_name);
    EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA foodmap FROM %I', role_name);
  END LOOP;
END;
$security$;
REVOKE ALL ON SCHEMA foodmap FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA foodmap FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA foodmap FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA foodmap REVOKE ALL ON TABLES FROM PUBLIC;
ALTER DEFAULT PRIVILEGES IN SCHEMA foodmap REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
GRANT USAGE ON SCHEMA foodmap TO foodmap_catalog_reader;
GRANT SELECT ON api_restaurant_catalog TO foodmap_catalog_reader;
COMMENT ON VIEW api_restaurant_catalog IS
  'Intentional owner-executed public projection for the restricted NestJS reader. Base tables remain private; zero rating means no eligible reviews, not fabricated ratings. walk/wait zero are unset placeholders; client computes route time.';
COMMIT;
