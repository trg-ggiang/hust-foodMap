-- Development demo only. Hours, portions and visit duration are illustrative.
BEGIN;
SET LOCAL search_path = foodmap, pg_catalog;
CREATE TEMP TABLE seed_catalog (
  slug text, name text, address text, latitude numeric, longitude numeric,
  image text, bytes bigint, menu jsonb
) ON COMMIT DROP;
INSERT INTO seed_catalog VALUES
('com', 'Cơm nhà Bách Khoa', '18 Tạ Quang Bửu, Hai Bà Trưng', 21.0035, 105.849, '/images/rice.jpg', 69501, '[{"name":"Cơm gà sốt teriyaki","price":35000,"groups":["Cơm"]},{"name":"Cơm thịt kho trứng","price":30000,"groups":["Cơm"]},{"name":"Cơm sườn nướng","price":40000,"groups":["Cơm"]}]'),
('bun', 'Bún chả cô Hạnh', '42 Trần Đại Nghĩa, Hai Bà Trưng', 21.0049, 105.8508, '/images/noodles.jpg', 108472, '[{"name":"Bún chả truyền thống","price":35000,"groups":["Bún & phở"]},{"name":"Bún chả nem","price":45000,"groups":["Bún & phở"]}]'),
('banh', 'Bánh mì Góc Nhỏ', '8 Lê Thanh Nghị, Hai Bà Trưng', 21.0017, 105.8497, '/images/banhmi.jpg', 60001, '[{"name":"Bánh mì trứng","price":20000,"groups":["Ăn nhanh"]},{"name":"Bánh mì thịt nướng","price":30000,"groups":["Ăn nhanh"]}]'),
('pho', 'Phở bò Tạ Quang Bửu', '65 Tạ Quang Bửu, Hai Bà Trưng', 21.0033, 105.8458, '/images/pho.jpg', 136552, '[{"name":"Phở tái","price":40000,"groups":["Bún & phở"]},{"name":"Phở tái nạm","price":50000,"groups":["Bún & phở"]}]'),
('chay', 'Bếp Xanh sinh viên', '12 ngõ 40 Tạ Quang Bửu', 21.0022, 105.8468, '/images/veggie.jpg', 82092, '[{"name":"Cơm rau củ","price":25000,"groups":["Ăn chay","Cơm"]},{"name":"Bún nấm","price":35000,"groups":["Ăn chay","Bún & phở"]}]'),
('cafe', 'Trạm cà phê', '22 Trần Đại Nghĩa, Hai Bà Trưng', 21.007, 105.8504, '/images/coffee.jpg', 116529, '[{"name":"Cà phê sữa","price":25000,"groups":["Đồ uống"]},{"name":"Trà đào","price":35000,"groups":["Đồ uống"]}]');

DO $seed$
DECLARE
  owner_id uuid;
  sample record;
  dish jsonb;
  group_name text;
  asset_id uuid;
  venue_id uuid;
  menu_id uuid;
BEGIN
  SELECT id INTO owner_id FROM users WHERE role = 'owner' AND locked_at IS NULL;
  IF owner_id IS NULL THEN RAISE EXCEPTION 'Create an active system owner before importing demo data'; END IF;

  FOR sample IN SELECT * FROM seed_catalog LOOP
    -- Preserve local edits on repeat runs.
    IF EXISTS (SELECT 1 FROM restaurants WHERE public_slug = sample.slug) THEN CONTINUE; END IF;
    INSERT INTO media_assets(storage_key, mime_type, byte_size, state, uploaded_by)
    VALUES (sample.image, 'image/jpeg', sample.bytes, 'ready', owner_id)
    ON CONFLICT (storage_key) DO NOTHING;
    SELECT id INTO asset_id FROM media_assets WHERE storage_key = sample.image AND state = 'ready';

    INSERT INTO restaurants(public_slug, name, address, latitude, longitude,
      thumbnail_asset_id, opening_time, closing_time, visit_duration_minutes,
      data_source, created_by, updated_by)
    VALUES (sample.slug, sample.name, sample.address, sample.latitude,
      sample.longitude, asset_id, '08:00', '21:00', 45, 'sample', owner_id, owner_id)
    RETURNING id INTO venue_id;

    FOR dish IN SELECT value FROM jsonb_array_elements(sample.menu) LOOP
      INSERT INTO dishes(restaurant_id, name, image_asset_id)
      VALUES (venue_id, dish->>'name', asset_id) RETURNING id INTO menu_id;
      INSERT INTO dish_options(dish_id, name, price_vnd)
      VALUES (menu_id, 'Tiêu chuẩn', (dish->>'price')::numeric);
      FOR group_name IN SELECT jsonb_array_elements_text(dish->'groups') LOOP
        INSERT INTO dish_categories(name) VALUES (group_name)
        ON CONFLICT (lower(name)) DO NOTHING;
        INSERT INTO dish_category_links(dish_id, category_id)
        SELECT menu_id, id FROM dish_categories WHERE lower(name) = lower(group_name);
      END LOOP;
    END LOOP;
  END LOOP;
END
$seed$;
COMMIT;
