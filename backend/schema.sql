-- Run once as a database administrator in a new dedicated database.
CREATE ROLE staybook_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE SCHEMA staybook;
CREATE TABLE staybook.accounts (
 handle text PRIMARY KEY,
 salt text NOT NULL,
 hash bytea NOT NULL,
 seed bytea NOT NULL,
 last_step bigint NOT NULL,
 snapshot bytea NOT NULL
);
ALTER TABLE staybook.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE staybook.accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY account_boundary ON staybook.accounts TO staybook_runtime
 USING (handle = current_setting('staybook.owner', true))
 WITH CHECK (handle = current_setting('staybook.owner', true));
GRANT USAGE ON SCHEMA staybook TO staybook_runtime;
GRANT SELECT, INSERT ON staybook.accounts TO staybook_runtime;
GRANT UPDATE (last_step,snapshot) ON staybook.accounts TO staybook_runtime;
