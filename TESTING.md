# Verification and release checklist

## Checks run in the development environment

Run `npm test` with Node 24. No persistent test account or key is needed. Tests use synthetic residents, random keys and temporary databases.

| Check | Result |
|---|---|
| Sample totals, explicit receipt, duplicate payment | Passed |
| IST month boundary, checkout and bed reuse | Passed |
| Invalid billing, extra ID/photo fields, invalid name and mobile | Passed |
| Complaint lifecycle | Passed |
| SQLite reopen, sample name and mobile absent as plaintext, wrong key rejected | Passed |
| TOTP known vector, weak passphrase and login throttling | Passed |
| Live local HTTP tests including two owners, OTP replay, unauthorized requests, origin, size, revision conflict, headers and logout | Passed |
| Render fixture for the standalone JavaScript, Tamil navigation, payment form and sections | Passed in a simulated DOM |

A separate local ZBar decode matched a synthetic UPI URI including a Tamil payee and ₹6,500. This was a QR content test only. No transaction was made. A browser executable was missing and the separate browser could not connect to the workspace loopback. The render fixture does not verify real browser layout, touch interactions or native WebViews. Capacitor 8.7.1 packages installed in an isolated copy. Android and iOS projects were generated and synced. Five simulated startup cases passed. The later Android build and physical phone results are in PROJECT_PROGRESS.md. iOS compilation remains pending.

## Manual test plan for website, Android and iOS

Repeat on each platform, first with the demo and then with disposable accounts on a trusted private test server. Use only synthetic records and no actual transfers.

1. Check desktop, small phones, large text, portrait, landscape and keyboard navigation. Switch to தமிழ் on each page. Inspect bottom navigation, safe areas, filters, date names, keyboard overlap, focus, screen reader labels, colour contrast and modal dismissal. Have a fluent Tamil speaker review translations.
2. Try incorrect credentials, then a fresh authenticator code. Verify that a replay fails. Sign in on two clients with separate codes. Create a room on one and attempt a stale write on the other. Refresh and verify the room appears.
3. Add a tenant, try a duplicate bed and an invalid phone. Check the rent amount, due date and current-month totals. Try both search and status filters. Check out and reassign the bed. Confirm history survives sign-out and server restart with the same key.
4. Test a separate owner with the same room number. Verify no first-owner data is shown. Sign out and use Back. Leave an active session idle for 15 minutes. Check app switcher snapshots, device backups and cache for unintended data.
5. Preview a reminder in both languages. On a controlled test number only, check the WhatsApp link opens the right draft. Cancel before sending. Check behavior with WhatsApp absent. Verify QR interoperability in supported test UPI apps without paying. Confirm that only checking the verification box and submitting changes the ledger.
6. Log and resolve a complaint. Check badge count and persistence. Disconnect the network during save, reload and verify state before retrying. Check the demo clears after reload and never writes to the API.

## Release blockers

- Audit locked dependencies and verify native dependency resolution. Verify platform permission lists, app identifiers, deep links, screen privacy, secure transport, certificate validation and background lock on actual devices. Add icons, splash assets, accessibility checks, signed builds and store metadata. Review app-store requirements for native functionality.
- Configure private staging, trusted HTTPS, HSTS, hardened proxy limits, secret management, encrypted backups, restore drills and key rotation. Perform an independent mobile and server security assessment. Test rate limits and session termination across restarts and network failures. Add recovery, account revocation and security event auditing without personal data.
- Define retention, correction and deletion workflows, privacy notice, consent for WhatsApp, payment correction history and support procedures. Review applicable privacy and payment requirements before processing real tenant records.
- Validate billing assumptions with owners, especially move-in/out charges. Add data migration, audit trail and operational monitoring before launch. No automatic payment reconciliation, recurring message automation or public hosting is provided.
