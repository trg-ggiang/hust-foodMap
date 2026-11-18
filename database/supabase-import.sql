BEGIN;

CREATE SCHEMA IF NOT EXISTS foodmap;

CREATE TABLE IF NOT EXISTS foodmap.restaurant_source_records (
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

ALTER TABLE foodmap.restaurant_source_records ENABLE ROW LEVEL SECURITY;

INSERT INTO foodmap.restaurant_source_records (
  source_url, restaurant_name, published_address, observed_on,
  listing_price_min_vnd, listing_price_max_vnd, published_hours
) VALUES
  ('https://shopeefood.vn/ha-noi/com-tho-bach-khoa-ta-quang-buu?source_url=foody_ordernow_mobile',
   'Cơm Thố Bách Khoa', '111 K2, ngõ 48 Tạ Quang Bửu, Hà Nội', '2026-11-18', 25000, 50000, '10:00–14:59 và 17:00–21:00'),
  ('https://shopeefood.vn/ha-noi/banh-mi-nhu-y-tran-dai-nghia-',
   'Bánh Mì Như Ý', 'Ki ốt 126, chợ Bách Khoa, Trần Đại Nghĩa, Hà Nội', '2026-11-18', 15000, 25000, '06:00–23:00'),
  ('https://shopeefood.vn/ha-noi/bun-ca-thai-binh-ta-quang-buu',
   'Bún Cá Thái Bình', '27 ki ốt 11 Tạ Quang Bửu, Hà Nội', '2026-11-18', 30000, 50000, '07:00–13:50 và 18:30–21:30'),
  ('https://shopeefood.vn/ha-noi/phuc-long-coffee-tea-tran-dai-nghia',
   'Phúc Long Trần Đại Nghĩa', '69 Trần Đại Nghĩa, Hà Nội', '2026-11-18', 45000, 60000, '07:30–21:30')
ON CONFLICT (source_url) DO UPDATE SET
  restaurant_name = EXCLUDED.restaurant_name,
  published_address = EXCLUDED.published_address,
  observed_on = EXCLUDED.observed_on,
  listing_price_min_vnd = EXCLUDED.listing_price_min_vnd,
  listing_price_max_vnd = EXCLUDED.listing_price_max_vnd,
  published_hours = EXCLUDED.published_hours
WHERE EXCLUDED.observed_on >= restaurant_source_records.observed_on;

COMMIT;

SELECT restaurant_name, published_address, observed_on FROM foodmap.restaurant_source_records ORDER BY restaurant_name;
