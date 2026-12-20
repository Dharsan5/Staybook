SET LOCAL search_path TO staybook;
-- @include nightly.sql
REVOKE ALL ON listings, bookings, occupied, favorites, activity FROM PUBLIC;
GRANT SELECT, INSERT, UPDATE ON listings, bookings TO staybook_runtime;
GRANT SELECT, INSERT, DELETE ON occupied, favorites TO staybook_runtime;
GRANT SELECT, INSERT ON activity TO staybook_runtime;
