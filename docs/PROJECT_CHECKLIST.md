# Staybook progress · 20 December 2026
[x] indicates the listed check passed locally. [~] denotes partial work, [ ] outstanding, [!] external dependency and [-] deferred. A verified check does not certify the entire feature for production.

|Phase|Status|Result and remaining work|
|---|---|---|
|01 Inspection|[x]|Clean baseline 724806b, product constraints and 23 original tests verified|
|02 Architecture|[x]|Decision record and incremental plan preserve the PG pilot|
|03 References|[x]|Local text-only guides, licenses and BLA compatibility review recorded|
|04 Design|[~]|Light and dark Material themes, vector art, Manrope and responsive screens. Launcher and splash assets generated. Native review pending|
|05 Storage|[~]|Ten checksummed migrations, SQLite, PGlite and local PostgreSQL transaction tests, offline transfer test. Hosted restore unverified|
|06 Security|[~]|Argon2id plus legacy compatibility, MFA, sessions and isolation. Recovery codes and session revocation tested on SQLite and PGlite. Account deletion and authenticator loss pending|
|07 Flutter|[~]|Android/iOS projects, GoRouter, Riverpod, Dio, secure storage and tests. Actual devices unverified|
|08 Guests|[~]|Search, guest and price filters, room, calendar, quote, holds, trips, favorites, ratings and updates. Date availability, budget and suggestions verified. Swipe and zoom gallery tested. Private name, search history switch, request inbox and deletion review. Verified contact channels pending|
|09 Hosts|[~]|Submit, reprice paused listings, pause, review arrivals and verify checkout. Amenities, gallery links, reapproval and range-based closures supported. Confirmed value and payment types separated. Expanded inventory, payouts and direct uploads pending|
|10 Admin|[~]|MFA, room and rating review, support replies, activity, financial totals and sandbox refund queue. Reservation lookup, history and payment filters tested in Chrome. Sandbox reads verified with a mock provider. Full user, finance, settings and reporting tools pending|
|11 Booking|[~]|Racing holds, price and request checks, confirmation, cancellation and test checkout. Real provider verification blocked and refund initiation absent|
|12 Jobs|[~]|Expiry, restart-safe in-app reminders, durable sandbox retry state and bounded reconciliation and verified test refund events. No push, email or dead-letter process|
|13 Reliability|[~]|Per-process quotas, size and timeout controls, probes, correlation IDs. Shared throttles and infrastructure monitoring pending|
|14 Performance|[~]|Bounded offline results, retry, debounce, pagination, resume and synthetic latency sample. No mobile release profiling|
|15 Visual QA|[~]|Flutter renders, contrast and live Chrome operator workflow checked. Physical device and assistive technology review pending|
|16 Security review|[~]|Threat model and automated negative cases. Independent assessment pending|
|17 CI and Docker|[~]|Workflow, Dockerfile and Compose present. Docker CLI unavailable and hosted runners unverified|
|18 Tests|[x]|Local script passed 33 Node tests, smoke checks, 21 Flutter tests, formatting and analysis. Separate Chrome operator workflow and PostgreSQL 17.12 concurrency tests passed|
|19 Devices|[!]|Debug APK built and signature and permission checks passed. No authorized phone in adb devices. macOS and Xcode required for iOS|
|20 Deployment|[~]|Runbooks written. No deployment, release signing, publishing, external pushes or financial transactions|
 
[-] Kubernetes, independent services, service mesh, discovery, a separate API gateway, Kafka, Redis and duplicate databases are intentionally deferred. See SCALABILITY.md.
 
[!] Sandbox end-to-end payment tests require isolated gateway credentials. External hosting, real-money tests, irreversible data changes and publication remain outside the approved actions.
