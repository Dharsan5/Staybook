# Design and architecture

## One application, three delivery targets

The private Staybook screenshot and prior workflow guided the purple navigation, illustrated rent cards, tenant filters and payment controls. A desktop tracker becomes stacked mobile rows with bottom navigation and safe-area padding. The language switch changes labels, dates and reminder text. Artwork is original inline SVG. No external font or analytics requests.

| Layer | Source | Responsibility |
|---|---|---|
| Presentation | web/app.mjs, style.css, locale.mjs, art.mjs | Screens, dialogs, language, responsive layout, user events |
| Domain | web/model.mjs | Commands, input allowlists, occupancy rules, full monthly charges, state transitions |
| Payment intent | web/payment.mjs, vendor | Encode locally with no third-party QR service |
| Platform | capacitor.config.json, build.mjs | Package web assets for platform WebViews and generate a standalone demo |
| HTTP boundary | server.mjs | Static allowlist, origin checks, size limits, authenticated read and command endpoints |
| Identity | backend/auth.mjs, setup.mjs | Local onboarding, password hashing, TOTP, throttling and sessions |
| Persistence | backend/store.mjs | Owner-scoped SQL, transactions and authenticated encryption |

Capacitor keeps mobile and web behavior aligned while leaving the option to add native features later. The client is bundled locally, without a remotely loaded site or privileged plugins. The simple build combines the listed modules, which currently use single-line named imports. Switch to a standard module bundler before expanding the module graph. No client check grants access. Both the disposable demo and server use the same commands. The server independently validates every submitted command.

## Data flow and isolation

POST /api/login accepts a handle, passphrase and TOTP code. POST /api/read returns the authenticated owner's snapshot. POST /api/change accepts a revision and one command. POST /api/logout revokes the presented bearer. Credentials and command bodies are never placed in API URLs. Session tokens exist in client memory only. A server restart clears sessions. No localStorage, IndexedDB, cookies or service worker cache.

The authenticated handle determines the owner for every query. Clients cannot choose another owner. There is one property per owner. Residents are records within that property, never independent principals. All residents of an owner are visible to that owner. A future resident portal needs individual accounts, finer access rules and a new response model before it can be enabled.

Writes begin an immediate transaction, load the scoped snapshot, check its revision, validate the command, update changed records and commit. Any failure rolls back. A stale client must close its dialog and refresh before retrying. One owner and resident and month combination can have only one payment record. Room and bed allocation checks run inside the transaction.

## Why SQLite for this phase

The database lives on the server, shared by all three clients. Five strict tables store owners, rooms, people, payments and issues. Each child has an owner foreign key and a composite owner and record primary key. Values are bound parameters. Record contents are encrypted with AES-256-GCM using fresh 96-bit nonces and owner, table and identifier context. The profile and TOTP seed are also encrypted. Passwords use per-account salts and scrypt with N=131072, r=8 and p=1. The server key comes from the environment.

SQLite makes a small single-process private pilot possible without paid hosting or device-to-device replication. Security also depends on the application and host. This is not whole-file encryption. Owner handles, password hashes, salts, replay counters, room identifiers, payment record identifiers including month, relationships and counts remain visible. An attacker controlling the server process can access decrypted data. Use private disk permissions, full-disk encryption, a separate managed key and encrypted backups.

SQLite serializes writers. Snapshot reads and synchronous database work scale with property size. Before a multi-server launch or heavy concurrent use, migrate to managed PostgreSQL with owner and property keys, normalized lease and invoice tables, constraints, row-level security, a least-privileged application role and shared session and rate-limit services. Test the migration and restore before switching. SQLite has no database-enforced row-level policies here.

## Security boundaries

- Local setup only, no public registration. Sessions use random 256-bit bearer tokens, server-side digests, 15-minute idle and eight-hour absolute limits. Codes are single-use, checked within one adjacent 30-second step. The client also clears its session after 15 minutes without API activity. Network failure during logout can leave the old server session active until expiry.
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
