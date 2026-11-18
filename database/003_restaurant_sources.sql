BEGIN;
CREATE TABLE foodmap.restaurant_source_records (
  source_url text PRIMARY KEY CHECK (source_url LIKE 'https://%'),
  restaurant_name text NOT NULL CHECK (btrim(restaurant_name) <> ''),
  published_address text NOT NULL CHECK (btrim(published_address) <> ''),
  observed_on date NOT NULL,
  listing_price_min_vnd integer CHECK (listing_price_min_vnd >= 0),
  listing_price_max_vnd integer CHECK (listing_price_max_vnd >= listing_price_min_vnd),
  published_hours text,
  CHECK ((listing_price_min_vnd IS NULL) = (listing_price_max_vnd IS NULL))
);
REVOKE ALL ON foodmap.restaurant_source_records FROM PUBLIC;
COMMIT;
