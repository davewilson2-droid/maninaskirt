import { createJourney, searchPlaces, flag, localFormatter } from './santa-model.mjs?v=2026-stories-1';
const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const node = (tag, attributes = {}) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attributes)) e.setAttribute(k, v); return e; };
const xy = p => [(p.lon + 180) * 3, (90 - p.lat) * 3];
const utc = ms => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(ms);
let journey, selected = null;
const etaDifference = place => Number.isFinite(place?.scheduledMinute) ? place.minute - place.scheduledMinute : 0;
function arrivalStatus(place) {
  const difference = etaDifference(place);
  return difference >= .5 ? 'Delayed' : difference < -.5 ? 'Early' : 'On time';
}
function storyStatus(event) {
  if (!/^legacy-\d{3}$/.test(event.id || '')) return '';
  if (event.effect === 'hold') {
    const duration = Number(event.durationMinutes);
    return Number.isFinite(duration) && duration > 0 ? `Delayed (${Number(duration.toFixed(1))} min)` : 'Delayed';
  }
  if (event.effect === 'boost') return etaDifference(journey.state(event.minute + .0001).next) < -.5 ? 'Running early' : 'Making up time';
  return '';
}
function select(place) {
  selected = place;
  const [x, y] = xy(place); $('selected-pin').setAttribute('cx', x); $('selected-pin').setAttribute('cy', y); $('selected-pin').setAttribute('visibility', 'visible');
  const local = localFormatter(journey, place, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(journey.time(place.minute));
  $('map-selection').textContent = `${flag(place)} ${place.name} · ${[place.region, place.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')} — ${utc(journey.time(place.minute))} GMT · ${local} local · ${arrivalStatus(place)}`;
}
function render() {
  const country = $('country').value, query = $('filter').value.trim();
  const candidates = country ? journey.route.filter(p => p.countryCode === country) : journey.route;
  const matches = query ? searchPlaces(candidates, query, 2000) : candidates;
  const ids = new Set(matches.map(p => String(p.id)));
  for (const pin of $('pins').children) pin.classList.toggle('muted', !ids.has(pin.dataset.id));
  $('result-count').textContent = `${matches.length.toLocaleString('en-GB')} places shown`;
  const fragment = document.createDocumentFragment();
  for (const place of [...matches].sort((a, b) => a.minute - b.minute)) {
    const tr = document.createElement('tr'), time = document.createElement('td'), name = document.createElement('td'), region = document.createElement('td'), local = document.createElement('td');
    time.textContent = utc(journey.time(place.minute));
    time.title = `${arrivalStatus(place)} — published arrival ${utc(journey.time(place.scheduledMinute ?? place.minute))} GMT`;
    const button = document.createElement('button'); button.type = 'button'; button.textContent = `${flag(place)} ${place.name}`; button.onclick = () => { select(place); $('map-selection').scrollIntoView({ block: 'center', behavior: 'smooth' }); }; name.append(button);
    region.textContent = [place.region, place.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ');
    local.textContent = localFormatter(journey, place, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(journey.time(place.minute));
    tr.append(time, name, region, local); fragment.append(tr);
  }
  $('route-list').replaceChildren(fragment);
}
try {
  const results = await Promise.all(['santa-journey.json', 'santa-world.json'].map(file => fetch(new URL(file + '?v=2026-stories-1', import.meta.url)).then(r => { if (!r.ok) throw new Error('The map could not load.'); return r.json(); })));
  journey = createJourney(results[0]);
  $('world-map').setAttribute('viewBox', results[1].viewBox);
  for (const d of results[1].paths) $('land').append(node('path', { d }));
  // Break lines at the date line rather than drawing a false trip across the map.
  let path = '', prev;
  for (const p of journey.route) {
    const [x, y] = xy(p); path += (!prev || Math.abs(p.lon - prev.lon) > 180 ? 'M' : 'L') + `${x.toFixed(2)},${y.toFixed(2)}`; prev = p;
    const pin = node('circle', { cx: x, cy: y, r: 2.3, tabindex: '-1' }); pin.dataset.id = String(p.id);
    const title = node('title'); title.textContent = `${p.name}, ${p.country}`; pin.append(title); pin.addEventListener('click', () => select(p)); $('pins').append(pin);
  }
  $('route-line').setAttribute('d', path);
  const countries = [...new Map(journey.route.map(p => [p.countryCode, p.countryCode === 'GB' ? 'United Kingdom' : p.country])).entries()].sort((a, b) => a[1].localeCompare(b[1]));
  for (const [code, name] of countries) { const option = document.createElement('option'); option.value = code; option.textContent = name; $('country').append(option); }
  $('country').onchange = render;
  let debounce; $('filter').oninput = () => { clearTimeout(debounce); debounce = setTimeout(render, 150); };
  $('show-line').onchange = () => { $('route-line').style.display = $('show-line').checked ? '' : 'none'; };
  $('route-summary').textContent = `${journey.route.length.toLocaleString('en-GB')} destinations · ${journey.events.length} magical events · departs 24 December at 09:00 GMT`;
  const events = document.createDocumentFragment();
  for (const event of journey.events) {
    const li = document.createElement('li'), time = document.createElement('time'), text = document.createElement('span');
    li.dataset.eventId = event.id; li.dataset.effect = event.effect || 'observation';
    time.textContent = utc(journey.time(event.minute)) + ' GMT';
    const status = storyStatus(event);
    text.textContent = `${status ? status + ' · ' : ''}${event.message}`;
    li.append(time, text); events.append(li);
  }
  $('event-list').append(events);
  render();
} catch (error) { $('route-summary').textContent = error.message; }
