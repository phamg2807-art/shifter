// Private browsing, the menu inside pages and the menu behind Shifter's mark.
import { tr, LANG } from './words.js';
import { newWindow, manyMenu } from './many.js';
import { info, copied } from './app.js';
import { h, ask, post, S, set, save, live, cur, curPane, title, hostOf, isWeb, icon, ib, fav, float, closeLayer, toast, openTab, openPage, act, render, redraw, oled, kill, paneRect, findPane, toggleMark, marked, reopen, devBeside, size, dls, omni, ENGINES, over, sleepAll, exam, has } from './app.js';
import { forget } from './quick.js';
import { openPeek } from './peek.js';
import { read } from './read.js';
import { capture, cropUrl } from './crop.js';
import { tubeSheet, videoIn } from './tube.js';
import { sendTo, aiName, keySheet } from './keys.js';
import { addNote, askPage } from './lab.js';
import { examPanel, newCard } from './study.js';

// ---------------------------------------------------------------- private browsing
export const PRIV = 'priv';
let before = null; // the workspace to go back to
export function goPrivate(url) {
  if (!S.ws.some(w => w.id === PRIV)) S.ws.push({ id: PRIV, mode: 'web', icon: 'mask', tint: 'iris', name: tr('Private') });
  if (S.cur !== PRIV) before = S.cur;
  S.cur = PRIV;
  openTab(url ?? 'ship:start', { ws: PRIV });
}
/** Back to the space from before; private tabs stay open behind their mask. */
export const outside = () => S.ws.find(w => w.id === before && w.id !== PRIV) ?? S.ws.find(w => w.id !== PRIV);
export function pausePrivate() { S.cur = outside().id; render(); }
/** Takes the private space away once nothing is open in it. */
export function leavePrivate() {
  if (!S.ws.some(w => w.id === PRIV)) return;
  S.tabs.filter(t => t.ws === PRIV).forEach(t => t.panes.forEach(p => { kill(p); }));
  forget();
  for (const [k, d] of dls) if (d.priv && d.state) dls.delete(k);
  S.tabs = S.tabs.filter(t => t.ws !== PRIV);
  S.ws = S.ws.filter(w => w.id !== PRIV);
  delete S.active[PRIV];
  if (S.cur === PRIV) S.cur = S.ws.some(w => w.id === before) ? before : S.ws[0].id;
  if (hidden) { hidden = false; post('unseen', { on: false }); }
}
export function endPrivate() { leavePrivate(); render(); toast(tr('Private session closed and erased')); }
let hidden = false;
export function privateHome(e, p) {
  e.classList.replace('start', 'veil-home');
  const input = h('input', { placeholder: tr('Search or enter an address#p'), 'aria-label': tr('Search or enter an address#p'), spellcheck: false, autocomplete: 'off' }), find = h('label', { class: 'find' }, icon('search'), input);
  input.oninput = () => { const t = input.value; if (!t.trim()) return; input.value = ''; omni(t, false, find.getBoundingClientRect()); };
  const li = (i, t) => h('li', {}, icon(i), t);
  e.append(h('div', { class: 'doc' }, h('div', { class: 'veilbox' }, h('div', { class: 'veilmark' }, icon('mask')), h('h1', {}, tr('Private')), find,
    h('div', { class: 'veilcols' },
      h('section', {}, h('h2', {}, tr("Shifter doesn't keep")), h('ul', {}, li('check', tr('History, site icons, closed tabs')), li('check', tr('Cookies, sign-ins and cache, once the last private tab closes')), li('check', tr('What you type: never sent out for suggestions')), li('check', tr('Tracking tails such as fbclid and utm in addresses')), li('check', tr('Unencrypted connections: switched to https')))),
      h('section', {}, h('h2', {}, tr('Others can still see')), h('ul', {}, li('globe', tr('Websites see your IP address')), li('net', tr('Your provider, school or employer sees which sites you visit')), li('down', tr('Downloaded files stay on this computer')), li('lock', tr('Wherever you sign in, that site knows who you are'))))),
    h('label', { class: 'opt' }, h('div', {}, tr('Hide the window from screenshots and recordings'), h('small', {}, tr("Windows Recall can't see it either. Turns off when the private session ends."))), h('input', { type: 'checkbox', class: 'sw', checked: hidden, onchange: async v => { hidden = v.target.checked; if (!await ask('unseen', { on: hidden })) { v.target.checked = hidden = false; toast(tr("Windows wouldn't hide the window")); } } })),
    h('div', { class: 'row', style: 'margin-top:18px' }, h('button', { class: 'btn', onclick: pausePrivate }, icon('back'), tr('Back to {0}', outside().name)), h('button', { class: 'btn', onclick: endPrivate }, icon('x'), tr('Close all and erase'))))));
}

// ---------------------------------------------------------------- the menu inside pages
const NAMES = { undo: [tr('Undo'), 'back'], redo: [tr('Redo'), 'fwd'], cut: [tr('Cut'), 'cut'], copy: [tr('Copy#it'), 'copy'], paste: [tr('Paste'), 'paste'], pasteAndMatchStyle: [tr('Paste as plain text'), 'paste'], selectAll: [tr('Select all'), 'grid'], emoji: [tr('Emoji'), 'star'],
  saveAs: [tr('Save page'), 'down'], print: [tr('Print'), 'print'], saveLinkAs: [tr('Save link'), 'down'], saveImageAs: [tr('Save image'), 'down'], copyImage: [tr('Copy image'), 'copy'], copyImageLocation: [tr('Copy image address'), 'link'], saveMediaAs: [tr('Save video or audio'), 'down'], copyMediaLocation: [tr('Copy video address'), 'link'], copyVideoFrame: [tr('Copy video frame'), 'crop'],
  magnifyImage: [tr('Magnify image'), 'full'], moreTools: [tr('Other tools'), 'gear'], voiceTyping: [tr('Voice typing'), 'sound'], loop: [tr('Loop'), 'reload'], showAllControls: [tr('Show controls'), 'gear'], showControls: [tr('Show controls'), 'gear'], pictureInPicture: [tr('Picture in picture'), 'split'], inspectElement: [tr('Inspect element'), 'code'], copyLinkToHighlight: [tr('Copy link to this text'), 'link'] };
const SKIP = new Set(['share', 'readAloud', 'back', 'forward', 'reload', 'openLinkInNewWindow', 'openLinkInNewTab', 'copyLinkLocation', 'share', 'webCapture', 'webSelect', 'createQrCode', 'castMedia', 'other']);
export const ctx = { open: false };
/** Quick buttons side by side: the things done most often, always in the same place. */
const strip = l => h('div', { class: 'strip' }, l.filter(Boolean).map(([i, t, run, off, on]) => { const b = ib(i, t, run, on ? 'on full' : ''); b.disabled = !!off; return b; }));
const row = ([i, t, run, key]) => h('button', { role: 'menuitem', onclick: run }, icon(i), h('span', { class: 'cutoff' }, t), key ? h('span', { class: 'k' }, key) : null);
/** The picture under the pointer, also when the site has laid something transparent over it. */
const UNDER = (x, y) => `(()=>{for(const e of document.elementsFromPoint(${x},${y})){if(e.tagName==='IMG'&&(e.currentSrc||e.src))return e.currentSrc||e.src;const b=/^url\\("(.+)"\\)$/.exec(getComputedStyle(e).backgroundImage);if(b&&e!==document.body&&e!==document.documentElement&&e.clientWidth>60)return b[1];if(e.tagName==='VIDEO')return null}return null})()`;
let menuTurn = 0;
export async function pageMenu(m) {
  const turn = ++menuTurn;
  const [t, p] = findPane(m.id), r = p && paneRect(p.id);
  if (!r) return post('ctx');
  const z = devicePixelRatio * (live.get(p.id)?.zoom ?? 1);
  if (!m.src && !m.edit && !(m.sel ?? '').trim()) { const got = await Promise.race([ask('cdp', { id: p.id, m: 'Runtime.evaluate', p: { expression: UNDER(m.x / z, m.y / z), returnByValue: true } }).catch(() => null), new Promise(ok => setTimeout(ok, 160))]); if (got?.result?.value) { m.src = got.result.value; m.kind = 1; } }
  if (turn !== menuTurn) return; // another right click came meanwhile
  if (!paneRect(p.id)) return post('ctx');
  const left = m.items.filter(x => !x.sep && x.on && !SKIP.has(x.name)), all = new Map(left.map(x => [x.name, x]));
  const done = f => () => { closeLayer(); f?.(); };
  const native = x => () => { ctx.open = false; post('ctx', { cmd: x.id }); closeLayer(); };
  /** One of the engine's own commands, taken out of the rest of the list. */
  const own = (name, bar) => { const x = all.get(name); if (!x) return null; all.delete(name); const [n, i] = NAMES[name]; return bar ? [i, `${n}${x.key ? ` (${x.key})` : ''}`, native(x)] : [i, n, native(x), x.key]; };
  const l = live.get(p.id) ?? {}, priv = t.ws === PRIV, sel = (m.sel ?? '').trim(), short = sel.length > 26 ? `${sel.slice(0, 25)}…` : sel, img = m.kind === 1 && m.src, media = m.kind === 3 || m.kind === 4, out = [], group = (...x) => { const g = x.filter(Boolean); if (g.length) out.push(g.map(row)); };
  let head = null, bar;
  if (m.edit) bar = strip([own('undo', 1), own('redo', 1), own('cut', 1), own('copy', 1), own('paste', 1)]);
  else if (sel) bar = strip([own('copy', 1), ['search', tr('Search with {0}', ENGINES[set.engine][0]), done(() => openTab(toUrlQuery(sel)))], ['lang', tr('Translate to English#sel'), done(() => openTab(`https://translate.google.com/?sl=auto&tl=${LANG}&text=${encodeURIComponent(sel.slice(0, 4000))}`, { beside: true }))], !priv && ['edit', tr('Save as note#it'), done(() => { addNote({ title: title(p), text: sel, url: p.url }); toast(tr('Note saved')); })], !priv && ['cards', tr('Make a flashcard'), done(() => newCard({ q: '', a: sel }))]]);
  else bar = strip([['back', tr('Back (Alt+Left)'), done(() => act('back', p)), !l.back], ['fwd', tr('Forward (Alt+Right)'), done(() => act('fwd', p)), !l.fwd], ['reload', tr('Reload (F5)'), done(() => act('reload', p))], ['star', marked(p) ? tr('Remove bookmark') : tr('Bookmark this page (Ctrl+D)'), done(() => toggleMark(p)), false, marked(p)], ['crop', tr('Capture and crop (Ctrl+Shift+S)'), done(() => capture(p))]]);
  if (m.link) {
    head = h('div', { class: 'ctxhead' }, isWeb(m.link) && /^http/.test(m.link) ? fav(m.link) : icon('link'), h('span', { class: 'cutoff' }, (m.linkText ?? '').trim() || hostOf(m.link) || m.link));
    if (/^http/.test(m.link)) group(['full', tr('Quick look'), done(() => openPeek(m.link)), tr('Alt+click')], ['plus', tr('Open in new tab'), done(() => openTab(m.link, { back: true }))], cur().panes.length < 4 && ['split', tr('Open in a pane beside'), done(() => openTab(m.link, { beside: true }))], !priv && ['mask', tr('Open in private tab'), done(() => goPrivate(m.link))], ['link', tr('Copy link'), done(() => copied(m.link, tr('Link copied')))], own('saveLinkAs'));
    else group(['link', tr('Copy#it'), done(() => copied(m.link.replace(/^(mailto|tel):/, ''), tr('Copied')))]);
  }
  if (img) group(['crop', tr('Crop this image'), done(() => cropUrl(p, m.src))], own('copyImage'), own('saveImageAs'), /^https?:/.test(m.src) && ['search', tr('Search with this image'), done(() => openTab(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(m.src)}`))], /^https?:/.test(m.src) && ['out', tr('Open image in new tab'), done(() => openTab(m.src))]);
  if (media) group(own('pictureInPicture'), own('copyVideoFrame'), own('loop'), own('showAllControls') ?? own('showControls'), own('saveMediaAs'), own('copyMediaLocation'));
  if (m.edit) group(own('pasteAndMatchStyle'), own('selectAll'));
  if (sel && !exam.on) group(['search', tr('Search “{0}”', short), done(() => openTab(toUrlQuery(sel)))], has('lab') && ['chat', tr('Ask AI about this text'), done(() => askPage(sel))], ['send', tr('Send to {0}', aiName()), done(() => sendTo(sel, p)), 'Alt+G'], own('copyLinkToHighlight'));
  if (!sel && !m.link && !img && !media && !m.edit) group(['book', tr('Reading mode'), done(() => read(p)), 'F9'], ['lang', tr('Translate page to English'), done(() => openTab(`https://translate.google.com/translate?sl=auto&tl=${LANG}&u=${encodeURIComponent(p.url)}`, { beside: true }))], has('lab') && !exam.on && ['chat', tr('Ask AI about this page'), done(() => askPage())], own('saveAs'), own('print'));
  const code = own('inspectElement');
  for (const k of ['print', 'saveAs', 'emoji']) all.delete(k);
  // What is left comes from extensions and pages: kept, one step away when there is a lot of it.
  const rest = [...all.values()].flatMap(x => x.kids?.length || x.name === 'moreTools' ? x.kids.filter(k => !k.sep && k.on && !SKIP.has(k.name)) : [x]).filter(x => x.label).map(x => row([NAMES[x.name]?.[1] ?? (x.check ? 'check' : 'chev'), NAMES[x.name]?.[0] ?? x.label, native(x), x.key]));
  if (rest.length) out.push(rest.length <= 4 ? rest : [h('details', { ontoggle: over }, h('summary', {}, icon('chev'), tr('Add')), rest)]);
  group(has('dev') && !priv ? ['code', tr('Inspect element'), done(async () => {
    const { inspectAt } = await import('./dev.js');
    await inspectAt(p.id, m.x / z, m.y / z);
  })] : code);
  ctx.open = false; // the menu opened now belongs to a new request
  const s = devicePixelRatio, e = h('div', { class: 'glass menu ctx', role: 'menu' }, head, bar, out.map(g => [h('hr'), g]));
  arrows(e);
  float(e, { clientX: r.x + m.x / s, clientY: r.y + m.y / s }, { focus: false });
  ctx.open = true;
}
const toUrlQuery = q => ENGINES[set.engine][1] + encodeURIComponent(q.slice(0, 1500));
/** Arrow keys walk through a menu's buttons. */
export const arrows = e => { e.tabIndex = -1; e.addEventListener('keydown', k => { const d = { ArrowDown: 1, ArrowUp: -1 }[k.key]; if (!d) return; k.preventDefault(); const b = [...e.querySelectorAll('button:not(:disabled)')].filter(x => x.offsetParent), i = b.indexOf(document.activeElement); b[(i + d + b.length) % b.length]?.focus(); }); };

// ---------------------------------------------------------------- the menu behind Shifter's mark
export function shipMenu(at) {
  const p = curPane(), web = isWeb(p.url), go = f => () => { closeLayer(); f(); };
  const app = (i, t, f, key) => h('button', { class: 'app', role: 'menuitem', title: key ? `${t} (${key})` : t, onclick: go(f) }, icon(i), t);
  const now = oled() ? 'oled' : set.theme === 'auto' ? '' : set.theme;
  const look = (k, t, i) => h('button', { title: t, 'aria-label': t, 'aria-pressed': k === now, onclick: () => { set.theme = k; save('settings'); closeLayer(); redraw(); } }, i ? icon(i) : h('i', { class: 'sw3 oled' }));
  const zoom = v => { post('zoom', { id: p.id, z: v }); num.textContent = `${Math.round(v * 100)}%`; };
  const num = h('button', { class: 'num', title: tr('Back to 100%'), onclick: () => zoom(1) }, `${Math.round((live.get(p.id)?.zoom ?? 1) * 100)}%`), step = d => () => zoom(Math.min(5, Math.max(.25, Math.round((parseInt(num.textContent) + d) / 10) / 10)));
  const mem = h('b', { class: 'num' }, '…');
  const e = h('div', { class: 'glass menu ship', role: 'menu' },
    h('div', { class: 'apps' }, app('book', tr('Bookmarks'), () => openPage('marks')), app('clock', tr('History'), () => openPage('history'), 'Ctrl+H'), app('down', tr('Downloads'), () => openPage('downloads'), 'Ctrl+J'), app('puzzle', tr('Extensions'), () => openPage('exts')), has('lab') ? app('lab', 'Lab', () => openPage('lab')) : app('user', tr('Profiles'), () => manyMenu(at)), app('gear', tr('Settings'), () => openPage('settings'), 'Ctrl+,')),
    h('hr'),
    [['copy', tr('New window'), () => newWindow(), 'Ctrl+N'], ['mask', tr('Private tab'), () => goPrivate(), 'Ctrl+Shift+N'], ['reopen', tr('Reopen closed tab'), reopen, 'Ctrl+Shift+T'], ['bolt', tr('Find a command'), () => omni('', true), 'F2']].map(([i, t, f, k]) => row([i, t, go(f), k])),
    h('hr'),
    [web && videoIn(p.url) && ['down', tr('Download video or sound'), () => tubeSheet(p)], web && ['crop', tr('Capture and crop page'), () => capture(), 'Ctrl+Shift+S'], web && has('study') && ['cap', tr('Exam mode'), examPanel, 'Ctrl+Shift+E'], has('dev') && ['pulse', 'Dev Tools', devBeside, 'Ctrl+Shift+I'], has('lab') && ['user', info.who ? tr('Profile: {0}', info.who) : tr('Profiles'), () => manyMenu(at)], ['key', tr('Shortcuts'), keySheet, 'Ctrl+/']].filter(Boolean).map(([i, t, f, k]) => row([i, t, go(f), k])),
    h('button', { class: 'mem', title: tr('Put all background tabs to sleep to free RAM'), onclick: go(sleepAll) }, h('span', {}, tr('Using '), mem, tr('. Click to reduce.'))),
    h('div', { class: 'shipfoot' }, h('div', { class: 'seg', role: 'group', 'aria-label': tr('Appearance') }, look('light', tr('Light'), 'sun'), look('dark', tr('Dark'), 'moon'), look('oled', 'OLED')),
      web ? h('div', { class: 'seg', role: 'group', 'aria-label': tr('Zoom') }, h('button', { 'aria-label': tr('Zoom out'), onclick: step(-10) }, '−'), num, h('button', { 'aria-label': tr('Zoom in'), onclick: step(10) }, '+')) : null));
  arrows(e);
  float(e, at, { focus: false });
  ask('stats').then(s => { mem.textContent = size(s.ship); });
}
