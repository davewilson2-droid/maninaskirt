/* Santa aggregate statistics. No town text, account data or persistent visitor ID. */
(() => {
  'use strict';
  if (window.__dbSantaStatistics || window.self !== window.top || location.pathname !== '/destination-board/santa.html') return;
  window.__dbSantaStatistics = true;
  const endpoint = 'https://nom.telemetrydeck.com/v3/w/';
  const blocked = navigator.globalPrivacyControl === true || navigator.doNotTrack === '1';
  const storageKey = 'destinationboard.santa.statistics-off';
  let off = blocked;
  try { off ||= localStorage.getItem(storageKey) === '1'; } catch (_) {}
  const url = new URL('https://destinationboard.co.uk/destination-board/santa.html');
  const params = new URLSearchParams(location.search);
  const source = params.get('utm_source');
  if (['google','facebook','instagram','whatsapp','x','newsletter'].includes(source)) url.searchParams.set('utm_source', source);
  if (['cpc','social','email'].includes(params.get('utm_medium'))) url.searchParams.set('utm_medium', params.get('utm_medium'));
  if (['santa_2026_uk','santa_2026_international'].includes(params.get('utm_campaign'))) url.searchParams.set('utm_campaign', params.get('utm_campaign'));
  let referrer = '';
  try { const r = new URL(document.referrer); if (r.protocol === 'https:' || r.protocol === 'http:') referrer = r.origin + '/'; } catch (_) {}
  const base = {appID:'E58D925F-FFE2-4B4E-A1E3-92641D2DC4CB', url:url.href,
    referrer, locale:navigator.language, isTestMode:location.hostname !== 'destinationboard.co.uk',
    'DestinationBoard.feature':'santa'};
  const allowed = new Set(['pageview','com.maninaskirt.santa_town_search','com.maninaskirt.santa_town_selected',
    'com.maninaskirt.santa_share','com.maninaskirt.santa_theme','com.maninaskirt.santa_tv_view',
    'com.maninaskirt.santa_fullscreen','com.maninaskirt.santa_signup','TelemetryDeck.Web.pageLeave']);
  function send(type, extra = {}) {
    if (off || !allowed.has(type)) return;
    try {
      void fetch(endpoint, {method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',keepalive:true,
        headers:{'Content-Type':'application/json; charset=utf-8'},body:JSON.stringify({...base,type,...extra})}).catch(() => {});
    } catch (_) { /* Measurement must never affect the tracker. */ }
  }
  let pageviewSent = false;
  function pageview() { if (!off && !pageviewSent) { pageviewSent = true; send('pageview'); } }
  const button = document.getElementById('santa-statistics-toggle');
  const status = document.getElementById('santa-statistics-status');
  function renderPreference() {
    if (button) { button.disabled = blocked; button.textContent = off ? 'Turn visitor statistics on' : 'Turn visitor statistics off'; }
    if (status) status.textContent = blocked ? 'Statistics are off because your browser requests no tracking.' : off ? 'Visitor statistics are off.' : 'Visitor statistics are on.';
  }
  if (button) button.addEventListener('click', () => {
    if (blocked) return;
    off = !off;
    visible = 0;
    started = off || document.hidden ? null : performance.now();
    try { if (off) localStorage.setItem(storageKey,'1'); else localStorage.removeItem(storageKey); } catch (_) {}
    renderPreference(); pageview();
  });
  renderPreference(); pageview();
  let searchTimer, searchCount = 0;
  document.getElementById('town')?.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (document.getElementById('town').value.trim().length >= 3 && searchCount < 10) {
        searchCount++; send('com.maninaskirt.santa_town_search');
      }
    }, 1200);
  });
  document.getElementById('town-results')?.addEventListener('click', event => {
    const selected = event.target.closest('button');
    if (selected && !selected.classList.contains('search-more')) send('com.maninaskirt.santa_town_selected');
  });
  for (const id of ['share','facebook','whatsapp','xshare']) document.getElementById(id)?.addEventListener('click', () => send('com.maninaskirt.santa_share'));
  for (const [id,name] of [['theme','theme'],['screen','tv_view'],['fullscreen','fullscreen']]) document.getElementById(id)?.addEventListener('click', () => send('com.maninaskirt.santa_' + name));
  document.querySelector('.signup')?.addEventListener('click', () => send('com.maninaskirt.santa_signup'));
  let started = document.hidden || off ? null : performance.now(), visible = 0, leaveSent = false, maxDepth = 0;
  function depth() { maxDepth = Math.max(maxDepth, Math.min(100, Math.round((scrollY + innerHeight) / Math.max(document.documentElement.scrollHeight,1) * 100))); }
  depth(); window.addEventListener('scroll', depth, {passive:true});
  function leave() {
    if (started !== null) { visible += performance.now() - started; started = null; }
    if (leaveSent || off || !pageviewSent) return;
    leaveSent = true;
    const scrollDepth = Math.max(0, maxDepth);
    send('TelemetryDeck.Web.pageLeave', {'TelemetryDeck.PageEngagement.engagedSeconds':Math.floor(visible/1000),
      'TelemetryDeck.PageEngagement.scrollDepth':scrollDepth,'TelemetryDeck.PageEngagement.scrollDepthMilestone':String(Math.floor(scrollDepth/25)*25)});
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (!off && started === null) started = performance.now(); });
  window.addEventListener('pagehide', leave);
})();
