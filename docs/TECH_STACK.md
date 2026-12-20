# Stack and decisions
- Node 24.18.0, native HTTP, node:sqlite, pg, TypeScript 7.1.2 and the existing ESM modules. Keep the module boundary instead of adding a second server. The existing accounts, billing and TOTP flows remain authoritative. Node crypto implements Argon2id for new accounts.
- Flutter stable 3.50.3, Dart 3.14.3, Material UI 1.1, Riverpod 3.5, GoRouter 18, Dio 5, flutter_secure_storage 11, intl, uuid and razorpay_flutter 1.4.7. pubspec.lock pins resolved packages. The memory-only public cache does not require Drift.
- React 19.3, TypeScript and esbuild compile a small same-origin console. No separate hosting account. Preserve Capacitor 8 for existing mobile PG operations.
- node:test, PGlite, Playwright Core with isolated installed Chrome and flutter_test. No external analytics, push, live payments or third-party identity service enabled. See SECURITY.md for deployment boundaries.
