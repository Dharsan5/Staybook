# Staybook project progress

## 2026-12-19 · Android USB live reload completed

### Daily workflow

1. Connect one unlocked, USB-authorized Android phone. Check that `adb devices` shows it as `device`.
2. In the VS Code terminal at `C:\project\Staybook`, run `npm run dev:android`.
3. Leave the terminal running. The command builds, installs or updates, and opens **Staybook Live**. Look for `WebView rendered revision`.
4. Save changes to the existing source files in `web/` with Ctrl+S. The watcher also handles QR modules in `vendor/`. Each successful rebuild refreshes the whole page and resets temporary demo state. Edit source files instead of generated files in `www/`. Restart the command for native changes or changes to the bundler.
5. Press Ctrl+C in that terminal to stop serving and remove the USB mapping. Close Staybook Live. The original Staybook app remains available independently.

After an interrupted session, check `adb -d reverse --list`. If the previous Staybook session left its mapping behind, run `adb -d reverse --remove tcp:5173` and restart. Leave mappings owned by other tools alone. Port 5173 must also be free on the PC. After a cable disconnect, stop the command, reconnect and start again.

### Implementation decisions

- A separate debug-derived Gradle build type in `android/app/build.gradle` uses `android/app/src/live/` and the package `in.staybook.manager.live`. Only this variant permits HTTP to 127.0.0.1. Main Capacitor configuration and Android manifest are unchanged.
- `dev-android.mjs` binds to PC loopback, uses ADB reverse and sends reload events to the WebView. It serves only the named web assets and reload endpoints. Use fictional data only. Live mode always uses the demo and ignores STAYBOOK_API.
- `bundle.mjs` shares the existing web build logic between the production build and the in-memory dev server. No additional dependencies. Syntax errors in the bundled JavaScript keep the previous revision available.
- Each start uses the cached Gradle wrapper and offline dependencies, one worker, a 1 GB Java heap, serial GC, no parallel projects and no persistent daemon. Saves require no Gradle or APK work. Normal builds retain their existing Gradle settings.
- Pre-change copies of the affected files and generated web outputs are in `C:\project\Staybook-backup-20261219-163240`.

### Verification

- Android prerequisites passed. Built the live APK and merged release assets and manifest offline. Verified the release configuration has no live URL or HTTP exception. No signed release build was tested.
- Ran `npm run dev:android` on a Samsung SM-M315F (API 31). Both packages were installed side by side. The WebView reported a populated app root on initial load and after separate unchanged-content saves of `web/style.css` and `web/app.mjs`. This tested the save and render cycle without a visual design review.
- Checked that package.json and backend/store.mjs returned 404 over HTTP. Verified Ctrl+C removed the mapping and stopped the listener. The live app was closed after testing.
- `npm test` passed all seven tests and the render and startup smoke checks. Production web outputs and demo matched the backup byte for byte.
- One Gradle invocation had a temporary socket bind failure. A retry succeeded. An SDK XML version warning was non-blocking.

## 2026-12-19 · UI, architecture and product pilot

**Status** — Local pilot verified on Windows and one Android phone. Commercial launch remains pending. No credentials were changed, money collected, messages sent, code pushed or services deployed. The temporary servers and USB mapping were stopped. The original Android package was left installed and unchanged.

**Backup** — C:\project\Staybook-phase2-20261219-163954 contains the earlier web and backend sources, manifests for npm, documentation, generated web files and the affected native sources and assets. It is a source backup. It does not back up a customer database.

### Phase 2 · Interface

- Purple dashboard, occupancy and vacancy counts, horizontal grapheme-aware initials, search and filters on all four pages, room utilization bars, vacant bed assignment and moves.
- Payment balance, partial confirmations, receipts, expense and deposit forms, maintenance queue, empty states, keyboard focus, busy indicators and English and Tamil copy.
- Inspected the English and Tamil dashboard, room layout, rent rows and receipt on a Samsung SM-M315F running Android API 31. Android print preview opened and was cancelled. No paper or PDF file was produced. Small-screen, tablet, desktop browser, screen-reader and iOS checks remain incomplete.

### Phase 3 · Architecture

- Extracted web/components.mjs, web/api.mjs and backend/vault.mjs. Added backend/policy.ts for action permissions, backend/workspace.mjs for object access and response filtering, and backend/database.mjs for the PostgreSQL adapter. See ARCHITECTURE.md.
- Approved additions are pg, TypeScript and @electric-sql/pglite. The mobile app continues to use the shared web bundle. The UI controller still contains event and rendering code for several screens.
- Applied the per-request access check guidance in the [OWASP authorization guide](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html). PostgreSQL policies use a restricted role and a transaction-local owner setting. See [PostgreSQL row security](https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Independent security testing remains necessary.

### Phase 4 · Identity and properties

- Opt-in registration requires an authenticator code. The signup code is consumed. Login uses the existing password and TOTP controls. The disposable `npm run pilot` workspace enables enrollment on loopback without modifying private/stay.db.
- Owners can create properties, grant existing accounts scoped roles and revoke access. Each property has separate data. Share a property key privately after verifying the recipient. A tenant must be tied to an active resident. Staff receive only operational complaint and bed data. Managers cannot grant access.
- SQLite stays the default. The PostgreSQL schema and adapter use encrypted snapshots. Embedded PGlite tests covered row security, transactions and authentication. A standalone PostgreSQL server, TLS, connection pooling, production migration and restore have not been verified.

### Phase 5 · Operations and revenue

- Check-in, checkout, bed moves, current and historical bills, partial rent, refunds of security deposits, expenses and monthly and yearly reports. The full check-in and checkout month rule is preserved. Rent totals use bill month. Expenses use posting month.
- UPI QR supports a selected amount. Payment confirmation stays manual. WhatsApp opens a draft only after an explicit action in authenticated mode. No external messages or payments were tested. Receipts use browser or platform print services. PDF export depends on the device.
- Owners can record a Pilot or Portfolio preference. The local operator tool subscriptions.mjs can reconcile an already verified monthly payment and report annual revenue per owner. Duplicate months are rejected. No paid plan pricing, automated charging, entitlement limits, recurring gateway, refunds for rent or tax invoicing were configured.
- Local marketing page at /welcome. `npm run preview` uses port 4174. `npm run pilot` uses port 4173. Neither is public.

### Phase 6 · Verification and release

- `npm test` passed strict TypeScript checking, 14 tests, screen smoke checks and five simulated startup cases. Both local servers returned their landing page, stylesheet, app and demo routes. Verified that only the disposable pilot enables registration by default.
- `npm run prepare:mobile` refreshed both projects. Offline Gradle successfully built live, debug, unsigned release APKs and the release AAB. Inspected the embedded config in all four outputs. Only Live uses port 5173. These artifacts are demo-only without an API origin.
- Outputs are under android/app/build/outputs/apk and android/app/build/outputs/bundle/release. The Android signing key and store publishing are untouched. iOS assets and a native receipt print handler are prepared. Swift compilation, printing, simulator testing and signing require a Mac with Xcode.

### Remaining before commercial use

1. Test a dedicated PostgreSQL installation with a restricted login, migrations and restored backups. Validate multi-user load, key management, audit history, retention, corrections and account recovery.
2. Verify the authenticated app against a trusted HTTPS staging service. Complete external security, privacy, accessibility and bilingual device reviews. Keep fictional data until these checks pass.
3. Decide prices, plan entitlements and payment provider. Obtain explicit authorization before live integrations, external communications or charges.
4. Test iOS, validate signed builds, review store assets, signing and distribution. Publication and deployment require separate authorization.

## 2026-12-19 · Database follow-up

- Verified local pg 8.23.1 in dependencies and @electric-sql/pglite 0.6.3 in devDependencies. No additional packages were installed. Lockfile unchanged. Backup at C:\project\Staybook-db-20261219-165636.
- Kept SQLite as default. Extracted the PostgreSQL adapter and added a common repository, explicit versioned migration runner and restrictive RLS policy. See [DATABASE.md](DATABASE.md).
- `npm run test:db` passed all 9 reported checks. The complete `npm test` passed 23 tests, TypeScript checks, render smoke tests and five startup cases.
- Verified duplicate fictional customer details across owners, denied cross-owner reads and mutations, missing owner context, commit and rollback cleanup, forced RLS, grant restrictions, transactional migration failure, re-run safety and migration history mismatch detection. The pg imports loaded.
- Real PostgreSQL network and pool behavior, TLS, deployment login privileges, concurrent writers, concurrent migration locks, recovery and data transfer remain unverified. No standalone server was installed, no existing database was migrated, and nothing was deployed or published.

## 2026-12-19 · Strict TypeScript migration

- Verified TypeScript 7.1.2 in local devDependencies. No new packages. Backup at C:\project\Staybook-ts-20261219-165931.
- Replaced the single-file check with tsconfig.json and single-threaded incremental `npm run typecheck`. New application TypeScript modules are included automatically. The compiler produces no runtime files and does not run on each USB reload.
- Migrated subscription reconciliation and workspace key parsing to TypeScript, preserving JavaScript imports. Added strict JSDoc checks for web API calls, payment QR input and UI helpers. Remaining JavaScript migration is incremental.
- Verified that deliberate implicit any, null and amount type errors are caught in isolated tests. Clean type checking, 23 tests, client render checks and five startup simulations passed. Generated web, Android and iOS app.js copies matched.
- Offline Gradle assembled both Live and Debug APKs. No phone installation or publishing in this pass. Native iOS build and runtime testing still require macOS and Xcode.

## 2026-12-19 · Staybook Live blank screen fix

- USB debugging was unauthorized and the live server was stopped. After the phone owner approved debugging, the dashboard loaded over USB.
- Added a bundled offline demo to the Live variant only. On startup without a reachable server it shows the dashboard and an offline banner. The demo uses fictional data, resets on reload and reflects the last APK build. Run `npm run dev:android` to rebuild and start live updates.
- Installed the updated Live APK and verified both offline startup and a live CSS reload on the Samsung. Confirmed the release assets exclude the offline page and the standalone demo output is unchanged. Smoke checks passed. Left the offline dashboard open and stopped the test server.
