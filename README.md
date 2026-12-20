# Staybook development workspace

Start with [the new client and setup](docs/TESTING.md), [delivery status](docs/PROJECT_CHECKLIST.md), [nightly booking architecture](docs/ARCHITECTURE.md) and [release gates](docs/DEPLOYMENT.md). The original pilot guide below describes the existing monthly PG product. Flutter lives under mobile. Keep the root Capacitor apps for existing workflows. Run npm run build before using the new /admin route.

# Staybook • Private pilot

Staybook runs on web, Android and iOS. This workspace is a local pilot with no hosted service, store signing or live payment collection.

See [Database configuration and migrations](DATABASE.md) for SQLite defaults, PostgreSQL preparation and isolation tests.

## Start here

| Command | Purpose |
|---|---|
| `npm run typecheck` | Check TypeScript and selected JavaScript in a single thread using cached results. |
| `npm run dev:android` | Start the separate Staybook Live demo on one USB-authorized Android phone. Save files under web/ to reload. Ctrl+C stops the server. |
| `npm run preview` | Open http://127.0.0.1:4174/welcome for the public site or / for the demo. |
| `npm run pilot` | Open http://127.0.0.1:4173/welcome for a temporary server with registration. All records disappear on shutdown. Use fictional details only. |
| `npm test` | Check TypeScript, build, test SQLite and embedded PostgreSQL, and smoke-test client screens. |
| `npm run prepare:mobile` | Build and copy the shared web client to both native projects after checking transport and debugging settings. |

**Temporary accounts.** Open the workspace, choose Create account, enter the private setup key into your authenticator and complete the form within five minutes. Use a fresh authenticator code to sign in. Keep the temporary account separate from real credentials. Persistent registration is off unless STAYBOOK_REGISTRATION is set to on at server start.

**Properties and team.** Click the property name to switch or add properties from your main workspace. Use the top-right initial to open settings. In Team access, verify the registered username independently, choose a role, and for a tenant select the correct active resident. The recipient opens Properties → Open shared property and enters the property key shown to the owner. The key alone grants no access. Revoke access in Team access. Each person also has their own independent workspace.

**Reports.** Confirm only payments already received. Amounts are whole rupees. Use Reports for monthly totals and the selected year through the current month. Rent is grouped by bill month, including later payments. Expenses use posting month. Deposits and refunds stay separate. A receipt lists installments and the balance. Use the print dialog to save PDF where supported.

## Try it in one minute

Open Staybook-demo.html in a recent browser after extracting the ZIP. If the file viewer blocks scripts, save it locally and open it in Chrome, Edge or Safari. No account or server is needed. Use fictional information only. This demo runs in memory, shows the dashboard immediately, disables external reminders and resets on reload. Do not pay a demo QR. In the full website choose **Try demo** at sign-in.

1. Open **Record payment** for Kavya S. Select a method, verify the sample receipt and confirm. Collected changes from ₹93,000 to ₹99,500.
2. Select the month name for the monthly report. The arrows browse past months. Sample residents start this month, so earlier reports start empty.
3. Open **Demo → Start fresh** for empty sample data. Add a room, add a tenant to a vacant bed, then create and resolve a complaint. Try தமிழ் in the header.
4. Open the top-right initial for settings. Enter a fictional UPI address such as demo@bank. The dashboard QR is for the property. **Record payment → Display QR** includes that resident’s amount. Scanning never records payment.

## Run the website and API on a computer

Use Node.js 24. Open the extracted Staybook folder in VS Code. Use its terminal. The approved dependencies are locked in package-lock.json. TypeScript and PGlite are development dependencies.

Run `npm test` to build and run checks. To use the website with a local database, create a separate development key once. The following Windows PowerShell commands keep it in the current terminal environment only.

```powershell
$env:STAYBOOK_KEY = node -p "require('node:crypto').randomBytes(32).toString('hex')"
node setup.mjs owner
npm start
```

On macOS or Linux use this instead.

```bash
export STAYBOOK_KEY="$(node -p "require('node:crypto').randomBytes(32).toString('hex')")"
node setup.mjs owner
npm start
```

**Key handling matters.** These commands are for disposable test data. For any persistent pilot generate and retain the same 64-character lowercase hex key in a separate protected secret manager and inject it into both processes. Never rerun key generation for an existing database. Loss of this key means loss of access. Do not put it into app configuration, source, shell history or the database directory.

The setup command creates a new local account. Choose a unique passphrase, enter the displayed setup key manually in a trusted authenticator using time-based six-digit codes, then clear the private terminal scrollback. No recovery flow exists yet. Use a lowercase handle of 3–32 letters, digits, underscores or hyphens starting with a letter. Do not run setup again for the same owner. Open http://127.0.0.1:4173 using this exact address. Sign in with the new handle, passphrase and current code. On reload sign in again with a fresh code. Use Ctrl+C to stop. Restart with the same key and `npm start`. Rebuild after source edits with `npm run build`.

## Run Android and iOS

The package includes the Capacitor configuration, shared client source and build script. The Android Studio and Xcode projects are already included. Skip cap add. No developer accounts or paid services are required for a local simulator demo. Network access to package registries is needed for initial platform setup. See [Capacitor 8 prerequisites](https://capacitorjs.com/docs/v8/getting-started/environment-setup).

1. Install Node 24 and run `npm ci` in the project directory to restore the locked packages. Run `npm run build`.
2. **Android on Windows** — With the existing SDK and USB phone use `npm run dev:android`. The optional `-- --reuse-apk` flag skips Gradle when only web files have changed. Use the normal command after native edits.
3. **iOS on a Mac** — Install compatible Xcode, command-line tools and a simulator runtime. Run `npm run ios`. Select the App scheme, choose an iPhone simulator and press Run. Physical devices require your own signing setup. Windows cannot run Xcode.
4. Repeat the matching npm platform command after edits. It rebuilds, syncs the bundled web assets and opens the IDE. Do not add the same platform twice. See [Capacitor installation](https://capacitorjs.com/docs/v8/getting-started).

With no API configured, native preview is demo-only. For authenticated mobile testing, supply a **private, device-reachable HTTPS origin** with a trusted certificate and no trailing slash via STAYBOOK_API before the build and server startup. Example syntax is `$env:STAYBOOK_API = 'https://your-private-host.example'` or `export STAYBOOK_API=https://your-private-host.example`. Replace the example with a private hostname you control. Use an existing trusted TLS reverse proxy on the same computer forwarding to 127.0.0.1 port 4173, preserving the original Host and Origin. Limit access to authorized test devices. Rebuild and sync both clients. No tunnel, hosting account or proxy was created. Do not disable certificate checks. The device's loopback address is not the laptop.

## Product rules

- Owners control properties, team access and plan preferences. Managers handle daily operations. Staff update maintenance status. Tenants see their own rent, receipts and complaints and can open complaints. Checkout ends tenant access on the next server request.
- Room references use 1–8 English letters or digits with 1–26 beds. Tenant details are name, ten-digit Indian mobile, bed, rent and due day. Names use letters, spaces, periods, hyphens and apostrophes. No Aadhaar, photos, files or free-text complaint notes. Choose a complaint category, then move from open to in progress to resolved.
- One full monthly charge per resident from entry month through checkout month inclusive, India time, due day 1–28. The due day itself is pending. Each following day is overdue until paid. Partial payments, deposits and refunds are supported. Prorating, reversals, discounts, arrears carry-forward and rate changes remain outside the pilot. Checkout immediately frees a bed and preserves the month’s bill. The vacancy card always describes current occupancy.
- **Remind** previews a message in the selected language. In owner mode, **Open WhatsApp** passes the phone and message to WhatsApp via a URL, which can appear in history. Verify recipient and consent first. Sending is manual. No API subscription or automation.
- Enter the UPI ID manually in settings instead of uploading an image. Independently check the payee in a trusted UPI app and the credit in the bank statement. Address syntax checks cannot establish ownership. A confirmation is an owner-entered record only. No money is moved by this application.

Read [ARCHITECTURE.md](ARCHITECTURE.md) for design and security decisions and [TESTING.md](TESTING.md) for verification and release gates.

## Manual subscription reconciliation

The team-facing plan selector saves a preference on the main property. Only a trusted local operator with database access can record a payment already verified outside Staybook. Use `node subscriptions.mjs report OWNER YYYY` to see the owner's yearly total in rupees. The reconciliation syntax is `node subscriptions.mjs record OWNER YYYY-MM PLAN RUPEES --verified`. The owner must first select the matching Pilot or Portfolio plan. This writes a monthly ledger entry and never contacts a payment processor. No prices or access limits have been set.
