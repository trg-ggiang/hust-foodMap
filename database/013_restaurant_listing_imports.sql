BEGIN;

CREATE TABLE foodmap.restaurant_listing_imports (
  map_url text PRIMARY KEY REFERENCES foodmap.restaurant_source_records(source_url) ON DELETE RESTRICT,
  batch_key text NOT NULL,
  row_number integer NOT NULL CHECK (row_number > 0),
  source_name text NOT NULL,
  source_address text NOT NULL,
  area text NOT NULL,
  food_description text NOT NULL,
  address_source_url text NOT NULL CHECK (address_source_url LIKE 'https://%'),
  image_source_url text NOT NULL CHECK (image_source_url LIKE 'https://%'),
  direct_image_url text NOT NULL CHECK (direct_image_url LIKE 'https://%'),
  notes text,
  photo_jpeg bytea NOT NULL CHECK (octet_length(photo_jpeg) > 3),
  imported_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (batch_key, row_number)
);

ALTER TABLE foodmap.restaurant_listing_imports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON foodmap.restaurant_listing_imports FROM PUBLIC;

COMMIT;
