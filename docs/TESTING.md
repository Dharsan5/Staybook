# Run from Windows PowerShell
Open C:\P Prj - pg app in VS Code. Use Node 24.18, Git, Flutter stable 3.50.3 with Dart 3.14.3, JDK 21, Android command-line tools, Android 36 and platform-tools. The session used the local SDK in the existing checkout. For a fresh workstation use the [Flutter Android setup guide](https://docs.flutter.dev/platform-integration/android/setup) and this optional project-local download. Avoid changing the machine PATH.

~~~powershell
Set-Location 'C:\P Prj - pg app'
$env:FLUTTER_ROOT = 'C:\project\Staybook\private\flutter'
if (!(Test-Path "$env:FLUTTER_ROOT\bin\flutter.bat")) {
  git clone --branch 3.50.3 --depth 1 https://github.com/flutter/flutter.git private/flutter
  $env:FLUTTER_ROOT = "$pwd\private\flutter"
}
$env:Path = "$env:FLUTTER_ROOT\bin;C:\Android\Sdk\platform-tools;$env:Path"
$env:ANDROID_HOME = 'C:\Android\Sdk'
flutter doctor -v
flutter devices
adb devices -l
npm.cmd ci --ignore-scripts
npm.cmd run build
Push-Location mobile
flutter pub get --enforce-lockfile
Pop-Location
~~~

If the project-local SDK copy from this session is available, use it in the mobile terminal to reuse cached downloads.

~~~powershell
if (Test-Path private\sdk\platform-tools\adb.exe) {
  $env:ANDROID_HOME = "$pwd\private\sdk"
  $env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
  $env:GRADLE_USER_HOME = "$pwd\private\gradle"
}
~~~

## Backend
For ephemeral signup and smoke checks run ` .\scripts\start-backend.ps1 -Temporary `. This mode is intentionally empty and cannot verify a new operator after startup. For the full journey create three fictional accounts on an empty SQLite development installation. Use a persistent secret manager for repeated sessions. Do not regenerate a key when a database already exists. Each interactive setup shows a separate TOTP seed. Add it to a private authenticator, never paste it into logs. Use one PowerShell process for setup and startup.

~~~powershell
if (Test-Path private\stay.db) { throw 'Use the existing protected key and accounts' }
$env:STAYBOOK_KEY = node -p "require('node:crypto').randomBytes(32).toString('hex')"
node setup.mjs operator
node setup.mjs host
node setup.mjs traveler
$env:STAYBOOK_ADMIN_ID = node scripts/operator.mjs operator
$env:STAYBOOK_REGISTRATION = 'off'
.\scripts\start-backend.ps1
~~~

First launch initializes SQLite. The underlying commands are `npm.cmd run build` and `node server.mjs`. Open http://127.0.0.1:4173/admin as operator. Use Account → Host a room in Flutter as host. Under Room availability choose a start night and the date the room reopens. Confirm the closed range disappears from dated searches and cannot overlap active stays. Pause the room to change amenities, photo links or price. Verify an old approval page is rejected and refresh before reviewing changes. Submit a dedicated room, check the operator console and approve after verification. Switch to traveler, refresh Explore, choose dates, verify the price, hold and confirm. Refresh Trips after interruption. Confirmed bookings can be cancelled before arrival. Do not use real identities. Dashboard and role workflows remain at / and /welcome. Registration requires STAYBOOK_REGISTRATION=on and the next authenticator code after signup.

## Android USB
In a second PowerShell terminal from this directory set the Flutter and SDK environment as above. Enable Developer options and USB debugging, attach a data cable, unlock the phone and accept the computer fingerprint. For multiple devices select the intended serial explicitly.

~~~powershell
adb devices -l
flutter devices
$serial = Read-Host 'Authorized Android serial'
adb -s $serial reverse tcp:4173 tcp:4173
Push-Location mobile
flutter run -d $serial --dart-define=API_ORIGIN=http://127.0.0.1:4173
Pop-Location
adb -s $serial reverse --remove tcp:4173
~~~

Press r to hot reload, R for restart, q to quit. Shortcut after setup is `.\scripts\start-mobile.ps1 -Device $serial`. The debug manifest permits loopback. Releases require a trusted HTTPS origin. Never use production credentials for USB testing. Existing npm run dev:android starts the separate Capacitor demo.

## Verification
~~~powershell
.\scripts\run-tests.ps1
npm.cmd run test:admin
npm.cmd audit --audit-level=high
node scripts/benchmark.mjs
~~~

The separate test:admin command uses a locally installed Chrome, a temporary browser profile and an in-memory database. Set STAYBOOK_TEST_SCREENSHOTS=on to capture only synthetic screens under private. For a debug APK run the build in DEPLOYMENT.md and invoke `.\scripts\verify-apk.ps1` with ANDROID_HOME set. This checks signature validity and the packaged permission list. It does not attest a release key.

The test script runs formatting, strict TS, web and admin bundling, Node tests, existing smoke checks, Flutter analysis and widget tests. The isolated postgres.test.mjs uses an ephemeral PostgreSQL service in CI and was also exercised locally on a disposable Windows PostgreSQL 17.12 cluster. Never target an existing database with it. Use `flutter test --update-goldens` only for intentional visual changes after inspecting differences. Goldens use Windows rendering and explicit Manrope/Material icon fonts.

See PROJECT_CHECKLIST.md for results. On this Windows development host a synthetic SQLite sample with 200 approved rooms, ten warmups and 100 serial searches for 20 results measured a 0.402 ms domain median and 0.472 ms p95 including galleries, city suggestions and rating aggregation. Loopback HTTP median was 0.903 ms and p95 was 1.557 ms. These are local measurements only. See COMMANDS.md for commands. Remaining manual tests include screen readers, real-keyboard focus, airplane-mode transitions, process kill after checkout, background/resume, session expiry, actual large devices, dark mode, Android back, iOS gestures, release-size and profile-mode frames. Use `flutter run --profile -d $serial --dart-define=API_ORIGIN=$env:STAYBOOK_API` with trusted staging HTTPS.
