import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createJourney, arrivalEstimate } from '../destination-board/santa-model.mjs';

const data = JSON.parse(readFileSync(new URL('../destination-board/santa-journey.json', import.meta.url)));
const catalogueBytes = readFileSync(new URL('../destination-board/santa-places.json', import.meta.url));
const catalogue = JSON.parse(catalogueBytes);
const journey = createJourney(data);
const legacy = data.events.filter(event => /^legacy-\d{3}$/.test(event.id)).sort((a, b) => a.id.localeCompare(b.id));
const digest = value => createHash('sha256').update(typeof value === 'string' || Buffer.isBuffer(value) ? value : JSON.stringify(value)).digest('hex');
const close = (actual, expected, message, tolerance = .00003) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} versus ${expected}`);

// Independent release baseline: these checksums were taken from the original
// 55-story release (aac6666) and the published 2,000-place release (32d1cb4).
// Do not regenerate them from the route builder or the restored story fixture.
const ORIGINAL_STORIES_SHA256 = '8c812ee338bedb48fe547da69871d41c84ea480f3e8a38e9b1dfed534f4e6c50';
const CATALOGUE_SHA256 = 'f04307dec82482c6639f77bac468e369b549698b0a957d8ec697b5161b43cbd0';
const ROUTE_IDENTITY_SHA256 = '99d65863d9d4ffcc56cb411eb078c645ec49cabb6bdcdebd686c851b85babf9c';
// Original story order, independently matched against the published catalogue.
// Kiritimati uses Tabwakea Village; Bruges uses Brugge; New Delhi is not Delhi.
const LEGACY_PLACE_IDS = [
  7521902, 2193733, 2198148, 2147714, 2174003, 2128295, 1850147, 1835848,
  1701668, 1880252, 1283240, 1282898, 1261481, 292223, 287286, 186301,
  184745, 3369157, 284315, 643492, 638936, 3133895, 3161732, 3143244,
  2775220, 2800931, 2267057, 2306104, 3370903, 2651048, 2643743, 2653822,
  2641885, 2646088, 2964180, 3413829, 3421319, 3390760, 3448439, 3941584,
  3652462, 3489854, 3571824, 6167865, 5128581, 4887398, 4699066, 5296409,
  5892532, 5391959, 6354950, 5879400, 5856195, 4035715, 5881576
].map(id => `geonames:${id}`);
const ADDITIONS = [
  { title: 'Last-minute holiday', minute: 210, durationMinutes: 1.5 },
  { title: 'Sleepover change', minute: 430, durationMinutes: 1 },
  { title: 'A little more magic', minute: 630, durationMinutes: 2, scene: 'space' },
  { title: 'Penguin welcome', minute: 739.5, durationMinutes: 2, scene: 'antarctica' },
  { title: 'Reuniting a lost toy', minute: 875, durationMinutes: 1.5 },
  { title: 'Helping the Tooth Fairy', minute: 1130, durationMinutes: 1 }
];

test('all 55 original stories keep their exact words, country, signed delay and stable location', () => {
  assert.equal(legacy.length, 55);
  assert.deepEqual(legacy.map(event => event.id), Array.from({ length: 55 }, (_, i) => `legacy-${String(i + 1).padStart(3, '0')}`));
  const originalFields = legacy.map(({ name, country, delay, message }) => ({ name, country, delay, message }));
  assert.equal(digest(originalFields), ORIGINAL_STORIES_SHA256, 'Original messages or timing effects were lost or rewritten.');
  assert.deepEqual(legacy.map(event => event.placeId), LEGACY_PLACE_IDS);
  assert.equal(legacy.filter(event => event.delay > 0).length, 25);
  assert.equal(legacy.filter(event => event.delay < 0).length, 11);
  assert.equal(legacy.filter(event => event.delay === 0).length, 19);
  assert.equal(legacy.reduce((sum, event) => sum + Math.max(0, event.delay), 0), 48);
  assert.equal(legacy.reduce((sum, event) => sum - Math.min(0, event.delay), 0), 25);
  for (const event of legacy) {
    assert.ok(journey.route.some(place => place.id === event.placeId), event.name);
    assert.equal(event.effect, event.delay > 0 ? 'hold' : event.delay < 0 ? 'boost' : 'observation', event.name);
    const history = journey.history.find(item => item.id === event.id);
    assert.equal(history?.message, event.message, `${event.name} is missing from the event history`);
  }
});

test('restoring stories preserves every selected destination and the shared search catalogue', () => {
  assert.equal(digest(catalogueBytes), CATALOGUE_SHA256, 'The backend-mirrored search catalogue changed.');
  const fields = ['id', 'name', 'country', 'countryCode', 'regionCode', 'lat', 'lon', 'tz', 'presentWeight'];
  assert.equal(digest(data.route.map(place => Object.fromEntries(fields.map(key => [key, place[key]])))), ROUTE_IDENTITY_SHA256);
  assert.equal(data.route.length, 2000);
  assert.equal(data.returnMinute, 1581.5);
});

test('the six new adventures still run at their agreed times within 96 total events', () => {
  assert.equal(data.events.length, 96);
  assert.equal(new Set(data.events.map(event => event.id)).size, 96);
  for (const expected of ADDITIONS) {
    const event = data.events.find(item => item.title === expected.title);
    assert.ok(event, expected.title);
    for (const [key, value] of Object.entries(expected)) assert.equal(event[key], value, `${expected.title}: ${key}`);
    assert.ok(journey.holds.some(hold => hold.event.id === event.id), expected.title);
  }
  const antarctica = data.route.find(place => place.countryCode === 'AQ');
  assert.ok(antarctica);
  assert.equal(antarctica.minute, 739.5);
});

test('actual time maps continuously to every destination, including timing segment boundaries', () => {
  const segments = journey.timingSegments;
  assert.ok(segments.length > 42, 'Restored delays and speed boosts need real timing segments.');
  close(segments[0].start, 0, 'departure clock');
  close(segments[0].from, 0, 'departure route position');
  close(segments.at(-1).end, journey.end, 'return clock');
  close(segments.at(-1).to, data.returnNominalMinute, 'return route position');
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    assert.ok(segment.end > segment.start);
    assert.ok(segment.to >= segment.from);
    close((segment.end - segment.start) * segment.rate, segment.to - segment.from, `pace ${i}`, .002);
    if (i) {
      close(segment.start, segments[i - 1].end, `clock boundary ${i}`);
      close(segment.from, segments[i - 1].to, `route boundary ${i}`);
      const before = journey.state(segment.start - .0000001), after = journey.state(segment.start + .0000001);
      assert.ok(Math.abs(after.km - before.km) < .01, `Santa teleported at segment ${i}`);
      assert.ok(after.count >= before.count, `Destinations reversed at segment ${i}`);
    }
  }
  for (const place of journey.route) close(journey.nominalAt(place.minute), place.nominalMinute, `arrival ${place.name}`, .0001);
});

test('every original positive delay really stops travel and deliveries for its original duration', () => {
  assert.equal(journey.holds.length, 31);
  close(journey.holds.reduce((sum, hold) => sum + hold.end - hold.start, 0), 57, 'all pause minutes');
  for (const event of legacy.filter(item => item.delay > 0)) {
    const holds = journey.holds.filter(hold => hold.event.id === event.id);
    assert.equal(holds.length, 1, event.name);
    const hold = holds[0], place = journey.route.find(item => item.id === event.placeId);
    close(hold.start, event.minute, `${event.name} story begins with its delay`);
    close(hold.start, place.minute, `${event.name} delay is at the correct destination`);
    close(hold.end - hold.start, event.delay, `${event.name} pause duration`);
    const before = journey.state(hold.start + .0001), after = journey.state(hold.end - .0001);
    assert.equal(before.activeEvent.id, event.id);
    assert.equal(after.activeEvent.id, event.id);
    assert.equal(before.count, after.count, event.name);
    assert.equal(before.presents, after.presents, event.name);
    close(before.km, after.km, `${event.name} stays still`, .0000001);
    assert.ok(!journey.route.some(item => item.minute > hold.start && item.minute < hold.end), `${event.name} has a hidden delivery`);
  }
});

test('all 11 original gains speed up flight smoothly instead of becoming pauses or jumps', () => {
  for (const event of legacy.filter(item => item.delay < 0)) {
    const segments = journey.timingSegments.filter(segment => segment.kind === 'boost' && segment.eventId === event.id);
    assert.ok(segments.length, `${event.name} has no real speed boost`);
    assert.ok(!journey.holds.some(hold => hold.event.id === event.id), `${event.name} was turned into a pause`);
    close(segments.reduce((sum, segment) => sum + segment.to - segment.from, 0), -2 * event.delay, `${event.name} boosted route span`, .0001);
    for (const segment of segments) {
      assert.ok(segment.rate > 1, `${event.name} does not speed up the route`);
      const previousAnchor = Math.max(0, ...ADDITIONS.filter(addition => addition.minute + addition.durationMinutes <= segment.start + .00001).map(addition => addition.minute + addition.durationMinutes));
      const nextAnchor = Math.min(journey.end, ...ADDITIONS.filter(addition => addition.minute >= segment.end - .00001).map(addition => addition.minute));
      const cruise = journey.timingSegments.find(item => item.kind === 'cruise' && item.start >= previousAnchor - .00001 && item.end <= nextAnchor + .00001);
      assert.ok(cruise, `${event.name} has no surrounding cruise segment`);
      close(segment.rate, 2 * cruise.rate, `${event.name} flies at twice its block's cruise speed`, .0001);
      const a = journey.state(segment.start + (segment.end - segment.start) * .25);
      const b = journey.state(segment.start + (segment.end - segment.start) * .75);
      assert.equal(a.hold, null);
      assert.equal(b.hold, null);
      assert.equal(a.activeEvent.id, event.id);
      assert.equal(b.activeEvent.id, event.id);
      assert.ok(b.km > a.km, `${event.name} did not move`);
      assert.ok(b.presents >= a.presents, `${event.name} reversed deliveries`);
    }
  }
});

test('early and delayed arrivals are real signed timetable differences used by town search', () => {
  const early = journey.route.find(place => place.minute < place.scheduledMinute - .5);
  const delayed = journey.route.find(place => place.minute > place.scheduledMinute + .5);
  assert.ok(early, 'The route has no genuinely early arrival.');
  assert.ok(delayed, 'The route has no genuinely delayed arrival.');
  for (const place of [early, delayed]) {
    const estimate = arrivalEstimate(journey, catalogue.find(item => item.id === place.id));
    assert.equal(estimate.direct, true);
    assert.equal(estimate.minute, place.minute, `${place.name} search returned an obsolete scheduled time`);
    assert.equal(journey.state(place.minute - .000001).next.id, place.id);
    assert.equal(journey.state(place.minute + .000001).prev.id, place.id);
  }
});
