# Design and architecture

## One application, three delivery targets

The private Staybook screenshot and prior workflow guided the purple navigation, illustrated rent cards, tenant filters and payment controls. A desktop tracker becomes stacked mobile rows with bottom navigation and safe-area padding. The language switch changes labels, dates and reminder text. Artwork is original inline SVG. No external font or analytics requests.

| Layer | Source | Responsibility |
|---|---|---|
| Presentation | web/app.mjs, web/components.mjs, style.css, locale.mjs, art.mjs | Screens, dialogs, language, responsive layout, user events |
| Domain | web/model.mjs | Commands, input allowlists, occupancy rules, full monthly charges, state transitions |
| Payment intent | web/payment.mjs, vendor | Encode locally with no third-party QR service |
| Platform | capacitor.config.json, build.mjs | Package web assets for platform WebViews and generate a standalone demo |
| HTTP boundary | web/api.mjs, server.mjs | Static allowlist, origin checks, size limits, authenticated read and command endpoints |
| Identity | backend/auth.mjs, setup.mjs | Local onboarding, password hashing, TOTP, throttling and sessions |
| Permissions | backend/policy.ts, backend/workspace.mjs | Role allowlists, property selection and response filtering |
| Persistence | backend/database.mjs, backend/store.mjs, backend/postgres.mjs, backend/vault.mjs | Owner-scoped SQL, transactions and authenticated encryption |

Capacitor keeps mobile and web behavior aligned while leaving the option to add native features later. The client is bundled locally, with a local print plugin for receipt text. The separate Live build alone loads the development server. The simple build combines the listed modules, which currently use single-line named imports. Switch to a standard module bundler before expanding the module graph. No client check grants access. Both the disposable demo and server use the same commands. The server independently validates every submitted command.

## Data flow and isolation

POST /api/login accepts a handle, passphrase and TOTP code. POST /api/read returns the authenticated owner's snapshot. POST /api/change accepts a revision and one command. POST /api/logout revokes the presented bearer. Credentials and command bodies are never placed in API URLs. Session tokens exist in client memory only. A server restart clears sessions. No localStorage, IndexedDB, cookies or service worker cache.

The server resolves the actor from a session. A workspace key identifies an owner and property. Access is checked on every read and again inside each locked update. Only the owner can grant or revoke roles for an existing username. A shared workspace never includes other property snapshots. Managers get operational data. Staff get complaints and bed references. Tenants get their own resident, payment, deposit and complaint data while checked in. Authorization is also required for actions. A revoked user may retain previously rendered information until refresh or session expiry.

SQLite uses BEGIN IMMEDIATE. PostgreSQL locks the account row before checking scope and revision. One resident/month record contains individual payment parts. Prior full-payment records without an amount are treated as fully paid. Only the current month gets new deposit, refund or expense entries.

## Storage choices

The database lives on the server, shared by all three clients. Six strict tables store owners, rooms, people, payments, issues and financial entries. The encrypted profile stores additional property snapshots, team grants and subscription records. Each child has an owner foreign key and a composite owner and record primary key. Values are bound parameters. Record contents are encrypted with AES-256-GCM using fresh 96-bit nonces and owner, table and identifier context. The profile and TOTP seed are also encrypted. Passwords use per-account salts and scrypt with N=131072, r=8 and p=1. The server key comes from the environment.

SQLite makes a small single-process private pilot possible without paid hosting or device-to-device replication. Security also depends on the application and host. This is not whole-file encryption. Owner handles, password hashes, salts, replay counters, room identifiers, payment record identifiers including month, relationships and counts remain visible. An attacker controlling the server process can access decrypted data. Use private disk permissions, full-disk encryption, a separate managed key and encrypted backups.

SQLite serializes writers. Snapshot reads and synchronous database work scale with property size. SQLite has no database-enforced row-level policies.

For a fresh PostgreSQL installation, use the [versioned migrations](DATABASE.md) and grant membership of staybook_runtime to a dedicated login without superuser, ownership or BYPASSRLS. Supply STAYBOOK_DATABASE_URL as a protected PostgreSQL URL without query parameters. The pg pool requires a trusted TLS certificate. Keep STAYBOOK_KEY separate. No existing SQLite data is imported or changed. Unset the URL to use SQLite.

The adapter stores an encrypted account snapshot and scopes each transaction to its owner. RLS filters accidental cross-owner queries. The server chooses this context, so RLS does not protect against a compromised application process. Only embedded PGlite has been tested. Before commercial scale, normalize properties, invoices and membership, add migrations and backup restore tests, exercise a real restricted PostgreSQL login and move throttling and sessions to shared storage.

## Gradual TypeScript migration

Run `npm run typecheck` or `npm test`. The compiler uses one thread and saves incremental metadata under node_modules/.cache/staybook. The USB watcher continues to rebuild the JavaScript client independently.

New application TypeScript files use strict checking, exact optional properties and checked index access. Use explicit .ts imports and erasable types for Node 24 backend code. Workspace key parsing, permissions and subscription reconciliation use this approach. The original JavaScript entry points still work.

For web modules, add the .mjs file to tsconfig.json, enable `// @ts-check` and document inputs in JSDoc. The transport, payment URI and UI helpers demonstrate this pattern. Add new runtime web modules to bundle.mjs in dependency order. The bundler does not transpile raw .ts or JSX. Legacy JavaScript outside this opt-in set remains unchecked.

## Next architecture steps

Keep TypeScript incremental. Expand the typed permission layer into shared command and response types, then move page-specific event handlers out of web/app.mjs. Keep web/model.mjs free of DOM and database calls. Retain the separate browser transport, server authorization, database adapters and vault. The current small bundler expects flat named imports and unique symbols.

## Security boundaries

- Local setup and optional two-step registration. Enrollment is rate limited, expires in five minutes and consumes the verification code. Sessions use random 256-bit bearer tokens, server-side digests, 15-minute idle and eight-hour absolute limits. Codes are single-use, checked within one adjacent 30-second step. The client also clears its session after 15 minutes without API activity. Network failure during logout can leave the old server session active until expiry.
- Login attempts have in-memory account and network limits and a two-hash concurrency cap. A reverse proxy makes network limits shared across clients. This can cause lockouts and is not distributed abuse protection.
- Local development uses loopback HTTP only. Remote origins require HTTPS configuration and trusted TLS termination. Native origins are restricted to capacitor://localhost and https://localhost. CORS is a browser control. Bearer validation is still required. The server serves an explicit set of files and sends no-store, referrer, CSP and MIME protections.
- Inputs use narrow field lists and bounded formats. Complaint categories avoid unrestricted text. The app has no upload endpoint. No validation can stop a user from deliberately misusing allowed fields. Never enter government identifiers.
- QR output is generated from the owner's UPI address. WhatsApp is the only intended external handoff and requires a distinct user action. No background reminders, automatic collection or payment verification.

## References and design influences

- [Capacitor GitHub](https://github.com/ionic-team/capacitor) and [installation guide](https://capacitorjs.com/docs/v8/getting-started) for the native container and bundled assets.
- [SQLite guidance](https://www.sqlite.org/whentouse.html) and [Node SQLite](https://nodejs.org/api/sqlite.html) for the single-server boundary and prepared statements.
- [OWASP MASVS on GitHub](https://github.com/OWASP/masvs), [password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) and [cryptographic storage](https://cheatsheetseries.owasp.org/cheatsheets/Cryptographic_Storage_Cheat_Sheet.html) as review references. No certification is claimed.
- Websites [HostelBuddy](https://www.hostelbuddy.in/) and [RentOk](https://rentok.com/) informed the focus on occupancy and rent at a glance.
- Reference apps [PG Manager](https://play.google.com/store/apps/details?id=com.pgmanager) for check-in, checkout and issues, [My PG Manager](https://play.google.com/store/apps/details?id=com.mypgmanager.system) for dashboard metrics, and [RentOk](https://play.google.com/store/apps/details?id=net.eazypg.eazypgmanager) for bed and UPI workflows. These are public product references only. Their code, brands, photos and identification features are not included.
