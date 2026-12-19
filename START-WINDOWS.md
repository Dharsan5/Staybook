# Staybook on Windows • local demo only

Open this extracted directory in VS Code. In PowerShell, use the following commands with an existing Node.js 24 installation. None of these commands install packages.

1. Run `node -v`. If Node is missing, stop before installing anything.
2. Run `npm.cmd test` to build and check the project using fictional records.
3. Run `npm.cmd run preview` and open http://127.0.0.1:4174/ in a browser on the same computer. Use sample names only. Do not send reminders or pay a QR. Reload to reset. Ctrl+C stops the preview. There is no database or login in this preview.
4. Run `npm.cmd run check:android` to inspect local dependencies and standard SDK paths. Missing prerequisites cause exit code 1. If you use a custom SDK path, make sure ANDROID_HOME points to it. This check cannot verify an emulator, physical phone or the complete Android Studio setup.

## Real phone

Run `npm run dev:android` with USB debugging authorized. Press Ctrl+C in the terminal to stop. No IDE or emulator is required. See PROJECT_PROGRESS.md for the tested configuration.

For a disposable registration and team workspace run `npm run pilot` and open http://127.0.0.1:4173/welcome. This process uses an in-memory database. Restarting it discards all pilot records.
