# Staybook • Private pilot

One owner manages one PG or hostel from a responsive website and a shared Capacitor 8 app for Android and iOS. This is a source build with no hosted service, published app, store signing, live gateway or existing user credentials. It uses a new, separate data store. The earlier private prototype is unchanged.

## Try it in one minute

Open Staybook-demo.html in a recent browser after extracting the ZIP. If the file viewer blocks scripts, save it locally and open it in Chrome, Edge or Safari. No account or server is needed. Use fictional information only. This demo runs in memory, shows the dashboard immediately, disables external reminders and resets on reload. Do not pay a demo QR. In the full website choose **Try demo** at sign-in.

1. Open **Mark paid** for Kavya S. Select a method, verify the sample receipt and confirm. Collected changes from ₹93,000 to ₹99,500.
2. Select the month name for the monthly report. The arrows browse past months. Sample residents start this month, so earlier reports start empty.
3. Open **Demo → Start fresh** for empty sample data. Add a room, add a tenant to a vacant bed, then create and resolve a complaint. Try தமிழ் in the header.
4. Open the property name for settings. Enter a fictional UPI address such as demo@bank. The dashboard QR is for the property. **Mark paid → Display QR** includes that resident’s amount. Scanning never records payment.

## Run the website and API on a computer

Use Node.js 24. Open the extracted Staybook folder in VS Code. Use its terminal. The web build and backend use Node built-ins plus the included QR encoder, so no npm install is needed for this step.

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
2. **Android on Windows, macOS or Linux** — Install compatible Android Studio, SDK and emulator. Run `npm run android`. Let Gradle sync. In Device Manager create and start a virtual phone. Select the app configuration, select the phone and press Run. For a test device choose an already configured development device.
3. **iOS on a Mac** — Install compatible Xcode, command-line tools and a simulator runtime. Run `npm run ios`. Select the App scheme, choose an iPhone simulator and press Run. Physical devices require your own signing setup. Windows cannot run Xcode.
4. Repeat the matching npm platform command after edits. It rebuilds, syncs the bundled web assets and opens the IDE. Do not add the same platform twice. See [Capacitor installation](https://capacitorjs.com/docs/v8/getting-started).

With no API configured, native preview is demo-only. For authenticated mobile testing, supply a **private, device-reachable HTTPS origin** with a trusted certificate and no trailing slash via STAYBOOK_API before the build and server startup. Example syntax is `$env:STAYBOOK_API = 'https://your-private-host.example'` or `export STAYBOOK_API=https://your-private-host.example`. Replace the example with a private hostname you control. Use an existing trusted TLS reverse proxy on the same computer forwarding to 127.0.0.1 port 4173, preserving the original Host and Origin. Limit access to authorized test devices. Rebuild and sync both clients. No tunnel, hosting account or proxy was created. Do not disable certificate checks. The device's loopback address is not the laptop.

## Product rules

- Only the owner has a login. No resident self-service, staff or cross-property sharing. Each owner starts empty. **Start fresh** is demo-only to avoid erasing live records.
- Room references use 1–8 English letters or digits with 1–26 beds. Tenant details are name, ten-digit Indian mobile, bed, rent and due day. Names use letters, spaces, periods, hyphens and apostrophes. No Aadhaar, photos, files or free-text complaint notes. Choose a complaint category, then move from open to in progress to resolved.
- One full monthly charge per resident from entry month through checkout month inclusive, India time, due day 1–28. The due day itself is pending. Each following day is overdue until paid. No prorating, partial payments, reversals, discounts, deposits, arrears carry-forward or mid-stay rate changes. Checkout immediately frees a bed and preserves the month’s bill. The vacancy card always describes current occupancy.
- **Remind** previews a message in the selected language. In owner mode, **Open WhatsApp** passes the phone and message to WhatsApp via a URL, which can appear in history. Verify recipient and consent first. Sending is manual. No API subscription or automation.
- Enter the UPI ID manually in settings instead of uploading an image. Independently check the payee in a trusted UPI app and the credit in the bank statement. Address syntax checks cannot establish ownership. A confirmation is an owner-entered record only. No money is moved by this application.

Read [ARCHITECTURE.md](ARCHITECTURE.md) for design and security decisions and [TESTING.md](TESTING.md) for verification and release gates.
