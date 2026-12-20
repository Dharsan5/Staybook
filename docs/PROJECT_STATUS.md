# Staybook handoff

## Local build
Android debug 0.1.0+1 was built for local development. APK size is 133,411,650 bytes. Android SDK build tools verified the v2 debug signature. Target API 36, minimum 24. Configure ADB reverse and the loopback backend before use. This package is unsuitable for public distribution.

SHA-256 `92638672A2513765FF2FC051C5D04E3B2DCB3590A16D563F3C54586D516AB05E`

|Reference|Contents|
|---|---|
|[Checklist](PROJECT_CHECKLIST.md) and [plan](IMPLEMENTATION_PLAN.md)|Verified increments and remaining release gates|
|[Stack](TECH_STACK.md), [architecture](ARCHITECTURE.md) and [file inventory](FILES.md)|Project structure, changed files, data model and technology decisions|
|[Security](SECURITY.md), [privacy](PRIVACY.md) and [threat model](THREAT_MODEL.md)|Authentication, isolation, support, payments and open controls|
|[Design system](DESIGN_SYSTEM.md), [skills](DESIGN_SKILLS.md), [UI review](UI_AUDIT.md) and [BLA assessment](BLA_ASSESSMENT.md)|Visual decisions, adapted local references and limits|
|[Testing](TESTING.md) and [commands](COMMANDS.md)|Windows, USB, performance sample and local checks|
|[Environment example](../.env.example), [OpenAPI](openapi.json), [deployment](DEPLOYMENT.md) and [scaling](SCALABILITY.md)|Configuration, database migrations, APK, AAB, iOS, hosting, backup, restore and deferred infrastructure|

## Implementation record

The operator console now includes a Reservations page with status, date, payment and reference search. History shows the payment events without exposing guest handles. Browser checks covered the keyboard, invalid filters and no matches. Six concurrent PostgreSQL workers made one simulated payment lookup. The offline transfer test preserved a paused check.

Migration 010 adds checkout_checks and indexes for reservation lookup. Operator API tests cover history, role boundaries, expiry before cleanup, tied timestamps, duplicate workers, restart delays and recovery after repeated failures.

20 December 2026 · Security continuation. Added migration 006, storage adapters, reauthentication and session epoch validation. Recovery, reset and revocation checks passed on SQLite and embedded PostgreSQL. Flutter screens integrated and visually inspected. The real PostgreSQL race passed with migration 006. The Android ARM64 debug build completed on Windows. Follow-up work added city suggestions, date availability and a nightly ceiling before pagination. Both database lifecycle tests and 16 Flutter tests passed. Reviewed both new Explore renders. Migration 007 adds photo galleries and listing revisions. Stale approvals are rejected. 33 Node and 18 Flutter tests passed including transfer and gallery fallbacks. Rechecked concurrency on real PostgreSQL with independent connections racing across rooms and one guest capped at three open holds.
Booking reports now isolate host totals and distinguish pay-at-property from sandbox captures. The operator sees the oldest 50 unresolved test refunds. Node checks passed with cancelled and late capture cases.

Migration 008 adds private nicknames and an in-app support inbox with encrypted messages, operator replies and withdrawable deletion review requests. No data purge runs. Original Staybook launch art replaces the generated Flutter assets.

Migration 009 adds host-only room closures. Blocked dates are excluded in search, quote and hold. Cross-room hold limits and simultaneous closure versus hold were exercised on PostgreSQL 17.12. Confirmed stays now have in-app arrival and departure reminders. Duplicate test refunds emit only one completed-refund notice.

The Windows checks include 33 Node tests and 21 Flutter tests, separate Chrome MFA, approval and support workflows, a separate PostgreSQL concurrency test and debug package checks. Chrome used synthetic loopback data and a temporary browser profile. Two inherited checkout permissions were removed. Debug APK path is mobile/build/app/outputs/flutter-apk/app-debug.apk. No iOS build or physical device result is available.

Active directory C:\P Prj - pg app, based on commit 724806b. The local Git origin refers to the baseline checkout. No remote changes. During directory clarification an interim copy was created at C:\p prj-pg app. Treat that copy as stale. The original tracked files at C:\project\Staybook were restored after byte comparisons against the interim copy. Early edits were archived under its ignored private folder. The Flutter SDK remains there under private\flutter. Work is uncommitted. No actual tenant DB copied. No payment credentials or external accounts configured.
Use docs/PROJECT_CHECKLIST.md for verification status and docs/TESTING.md for reruns. Continue with device tests, hosted PostgreSQL CI, host vetting and the payment and privacy release gates before any external pilot.
