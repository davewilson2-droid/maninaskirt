# Public board demonstrations

The full demo and home-page iframe use the same public renderer snapshot, adapted from Destination-Board release da32b08d28f3a49a929ad266da00156c7bd33b9e. It includes station signs, bilingual Cardiff labels, service/notice dialogs, readable message timing, and optional overview/single-train split-flap displays. The existing generated mechanical effect is opt-in.

All transport information is illustrative. Sample state is refreshed every minute so countdown examples remain populated. Public demos do not initialize an account session, pair screens, request operational APIs, or fetch additional train details. Existing campaign measurement remains behind the existing consent choice; embedded examples defer consent to the parent page.

Use `?board=rail&style=split-flap` or `?board=rail&style=split-flap-platform` for direct style links. Airports support classic and overview styles. Other modes retain their own country-specific layouts. Style controls are hidden in the home-page iframe.

Validation: `node --test tests/demo-selection.test.cjs`. The browser matrix in `tests/board-demos-ui.cjs` requires Playwright; set DEMO_BASE_URL to the local or deployed origin and optionally PLAYWRIGHT_MODULE to its installed module path. It checks all twelve mode/country choices, rail/airport styles, service and notice dialogs, opt-in sound, home-page selection, visible rows and viewport fit at phone, tablet and monitor sizes in Chromium and WebKit. External requests are intercepted during those checks.
