# Staybook Flutter
Run Flutter commands here. The root android and ios directories belong to the existing Capacitor client. Use the [Windows and USB guide](../docs/TESTING.md) for setup, test accounts and the booking workflow. The API must be available before browsing. No listings are bundled.

Flutter 3.50.3 with Dart 3.14.3 was used for analysis and Windows goldens. Set API_ORIGIN at build time. The debug default targets USB loopback port 4173. Release requires an HTTPS origin. Use synthetic data and leave payment configuration unset for pay-at-property testing.
