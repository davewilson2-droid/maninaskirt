const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const source = fs.readFileSync(process.argv[2] || path.join(__dirname, '../destination-board/campaign-tracking.js'), 'utf8');
const KEY = 'destinationBoardCampaignConsent:v1';

class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.hidden = false; this.parent = null; }
  setAttribute(key, value) { this[key] = value; }
  append(...nodes) { for (const node of nodes) { node.remove(); node.parent = this; this.children.push(node); } }
  prepend(node) { node.remove(); node.parent = this; this.children.unshift(node); }
  remove() { if (this.parent) this.parent.children = this.parent.children.filter(node => node !== this); this.parent = null; }
  get isConnected() { return this.tag === 'body' || this.tag === 'head' || Boolean(this.parent?.isConnected); }
  set innerHTML(_value) {
    this.children = [];
    this.append(new Element('h2'), new Element('p'));
    for (const value of ['rejected', 'accepted']) { const button = new Element('button'); button.dataset.consent = value; this.append(button); }
  }
  querySelectorAll(selector) {
    const nodes = this.children.flatMap(node => [node, ...node.querySelectorAll('*')]);
    if (selector === '*') return nodes;
    if (selector === '[data-consent]') return nodes.filter(node => node.dataset.consent);
    return nodes.filter(node => node.tag === selector);
  }
  querySelector(selector) {
    if (selector.startsWith('[data-consent=')) return this.querySelectorAll('[data-consent]').find(node => node.dataset.consent === selector.match(/"(.*?)"/)[1]);
    return this.querySelectorAll(selector)[0];
  }
  scrollIntoView() {}
  focus() {}
}

function fixture(options = {}) {
  const local = options.local || new Map();
  const session = options.session || new Map();
  const body = new Element('body'), head = new Element('head');
  let cookie = '', reloads = 0;
  const document = { body, head, createElement: tag => new Element(tag), getElementById: id => [...body.querySelectorAll('*'), ...head.querySelectorAll('*')].find(node => node.id === id) };
  Object.defineProperty(document, 'cookie', { get() { if (options.denyCookies) throw new Error('Cookies denied'); return cookie; }, set(value) { if (options.denyCookies) throw new Error('Cookies denied'); cookie = value; } });
  const storage = (records, deny, denyRemoval) => ({ getItem(key) { return records.get(key) || null; }, setItem(key, value) { if (deny) throw new Error('Storage write denied'); records.set(key, value); }, removeItem(key) { if (denyRemoval) throw new Error('Storage removal denied'); records.delete(key); } });
  const context = {
    document, navigator: { globalPrivacyControl: options.gpc, doNotTrack: options.dnt },
    localStorage: storage(local, options.denyLocalWrite, options.denyLocalRemoval), sessionStorage: storage(session, options.denySessionWrite, options.denySessionRemoval),
    location: { search: options.search || '', hostname: 'demo.example', reload() { reloads++; } },
    URLSearchParams, Set, Number, JSON, Date: class extends Date { static now() { return options.now || 1000000000000; } },
  };
  context.window = context;
  context.self = context;
  context.top = options.iframe ? {} : context;
  if (options.denyLocalAccess) Object.defineProperty(context, 'localStorage', { get() { throw new Error('Storage denied'); } });
  if (options.denySessionAccess) Object.defineProperty(context, 'sessionStorage', { get() { throw new Error('Storage denied'); } });
  vm.createContext(context);
  return {
    local, session, context, document,
    run() { vm.runInContext(source, context); },
    banners() { return body.querySelectorAll('*').filter(node => node.id === 'dbCampaignConsent' && !node.hidden); },
    scripts() { return head.querySelectorAll('script'); },
    click(value) { const banner = this.banners()[0]; assert(banner, 'A visible banner is required'); banner.querySelector('[data-consent="' + value + '"]').onclick(); },
    settings() { document.getElementById('dbCampaignSettings').onclick(); },
    reload() { const next = fixture({ ...options, local, session }); next.run(); return next; },
    get reloads() { return reloads; },
  };
}

const saved = (value, savedAt) => JSON.stringify({ value, savedAt });
test('Accept removes the banner before tracking and settings can reopen it', () => {
  const f = fixture(); f.run(); assert.equal(f.banners().length, 1); assert.equal(f.scripts().length, 0);
  f.click('accepted'); assert.equal(f.banners().length, 0); assert.equal(f.scripts().length, 1);
  assert.equal(f.document.getElementById('dbCampaignConsent'), undefined);
  f.settings(); assert.equal(f.banners().length, 1); f.click('rejected'); assert.equal(f.banners().length, 0); assert.equal(f.reloads, 1);
  const next = f.reload(); assert.equal(next.banners().length, 0); assert.equal(next.scripts().length, 0);
});
test('Duplicate execution creates one banner and one settings control', () => {
  const f = fixture(); f.run(); f.run(); assert.equal(f.banners().length, 1);
  assert.equal(f.document.body.querySelectorAll('*').filter(node => node.id === 'dbCampaignSettings').length, 1);
  f.click('accepted'); f.run(); assert.equal(f.banners().length, 0); assert.equal(f.scripts().length, 1);
});
test('Session fallback remembers acceptance when localStorage is unavailable', () => {
  const f = fixture({ denyLocalAccess: true }); f.run(); f.click('accepted');
  const next = f.reload(); assert.equal(next.banners().length, 0); assert.equal(next.scripts().length, 1);
});
test('New rejection overrides an older acceptance in unwritable localStorage', () => {
  const local = new Map([[KEY, saved('accepted', 999999999000)]]);
  const f = fixture({ local, denyLocalWrite: true, denyLocalRemoval: true }); f.run(); assert.equal(f.scripts().length, 1);
  f.settings(); f.click('rejected'); assert.equal(f.reloads, 1);
  const next = f.reload(); assert.equal(next.banners().length, 0); assert.equal(next.scripts().length, 0);
});
test('New local rejection overrides an older acceptance in unwritable sessionStorage', () => {
  const session = new Map([[KEY, saved('accepted', 999999999000)]]);
  const f = fixture({ session, denySessionWrite: true, denySessionRemoval: true }); f.run(); f.settings(); f.click('rejected');
  const next = f.reload(); assert.equal(next.banners().length, 0); assert.equal(next.scripts().length, 0);
});
test('Equal-timestamp conflict chooses rejection', () => {
  const f = fixture({ local: new Map([[KEY, saved('accepted', 999999999000)]]), session: new Map([[KEY, saved('rejected', 999999999000)]]) });
  f.run(); assert.equal(f.banners().length, 0); assert.equal(f.scripts().length, 0);
});
test('A failed persistent write removes stale acceptance before the tab closes', () => {
  const local = new Map([[KEY, saved('accepted', 999999999000)]]);
  const f = fixture({ local, denyLocalWrite: true }); f.run(); f.settings(); f.click('rejected');
  assert.equal(local.has(KEY), false);
  const nextTab = fixture({ local }); nextTab.run();
  assert.equal(nextTab.scripts().length, 0);
  assert.equal(nextTab.banners().length, 1);
});
test('Malformed, expired and future consent records never enable tracking', () => {
  const now = 1000000000000;
  for (const record of ['{', 'null', '{}', saved('unexpected', now), saved('accepted', 'yesterday'), saved('accepted', now + 1), saved('accepted', now - 180 * 24 * 60 * 60 * 1000)]) {
    const f = fixture({ local: new Map([[KEY, record]]), session: new Map([[KEY, record]]) }); f.run();
    assert.equal(f.scripts().length, 0);
    assert.equal(f.banners().length, 1);
  }
});
test('Blocked storage and cookies do not prevent same-page dismissal', () => {
  const f = fixture({ denyLocalAccess: true, denySessionAccess: true, denyCookies: true }); f.run();
  f.click('rejected'); assert.equal(f.banners().length, 0); assert.equal(f.scripts().length, 0);
});
test('Privacy controls override prior acceptance', () => {
  for (const privacy of [{ gpc: true }, { dnt: '1' }]) {
    const f = fixture({ ...privacy, local: new Map([[KEY, saved('accepted', 999999999000)]]) }); f.run();
    assert.equal(f.scripts().length, 0); f.settings(); assert.equal(f.banners()[0].querySelector('[data-consent="accepted"]').hidden, true);
  }
});
test('Embedded boards do not create consent UI or Google scripts', () => {
  for (const embedded of [{ iframe: true }, { search: '?embed=1' }]) { const f = fixture(embedded); f.run(); assert.equal(f.banners().length, 0); assert.equal(f.scripts().length, 0); assert.equal(f.document.getElementById('dbCampaignSettings'), undefined); }
});
