/* Destination Board campaign measurement. No Google request before consent. */
(() => {
  'use strict';
  // Embedded sample boards are presentation only; the parent page handles consent.
  // Do not render consent controls or load advertising tags in an iframe.
  if (window.self !== window.top || new URLSearchParams(location.search).get('embed') === '1') return;
  const key = 'destinationBoardCampaignConsent:v1';
  const lifetime = 180 * 24 * 60 * 60 * 1000;
  const blocked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const denied = {ad_storage:'denied', analytics_storage:'denied', ad_user_data:'denied', ad_personalization:'denied'};
  const granted = {...denied, ad_storage:'granted', ad_user_data:'granted'};
  let loaded = false;
  window.dataLayer = window.dataLayer || [];
  function consent(...args) { window.dataLayer.push(args); }
  consent('consent', 'default', denied);
  consent('set', 'ads_data_redaction', true);
  let choice = null;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && ['accepted','rejected'].includes(saved.value) && Number.isFinite(saved.savedAt) && Date.now() >= saved.savedAt && Date.now() - saved.savedAt < lifetime) choice = saved.value;
  } catch (_) { /* Storage is optional; default to no tracking. */ }
  if (blocked) choice = 'rejected';
  function load() {
    if (loaded || blocked) return;
    loaded = true;
    consent('consent', 'update', granted);
    window.dataLayer.push({'gtm.start':Date.now(), event:'gtm.js'});
    const script = document.createElement('script');
    script.id = 'destinationBoardGoogleTag';
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtm.js?id=GTM-PWNGK6DV';
    document.head.append(script);
  }
  function clearMeasurementCookies() {
    const domains = new Set(['', location.hostname, '.' + location.hostname]);
    const parts = location.hostname.split('.');
    if (parts.length > 2) domains.add('.' + parts.slice(-2).join('.'));
    for (const pair of document.cookie.split(';')) {
      const name = pair.trim().split('=')[0];
      if (!/^_gc[la]/.test(name)) continue;
      for (const domain of domains) document.cookie = name + '=; Max-Age=0; Path=/; SameSite=Lax' + (domain ? '; Domain=' + domain : '');
    }
  }
  const style = document.createElement('style');
  style.textContent = '#dbCampaignConsent{position:relative;z-index:1000;background:#fff;color:#172b32;border-bottom:1px solid #cbd5d1;padding:18px max(18px,calc((100vw - 1120px)/2));font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:left}#dbCampaignConsent[hidden]{display:none!important}#dbCampaignConsent h2{font:700 19px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;letter-spacing:normal;margin:0 0 6px}#dbCampaignConsent p{margin:0 0 10px;max-width:900px}#dbCampaignConsent .dbChoices{display:flex;gap:10px;flex-wrap:wrap}#dbCampaignConsent button{appearance:none;background:#eef3f1;color:#143e38;border:1px solid #80998e;border-radius:7px;padding:11px 16px;font:600 16px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;cursor:pointer;min-height:44px}#dbCampaignConsent button:focus-visible,#dbCampaignSettings:focus-visible{outline:3px solid #bc7c13;outline-offset:3px}#dbCampaignConsent a{color:#0d6861;text-decoration:underline}#dbCampaignSettings{display:block;margin:18px auto;padding:10px 16px;min-height:44px;font:inherit;color:inherit;background:transparent;border:1px solid currentColor;border-radius:6px;cursor:pointer}';
  document.head.append(style);
  const banner = document.createElement('section');
  banner.id = 'dbCampaignConsent';
  banner.setAttribute('aria-label', 'Campaign cookie choices');
  banner.hidden = choice !== null;
  banner.innerHTML = '<h2>Help us understand our adverts?</h2><p>With your permission, Google Ads measurement cookies help us understand visits from our advertising campaigns. These are optional and are not needed to use Destination Board. We do not enable personalised advertising. <a href="https://destination-board.onrender.com/privacy#website-campaigns" target="_blank" rel="noopener">Privacy details</a></p><div class="dbChoices"><button type="button" data-consent="rejected">Reject optional cookies</button><button type="button" data-consent="accepted">Accept campaign cookies</button></div>';
  if (blocked) {
    banner.querySelector('p').textContent = 'Your browser has requested no tracking. Google campaign tracking is disabled. You can continue using Destination Board as normal.';
    banner.querySelector('[data-consent="accepted"]').hidden = true;
    banner.querySelector('[data-consent="rejected"]').textContent = 'Keep tracking off';
  }
  document.body.prepend(banner);
  const settings = document.createElement('button');
  settings.id = 'dbCampaignSettings';
  settings.type = 'button';
  settings.textContent = 'Cookie settings';
  settings.onclick = () => {
    banner.hidden = false;
    banner.scrollIntoView({block:'start', behavior:'auto'});
    banner.querySelector('button').focus();
  };
  document.body.append(settings);
  for (const button of banner.querySelectorAll('[data-consent]')) button.onclick = () => {
    const next = blocked ? 'rejected' : button.dataset.consent;
    try { localStorage.setItem(key, JSON.stringify({value:next, savedAt:Date.now()})); } catch (_) {}
    choice = next;
    banner.hidden = true;
    if (next === 'accepted') load();
    else {
      consent('consent', 'update', denied);
      clearMeasurementCookies();
      // Reload removes already-loaded tags when the visitor withdraws consent.
      if (loaded) location.reload();
    }
  };
  if (choice === 'accepted') load();
  else clearMeasurementCookies();
})();
