# Santa website statistics and Christmas offer — 23 December 2026

The homepage has a compact introductory-price banner, visible 23 December 2026
through 2 January 2027 inclusive (UTC). It states GBP 1.99 first month, then
GBP 2.99 monthly, or GBP 17.99 first year, then GBP 24.99 yearly. This is a web
offer for eligible new subscribers. Existing subscriptions and Apple pricing
are not changed. The banner is hidden by default and only shown inside the
offer window. On Santa, the existing signup link says “Sign Up for Departure
Board for Less This Christmas” during that window, and reverts afterwards.

Santa sends pageview and page-engagement events to the existing Destination
Board TelemetryDeck app using its v3 web ingest endpoint. Inspect the app at
https://dashboard.telemetrydeck.com and filter path to
/destination-board/santa.html (or DestinationBoard.feature = santa).
Country, browser and device data are derived by TelemetryDeck; daily visitor
estimates are not persistent person counts. Data starts with this release.
Use website overview mode for visitors, countries, devices and sources.
This release does not add a TelemetryDeck query token or a new owner-app panel.

Only approved campaign values leave the page, not arbitrary query strings,
fragments, click identifiers, towns, search text, coordinates or account data.
Referrer URLs are reduced to their origin. No Google advertising script, SDK
cookie or persistent visitor identifier is added to Santa. TelemetryDeck's web
ingest service generates its daily visitor identifier; its docs say raw IPs
are not stored. GPC and DNT suppress all analytics, and a visible privacy
control stores only the visitor's opt-out preference. Preview hosts are test
mode. Network failures are ignored and never block the Santa experience.

Fixed event names count town searches, town selections, share clicks, display
controls and signup clicks. Search starts are debounced and capped per page;
the typed town never appears in an event. Engagement is sent once on first
hide/unload and excludes time while statistics are off. Never interpret signup
clicks as confirmed paid subscriptions.

Verification: Chromium and WebKit at 390 and 1280 pixels; query redaction,
single pageview, no duplicate leave events, persisted opt-out, GPC, expiry and
layout. A live test-mode ingest returned HTTP 200, excluded from production.

References:
https://docs.telemetrydeck.com/ingest/v3/
https://docs.telemetrydeck.com/sdk/official-sdk/web-setup/

