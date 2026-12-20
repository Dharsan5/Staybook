SET LOCAL search_path TO staybook;
-- @include gallery.sql
REVOKE ALL ON listing_images,listing_versions FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON listing_images TO staybook_runtime;
GRANT SELECT,INSERT,UPDATE ON listing_versions TO staybook_runtime;
