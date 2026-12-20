# Staybook boundaries
The repository is rooted at C:\P Prj - pg app. Read the root ARCHITECTURE.md and DATABASE.md for the monthly product.
 
|Path|Responsibility|
|---|---|
|web, site, android, ios, vendor|Original Tamil/English PG interface, landing page and Capacitor containers|
|mobile/lib/core|Dio, secure token persistence, service injection, theme, shared states, illustration|
|mobile/lib/features|Explore, property and trip UI, account and host workflows, optional debug checkout|
|admin|React reviewer console bundled to www by npm run build|
|server.mjs, backend|HTTP boundary, sessions, PG workspaces, nightly domain, payment adapter, SQL, migrations|
|scripts, .github, Dockerfile, compose.yaml|Development entry points and verification|
|docs, mobile/test, root *.test.mjs|Decisions, regression coverage and release gates|

## Inventory
Every authenticated handle retains its existing PG workspace. Nightly rooms are separately submitted by their host and reviewed by another operator. Register only inventory exclusively reserved for this service. There is no synchronization with beds or third-party channels. Enforce this manually before approval. The platform does not infer occupancy from a PG lease. Names do not prove ownership.
 
Each listing is a single individually bookable room. Stay dates are Indian calendar days in YYYY-MM-DD. Arrival is inclusive and departure exclusive. Arrival is within 365 days, length 1–30 nights. Rates are positive integer INR paise per room with taxes included. Prices are recomputed and a changed expected price triggers conflict. Separate booking reference and client request UUID allow safe retries. Guest and request are unique. An occupied row per room per night makes overlap a key violation. Writes use SQLite BEGIN IMMEDIATE or a PostgreSQL transaction with a row lock. Expiry runs every minute and on new holds. Quotes disregard expired holds and never constitute a promise.
 
A guest may confirm pay on arrival or use an explicitly configured test gateway. Ten-minute holds and cancellation before the arrival day are pilot assumptions. Confirmation and cancellation serialize against the booking. An open checkout prevents fallback confirmation. Late captures become refund_due, never a new reservation. No automatic fund transfers.
 
## Operator reservation search
A salt-bound operator can request 20 reservations per page in descending creation time, with the booking UUID breaking ties. The cursor uses both fields. Filters are applied before pagination. Each booking appears once even with multiple payment attempts. Refund obligations take priority in the summary. History is limited to the latest 50 events and 50 captures. The lookup omits account handles and request IDs.

Migration 10 adds checkout_checks, with the last attempt, due time and consecutive failure count. Each worker claims a due lookup in a short transaction before the provider read. Failures back off from two minutes to a maximum of 30 minutes. The operator may retry a paused order with a 15-second guard. A check can apply a verified test capture to an eligible hold. It cannot create an order, cancel a reservation or initiate a refund. The booking and capture rows remain authoritative.

## Background work
Run expiry and in-app reminders on startup and every minute with a guard against overlapping runs. Scan confirmed arrivals and departures for today and tomorrow in India, inserting at most 100 missing events of each kind per run. A deterministic activity key per booking and reminder type prevents duplicate delivery after restarts. The feed suppresses past dates, cancelled stays and completed checkout reminders. The next scan recovers failures within the two-day window. There is no third-party delivery or guarantee after a prolonged outage. Large inventories need monitored batch throughput and date indexes before rollout.

## Storage
Migration 3 adds listings, bookings, occupied, favorites and activity. Migration 4 adds checkout_orders and captures. Migration 5 adds reviews and an activity lookup index. Migration 6 adds recovery and session invalidation. Migration 7 adds listing_images for up to three additional photos and listing_versions for operator review. Migration 8 adds profiles and support_requests. Migration 9 adds closed_nights keyed by room and night. Host maintenance and guest holds lock the same listing before checking for conflicts. Reopening a range cannot delete any occupied records. The existing vault protects private text using separate associated data for the handle, request, topic and message direction. Fetch the gallery and listing in one statement. A host edit changes the revision under a listing lock. Approval requires that exact revision. PostgreSQL additionally serializes holds by guest using a transaction advisory lock to enforce quotas across rooms. Hosts attest departure before inviting one rating. Only independently approved ratings appear in public aggregates. Account updates query relevant listing and booking events. The runner expands companion SQL before checksumming. Treat those files as immutable too. SQLite initializes missing tables locally. Handles in the new service tables are session-derived. They are not foreign keys into the two different identity schemas. Nightly rows are relational plaintext inside the private DB, unlike the encrypted legacy PG payload. Require encrypted disks and backups. Existing PostgreSQL account RLS remains enabled. Service-only table grants and per-request SQL predicates enforce nightly isolation at the API boundary.
 
Single-service Node HTTP preserves the existing client contract. Route dispatch is in server.mjs, validation in backend/stay.ts, application logic in backend/nightly.mjs and backend/checkout.mjs, and transaction adapters in backend/transactions.mjs. Flutter views still share some feature state with presentation. More typed DTOs, repository separation and smaller feature controllers remain work.
