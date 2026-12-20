SET LOCAL search_path TO staybook;
-- @include settlements.sql
REVOKE ALL ON checkout_orders, captures FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON checkout_orders, captures TO staybook_runtime;
