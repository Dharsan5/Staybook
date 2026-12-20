# Verification command record
Run from the root unless noted. Diagnostic reads, local file edits and log redirection are omitted. No user DB was opened. The full terminal logs retained locally under private are ignored by Git.

~~~powershell
git status --short
git log -1 --oneline
node -v
adb devices
npm.cmd test
git clone --depth 1 --branch stable https://github.com/flutter/flutter.git private/flutter
.\private\flutter\bin\flutter.bat --version
npm.cmd install -D --save-exact react react-dom @types/react @types/react-dom esbuild prettier @types/node@24 --ignore-scripts --no-audit
~~~

The first group ran in the original checkout. Reference clones were shallow read-only source inspections. After the directory correction, implementation and the final checks ran in C:\P Prj - pg app. This session uses C:\project\Staybook\private\flutter on the process PATH. Flutter was scaffolded once per working directory during the path corrections.

~~~powershell
npm.cmd ci --ignore-scripts --no-audit
flutter --no-version-check create --org in.staybook --project-name staybook --platforms=android,ios --empty mobile
Push-Location mobile
flutter --no-version-check pub add flutter_riverpod go_router dio flutter_secure_storage intl
flutter --no-version-check doctor -v
flutter --no-version-check pub get
flutter --no-version-check pub add razorpay_flutter:1.4.7
dart fix --apply --code=curly_braces_in_flow_control_structures
dart format lib test
flutter --no-version-check test --no-pub --update-goldens --reporter expanded
flutter --no-version-check analyze --no-pub
flutter --no-version-check test --no-pub --reporter expanded
Pop-Location
npm.cmd run typecheck
npm.cmd run build
node --test nightly.test.mjs
node --test transfer.test.mjs
node --test api.test.mjs
node --test checkout.test.mjs
node --test --test-concurrency=1 nightly.test.mjs transfer.test.mjs
node --test account.test.mjs
.\scripts\brand.ps1
node --test admin/render.test.mjs
npm.cmd audit --omit=dev --audit-level=high
npm.cmd audit --audit-level=high
node scripts/benchmark.mjs
.\scripts\run-tests.ps1
git diff --check
~~~

Do not rerun scaffolding or update goldens during ordinary verification. Use TESTING.md instead. For Android the SDK was copied locally and the Gradle 9.5.0 binary distribution verified against its SHA-256 checksum. The old all-distribution download stalled. The default SDK manager split the NDK identifier, so installation used Android CLI directly.

~~~powershell
$env:ANDROID_HOME="$pwd\private\sdk"
$env:ANDROID_SDK_ROOT=$env:ANDROID_HOME
$env:GRADLE_USER_HOME="$pwd\private\gradle"
& "$env:ANDROID_HOME\cmdline-tools\latest\bin\android.exe" "--sdk=$env:ANDROID_HOME" sdk install 'ndk;28.2.13676358'
Set-Location mobile
flutter --no-version-check build apk --debug --no-pub --target-platform android-arm64 --dart-define=API_ORIGIN=http://127.0.0.1:4173
~~~

## Local PostgreSQL concurrency
An optional testing-only binary package was unpacked under private. No npm install scripts, global install, Windows service or real credentials. The harness creates a new loopback cluster with a random SCRAM password, runs postgres.test.mjs on an empty staybook_test DB and stops that cluster. It leaves the synthetic files under private/pg17 for diagnostics.

~~~powershell
New-Item -ItemType Directory -Force private/pg17
Push-Location private/pg17
npm.cmd pack @embedded-postgres/windows-x64@17.12.0-beta.19 --ignore-scripts --silent
tar.exe -xf embedded-postgres-windows-x64-17.12.0-beta.19.tgz
Pop-Location
node private/pgtest.mjs
~~~

## Subsequent checks in the corrected directory
The APK build used the process-local SDK and Gradle paths shown above. Run package verification from the repository root. Playwright Core is a development dependency. Browser tests use an already installed Chrome with a temporary profile.

~~~powershell
npm.cmd install -D --save-exact playwright-core --ignore-scripts --no-audit --no-fund
node --test --test-concurrency=1 nightly.test.mjs checkout.test.mjs
node scripts/test-postgres.mjs
$env:STAYBOOK_TEST_SCREENSHOTS='on'
npm.cmd run test:admin
.\scripts\run-tests.ps1
.\scripts\verify-apk.ps1 -Sdk "$pwd\private\sdk"
npm.cmd audit --audit-level=high
git diff --check
~~~

The reusable equivalent from the root is `node scripts/test-postgres.mjs`. PostgreSQL reported 17.12. Six competing reservations for one room and range yielded one success and five conflicts. Host TLS and production role provisioning remain unverified.
