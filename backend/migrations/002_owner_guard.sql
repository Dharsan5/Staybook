-- Preserve the original permissive policy. This second policy is ANDed
-- with all permissive policies, including any added in later migrations.
ALTER TABLE staybook.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE staybook.accounts FORCE ROW LEVEL SECURITY;
CREATE POLICY owner_guard ON staybook.accounts AS RESTRICTIVE FOR ALL TO staybook_runtime
 USING (handle = NULLIF(current_setting('staybook.owner', true), ''))
 WITH CHECK (handle = NULLIF(current_setting('staybook.owner', true), ''));

REVOKE ALL ON SCHEMA staybook FROM PUBLIC;
REVOKE ALL ON staybook.accounts FROM PUBLIC;
REVOKE ALL ON staybook.accounts FROM staybook_runtime;
GRANT USAGE ON SCHEMA staybook TO staybook_runtime;
GRANT SELECT, INSERT ON staybook.accounts TO staybook_runtime;
GRANT UPDATE (last_step, snapshot) ON staybook.accounts TO staybook_runtime;
