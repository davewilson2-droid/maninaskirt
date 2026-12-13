const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const html = fs.readFileSync(process.argv[2] || path.join(__dirname, '../destination-board/demo.html'), 'utf8');
const start = html.indexOf('function selectDemoMode(');
const legacyStart = html.indexOf('document.querySelectorAll("[data-demo]").forEach(button=>button.addEventListener("click"');
const handlers = html.slice(start === -1 ? legacyStart : start, html.indexOf('function tick()', legacyStart));

function fixture({ storageBlocked = false, historyBlocked = false } = {}) {
  const buttons = ['rail', 'japan', 'tube'].map(mode => ({
    dataset: { demo: mode },
    addEventListener(_event, handler) { this.click = handler; },
    setAttribute() {},
  }));
  const storage = new Map([['db-home-board', 'japan']]);
  const location = { href: 'https://destinationboard.co.uk/destination-board/demo.html?board=japan&utm_source=google&gclid=example#board' };
  const state = { preserved: true };
  const context = { URL, location, document: { querySelectorAll: () => buttons },
    history: { state, replaceState(nextState, _title, url) { if (historyBlocked) throw new Error('Unavailable'); this.state = nextState; location.href = String(url); } },
    localStorage: { setItem(key, value) { if (storageBlocked) throw new Error('Unavailable'); storage.set(key, value); } },
    load() { context.renders = (context.renders || 0) + 1; },
  };
  vm.createContext(context);
  vm.runInContext('let demoMode = "japan"; const allowedModes = ["rail", "japan", "tube"];\n' + handlers + '\nglobalThis.readMode = () => demoMode;', context);
  return { context, buttons, storage, location, state };
}

test('Selecting Trains replaces a stale Japan URL and remembers the home page preference', () => {
  const f = fixture(); f.buttons[0].click();
  const url = new URL(f.location.href);
  assert.equal(f.context.readMode(), 'rail');
  assert.equal(url.searchParams.get('board'), 'rail');
  assert.equal(f.storage.get('db-home-board'), 'rail');
  assert.equal(f.context.renders, 1);
  assert.equal(url.searchParams.get('utm_source'), 'google');
  assert.equal(url.searchParams.get('gclid'), 'example');
  assert.equal(url.hash, '#board');
  assert.equal(f.context.history.state, f.state);
});

test('Blocked optional browser storage does not prevent selecting a board', () => {
  const f = fixture({ storageBlocked: true }); f.buttons[2].click();
  assert.equal(f.context.readMode(), 'tube');
  assert.equal(new URL(f.location.href).searchParams.get('board'), 'tube');
  assert.equal(f.context.renders, 1);
});

test('Unavailable history API does not prevent rendering or remembering a selection', () => {
  const f = fixture({ historyBlocked: true }); f.buttons[0].click();
  assert.equal(f.context.readMode(), 'rail');
  assert.equal(f.storage.get('db-home-board'), 'rail');
  assert.equal(f.context.renders, 1);
});
