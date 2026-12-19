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

### Remaining work

Phase 2 is the requested UI and accessibility work. Phase 3 is architecture review and gradual modularization. Product, backend, security and release milestones remain pending. No later phase started.
