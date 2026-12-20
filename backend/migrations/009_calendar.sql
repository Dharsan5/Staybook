SET LOCAL search_path TO staybook;
-- @include calendar.sql
REVOKE ALL ON closed_nights FROM PUBLIC;
GRANT SELECT,INSERT,DELETE ON closed_nights TO staybook_runtime;
