# Staybook on Windows • local demo only

Open this extracted directory in VS Code. In PowerShell, use the following commands with an existing Node.js 24 installation. None of these commands install packages.

1. Run `node -v`. If Node is missing, stop before installing anything.
2. Run `npm.cmd test` to build and check the project using fictional records.
3. Run `npm.cmd run preview` and open http://127.0.0.1:4174/ in a browser on the same computer. Use sample names only. Do not send reminders or pay a QR. Reload to reset. Ctrl+C stops the preview. There is no database or login in this preview.
4. Run `npm.cmd run check:android` to inspect local dependencies and standard SDK paths. Missing prerequisites cause exit code 1. If you use a custom SDK path, make sure ANDROID_HOME points to it. This check cannot verify an emulator, physical phone or the complete Android Studio setup.

## After separate approval for installations

Package installation, SDK installation and Gradle downloads require separate consideration. The platform projects were generated and synced but have not been compiled or run on devices. Use the README for setup. With Android Studio and SDK 36 available, restore dependencies with `npm.cmd ci`, repeat `npm.cmd run check:android` and run `npm.cmd run android`. Skip cap add. Use an emulator first. Leave STAYBOOK_API unset for local demo use. The phone does not need to contact the laptop for this demo.

The startup tests use a simulated JavaScript environment. Check navigation, keyboards, Tamil rendering, payment confirmation and backgrounding on a real device before proceeding to the next phase. Do not use real data.
