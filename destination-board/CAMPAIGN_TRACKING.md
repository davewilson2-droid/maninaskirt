# Google Ads campaign container

The Destination Board landing page, business page and website demo share
`campaign-tracking.js`, using Google Tag Manager container `GTM-PWNGK6DV`.
Other studio products, account/billing pages, admin pages and board displays
are not tagged by this integration. No iframe fallback loads Google before consent.

Before acceptance, no Google script is requested. All four Consent Mode v2
purposes default to denied. Acceptance enables ad_storage and ad_user_data
for campaign measurement; analytics_storage and ad_personalization stay denied.
The visitor can reject with equal prominence or change their choice using
Cookie settings. Choices expire after 180 days and are browser/origin-specific.
GPC and Do Not Track keep tracking off, even over a previously saved acceptance.
Withdrawing consent clears accessible Google campaign cookies and reloads to
remove previously loaded scripts. Google tags must retain their consent checks;
any additional tags added to this container require a separate review.

No Google Ads subscription conversion action is configured in this code.
Do not use visits to a success URL as evidence of payment. A future conversion
integration needs the actual conversion action settings, attribution across the
marketing/billing domains, and a verified, deduplicated payment event.

The backend privacy page explains this optional marketing-only integration.
Browser QA intercepts the container request rather than executing Google tags,
so it does not verify a published container's tag configuration or produce
real advertising events.

Published-container inspection on 10 December 2026 found Google Ads destination
`AW-18627844141` and conversion label `CI0RCILJ1skdEK2wubJF`, currently using a
page-view rule for `https://destinationboard.co.uk/web?payment=return`.
The published container also has automatic first-party-data collection enabled.
Do not install this container on pages containing account/profile/payment forms.
For reliable subscription reporting, replace the return-URL rule with an explicit
verified-payment event and transaction deduplication; do not count all visits to
`/subscription-confirmed` as purchases. This requires a separate Google Ads/Tag
Manager configuration change, not merely inserting the container script.
