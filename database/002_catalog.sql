BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;

-- Preserve existing public links independently of the internal UUID.
ALTER TABLE restaurants
  ADD COLUMN public_slug text UNIQUE CHECK (public_slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  ADD COLUMN data_source text NOT NULL DEFAULT 'unverified'
    CHECK (data_source IN ('sample', 'unverified', 'verified'));

CREATE VIEW restaurant_catalog AS
SELECT r.id, coalesce(r.public_slug, r.id::text) AS public_id,
       r.name, r.address, r.latitude, r.longitude, r.description,
       r.data_source, r.updated_at, asset.storage_key AS thumbnail_key,
       r.opening_time, r.closing_time,
       (clock.local_time >= r.opening_time
         AND clock.local_time < r.closing_time) AS is_open,
       prices.min_price_vnd, prices.max_price_vnd,
       coalesce(groups.names, ARRAY[]::text[]) AS categories
FROM restaurants r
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
COMMIT;
