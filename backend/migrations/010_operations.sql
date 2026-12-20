SET LOCAL search_path TO staybook;
-- @include operations.sql
REVOKE ALL ON checkout_checks FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON checkout_checks TO staybook_runtime;
