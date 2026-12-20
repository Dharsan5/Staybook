# Security validation
[x] Synthetic tests for operator binding, host and guest isolation, stale updates, OTP replay, logout and unauthorized approval.
[x] Parameterized nightly requests, constrained values, price recalculation, expiry and isolated overlapping reservations.
[x] Stubbed checkout verification rejects invalid signatures, wrong amounts, duplicate settlement and late confirmation.
[x] Reviewed design source and BLA compatibility without executing external skill scripts.
[x] APK v2 debug signature verified. Removed inherited NFC and basic phone-state permissions and checked the final manifest.
[~] Session lifetime and platform secure storage implemented. Device validation outstanding.
[~] Encrypted legacy records, separate service grants and transfer rehearsal. Real TLS PostgreSQL integration and backup restore pending.
[ ] Calibrate limits behind the actual trusted proxy. Implement shared controls before scale.
[x] Single-use passphrase recovery, revocation, cross-account inbox isolation and stale approval checks.
[ ] Authenticator loss, actual deletion, retention, access review, privacy review and independent mobile testing.
[!] Live provider verification, signing and public release require separate authorization and environments.
