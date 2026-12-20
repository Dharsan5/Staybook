# Threat model
|Asset or boundary|Abuse scenario|Existing control|Residual risk and next verification|
|---|---|---|---|
|Identity|Password reuse, OTP replay, stolen bearer|Argon2id, TOTP, replay counter, token digests and expiry|One-time recovery and all-device invalidation tested. Authenticator loss remains unresolved|
|Tenant records|A revoked user requests a shared property|Membership checked per request, encrypted workspace, PostgreSQL account RLS|Runtime DB identity is trusted. Separate migration privileges and test real pool reuse|
|Inventory|Overlapping stays, stale quote, repeated requests|Recheck state and rate in transaction, per-night key and request uniqueness|Real PostgreSQL races passed. Verify cross-channel inventory controls|
|Payment|Forged success, duplicate or late capture|Test keys only, signed events, independent lookup, payment uniqueness, refund marker|Operational review for unmatched orders and refunds|
|Uploads and images|Untrusted content, tracking, oversized response|No file upload endpoint, restrict approved HTTPS image host and path, manual review|Enforce origin byte and pixel limits, metadata stripping and no redirects on the storage service|
|Operator|Account preemption or self-publishing|Account-bound allowlist, TOTP, activity history, separate reviewer|Hardware MFA, access review and external immutable audit storage before production|
|Logs and backups|Disclosure of tokens or travel dates|No body logging, no-store, separate vault key|Encrypt service database and backups at rest. Restrict local directories|
|Notifications|Leaking another guest's activity|Scope by host and guest, omit actor, in-app only|Confirm consent and device token lifecycle before push|
|Availability|Slow or abusive callers|Timeouts, size caps, throttling, bounded hash concurrency|Proxy rate limits, shared counters and capacity tests|
 
Security claims describe code controls and test scope. No independent penetration assessment or certification.
