/**
 * End-to-end checks against an ephemeral local server; no GeoNames calls.
 * Run: node tests/santa-browser-test.mjs (requires Playwright + Chromium).
 * Optional: SANTA_BROWSER_PATH=/path/to/chromium
 * Or SANTA_CHROMIUM_MODULE=/path/to/@sparticuz/chromium/build/index.js
 * Optional screenshot output: SANTA_SCREENSHOT_DIR=/temporary/output
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = JSON.parse(fs.readFileSync(path.join(root, 'destination-board/santa-journey.json'), 'utf8'));
const start = Date.parse(data.departureUTC);
const failures = [], passed = [], pageErrors = [], requests = [];
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function poll(check, timeout = 5000) {
  const deadline = Date.now() + timeout;
  while (!check()) { if (Date.now() > deadline) throw new Error('Timed out waiting for browser request'); await sleep(20); }
}
async function check(name, fn) {
  try { await fn(); passed.push(name); console.log('PASS ' + name); }
  catch (error) { failures.push({ name, error }); console.error('FAIL ' + name + '\n' + error.stack); }
}
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://local').pathname));
  if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
  try { res.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file)); }
  catch { res.writeHead(404).end(); }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const base = 'http://127.0.0.1:' + server.address().port;
let launch = { headless: true };
if (process.env.SANTA_CHROMIUM_MODULE) {
  const { default: bundled } = await import(pathToFileURL(process.env.SANTA_CHROMIUM_MODULE).href);
  launch = { ...launch, executablePath: await bundled.executablePath(), args: bundled.args };
} else if (process.env.SANTA_BROWSER_PATH) launch = { ...launch, executablePath: process.env.SANTA_BROWSER_PATH, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
let browser;
try {
  browser = await chromium.launch(launch);
  const live = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  live.on('pageerror', error => pageErrors.push(error.message));
  await live.clock.setFixedTime(new Date(start - 60000));
  await live.goto(base + '/destination-board/santa.html');
  await live.waitForFunction(() => document.getElementById('digit3').textContent !== '--');
  await check('Live warm-up has zero counters and no test controls', async () => {
    assert.equal(await live.locator('#presents').textContent(), '0');
    assert.equal(await live.locator('#distance').textContent(), '0 km');
    assert.equal(await live.locator('#journey-progress').textContent(), '0%');
    assert.equal(await live.locator('.test-controls').isVisible(), false);
    assert.equal(await live.evaluate(() => typeof window.santaTest), 'undefined');
    assert.equal(await live.locator('#warm').isVisible(), true);
  });
  await check('Live clock crosses departure automatically without reload', async () => {
    await live.clock.setFixedTime(new Date(start + 1000));
    await live.waitForFunction(() => !document.getElementById('flight').hidden);
    assert.equal(await live.locator('#warm').isVisible(), false);
    assert.equal(await live.locator('#presents').textContent(), '0');
    assert.notEqual(await live.locator('#distance').textContent(), '0 km');
  });
  await live.close();

  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => pageErrors.push(error.message));
  let pendingCalls = 0, oldCalls = 0;
  const example = { id: 'test:pending', name: 'Zzmockpending', country: 'United Kingdom', countryCode: 'GB', region: 'Wales', lat: 51.8, lon: -4.7, tz: 'Europe/London', utcOffsetMinutes: 0 };
  await page.route('https://destination-board.onrender.com/api/santa/places**', async route => {
    const query = new URL(route.request().url()).searchParams.get('q'); requests.push(query);
    let response;
    if (query === 'Zzmockpending') response = ++pendingCalls === 1 ? { status: 'pending', source: 'cache', retryAfter: 1, places: [] } : { status: 'ok', source: 'cache', places: [example] };
    else if (query === 'Zzoldtown') { oldCalls++; response = { status: 'pending', source: 'cache', retryAfter: 1, places: [] }; }
    else response = { status: 'unavailable', source: 'local', places: [], message: 'Mock external search only.' };
    await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(response) });
  });
  await page.goto(base + '/destination-board/santa-test.html');
  await page.waitForFunction(() => window.santaTest);
  const setTime = minute => page.evaluate(m => window.santaTest.setTime(m), minute);
  const state = () => page.evaluate(() => { const s = window.santaTest.state(); return { minute: s.minute, phase: s.phase, presents: s.presents, km: s.km, progress: s.progress, count: s.count, hold: !!s.hold, activeEvent: s.activeEvent?.id }; });
  await check('No presents before first delivery; first arrival starts the counter', async () => {
    await setTime(data.route[0].minute - .001);
    const before = await state(); assert.equal(before.presents, 0); assert.ok(before.km > 0);
    await setTime(data.route[0].minute + .001);
    assert.ok((await state()).presents > 0); assert.notEqual(await page.locator('#presents').textContent(), '0');
  });
  const holds = data.events.filter(event => event.affectsRoute && event.durationMinutes > 0 && !event.id.startsWith('legacy-'));
  assert.equal(holds.length, 6);
  for (const event of holds) {
    await check('Diversion freezes deliveries: ' + (event.title || event.name || event.id), async () => {
      await setTime(event.minute + .01); const before = await state();
      const heading = await page.locator('#heading').textContent();
      assert.equal(before.hold, true); assert.equal(before.activeEvent, event.id);
      assert.match(await page.locator('#update-message').textContent(), new RegExp(event.message.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      if (event.scene === 'space') { assert.equal(heading, 'ABOVE THE EARTH'); assert.equal(await page.locator('#next').textContent(), 'International Space Station'); }
      if (event.scene === 'antarctica') { assert.match(heading, /ANTARCTICA/); assert.match(await page.locator('#scene').getAttribute('aria-label'), /Antarctic/); }
      await setTime(event.minute + event.durationMinutes - .01); const after = await state();
      assert.equal(after.presents, before.presents); assert.equal(after.count, before.count); assert.equal(after.km, before.km);
      assert.equal(await page.locator('#stops td').nth(2).textContent(), 'DIVERTING');
    });
  }
  await check('Original London mince-pie delay pauses the sleigh and displays DELAYED', async () => {
    const event = data.events.find(item => item.id === 'legacy-031');
    assert.ok(event); assert.equal(event.message, 'A particularly large mince pie.');
    assert.equal(await page.locator('#jump option[data-event-id^="legacy-"]').count(), 55);
    const option = page.locator('#jump option[data-event-id="legacy-031"]');
    assert.equal(await option.textContent(), 'London, England · Delay');
    await page.selectOption('#jump', await option.getAttribute('value')); const before = await state();
    assert.equal(before.hold, true); assert.equal(before.activeEvent, event.id);
    assert.equal(await page.locator('#approach-label').textContent(), 'A LITTLE DELAY');
    assert.equal(await page.locator('#stops td').nth(2).textContent(), 'DELAYED');
    assert.ok((await page.locator('#update-message').textContent()).endsWith(event.message));
    await setTime(event.minute + event.delay - .1); const after = await state();
    assert.equal(before.count, after.count); assert.equal(before.presents, after.presents); assert.equal(before.km, after.km);
  });
  await check('Every original magic boost flies onward and labels its actual early or recovery state', async () => {
    const cases = await page.evaluate(() => {
      const journey = window.santaTest.journey;
      return journey.events.filter(event => event.id.startsWith('legacy-') && event.delay < 0).map(event => {
        const segment = journey.timingSegments.find(item => item.kind === 'boost' && item.eventId === event.id);
        const minute = (segment.start + segment.end) / 2, current = journey.state(minute);
        return { minute, id: event.id, message: event.message, early: current.next.minute < current.next.scheduledMinute - .5 };
      });
    });
    assert.equal(cases.length, 11);
    for (const item of cases) {
      await setTime(item.minute); const current = await state();
      assert.equal(current.hold, false); assert.equal(current.activeEvent, item.id);
      assert.equal(await page.locator('#approach-label').textContent(), item.early ? 'RUNNING EARLY' : 'MAKING UP TIME');
      assert.ok((await page.locator('#update-message').textContent()).endsWith(item.message));
    }
    assert.ok(cases.some(item => item.early), 'No restored boost produces a genuinely early next arrival.');
  });
  await check('EARLY and DELAYED rows show genuine earlier and later arrival times', async () => {
    for (const [status, direction] of [['EARLY', -1], ['DELAYED', 1]]) {
      const place = data.route.find(item => direction * (item.minute - item.scheduledMinute) > .5);
      assert.ok(place, status);
      await setTime(place.minute - .0001);
      assert.equal((await state()).hold, false);
      assert.equal(await page.locator('#stops td').nth(2).textContent(), status);
      const actual = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(start + place.minute * 60000));
      assert.equal(await page.locator('#stops td').first().textContent(), actual);
    }
  });
  await check('Return leg freezes the final present total while distance increases', async () => {
    await setTime(data.route.at(-1).minute + .01); const from = await state();
    await setTime(data.returnMinute - .01); const to = await state();
    assert.equal(from.phase, 'return'); assert.equal(from.presents, data.worldPopulation); assert.equal(to.presents, from.presents); assert.ok(to.km > from.km);
  });
  await check('Complete history contains 2,000 destinations, 96 events and both milestones', async () => {
    await setTime(data.returnMinute + 1);
    assert.equal(await page.locator('#history article').count(), 2098);
    assert.equal(await page.locator('#history article.destination').count(), 2000);
    assert.equal(await page.locator('#history article.magic').count(), 96);
    const stories = await page.locator('#history article.magic').allTextContents();
    for (const event of data.events.filter(item => item.id.startsWith('legacy-'))) assert.ok(stories.some(text => text.includes(event.message)), `Missing restored story: ${event.name}`);
    assert.equal(await page.locator('#journey-progress').textContent(), '100%');
    const done = await state(); await setTime(data.returnMinute + 2); const later = await state();
    assert.equal(done.km, later.km); assert.equal(done.presents, later.presents); assert.equal(await page.locator('#complete').isVisible(), true);
  });
  await check('Fast playback advances the route and pause freezes the test clock', async () => {
    await setTime(0); await page.locator('#fast').click();
    await page.waitForFunction(() => window.santaTest.state().minute >= 10);
    await page.locator('#pause').click(); const paused = await state();
    await sleep(500); assert.equal((await state()).minute, paused.minute);
  });
  await check('Exact local town search returns a local time without an API call', async () => {
    const before = requests.length;
    await page.locator('#arrival summary').click(); await page.locator('#town').fill('Narberth');
    await page.locator('#town-results button').first().click(); await sleep(600);
    assert.equal(requests.length, before); assert.match(await page.locator('#eta').textContent(), /24 Dec.*local time/);
    assert.match(await page.locator('#eta-note').textContent(), /Narberth.*Europe\/London/);
  });
  await check('Shared pending lookup retries and displays the cached result', async () => {
    await page.locator('#town').fill('Zzmockpending');
    await page.waitForFunction(() => [...document.querySelectorAll('#town-results button')].some(e => e.textContent.includes('Zzmockpending')));
    assert.equal(pendingCalls, 2); await page.locator('#town-results button').first().click();
    assert.match(await page.locator('#eta-note').textContent(), /Zzmockpending/);
  });
  await check('Changing query cancels stale pending retries and keeps the new selection', async () => {
    await page.locator('#town').fill('Zzoldtown'); await poll(() => oldCalls === 1);
    await page.locator('#town').fill('Narberth'); await page.locator('#town-results button').first().click();
    await sleep(1500); assert.equal(oldCalls, 1); assert.match(await page.locator('#eta-note').textContent(), /Narberth/);
  });
  await check('Mobile board fits 390px, shows UK header and Welsh arrival flags, and full seconds', async () => {
    await setTime(data.route.find(place => place.name === 'Narberth').minute - .001);
    const dimensions = await page.evaluate(() => ({ width: innerWidth, fullWidth: document.documentElement.scrollWidth, sourceHeight: document.querySelector('.source').getBoundingClientRect().height, arrivals: [...document.querySelectorAll('#stops td:first-child')].map(e => ({ text: e.textContent, width: e.clientWidth, scroll: e.scrollWidth })) }));
    assert.equal(dimensions.width, dimensions.fullWidth); assert.ok(dimensions.sourceHeight < 16);
    assert.equal(await page.locator('#heading').textContent(), '🇬🇧 UNITED KINGDOM');
    assert.ok((await page.locator('#stops td').nth(1).textContent()).startsWith('🏴\u{e0067}\u{e0062}\u{e0077}\u{e006c}\u{e0073}\u{e007f}'));
    for (const arrival of dimensions.arrivals) { assert.match(arrival.text, /^\d{2}:\d{2}:\d{2}$/); assert.equal(arrival.scroll, arrival.width); }
  });
  await check('Short landscape TV view fits the screen and hides local search', async () => {
    const antarctica = holds.find(e => e.scene === 'antarctica'); await setTime(antarctica.minute + .5);
    await page.setViewportSize({ width: 1366, height: 768 }); await page.locator('#screen').click();
    assert.equal(await page.locator('#arrival').isHidden(), true);
    const dimensions = await page.evaluate(() => ({ height: innerHeight, fullHeight: document.documentElement.scrollHeight, width: innerWidth, fullWidth: document.documentElement.scrollWidth }));
    assert.equal(dimensions.width, dimensions.fullWidth); assert.ok(dimensions.fullHeight <= dimensions.height, JSON.stringify(dimensions));
    await page.locator('#screen').click();
  });
  await check('Every scenery preview mounts the same sleigh orientation without JS errors', async () => {
    const names = await page.locator('#scene-preview option').evaluateAll(options => options.map(o => o.value).filter(Boolean));
    assert.equal(names.length, 16);
    for (const name of names) {
      await page.selectOption('#scene-preview', name);
      const structure = await page.locator('#scene').evaluate(e => ({ label: e.getAttribute('aria-label'), backwards: [...e.querySelectorAll('[transform]')].some(n => /scale\(\s*-1/.test(n.getAttribute('transform'))), sleigh: e.querySelectorAll('g[id$="-sleigh"]').length }));
      assert.ok(structure.label); assert.equal(structure.backwards, false); assert.equal(structure.sleigh, 1);
    }
    await page.selectOption('#scene-preview', '');
  });
  if (process.env.SANTA_SCREENSHOT_DIR) {
    fs.mkdirSync(process.env.SANTA_SCREENSHOT_DIR, { recursive: true });
    await page.setViewportSize({ width: 390, height: 844 }); await setTime(data.route.find(p => p.name === 'Narberth').minute - .001);
    await page.screenshot({ path: path.join(process.env.SANTA_SCREENSHOT_DIR, 'santa-mobile.png'), fullPage: true });
  }
  await check('Route list and map have 2,000 pins, Australia has 85 places, and selection works', async () => {
    await page.goto(base + '/destination-board/santa-journey-review.html');
    await page.waitForFunction(() => document.querySelectorAll('#pins circle').length === 2000);
    assert.equal(await page.locator('#route-list tr').count(), 2000);
    assert.equal(await page.locator('#event-list li').count(), 96);
    await page.selectOption('#country', 'AU'); assert.equal(await page.locator('#route-list tr').count(), 85);
    assert.equal(await page.locator('#pins circle:not(.muted)').count(), 85);
    const name = await page.locator('#route-list button').first().textContent(); await page.locator('#route-list button').first().click();
    assert.ok((await page.locator('#map-selection').textContent()).includes(name.trim()));
    assert.equal(await page.locator('#selected-pin').getAttribute('visibility'), 'visible');
    await page.locator('#show-line').uncheck(); assert.equal(await page.locator('#route-line').isHidden(), true);
  });
  await check('Browser reports no uncaught JavaScript errors', async () => assert.deepEqual(pageErrors, []));
  await page.close();
} finally {
  if (browser) await browser.close();
  await new Promise(resolve => server.close(resolve));
}
console.log(`\n${passed.length} passed; ${failures.length} failed. External search was mocked (${requests.length} requests; zero GeoNames credits).`);
if (failures.length) process.exitCode = 1;
