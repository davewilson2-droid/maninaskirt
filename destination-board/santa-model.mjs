// Pure journey calculations shared by the live board, test player and route map.
export const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
export const normalise = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
export const pole = Object.freeze({ id: 'north-pole', name: 'North Pole', country: '', countryCode: '', lat: 90, lon: 0, tz: 'Etc/UTC', scene: 'pole', minute: 0 });
export function distanceKm(a, b) {
  const radians = value => value * Math.PI / 180;
  const dlat = radians(b.lat - a.lat), dlon = radians(b.lon - a.lon);
  const h = Math.sin(dlat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dlon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(clamp(h)), Math.sqrt(1 - clamp(h)));
}
export function flag(place, national = false) {
  const region = place.regionCode || place.region || place.country;
  const regions = { 'GB-WLS': 'wls', WLS: 'wls', Wales: 'wls', 'GB-ENG': 'eng', ENG: 'eng', England: 'eng', 'GB-SCT': 'sct', SCT: 'sct', Scotland: 'sct' };
  if (!national && (place.countryCode === 'GB' || regions[region]) && regions[region]) {
    return '\u{1f3f4}' + [...('gb' + regions[region])].map(c => String.fromCodePoint(0xe0000 + c.charCodeAt(0))).join('') + '\u{e007f}';
  }
  const code = place.countryCode || (['Wales', 'England', 'Scotland', 'Northern Ireland'].includes(place.country) ? 'GB' : '');
  return /^[A-Z]{2}$/.test(code) ? [...code].map(c => String.fromCodePoint(127397 + c.charCodeAt(0))).join('') : '';
}
function upperBound(items, minute) {
  let lo = 0, hi = items.length;
  while (lo < hi) { const mid = (lo + hi) >>> 1; if (items[mid].minute <= minute) lo = mid + 1; else hi = mid; }
  return lo;
}
export function createJourney(data) {
  const start = Date.parse(data.departureUTC);
  const population = Number(data.worldPopulation || 8300000000);
  if (!Number.isFinite(start) || !Array.isArray(data.route) || !data.route.length) throw new Error('The journey data is incomplete.');
  let weightSum = 0, distance = 0;
  const route = data.route.map((p, i) => {
    if (!Number.isFinite(p.minute) || p.minute <= (i ? data.route[i - 1].minute : 0) || !Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180) throw new Error('The route contains an invalid stop.');
    const weight = Number(p.presentWeight || 0);
    if (!Number.isFinite(weight) || weight < 0) throw new Error('Invalid delivery weight.');
    weightSum += weight;
    distance += distanceKm(i ? data.route[i - 1] : pole, p);
    return { ...p, presentWeight: weight, cumulativePresents: weightSum, cumulativeKm: distance };
  });
  if (Math.abs(weightSum - population) > 1) throw new Error('The present total does not match the journey population.');
  const end = Number(data.returnMinute || route.at(-1).minute + 20);
  if (!Number.isFinite(end) || end <= route.at(-1).minute) throw new Error('Invalid return-home time.');
  const home = { ...pole, minute: end, nominalMinute: Number(data.returnNominalMinute ?? end) };
  const totalKm = distance + distanceKm(route.at(-1), home);
  const events = [...(data.events || [])].sort((a, b) => a.minute - b.minute);
  const timingSegments = data.timingSegments || [];
  const eventById = new Map(events.map(e => [e.id, e]));
  if (timingSegments.length) {
    for (let i = 0; i < timingSegments.length; i++) {
      const segment = timingSegments[i], prev = timingSegments[i - 1];
      if (![segment.start, segment.end, segment.from, segment.to, segment.rate].every(Number.isFinite) || segment.end <= segment.start || segment.to < segment.from || segment.rate < 0) throw new Error('Invalid journey pace.');
      if (Math.abs((segment.end - segment.start) * segment.rate - (segment.to - segment.from)) > .002) throw new Error('Inconsistent journey pace.');
      if (prev && (Math.abs(prev.end - segment.start) > .00002 || Math.abs(prev.to - segment.from) > .00002)) throw new Error('The journey pace is discontinuous.');
    }
    if (Math.abs(timingSegments[0].start) > .00002 || Math.abs(timingSegments[0].from) > .00002 || Math.abs(timingSegments.at(-1).end - end) > .00002) throw new Error('The journey pace does not cover the flight.');
    if (route.some((p, i) => !Number.isFinite(p.nominalMinute) || p.nominalMinute <= (i ? route[i - 1].nominalMinute : 0))) throw new Error('Invalid nominal route order.');
  }
  const starts = timingSegments.map(s => ({ minute: s.start }));
  function segmentAt(minute) { return timingSegments[Math.max(0, upperBound(starts, minute) - 1)] || null; }
  function nominalAt(minute) {
    if (!timingSegments.length) return minute;
    const s = segmentAt(minute);
    return s.from + clamp(minute - s.start, 0, s.end - s.start) * s.rate;
  }
  const holds = timingSegments.length
    ? timingSegments.filter(s => s.kind === 'hold' || s.rate === 0).map(s => ({ start: s.start, end: s.end, event: eventById.get(s.eventId) }))
    : events.filter(e => e.affectsRoute && e.durationMinutes > 0 && e.effect !== 'boost').map(e => ({ start: e.minute, end: e.minute + e.durationMinutes, event: e }));
  for (let i = 0; i < holds.length; i++) {
    if (i && holds[i].start < holds[i - 1].end) throw new Error('Route pauses overlap.');
    if (route.some(p => p.minute > holds[i].start && p.minute < holds[i].end)) throw new Error('A delivery is scheduled during a diversion.');
  }
  const blockedTime = (a, b) => holds.reduce((total, h) => total + Math.max(0, Math.min(b, h.end) - Math.max(a, h.start)), 0);
  const history = [
    { id: 'takeoff', minute: 0, kind: 'milestone', message: 'Santa has taken off from the North Pole. Christmas is on its way!' },
    ...route.map(p => ({ ...p, kind: 'destination', message: `${p.name} · ${[p.region, p.country].filter((v, i, a) => v && a.indexOf(v) === i).join(', ')}` })),
    ...events.map((e, i) => ({ ...e, id: e.id || `event-${i}`, kind: 'magic' })),
    { id: 'home', minute: end, kind: 'milestone', message: 'Santa and the reindeer are safely home. Merry Christmas, everyone!' }
  ].sort((a, b) => a.minute - b.minute || (a.kind === 'destination' ? -1 : 1));
  function state(minute) {
    const m = Number.isFinite(minute) ? minute : -1;
    const count = upperBound(route, m), before = m < 0, finished = m >= end;
    const prev = count ? route[count - 1] : pole;
    const next = route[count] || home;
    const legSpan = next.minute - prev.minute;
    const activeSpan = legSpan - blockedTime(prev.minute, next.minute);
    const elapsed = clamp(m, prev.minute, next.minute) - prev.minute;
    const flown = elapsed - blockedTime(prev.minute, clamp(m, prev.minute, next.minute));
    const nominal = nominalAt(m), timingSegment = segmentAt(m);
    const nominalPrev = prev.nominalMinute ?? 0, nominalNext = next.nominalMinute ?? next.minute;
    const legProgress = before ? 0 : finished ? 1 : timingSegments.length ? clamp((nominal - nominalPrev) / (nominalNext - nominalPrev)) : activeSpan > 0 ? clamp(flown / activeSpan) : 0;
    const km = before ? 0 : finished ? totalKm : (prev.cumulativeKm || 0) + distanceKm(prev, next) * legProgress;
    // No delivery is counted before the first arrival. After that, interpolate
    // regional delivery weights, pausing during a diversion and freezing homeward.
    const presents = before || count === 0 ? 0 : count === route.length ? population : Math.min(population, Math.floor(prev.cumulativePresents + next.presentWeight * legProgress));
    const hold = holds.find(h => h.start <= m && m < h.end) || null;
    const paceEvent = timingSegment?.kind === 'boost' ? eventById.get(timingSegment.eventId) : null;
    const activeEvent = hold?.event || paceEvent || [...events].reverse().find(e => e.minute <= m && m < (e.visibleUntil ?? e.minute + Number(e.durationMinutes || 1.5)));
    const latestEventIndex = upperBound(events, m) - 1;
    const phase = before ? 'warmup' : finished ? 'home' : count === route.length ? 'return' : 'flight';
    return { minute: m, nominalMinute: nominal, timingSegment, phase, count, prev, next, legProgress, km, presents, progress: before ? 0 : finished ? 100 : clamp(km / totalKm) * 100, activeEvent, latestEvent: events[latestEventIndex] || null, historyCount: upperBound(history, m), upcoming: route.slice(count, count + 4), hold };
  }
  return { start, end, route, events, history, population, totalKm, holds, timingSegments, nominalAt, state, timezoneOffsets: data.timezoneOffsets || {}, time: minute => start + minute * 60000 };
}
// Freeze the Christmas 2026 civil-time rules in the journey data. Older TVs and
// browsers may not yet know about time-zone changes made during 2026.
export function localFormatter(journey, place, options = {}) {
  const offset = journey.timezoneOffsets[place.tz] ?? place.utcOffsetMinutes;
  const fixed = Number.isFinite(offset);
  const formatter = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: fixed ? 'UTC' : place.tz });
  return { format: time => formatter.format(time + (fixed ? offset * 60000 : 0)) };
}
export function searchPlaces(places, query, limit = 12) {
  const q = normalise(query); if (q.length < 3) return [];
  return places.map(p => {
    const names = [p.name, ...(p.aliases || [])].map(normalise);
    const label = normalise([p.name, p.region, p.country, p.countryCode].join(' '));
    const exact = names.includes(q), prefix = names.some(n => n.startsWith(q));
    const matches = q.split(' ').every(word => label.includes(word)) || names.some(n => n.includes(q));
    return { p, score: exact ? 0 : prefix ? 1 : matches ? 2 : 9 };
  }).filter(r => r.score < 9).sort((a, b) => a.score - b.score || (b.p.population || 0) - (a.p.population || 0) || a.p.name.localeCompare(b.p.name)).slice(0, limit).map(r => r.p);
}
export function arrivalEstimate(journey, place) {
  const direct = journey.route.find(p => String(p.id) === String(place.id) || (p.countryCode === place.countryCode && distanceKm(p, place) < 2 && normalise(p.name) === normalise(place.name)));
  let reference = direct;
  if (!reference) {
    const sameZone = journey.route.filter(p => p.tz === place.tz && p.countryCode === place.countryCode);
    const sameCountry = journey.route.filter(p => p.countryCode === place.countryCode);
    const candidates = sameZone.length ? sameZone : sameCountry.length ? sameCountry : journey.route;
    reference = candidates.reduce((nearest, p) => !nearest || distanceKm(p, place) < distanceKm(nearest, place) ? p : nearest, null);
  }
  const km = distanceKm(place, reference);
  const windowMinutes = direct ? 5 : km < 100 ? 10 : km < 500 ? 20 : 30;
  return { minute: reference.minute, from: journey.time(Math.max(journey.route[0].minute, reference.minute - windowMinutes)), to: journey.time(Math.min(journey.route.at(-1).minute, reference.minute + windowMinutes)), direct: !!direct, reference, distanceKm: km, tz: place.tz || reference.tz };
}
