SET LOCAL search_path TO staybook;
-- @include support.sql
REVOKE ALL ON profiles,support_requests FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE ON profiles,support_requests TO staybook_runtime;
