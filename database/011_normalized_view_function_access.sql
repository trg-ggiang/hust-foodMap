BEGIN;
SET LOCAL search_path=foodmap,pg_catalog;
-- View callers need EXECUTE for scalar functions in view expressions.
-- This pure calculation reads no tables and accepts no account identifiers.
GRANT EXECUTE ON FUNCTION plan_expires_at(timestamptz,smallint,timestamptz) TO foodmap_catalog_reader;
COMMIT;
