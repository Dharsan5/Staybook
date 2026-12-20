# Visual inspection
Reviewed actual Flutter widget renders using the bundled Manrope and icon fonts. Test records are synthetic. Inspect mobile/test/goldens for the captures.
 
- Explore at 390 light and 412 dark uses an original skyline, search, visible guest count, price ordering and one-column property results. The first light guest selector failed the automated contrast test. Increasing its weight and using onSurface corrected the failure. Dark mode keeps the warm illustration and subdued surfaces.
- Room detail at 390 uses an explicit image fallback, two date and party controls, price and inline guidance before availability. Corrected the singular guest label, strengthened disabled-action text and made the date selector taller.
- Account at 390 has three visible labels, a masked passphrase and a separate registration action. The host form at 390 presents nightly inventory rules above the input fields. The form scrolls to reservations.
- Profile and request history at 390 show privacy controls, support guidance and withdrawable requests. Added space above actions and separated the deletion review action. Recovery masks the code on entry and on leaving the app.
- An isolated Chrome test checked operator sign-in, approval, support response, logout and horizontal fit. Reviewed mobile 390 light and desktop 1100 dark screenshots. Adjusted the two-column mobile summary, button spacing, sign-in width and activity layout. Real hosted images, TalkBack, VoiceOver and native provider screens remain unverified.
 
The Reservations page was exercised in Chrome at 320 and 390 pixels in light mode and at 1100 pixels in dark mode. Verified history disclosure, keyboard submission, error recovery, filtering, empty results and containment. The manual sandbox action requires an enabled test backend.

Automated viewport tests cover 320, 360, 375, 390, 412, 430, 768 and 1024 logical pixels. The 320 case uses 1.6× text. Tests check overflow and opening a room. Only selected screens have goldens. Accessibility guidelines run on Explore at two widths and touch sizing on login. This is partial coverage.
