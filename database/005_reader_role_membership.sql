-- Supabase's postgres role is not a true superuser. A role creator may receive
-- ADMIN OPTION without SET OPTION, so grant explicit membership for deployment
-- verification. This does not give the reader any access to private base tables.
BEGIN;
GRANT foodmap_catalog_reader TO CURRENT_USER;
COMMIT;
