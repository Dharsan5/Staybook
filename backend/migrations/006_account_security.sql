ALTER TABLE staybook.accounts
  ADD COLUMN session_epoch bigint NOT NULL DEFAULT 0 CHECK (session_epoch >= 0),
  ADD COLUMN recovery text,
  ADD COLUMN recovery_until bigint;
GRANT UPDATE (session_epoch, recovery, recovery_until, salt, hash)
  ON staybook.accounts TO staybook_runtime;
