# Staybook storage

SQLite at private/stay.db remains the default. An explicitly configured STAYBOOK_DATABASE_URL selects PostgreSQL. A failed connection or invalid URL does not switch databases. Neither server startup nor tests migrate persistent storage.

## Application boundary

backend/database.mjs selects a storage adapter and exposes a common repository. Await add, account, consume, read, update, change and close. The seed method decrypts locally. update takes a synchronous domain callback. Use backend/workspace.mjs for role checks and response filtering, including inside update. The change convenience method validates domain commands only. Keep it out of request handlers.

SQLite retains its original encrypted per-record layout. PostgreSQL stores the encrypted account snapshot, including properties, in one row. Each operation acquires a client, begins a transaction, selects staybook_runtime and sets the owner locally. Updates lock the row. A failed rollback discards the client. The account handle, password verifier, salt and OTP replay counter remain database metadata. RLS applies per owner. Property and member permissions are enforced by the server.

The database trusts the service to choose the owner. A party with direct SQL access to the runtime login can change the custom setting. Keep credentials server-side and do not expose an arbitrary SQL endpoint. See PostgreSQL's [row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html) and [transaction-local settings](https://www.postgresql.org/docs/current/sql-set.html).

## Local verification

Run `npm run test:db` for in-memory SQLite and embedded PostgreSQL tests, or `npm test` for the complete suite. Tests generate their own keys and fictional customers. They do not need either database URL. PGlite runs a single embedded session through a test adapter. It does not establish a network connection through pg.

## Future PostgreSQL provisioning

1. Use a fresh dedicated database and a cluster without a conflicting staybook_runtime role. The original backend/schema.sql is migration 1. Do not run it separately. Existing unversioned PostgreSQL installations need a reviewed baseline before using this runner.
2. Provide a separate, trusted administrative connection through STAYBOOK_MIGRATION_URL only to the migration process. Use a TLS PostgreSQL URL with an explicit host and database, without query parameters. The first migration creates a NOLOGIN role. Use `npm run db:migrate` only against the intended database. No service credentials are created by the runner.
3. The runner takes a transaction-scoped advisory lock, checks ordered SHA-256 history under staybook_meta and applies pending scripts atomically. Migration 2 adds a restrictive owner guard. Append future scripts to the ordered list in backend/migrate.mjs. Never edit an applied migration. A failure rolls back the batch.
4. Have the administrator grant staybook_runtime membership to a separate non-owner application login without superuser, role administration, schema creation or BYPASSRLS privileges. Keep the migration URL out of the application environment. Use STAYBOOK_DATABASE_URL and an externally managed STAYBOOK_KEY for the application.
5. Before switching any existing installation, rehearse a backed-up SQLite export, import and reconciliation separately. These migrations create PostgreSQL structures only. They never transfer SQLite rows or change existing credentials.

## Checks pending on a real server

Verify pg network authentication and TLS certificate rejection, restricted login grants, role switching and direct access denial. Exercise concurrent writers, stale revisions, simultaneous migration attempts, connection reuse after failure, pool exhaustion, backups and restore. Re-run customer isolation through the real HTTP service and database pool before enabling customer traffic.
