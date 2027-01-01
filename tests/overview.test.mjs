// node tests/overview.test.mjs : offline regression suite for ui/quick.js overview, filters, search, keyboard, privacy, and lite screenshot suppression.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

const PRIV = 'priv';
const PAGES = { start: ['Home'], settings: ['Settings'], history: ['History'] };

// --- minimal DOM for ui/quick.js ---
const parseSel = sel => sel.trim().split(/\s+/).map(part => {
  const attrs = [];
  const rest = part.replace(/\[([\w-]+)="([^"]*)"\]/g, (_, k, v) => (attrs.push([k, v]), ''));
  const id = /#([\w-]+)/.exec(rest)?.[1];
  const classes = [...rest.matchAll(/\.([\w-]+)/g)].map(m => m[1]);
  const tag = /^[a-z][\w-]*/i.exec(rest)?.[0]?.toUpperCase();
  return { tag, id, classes, attrs };
});
const matchSimple = (el, s) =>
  (!s.tag || el.tagName === s.tag) &&
  (!s.id || el.id === s.id) &&
  s.classes.every(c => el.className.split(/\s+/).includes(c)) &&
  s.attrs.every(([k, v]) => el.getAttribute(k) === v);
const matchParts = (el, parts) => {
  let i = parts.length - 1;
  if (!matchSimple(el, parts[i--])) return false;
  for (let p = el.parentNode; p && i >= 0; p = p.parentNode) if (matchSimple(p, parts[i])) i--;
  return i < 0;
};

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.attrs = new Map();
    this.children = [];
    this.parentNode = null;
    this.listeners = new Map();
    this.className = '';
    this.style = { cssText: '' };
    this._value = '';
    this.selectionStart = 0;
    this.scrolled = [];
    this.focusCount = 0;
    this.dataset = new Proxy({}, {
      get: (_, k) => this.attrs.get(`data-${k}`),
      set: (_, k, v) => (this.attrs.set(`data-${k}`, String(v)), true),
    });
  }
  get id() { return this.attrs.get('id') ?? ''; }
  set id(v) { this.attrs.set('id', String(v)); }
  get firstChild() { return this.children[0] ?? null; }
  get value() { return this._value; }
  set value(v) { this._value = String(v); this.selectionStart = this._value.length; }
  get textContent() { return this.children.map(c => typeof c === 'string' ? c : c.textContent).join(''); }
  set textContent(v) { this.children = v === '' || v == null ? [] : [String(v)]; }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  getAttribute(k) { return this.attrs.get(k) ?? null; }
  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }
  append(...nodes) {
    for (const n of nodes) {
      if (n == null || n === false) continue;
      if (typeof n === 'string' || typeof n === 'number') this.children.push(String(n));
      else { n.parentNode = this; this.children.push(n); }
    }
  }
  replaceChildren(...nodes) {
    for (const c of this.children) if (c && typeof c === 'object') c.parentNode = null;
    this.children = [];
    this.append(...nodes);
  }
  querySelectorAll(sel) {
    const groups = sel.split(',').map(parseSel), out = [];
    const walk = node => {
      for (const c of node.children) {
        if (typeof c === 'string') continue;
        if (groups.some(g => matchParts(c, g))) out.push(c);
        walk(c);
      }
    };
    walk(this);
    return out;
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
  focus() { document.activeElement = this; this.focusCount++; }
  scrollIntoView(opts) { this.scrolled.push(opts); }
  getContext() { return { imageSmoothingQuality: '', drawImage() {} }; }
  toDataURL() { return 'data:image/jpeg;base64,thumb'; }
  getBoundingClientRect() {
    if (!this.className.split(/\s+/).includes('tcard')) return { left: 0, top: 0, width: 100, height: 40 };
    const grid = this.parentNode, section = grid?.parentNode, body = section?.parentNode;
    const secs = body?.children.filter(c => c.tagName === 'SECTION') ?? [];
    let top = 0;
    for (const s of secs) {
      if (s === section) break;
      const g = s.children.find(c => c.className === 'allgrid');
      top += Math.ceil((g?.children.length ?? 0) / 4) * 220 + 60;
    }
    const idx = grid.children.indexOf(this);
    const col = idx % 4, row = Math.floor(idx / 4);
    return { left: col * 300, top: top + row * 220, width: 280, height: 200 };
  }
}

const dispatch = (el, type, init = {}) => {
  let stopped = false, prevented = false;
  const ev = {
    type, target: el, ...init,
    get defaultPrevented() { return prevented; },
    stopPropagation() { stopped = true; },
    preventDefault() { prevented = true; },
  };
  for (let cur = el; cur && !stopped; cur = cur.parentNode) {
    ev.currentTarget = cur;
    cur[`on${type}`]?.(ev);
    for (const fn of cur.listeners.get(type) ?? []) fn(ev);
  }
  return ev;
};

const root = new El('body'), layer = new El('div');
layer.id = 'layer';
root.append(layer);
const doc = { activeElement: null, documentElement: { lang: 'en' }, createElement: tag => new El(tag), querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s) };
globalThis.document = doc;
globalThis.Image = class {
  constructor() { this.width = 960; this.height = 540; this.src = ''; }
  async decode() { await state.onDecode?.(this); }
};

// --- shared mock state behind virtual ./app.js ---
const state = {
  S: { ws: [], cur: 'main', tabs: [], active: {} },
  live: new Map(),
  set: { perf: 'lite', card: true, motion: 'off' },
  info: { light: false },
  posts: [], asks: [], activates: [], focused: 0,
  askImpl: async () => { throw new Error('unexpected ask'); },
  onDecode: null,
};
const h = (tag, props, ...kids) => {
  const e = doc.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (k.startsWith('aria-')) { e.setAttribute(k, v); continue; }
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') e.style.cssText = v;
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...kids.flat(9).filter(k => k != null && k !== false));
  return e;
};
const cur = () => state.S.tabs.find(t => t.id === state.S.active[state.S.cur]);
const paneOf = t => t?.panes[t.focus] ?? t?.panes[0];
const isWeb = u => !u.startsWith('ship:');
const hostOf = u => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase();
const title = p => isWeb(p.url) ? (p.title || hostOf(p.url) || p.url) : PAGES[p.url.slice(5)]?.[0] ?? 'Shifter';
const findPane = id => { for (const t of state.S.tabs) { const p = t.panes.find(q => q.id === id); if (p) return [t, p]; } return []; };
const closeLayer = () => layer.replaceChildren();
const activate = t => { state.S.cur = t.ws; state.S.active[t.ws] = t.id; state.activates.push(t.id); };
const closeTab = t => {
  t.panes.forEach(p => state.live.delete(p.id));
  const i = state.S.tabs.indexOf(t);
  if (i >= 0) state.S.tabs.splice(i, 1);
  if (state.S.active[t.ws] === t.id) state.S.active[t.ws] = state.S.tabs.find(x => x.ws === t.ws)?.id;
};

globalThis.__ov = {
  intro: () => false,
  lite: () => state.set.perf === 'lite' || (state.set.perf !== 'full' && !!state.info.light),
  $: (s, e = doc) => e.querySelector(s),
  h,
  ask: (c, o) => (state.asks.push([c, o]), state.askImpl(c, o)),
  post: (c, o) => state.posts.push([c, o]),
  S: state.S,
  live: state.live,
  cur,
  curPane: () => paneOf(cur()),
  paneOf,
  title,
  hostOf,
  isWeb,
  paneRect: () => null,
  fav: (url, _b, size) => h('span', { class: 'fav', 'data-url': url, 'data-size': size ?? 16 }),
  icon: name => h('i', { class: `ico-${name}` }),
  ib: (name, label, onclick, cls = '') => h('button', { class: `ib ${cls}`, 'aria-label': label, onclick }, name),
  float: e => { layer.replaceChildren(h('div', { class: 'veil' }), e); return e; },
  closeLayer,
  leave: e => e?.parentNode?.children.splice(e.parentNode.children.indexOf(e), 1),
  over: () => {},
  activate,
  closeTab,
  plain,
  accent: tint => `#${tint}`,
  set: state.set,
  secret: () => state.S.cur === PRIV,
  findPane,
  focusPage: () => { state.focused++; },
};

const appStub = `const O = globalThis.__ov; export const { intro, lite, $, h, ask, post, S, live, cur, curPane, paneOf, title, hostOf, isWeb, paneRect, fav, icon, ib, float, closeLayer, leave, over, activate, closeTab, plain, accent, set, secret, findPane, focusPage } = O;`;
const hooks = registerHooks({
  resolve(spec, ctx, next) {
    if (ctx.parentURL?.endsWith('/ui/quick.js')) {
      if (spec === './app.js') return { url: 'virtual:app', shortCircuit: true };
      if (spec === './extra.js') return { url: 'virtual:extra', shortCircuit: true };
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url === 'virtual:app') return { format: 'module', shortCircuit: true, source: appStub };
    if (url === 'virtual:extra') return { format: 'module', shortCircuit: true, source: `export const PRIV = '${PRIV}';` };
    return next(url, ctx);
  },
});

const { overview, forget, snapSoon } = await import('../ui/quick.js');
hooks.deregister();

// --- helpers for inspecting the rendered overview ---
const ov = () => {
  const sheet = layer.querySelector('.sheet-all');
  const input = sheet.querySelector('input');
  const count = sheet.querySelector('.allbar .num').textContent;
  const filterBtns = sheet.querySelectorAll('.tabfilters button');
  const totals = filterBtns.map(b => Number(b.querySelector('.num').textContent));
  const pressed = filterBtns.map(b => b.getAttribute('aria-pressed'));
  const body = sheet.querySelector('.all');
  const sections = body.querySelectorAll('section');
  const headings = sections.map(s => s.querySelector('h2').textContent);
  const cards = body.querySelectorAll('.tcard');
  const selected = cards.find(c => c.getAttribute('aria-selected') === 'true')?.dataset.id;
  const empty = body.querySelector('.none')?.textContent ?? '';
  return { sheet, input, count, filterBtns, totals, pressed, body, sections, headings, cards, selected, empty };
};
const setQuery = (input, q) => { input.value = q; dispatch(input, 'input'); };
const key = (input, k, extra = {}) => dispatch(input, 'keydown', { key: k, ...extra });
const resetBase = () => {
  closeLayer();
  state.S.tabs.length = 0;
  state.live.clear();
  state.posts.length = 0;
  state.asks.length = 0;
  state.activates.length = 0;
  state.focused = 0;
  state.onDecode = null;
  state.askImpl = async () => { throw new Error('unexpected ask'); };
  state.set.perf = 'lite';
  state.info.light = false;
  state.S.ws = [
    { id: 'main', name: 'Main', icon: 'home', tint: 'sea' },
    { id: 'lab', name: 'Lab', icon: 'lab', tint: 'iris' },
    { id: 'study', name: 'Study', icon: 'book', tint: 'leaf' },
    { id: 'fun', name: 'Fun', icon: 'play', tint: 'coral' },
    { id: PRIV, name: 'Private', icon: 'mask', tint: 'mist' },
  ];
  state.S.cur = 'study';
  state.S.active = {};
};

// --- 1. Build 1,000 synthetic tabs: 960 normal + 40 private ---
resetBase();
const normalWs = ['main', 'lab', 'study', 'fun'];
let expectSound = 0, expectMoon = 0, privSound = 0, privMoon = 0;
const addTab = (id, ws, panes, liveMap = {}) => {
  state.S.tabs.push({ id, ws, focus: 0, panes });
  for (const [pid, st] of Object.entries(liveMap)) state.live.set(pid, st);
  const statuses = panes.map(p => state.live.get(p.id));
  const kind = statuses.some(x => x?.audio && !x.muted)
    ? 'sound'
    : panes.every(p => isWeb(p.url) && (!state.live.has(p.id) || state.live.get(p.id).asleep)) ? 'moon' : '';
  if (ws === PRIV) { if (kind === 'sound') privSound++; if (kind === 'moon') privMoon++; }
  else { if (kind === 'sound') expectSound++; if (kind === 'moon') expectMoon++; }
};

// Special deterministic edge-case tabs first (8 normal + 3 private)
addTab('split-audio-asleep', 'study', [
  { id: 'p-sa0', url: 'https://music.example/track', title: 'Lo-fi Radio' },
  { id: 'p-sa1', url: 'https://notes.example/ch1', title: 'Lecture Notes' },
], { 'p-sa0': { load: false, audio: true, muted: false } });
addTab('split-asleep-asleep', 'study', [
  { id: 'p-aa0', url: 'https://alpha.example/one', title: 'Alpha One' },
  { id: 'p-aa1', url: 'https://beta.example/two', title: 'Beta Two' },
]);
addTab('split-awake-asleep', 'main', [
  { id: 'p-wa0', url: 'https://docs.example/ref', title: 'Docs Guide' },
  { id: 'p-wa1', url: 'https://api.example/v2', title: 'API Spec' },
], { 'p-wa0': { load: false, audio: false, muted: false } });
addTab('split-ship-asleep', 'lab', [
  { id: 'p-sha0', url: 'ship:settings', title: '' },
  { id: 'p-sha1', url: 'https://idle.example/', title: 'Idle Page' },
]);
addTab('muted-tab', 'fun', [{ id: 'p-m0', url: 'https://video.example/clip', title: 'Muted Video' }], { 'p-m0': { load: false, audio: true, muted: true } });
addTab('explicit-asleep', 'fun', [{ id: 'p-ea0', url: 'https://sleep.example/page', title: 'Explicit Sleep' }], { 'p-ea0': { load: false, asleep: true } });
addTab('untitled-web', 'main', [{ id: 'p-uw0', url: 'https://www.uniquehost.test/path', title: '' }], { 'p-uw0': { load: false } });
addTab('vn-tab', 'study', [{ id: 'p-vn0', url: 'https://forum.vn/hanoi', title: 'Diễn đàn Hà Nội Đường phố' }], { 'p-vn0': { load: false } });

// Fill remaining 952 normal tabs -> 960 normal total
for (let i = 0; i < 952; i++) {
  const ws = normalWs[i % 4];
  const id = `n-${i}`, pid = `pn-${i}`;
  const mod = i % 10;
  if (mod === 0) addTab(id, ws, [{ id: pid, url: `https://audio${i}.example/`, title: `Track ${i}` }], { [pid]: { load: false, audio: true, muted: false } });
  else if (mod === 1) addTab(id, ws, [{ id: pid, url: `https://muted${i}.example/`, title: `Muted ${i}` }], { [pid]: { load: false, audio: true, muted: true } });
  else if (mod === 2) addTab(id, ws, [{ id: pid, url: `https://nap${i}.example/`, title: `Dormant ${i}` }]);
  else if (mod === 3) addTab(id, ws, [{ id: pid, url: `https://doze${i}.example/`, title: `Doze ${i}` }], { [pid]: { load: false, asleep: true } });
  else if (mod === 4) addTab(id, ws, [{ id: pid, url: i % 20 === 4 ? 'ship:history' : 'ship:start', title: '' }]);
  else addTab(id, ws, [{ id: pid, url: `https://site${i}.example/p`, title: `Page ${i}` }], { [pid]: { load: false } });
}

// 40 private tabs -> 1000 tabs total
addTab('priv-secret', PRIV, [{ id: 'pp-sec', url: 'https://vault.example/k', title: 'vault-only-secret-token' }], { 'pp-sec': { load: false, audio: true, muted: false } });
addTab('priv-asleep', PRIV, [{ id: 'pp-slp', url: 'https://hidden.example/nap', title: 'Hidden Nap' }]);
for (let i = 0; i < 38; i++) {
  const id = `p-${i}`, pid = `pp-${i}`;
  if (i % 5 === 0) addTab(id, PRIV, [{ id: pid, url: `https://priv-a${i}.example/`, title: `Priv Audio ${i}` }], { [pid]: { load: false, audio: true, muted: false } });
  else if (i % 5 === 1) addTab(id, PRIV, [{ id: pid, url: `https://priv-s${i}.example/`, title: `Priv Sleep ${i}` }]);
  else addTab(id, PRIV, [{ id: pid, url: `https://priv${i}.example/`, title: `Priv ${i}` }], { [pid]: { load: false } });
}
assert.equal(state.S.tabs.length, 1000);
state.S.active.study = 'vn-tab';
state.S.active.priv = 'priv-secret';

const tOpen0 = performance.now();
overview();
const openMs = Math.round(performance.now() - tOpen0);

let v = ov();
assert.equal(v.count, '960 tabs');
assert.deepEqual(v.totals, [960, expectSound, expectMoon]);
assert.deepEqual(v.pressed, ['true', 'false', 'false']);
assert.deepEqual(v.headings, ['Study', 'Main', 'Lab', 'Fun']);
assert.equal(v.selected, 'vn-tab');
assert.equal(v.sheet.querySelector('.all').querySelectorAll('.tcard').every(c => !c.dataset.id.startsWith('p') || c.dataset.id.startsWith('split-')), true);
assert.ok(v.cards.find(c => c.dataset.id === 'vn-tab').scrolled.some(o => o?.block === 'nearest'));

// Audio & sleep filter verification + edge cases
const tFilter0 = performance.now();
dispatch(v.filterBtns[1], 'click');
const filterMs = Math.round(performance.now() - tFilter0);
v = ov();
assert.equal(v.count, `${expectSound} tabs`);
assert.deepEqual(v.pressed, ['false', 'true', 'false']);
assert.deepEqual(v.totals, [960, expectSound, expectMoon]);
assert.ok(v.cards.some(c => c.dataset.id === 'split-audio-asleep'));
assert.ok(!v.cards.some(c => c.dataset.id === 'muted-tab'));
assert.ok(!v.cards.some(c => c.dataset.id === 'priv-secret'));
assert.equal(doc.activeElement, v.input);

dispatch(v.filterBtns[2], 'click');
v = ov();
assert.equal(v.count, `${expectMoon} tabs`);
assert.deepEqual(v.pressed, ['false', 'false', 'true']);
assert.ok(v.cards.some(c => c.dataset.id === 'split-asleep-asleep'));
assert.ok(v.cards.some(c => c.dataset.id === 'explicit-asleep'));
assert.ok(!v.cards.some(c => c.dataset.id === 'split-awake-asleep'));
assert.ok(!v.cards.some(c => c.dataset.id === 'split-ship-asleep'));
assert.ok(!v.cards.some(c => c.dataset.id === 'muted-tab'));
assert.ok(!v.cards.some(c => c.dataset.id === 'priv-asleep'));

dispatch(v.filterBtns[0], 'click');
assert.equal(ov().count, '960 tabs');

// --- 2. Multi-word search, diacritics, cross-pane, host fallback, privacy isolation ---
const tSearch0 = performance.now();
setQuery(v.input, '   \t  ');
assert.equal(ov().count, '960 tabs');
setQuery(v.input, '  api   docs  ');
const searchMs = Math.round(performance.now() - tSearch0);
v = ov();
assert.equal(v.count, '1 tab');
assert.deepEqual(v.cards.map(c => c.dataset.id), ['split-awake-asleep']);
assert.deepEqual(v.totals, [1, 0, 0]);
assert.equal(v.selected, 'split-awake-asleep');

// Active filter + zero matching results shows filter-specific message
dispatch(v.filterBtns[1], 'click');
v = ov();
assert.equal(v.count, '0 tabs');
assert.equal(v.empty, 'No matching tabs. Try another filter.');
assert.deepEqual(v.totals, [1, 0, 0]);
dispatch(v.filterBtns[0], 'click');

setQuery(v.input, 'dien dan ha noi duong');
assert.deepEqual(ov().cards.map(c => c.dataset.id), ['vn-tab']);
setQuery(v.input, 'uniquehost.test');
assert.deepEqual(ov().cards.map(c => c.dataset.id), ['untitled-web']);
setQuery(v.input, 'settings idle');
assert.deepEqual(ov().cards.map(c => c.dataset.id), ['split-ship-asleep']);

// Private token hidden outside private workspace
setQuery(v.input, 'vault-only-secret-token');
v = ov();
assert.equal(v.count, '0 tabs');
assert.deepEqual(v.totals, [0, 0, 0]);
assert.equal(v.empty, 'No tabs match. Delete some letters to see them all again.');

// Toggle overview closed when called again
overview();
assert.equal(layer.firstChild, null);

// Open in private workspace: all 1,000 tabs visible, Private section first
state.S.cur = PRIV;
overview();
v = ov();
assert.equal(v.count, '1000 tabs');
assert.deepEqual(v.totals, [1000, expectSound + privSound, expectMoon + privMoon]);
assert.deepEqual(v.headings, ['Private', 'Main', 'Lab', 'Study', 'Fun']);
assert.equal(v.selected, 'priv-secret');
setQuery(v.input, 'vault-only-secret-token');
assert.deepEqual(ov().cards.map(c => c.dataset.id), ['priv-secret']);
assert.equal(state.asks.length, 0, 'lite mode mass test must not invoke CDP');

// --- 3. Keyboard navigation & mouse interactions ---
resetBase();
state.S.ws = [
  { id: 'w1', name: 'One', icon: 'home', tint: 'sea' },
  { id: 'w2', name: 'Two', icon: 'book', tint: 'leaf' },
];
state.S.cur = 'w1';
// 5 tabs in w1 (2 rows: [t0,t1,t2,t3], [t4]) + 2 tabs in w2 ([t5,t6])
for (let i = 0; i < 7; i++) addTab(`t${i}`, i < 5 ? 'w1' : 'w2', [{ id: `kp-${i}`, url: `https://k${i}.example/`, title: `Item ${i} common` }], { [`kp-${i}`]: { load: false } });
state.S.active.w1 = 't0';

overview();
v = ov();
assert.equal(v.selected, 't0');
// Empty input: ArrowLeft at start stays on t0, ArrowRight advances, ArrowDown moves row, ArrowUp returns
let ev = key(v.input, 'ArrowLeft');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't0');
ev = key(v.input, 'ArrowRight');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't1');
ev = key(v.input, 'ArrowLeft');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't0');
// Move to end and verify ArrowRight stays bounded
for (let i = 0; i < 10; i++) key(v.input, 'ArrowRight');
assert.equal(ov().selected, 't6');
// Return to t1, then ArrowDown -> t4 (nearest in row 2) or across section -> t5
for (let i = 0; i < 5; i++) key(v.input, 'ArrowLeft');
assert.equal(ov().selected, 't1');
ev = key(v.input, 'ArrowDown');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't4');
ev = key(v.input, 'ArrowDown');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't5');
ev = key(v.input, 'ArrowUp');
assert.equal(ev.defaultPrevented, true);
assert.equal(ov().selected, 't4');

// Non-empty input: ArrowLeft/ArrowRight do NOT move card selection or preventDefault
setQuery(v.input, 'common');
assert.equal(ov().selected, 't4');
ev = key(v.input, 'ArrowLeft');
assert.equal(ev.defaultPrevented, false);
assert.equal(ov().selected, 't4');
ev = key(v.input, 'ArrowRight');
assert.equal(ev.defaultPrevented, false);
assert.equal(ov().selected, 't4');

// Delete ignored when caret is not at end
v.input.selectionStart = 2;
key(v.input, 'Delete');
assert.equal(state.S.tabs.length, 7);

// Delete at end closes selected tab (t4 -> next card t5), posts win/ui, focuses input
v.input.selectionStart = v.input.value.length;
const postsBefore = state.posts.length;
key(v.input, 'Delete');
assert.equal(state.S.tabs.some(t => t.id === 't4'), false);
assert.equal(ov().selected, 't5');
assert.equal(ov().count, '6 tabs');
assert.ok(state.posts.slice(postsBefore).some(([c, o]) => c === 'win' && o.a === 'ui'));
assert.equal(doc.activeElement, v.input);

// Delete last card (t6) falls back to previous (t5)
setQuery(v.input, '');
key(v.input, 'ArrowRight');
assert.equal(ov().selected, 't6');
key(v.input, 'Delete');
assert.equal(ov().selected, 't5');

// Enter opens selected tab and closes layer
key(v.input, 'Enter');
assert.equal(layer.firstChild, null);
assert.equal(state.activates.at(-1), 't5');

// Empty result keyboard safety (no throw on Enter/Delete/Arrows)
overview();
v = ov();
setQuery(v.input, 'no-such-match');
for (const k of ['Enter', 'Delete', 'ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp']) key(v.input, k);
assert.equal(state.S.tabs.length, 5);

// Mouse controls: x button stops propagation, auxclick middle closes, button 2 ignored, card click opens, back closes + focuses page
setQuery(v.input, '');
v = ov();
const actsBefore = state.activates.length;
const t0Card = v.cards.find(c => c.dataset.id === 't0');
dispatch(t0Card.querySelector('.ib'), 'click');
assert.equal(state.S.tabs.some(t => t.id === 't0'), false);
assert.equal(state.activates.length, actsBefore);

const t1Card = ov().cards.find(c => c.dataset.id === 't1');
dispatch(t1Card, 'auxclick', { button: 2 });
assert.equal(state.S.tabs.some(t => t.id === 't1'), true);
dispatch(t1Card, 'auxclick', { button: 1 });
assert.equal(state.S.tabs.some(t => t.id === 't1'), false);

dispatch(ov().cards.find(c => c.dataset.id === 't2'), 'click');
assert.equal(state.activates.at(-1), 't2');
assert.equal(layer.firstChild, null);

overview();
dispatch(ov().sheet.querySelector('.allbar .ib'), 'click');
assert.equal(layer.firstChild, null);
assert.equal(state.focused, 1);

// --- 4. Lite screenshot suppression, caching, in-flight race cancellation & private forget() ---
const flush = async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); };
resetBase();
state.set.perf = 'full';
state.info.light = false;
state.askImpl = async () => ({ data: 'AAAA' });
addTab('cur-mix', 'main', [
  { id: 'c-web', url: 'https://shot.example/a', title: 'Shot A' },
  { id: 'c-load', url: 'https://loading.example/b', title: 'Loading B' },
  { id: 'c-ship', url: 'ship:settings', title: '' },
], { 'c-web': { load: false }, 'c-load': { load: true } });
state.S.active.main = 'cur-mix';
state.S.cur = 'main';

// Normal mode: snapSoon schedules a timer (cleared right away), overview captures only loaded web pane
const timer = snapSoon(state.S.tabs[0].panes[0]);
assert.ok(timer);
clearTimeout(timer);

overview();
await flush();
assert.deepEqual(state.asks.map(([c, o]) => [c, o.id, o.m]), [['cdp', 'c-web', 'Page.captureScreenshot']]);
const cPics = ov().cards.find(c => c.dataset.id === 'cur-mix').querySelectorAll('img');
assert.equal(cPics.length, 1);
assert.equal(cPics[0].getAttribute('src'), 'data:image/jpeg;base64,thumb');

// Reopen within 4s uses cache (no extra CDP call)
closeLayer();
overview();
await flush();
assert.equal(state.asks.length, 1);
assert.equal(ov().cards.find(c => c.dataset.id === 'cur-mix').querySelectorAll('img').length, 1);

// Explicit lite mode suppresses snapSoon, CDP, and <img> rendering, and clears shots
closeLayer();
state.set.perf = 'lite';
assert.equal(snapSoon(state.S.tabs[0].panes[0]), false);
overview();
await flush();
assert.equal(state.asks.length, 1);
assert.equal(ov().cards.find(c => c.dataset.id === 'cur-mix').querySelectorAll('img').length, 0);
assert.ok(ov().cards.find(c => c.dataset.id === 'cur-mix').querySelectorAll('.pic').every(p => p.className.includes('none')));

// Confirm shots were cleared: return to full mode with failing CDP -> no stale image
closeLayer();
state.set.perf = 'full';
state.askImpl = async () => { throw new Error('offline'); };
addTab('cur-fail', 'main', [{ id: 'c-fail', url: 'https://fail.example/', title: 'Fail' }], { 'c-fail': { load: false } });
state.S.active.main = 'cur-mix';
overview();
await flush();
assert.equal(ov().cards.find(c => c.dataset.id === 'cur-mix').querySelectorAll('img').length, 0);

// Auto-lite via info.light = true (set.perf !== 'full')
closeLayer();
state.set.perf = '';
state.info.light = true;
state.asks.length = 0;
state.askImpl = async () => ({ data: 'BBBB' });
assert.equal(snapSoon(state.S.tabs[0].panes[0]), false);
overview();
await flush();
assert.equal(state.asks.length, 0);
assert.equal(ov().sheet.querySelectorAll('img').length, 0);

// In-flight lite race: switch to lite before CDP resolves -> screenshot must not stick
closeLayer();
state.set.perf = 'full';
state.info.light = false;
let releaseRace;
state.askImpl = () => new Promise(r => { releaseRace = () => r({ data: 'RACE' }); });
addTab('race-tab', 'main', [{ id: 'c-race', url: 'https://race.example/', title: 'Race' }], { 'c-race': { load: false } });
state.S.active.main = 'race-tab';
overview();
state.set.perf = 'lite';
releaseRace();
await flush();
closeLayer();
state.set.perf = 'full';
state.askImpl = async () => { throw new Error('no more'); };
overview();
await flush();
assert.equal(ov().cards.find(c => c.dataset.id === 'race-tab').querySelectorAll('img').length, 0);

// Private forget(): removes captured private shot while retaining normal shot
closeLayer();
state.askImpl = async () => ({ data: 'OK' });
addTab('keep-norm', 'main', [{ id: 'c-norm', url: 'https://norm.example/', title: 'Norm' }], { 'c-norm': { load: false } });
addTab('drop-priv', PRIV, [{ id: 'c-priv', url: 'https://priv.example/', title: 'Priv' }], { 'c-priv': { load: false } });
state.S.active.main = 'keep-norm';
state.S.cur = 'main';
overview();
await flush();
closeLayer();
state.S.active.priv = 'drop-priv';
state.S.cur = PRIV;
overview();
await flush();
assert.equal(ov().cards.find(c => c.dataset.id === 'keep-norm').querySelectorAll('img').length, 1);
assert.equal(ov().cards.find(c => c.dataset.id === 'drop-priv').querySelectorAll('img').length, 1);
closeLayer();
forget();
state.askImpl = async () => { throw new Error('no re-snap'); };
overview();
await flush();
assert.equal(ov().cards.find(c => c.dataset.id === 'keep-norm').querySelectorAll('img').length, 1);
assert.equal(ov().cards.find(c => c.dataset.id === 'drop-priv').querySelectorAll('img').length, 0);

// In-flight forget(): private CDP resolves after forget() -> must not store private shot
closeLayer();
let releasePriv;
state.askImpl = () => new Promise(r => { releasePriv = () => r({ data: 'SECRET' }); });
addTab('priv-race', PRIV, [{ id: 'c-prace', url: 'https://prace.example/', title: 'Priv Race' }], { 'c-prace': { load: false } });
state.S.active.priv = 'priv-race';
overview();
forget();
releasePriv();
await flush();
closeLayer();
state.askImpl = async () => { throw new Error('no re-snap'); };
overview();
await flush();
assert.equal(ov().cards.find(c => c.dataset.id === 'priv-race').querySelectorAll('img').length, 0);
closeLayer();

console.log(`ok overview (1000 tabs: open ${openMs}ms, search ${searchMs}ms, filter ${filterMs}ms)`);
