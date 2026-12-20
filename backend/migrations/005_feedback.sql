SET LOCAL search_path TO staybook;
-- @include feedback.sql
REVOKE ALL ON reviews FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON reviews TO staybook_runtime;
