import { createJourney, flag, normalise, searchPlaces, arrivalEstimate, localFormatter } from './santa-model.mjs?v=2026-stories-1';
import { createScene, mountSleigh } from './santa-scenes.js?v=2026-stories-1';

const $ = id => document.getElementById(id);
const testing = document.body.dataset.mode === 'test';
const pad = n => String(n).padStart(2, '0');
const gmt = time => new Date(time).toISOString().slice(11, 19);
const fullGmt = time => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(time) + ' GMT';
const number = n => Math.floor(n).toLocaleString('en-GB');
const set = (id, value) => { const element = $(id); if (element && element.textContent !== String(value)) element.textContent = value; };
const isLegacyStory = event => /^legacy-\d{3}$/.test(event?.id || '');
const etaDifference = place => Number.isFinite(place?.scheduledMinute) ? place.minute - place.scheduledMinute : 0;
function storyStatus(event, next) {
  if (!isLegacyStory(event)) return '';
  if (event.effect === 'hold') {
    const duration = Number(event.durationMinutes);
    return Number.isFinite(duration) && duration > 0 ? `Delayed (${Number(duration.toFixed(1))} min)` : 'Delayed';
  }
  if (event.effect === 'boost') return etaDifference(next) < -.5 ? 'Running early' : 'Making up time';
  return '';
}
function storyMessage(event, next) {
  const status = storyStatus(event, next);
  return status ? `${status} · ${event.message}` : event.message;
}
const scene = createScene($('scene'));
mountSleigh($('leg-sleigh'));
mountSleigh($('warm-sleigh'));
const WARM_MESSAGES = [
  'The elves are checking every last address on the Good List.',
  'Rudolph is practising lighting up the snowy sky.',
  'A fresh batch of Christmas magic is bubbling away in the workshop.',
  'The sleigh has returned from a practice flight. All antlers accounted for.',
  'Last-minute holiday and sleepover addresses are reaching the North Pole.',
  'The elves are loading the last sacks of presents. There is something for everyone.'
];
let journey, places = [], anchor = -1, anchorAt = performance.now(), speed = 0, real = !testing;
let lastRows = '', lastHistory = '', lastScene = '', previewScene = '';
const historicStoryMessages = new Map();
let requestNumber = 0, searchController = null, searchTimer = null;
const minute = () => !journey ? -1 : real ? (Date.now() - journey.start) / 60000 : anchor + (performance.now() - anchorAt) * speed / 60000;
function setTime(m, rate = 0) {
  if (!testing || !journey) return;
  anchor = Math.max(-120, Math.min(journey.end + 1, Number(m))); anchorAt = performance.now(); speed = rate; real = false;
  lastRows = ''; lastHistory = ''; render();
}
function chooseScene(name, info, flying) {
  const chosen = previewScene || name;
  const key = chosen + '|' + (info?.countryCode || '') + '|' + (info?.region || '') + '|' + flying;
  if (key !== lastScene) { scene.setScene(chosen, info || {}); scene.setFlying(previewScene ? chosen !== 'pole' : flying); lastScene = key; }
}
function renderRows(state) {
  const key = `${state.count}|${state.activeEvent?.id || ''}|${state.phase}`;
  if (key === lastRows) return; lastRows = key;
  const rows = state.phase === 'return' ? [state.next] : state.upcoming;
  const fragment = document.createDocumentFragment();
  rows.forEach((p, i) => {
    const tr = document.createElement('tr');
    const difference = etaDifference(p);
    const status = i === 0 && state.hold ? (isLegacyStory(state.hold.event || state.activeEvent) ? 'DELAYED' : 'DIVERTING') : difference >= .5 ? 'DELAYED' : difference < -.5 ? 'EARLY' : i === 0 ? 'IN FLIGHT' : 'ON TIME';
    const values = [gmt(journey.time(p.minute)), `${flag(p)} ${p.name}`.trim(), status];
    values.forEach((value, col) => {
      const td = document.createElement('td'); td.textContent = value;
      if (col === 1 && p.region) td.title = `${p.name}, ${p.region}, ${p.country}`;
      if (col === 2 && Math.abs(difference) >= .5) td.title = `${Number(Math.abs(difference).toFixed(1))} min ${difference > 0 ? 'later' : 'earlier'} than the published arrival`;
      tr.append(td);
    });
    fragment.append(tr);
  });
  $('stops').replaceChildren(fragment);
}
function renderHistory(state) {
  const warmHour = Math.floor(state.minute / 60);
  const key = state.phase === 'warmup' ? `warm-${warmHour}` : String(state.historyCount);
  if (key === lastHistory) return; lastHistory = key;
  const log = state.phase === 'warmup' ? Array.from({ length: 8 }, (_, i) => ({ minute: (warmHour - i) * 60, kind: 'warmup', message: WARM_MESSAGES[((warmHour - i) % WARM_MESSAGES.length + WARM_MESSAGES.length) % WARM_MESSAGES.length] })) : journey.history.slice(0, state.historyCount).reverse();
  const oldScroll = $('history').scrollTop, oldHeight = $('history').scrollHeight;
  const fragment = document.createDocumentFragment();
  for (const entry of log) {
    const article = document.createElement('article'); article.className = entry.kind;
    if (entry.kind === 'magic') { article.dataset.eventId = entry.id; article.dataset.effect = entry.effect || 'observation'; }
    const time = document.createElement('time'); time.dateTime = new Date(journey.time(entry.minute)).toISOString(); time.textContent = gmt(journey.time(entry.minute)); time.title = fullGmt(journey.time(entry.minute));
    const text = document.createElement('span');
    if (entry.kind === 'magic' && isLegacyStory(entry) && !historicStoryMessages.has(entry.id)) {
      historicStoryMessages.set(entry.id, storyMessage(entry, entry.effect === 'boost' ? journey.state(entry.minute + .0001).next : undefined));
    }
    const message = historicStoryMessages.get(entry.id) || entry.message;
    text.textContent = `${entry.kind === 'destination' ? flag(entry) + ' ' : entry.type === 'diversion' ? '↪ ' : entry.kind === 'magic' ? '✦ ' : ''}${message}`;
    article.append(time, text); fragment.append(article);
  }
  $('history').replaceChildren(fragment);
  if (oldScroll > 20) $('history').scrollTop = oldScroll + $('history').scrollHeight - oldHeight;
}
function renderUpdate(state) {
  if (state.phase === 'warmup') {
    const hour = Math.floor(state.minute / 60);
    set('update-time', gmt(journey.time(hour * 60)));
    set('update-message', WARM_MESSAGES[((hour % WARM_MESSAGES.length) + WARM_MESSAGES.length) % WARM_MESSAGES.length]);
  } else if (state.phase === 'home') {
    set('update-time', gmt(journey.time(journey.end))); set('update-message', 'Santa and the reindeer are safely home. Merry Christmas, everyone!');
  } else if (state.activeEvent) {
    set('update-time', gmt(journey.time(state.activeEvent.minute))); set('update-message', storyMessage(state.activeEvent, state.next));
  } else {
    set('update-time', gmt(journey.time(state.prev.minute)));
    set('update-message', state.phase === 'return' ? 'The last presents are delivered. Santa and the reindeer are heading home.' : state.count ? `Presents delivered in ${state.prev.name}. Next, ${state.next.name}!` : 'Santa has taken off from the North Pole. The first presents are still safely aboard.');
  }
}
function render() {
  if (!journey) return;
  let m = minute();
  if (testing && !real && m >= journey.end + 1 && speed) { anchor = journey.end + 1; speed = 0; m = anchor; }
  const s = journey.state(m), now = journey.time(m);
  set('clock', gmt(now) + ' GMT');
  $('warm').hidden = s.phase !== 'warmup'; $('flight').hidden = s.phase === 'warmup' || s.phase === 'home'; $('complete').hidden = s.phase !== 'home';
  set('presents', number(s.presents)); set('distance', number(s.km) + ' km'); set('journey-progress', s.progress.toFixed(s.progress === 0 || s.progress === 100 ? 0 : 1) + '%');
  $('worldbar').value = s.progress; $('worldbar').setAttribute('aria-valuetext', `${s.progress.toFixed(1)} per cent of the journey`);
  if (testing) { set('testclock', fullGmt(now) + (real ? ' · real date' : speed ? ` · ×${speed}` : ' · paused')); $('scrub').value = String(m); }
  if (s.phase === 'warmup' || s.phase === 'home') {
    set('heading', 'NORTH POLE'); chooseScene('pole', {}, false);
    let seconds = Math.max(0, Math.ceil(-m * 60));
    [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60].forEach((v, i) => set('digit' + i, pad(v)));
  } else {
    const p = s.next, inSpace = s.activeEvent?.scene === 'space', inAntarctica = s.activeEvent?.scene === 'antarctica';
    const country = p.countryCode === 'GB' ? 'United Kingdom' : p.country;
    set('heading', inSpace ? 'ABOVE THE EARTH' : inAntarctica ? '🇦🇶 ANTARCTICA' : s.phase === 'return' ? 'RETURNING HOME' : `${flag(p, true)} ${country.toUpperCase()}`.trim());
    const effectLabel = s.hold ? (isLegacyStory(s.hold.event || s.activeEvent) ? 'A LITTLE DELAY' : 'A LITTLE DIVERSION') : s.activeEvent?.effect === 'boost' ? (etaDifference(p) < -.5 ? 'RUNNING EARLY' : 'MAKING UP TIME') : 'APPROACHING';
    set('approach-label', inSpace ? 'SPECIAL DELIVERY' : effectLabel);
    set('next', inSpace ? 'International Space Station' : inAntarctica ? s.activeEvent.name : p.name);
    set('region', inSpace ? 'Extra Christmas magic required' : inAntarctica ? 'A penguin welcome in the summer sunshine' : [p.region, p.countryCode === 'GB' && p.country !== country ? p.country : ''].filter((v, i, a) => v && a.indexOf(v) === i).join(' · '));
    set('from', s.prev.name); set('to', p.name);
    const seconds = Math.max(0, Math.ceil((p.minute - m) * 60)); set('next-count', `${pad(Math.floor(seconds / 60))}:${pad(seconds % 60)}`);
    $('leg-fill').style.width = `${s.legProgress * 100}%`; $('leg-sleigh').style.left = `${s.legProgress * 100}%`;
    chooseScene(s.activeEvent?.scene || (s.phase === 'return' ? 'aurora' : p.scene || 'town'), p, true);
    renderRows(s);
  }
  renderHistory(s); renderUpdate(s);
}
function showEstimate(place) {
  const estimate = arrivalEstimate(journey, place);
  try { localFormatter(journey, { ...place, tz: estimate.tz }).format(estimate.from); }
  catch { set('eta', `${gmt(estimate.from)}–${gmt(estimate.to)} GMT`); set('eta-note', `${place.name}: this browser cannot display ${estimate.tz}. These times are GMT, not local time.`); $('town-results').replaceChildren(); return; }
  const clock = localFormatter(journey, { ...place, tz: estimate.tz }, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const date = localFormatter(journey, { ...place, tz: estimate.tz }, { day: 'numeric', month: 'short' });
  const sameDay = date.format(estimate.from) === date.format(estimate.to);
  set('eta', `${sameDay ? date.format(estimate.from) + ' · ' : ''}${sameDay ? '' : date.format(estimate.from) + ' '}${clock.format(estimate.from)}–${sameDay ? '' : date.format(estimate.to) + ' '}${clock.format(estimate.to)} local time`);
  set('eta-note', `${place.name}, ${[place.region, place.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')} · ${estimate.tz.replaceAll('_', ' ')}. An approximate arrival window${estimate.direct ? '.' : `, based on Santa’s route near ${estimate.reference.name}.`}`);
  $('town-results').replaceChildren(); set('search-status', 'Arrival window ready.');
}
function showResults(results, query, source, message = '') {
  const fragment = document.createDocumentFragment();
  for (const p of results) {
    const li = document.createElement('li'), button = document.createElement('button'); button.type = 'button';
    button.textContent = `${flag(p, true)} ${p.name} · ${[p.region, p.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')}`;
    button.onclick = () => { clearTimeout(searchTimer); requestNumber++; searchController?.abort(); showEstimate(p); }; li.append(button); fragment.append(li);
  }
  if (source === 'local' && results.length) {
    const li = document.createElement('li'), more = document.createElement('button'); more.type = 'button'; more.className = 'search-more'; more.textContent = 'Search more places with this name'; more.onclick = () => searchWorldwide(query, true); li.append(more); fragment.append(li);
  }
  $('town-results').replaceChildren(fragment);
  set('search-status', message || (results.length ? 'Choose your town and region.' : 'No matching place found. Try its name and country.'));
}
async function searchWorldwide(query, expand = false) {
  const serial = ++requestNumber; searchController?.abort(); searchController = new AbortController();
  const local = searchPlaces(places, query);
  if (!expand && local.length) showResults(local, query, 'local'); else set('search-status', 'Asking the North Pole for that address…');
  try {
    const endpoint = new URL('https://destination-board.onrender.com/api/santa/places'); endpoint.searchParams.set('q', query); if (expand) endpoint.searchParams.set('expand', '1');
    const controller = searchController;
    let data;
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(endpoint, { signal: controller.signal, credentials: 'omit' });
      if (!response.ok) throw new Error('Search temporarily unavailable');
      data = await response.json(); if (serial !== requestNumber) return;
      if (data.status !== 'pending' || attempt === 2) break;
      await new Promise(resolve => setTimeout(resolve, Math.min(2000, Math.max(1000, (data.retryAfter || 1) * 1000))));
      if (serial !== requestNumber || controller.signal.aborted) return;
    }
    const valid = (data.places || []).filter(p => Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.tz);
    showResults(valid.length ? valid : local, query, data.source, data.status !== 'ok' ? data.message || 'Worldwide search is busy. Our own places are still available.' : '');
  } catch (error) {
    if (error.name !== 'AbortError' && serial === requestNumber) showResults(local, query, 'local', 'Worldwide search is temporarily unavailable. You can still choose one of our own places.');
  }
}
function inputSearch() {
  if (!journey) return;
  clearTimeout(searchTimer); requestNumber++; searchController?.abort();
  const query = $('town').value.trim(); set('eta', ''); set('eta-note', '');
  if (normalise(query).length < 3) { $('town-results').replaceChildren(); set('search-status', 'Type at least three letters of a town or village.'); return; }
  const local = searchPlaces(places, query);
  if (local.length) {
    showResults(local, query, 'local');
    const exact = local.some(p => [p.name, ...(p.aliases || [])].some(name => ['', p.region, p.country, p.countryCode, [p.region, p.country].filter(Boolean).join(' ')].some(suffix => normalise(name + ' ' + suffix) === normalise(query))));
    if (exact) return;
  }
  searchTimer = setTimeout(() => searchWorldwide(query), 450);
}
if (testing) {
  $('play').onclick = () => setTime(minute(), 120); $('fast').onclick = () => journey && setTime(minute() >= journey.end ? -1 : minute(), 1500);
  $('normal').onclick = () => setTime(minute(), 1); $('pause').onclick = () => setTime(minute());
  $('scrub').oninput = event => setTime(event.target.value); $('realtime').onclick = () => { real = true; render(); };
  $('jump').onchange = event => { if (event.target.value !== '') setTime(Number(event.target.value)); };
  $('scene-preview').onchange = event => { previewScene = event.target.value; render(); };
}
$('theme').onclick = () => { const light = document.body.classList.toggle('lightboard'); set('theme', light ? 'Dark board' : 'Light board'); try { localStorage.setItem('santa-theme', light ? 'light' : 'dark'); } catch {} };
try { if (localStorage.getItem('santa-theme') === 'light') { document.body.classList.add('lightboard'); set('theme', 'Dark board'); } } catch {}
$('screen').onclick = () => { const enabled = document.body.classList.toggle('screen-mode'); set('screen', enabled ? 'Exit TV view' : 'TV view'); $('screen').setAttribute('aria-pressed', String(enabled)); };
$('fullscreen').onclick = async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch { set('share-status', 'Full screen is not available in this browser. TV view still works.'); } };
$('town').addEventListener('input', inputSearch);
const shareURL = 'https://destinationboard.co.uk/destination-board/santa.html';
$('facebook').href = 'https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(shareURL);
$('whatsapp').href = 'https://wa.me/?text=' + encodeURIComponent('Follow Santa’s Christmas journey! ' + shareURL);
$('xshare').href = 'https://twitter.com/intent/tweet?url=' + encodeURIComponent(shareURL);
$('share').onclick = async () => { try { if (navigator.share) await navigator.share({ url: shareURL, title: 'Santa Tracker · Destination Board' }); else { await navigator.clipboard.writeText(shareURL); set('share-status', 'Link copied'); } } catch (error) { if (error.name !== 'AbortError') set('share-status', shareURL); } };
try {
  const responses = await Promise.all(['santa-journey.json', 'santa-places.json'].map(file => fetch(new URL(file + '?v=2026-stories-1', import.meta.url), { cache: 'no-cache' })));
  if (responses.some(response => !response.ok)) throw new Error('The Christmas route could not be loaded. Please refresh in a moment.');
  const [data, gazetteer] = await Promise.all(responses.map(response => response.json()));
  journey = createJourney(data); places = Array.isArray(gazetteer) ? gazetteer : gazetteer.places;
  if (testing) {
    $('scrub').max = String(journey.end + 1);
    const storyJumps = journey.events.filter(e => isLegacyStory(e) || e.affectsRoute || e.scene).map(e => ({
      name: isLegacyStory(e) ? `${e.name}, ${e.country} · ${e.effect === 'hold' ? 'Delay' : e.effect === 'boost' ? 'Magic boost' : 'Story'}` : e.title || e.name || e.type || 'Magical event',
      minute: e.minute + .01, eventId: e.id, effect: e.effect
    }));
    const stops = [{ name: 'One minute before take-off', minute: -1 }, { name: 'Take-off', minute: 0 }, { name: 'First delivery', minute: journey.route[0].minute }, ...storyJumps, { name: 'Narberth', minute: journey.route.find(p => p.name === 'Narberth')?.minute }, { name: 'Return home', minute: journey.route.at(-1).minute }, { name: 'Safely home', minute: journey.end }].filter(p => Number.isFinite(p.minute));
    $('jump').replaceChildren(); const placeholder = document.createElement('option'); placeholder.value = ''; placeholder.textContent = 'Jump to a moment…'; $('jump').append(placeholder);
    for (const p of stops) { const option = document.createElement('option'); option.value = String(p.minute); option.textContent = p.name; if (p.eventId) { option.dataset.eventId = p.eventId; option.dataset.effect = p.effect || 'observation'; } $('jump').append(option); }
    window.santaTest = { setTime, state: () => journey.state(minute()), journey };
  }
  render(); setInterval(render, 200); document.addEventListener('visibilitychange', render);
} catch (error) { $('error').hidden = false; $('error').textContent = error.message || 'The tracker could not load. Please refresh in a moment.'; }
