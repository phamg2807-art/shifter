// The bar above the page: address, downloads, splitting and the panel about a site.
import { tr, LOCALE } from './words.js';
import { icon } from './icons.js';
import { isWeb, hostOf, $, h, ib, post, uid, ask } from './base.js';
import { curPane, live, info, atHome, marked, PAGES, title, win, mode, save, cur, has, S, set, dark, oled, allMarks, store, secret } from './state.js';
import { act, openPage, splitNew, labBeside, openSet, devBeside } from './tabs.js';
import { sideKind, geo, setSide, layout } from './hull.js';
import { fav } from './skin.js';
import { drawSide } from './side.js';
import { menu, toast, closeLayer, float, copied } from './float.js';
import { omni } from './omni.js';
import { render, redraw } from './pages.js';
import { storeBar } from './ext.js';
import { tellKeys, special, keyMenu } from './keys.js';
import { PRIV } from './extra.js';
import { saveSet } from './board.js';
import { dlButton } from './down.js';

export function drawBar() {
  storeBar();
  const p = curPane(), l = live.get(p.id) ?? {}, web = isWeb(p.url), host = hostOf(p.url), safe = !info.trusted?.includes(host), bar = $('#bar');
  let path = '';
  if (web) try { const u = new URL(p.url); path = decodeURI(u.pathname + u.search).replace(/^\/$/, ''); } catch {}
  document.body.classList.toggle('home', atHome()); tellKeys();
  const has = marked(p), zoom = Math.round((l.zoom ?? 1) * 100), down = dlButton(), old = $('.dlb', bar);
  // Moving between tabs asks for the bar many times over; it is built again only when it would look different.
  const sig = JSON.stringify([p.id, p.url, web || title(p), l.load, zoom, has, l.back, l.fwd, win.max, sideKind(), special(p), secret(), dark()]);
  if (bar.sig === sig && !!old === !!down) { if (old && old.outerHTML !== down.outerHTML) old.replaceWith(down); return; }
  bar.sig = sig;
  const b = (n, t, f, off, c = '') => { const e = ib(n, t, f, c); e.disabled = !!off; return e; };
  // A wide sidebar has room beside Shifter's mark for what is done to a page; otherwise these stay in the bar.
  const go = [b('back', tr('Back (Alt+Left)'), () => act('back'), !l.back), l.fwd ? b('fwd', tr('Forward (Alt+Right)'), () => act('fwd')) : ''];
  const page = () => [b('star', has ? tr('Remove bookmark (Ctrl+D)') : tr('Bookmark this page (Ctrl+D)'), () => toggleMark(), !web, has ? 'on full' : ''), b(l.load ? 'stop' : 'reload', l.load ? tr('Stop loading (Esc)') : tr('Reload (F5)'), () => act(l.load ? 'stop' : 'reload'), !web)];
  const beside = sideKind() === 'full';
  $('#side .pagekeys')?.replaceChildren(...beside ? [...go, ...page().reverse()] : []);
  const secure = p.url.startsWith('https:') || /^http:\/\/(localhost|127\.)/.test(p.url);
  const addr = h('div', { class: `addr${l.load ? ' busy' : ''}` },
    web ? ib(secure ? 'lock' : 'open', secure ? tr('Secure connection. Click to see details') : tr('Connection not encrypted. Click to see details'), e => sitePanel(e.currentTarget), secure ? '' : 'bad') : h('span', { class: 'ib' }, icon(p.url === 'ship:start' ? 'search' : PAGES[p.url.slice(5)]?.[1] ?? 'search')),
    h('button', { class: 'txt', title: tr('Search or enter an address (Ctrl+L)'), onclick: () => omni() }, web ? [h('b', {}, host || p.url), path] : p.url === 'ship:start' ? tr('Search or enter an address') : [h('b', {}, title(p))]),
    web && zoom !== 100 ? h('button', { class: 'chip num', title: tr('Back to 100%'), onclick: () => post('zoom', { id: p.id, z: 1 }) }, `${zoom}%`) : null,
    web ? [special(p) ? ib('key', tr('Shortcuts for this page (Ctrl+/)'), e => keyMenu(e.currentTarget)) : null, ...beside ? [] : page()] : null,
    h('span', { class: 'prog' }));
  const wc = (n, t, a, c = '') => h('button', { class: `wc ${c}`, title: t, 'aria-label': t, onclick: () => post('win', { a }) }, icon(n));
  bar.replaceChildren(
    h('div', { class: 'left' }, sideKind() === 'hide' ? ib('side', tr('Show the sidebar (Ctrl+B)'), toggleRail) : '', ...beside ? [] : go),
    h('div', { class: 'mid' }, addr),
    h('div', { class: 'right' }, down, ib('split', tr('Split view (Ctrl+\\)'), e => splitMenu(e.currentTarget)), h('span', { class: 'wcs' }, wc('min', tr('Minimise'), 'min'), wc(win.max ? 'restore' : 'max', win.max ? tr('Restore') : tr('Maximise'), 'max'), wc('x', tr('Close Shifter'), 'close', 'close'))));
  geo.barL = bar.firstChild.offsetWidth + 8; geo.barR = bar.lastChild.offsetWidth + 2;
}
export function toggleRail() { setSide(sideKind() !== 'full' ? 'full' : mode() === 'cinema' ? 'hide' : 'rail'); drawSide(); drawBar(); layout(); save(); }
function splitMenu(at) {
  const t = cur();
  menu([t.panes.length < 4 && { text: tr('Add a pane beside this one'), icon: 'split', key: 'Ctrl+\\', run: splitNew }, has('lab') && t.panes.length < 4 && { text: tr('Add Lab beside this one'), icon: 'lab', key: 'Ctrl+Shift+A', run: labBeside },
    t.panes.length === 2 && { text: t.rows ? tr('Side by side') : tr('Stacked'), icon: 'max', run: () => { t.rows = !t.rows; render(); } }, t.panes.length > 1 && { text: tr('Even sizes'), icon: 'max', run: () => { t.x = t.y = .5; render(); } },
    t.panes.length > 1 && { text: tr('Turn every pane into a tab'), icon: 'out', run: () => { const i = S.tabs.indexOf(t); S.tabs.splice(i + 1, 0, ...t.panes.splice(1).map(p => ({ id: uid(), ws: t.ws, pin: false, panes: [p], focus: 0, x: .5, y: .5 }))); t.focus = 0; render(); } }, setMenus(t).length > 0 && '-', ...setMenus(t)], at);
}
const setMenus = t => [...(set.sets ?? []).map(s => ({ text: s.name, icon: 'folder', run: () => openSet(s) })), t.panes.length > 1 && t.ws !== PRIV && { text: tr('Save this set of panes'), icon: 'star', run: () => saveSet(t) }].filter(Boolean);
export const copyUrl = () => { const p = curPane(); if (!isWeb(p.url)) return; copied(p.url, tr('Address copied')); };

async function sitePanel(at) {
  const p = curPane(), host = hostOf(p.url), on = !info.trusted.includes(host), l = live.get(p.id) ?? {}, z = l.zoom ?? 1;
  const zoom = v => { post('zoom', { id: p.id, z: v }); closeLayer(); }, cookies = h('small');
  float(h('div', { class: 'glass panel' }, h('div', { class: 'row' }, fav(p.url), h('h3', { class: 'grow cutoff' }, host)),
    h('p', { class: 'soft' }, p.url.startsWith('https:') ? tr('The connection is encrypted.') : tr('This connection is not encrypted.')),
    h('label', { class: 'opt' }, h('div', {}, tr('Block ads'), h('small', { class: 'num' }, tr('{0} on this page, {1} in total', (l.blocked ?? 0).toLocaleString(LOCALE), (info.blocked ?? 0).toLocaleString(LOCALE)))), h('input', { type: 'checkbox', class: 'sw', checked: on, onchange: e => { trust(host, !e.target.checked); closeLayer(); act('reload'); drawBar(); } })),
    h('div', { class: 'opt' }, h('div', {}, tr('Zoom')), h('div', { class: 'seg' }, h('button', { 'aria-label': tr('Zoom out'), onclick: () => zoom(z - .1) }, '−'), h('button', { class: 'num', onclick: () => zoom(1) }, `${Math.round(z * 100)}%`), h('button', { 'aria-label': tr('Zoom in'), onclick: () => zoom(z + .1) }, '+'))),
    h('div', { class: 'opt' }, h('div', {}, 'Cookie', cookies), h('button', { class: 'btn', onclick: async () => { closeLayer(); await wipeSite(p); toast(tr('Data for {0} deleted', host)); act('reload', p); } }, tr('Delete data'))),
    h('button', { class: 'btn', style: 'margin-top:14px;width:100%;justify-content:center', onclick: () => { closeLayer(); if (!cur().panes.some(x => x.url === 'ship:dev')) devBeside(); } }, icon('pulse'), tr('Runtime and processes'))), at);
  const c = await ask('cdp', { id: p.id, m: 'Network.getCookies', p: { urls: [p.url] } }).catch(() => null);
  if (c) cookies.textContent = tr('{0} {0|item|items}', c.cookies.length);
}
export function flipTheme() { if (dark()) set.night = oled() ? 'oled' : 'dark'; set.theme = dark() ? 'light' : set.night ?? 'dark'; save('settings'); redraw(); if (mode() === 'cinema') toast(tr('The Cinema space is always dark')); }
export function trust(host, on) { info.trusted = info.trusted.filter(x => x !== host); if (on) info.trusted.push(host); post('trust', { host, on }); }
/** Removes everything one site has stored: cookies, storage, caches, workers. */
export const wipeSite = async p => {
  const o = new URL(p.url).origin;
  const { cookies } = await ask('cdp', { id: p.id, m: 'Network.getCookies', p: { urls: [p.url] } });
  await Promise.all(cookies.map(c => ask('cdp', { id: p.id, m: 'Network.deleteCookies', p: { name: c.name, domain: c.domain, path: c.path } })));
  await ask('cdp', { id: p.id, m: 'Storage.clearDataForOrigin', p: { origin: o, storageTypes: 'all' } });
};
export function toggleMark(p = curPane()) {
  if (!isWeb(p.url)) return;
  const drop = l => l.filter(m => m.url !== p.url).map(m => m.kids ? { ...m, kids: drop(m.kids) } : m);
  if (allMarks().some(m => m.url === p.url)) store.marks = drop(store.marks);
  else { store.marks.push({ title: title(p), url: p.url }); toast(tr('Bookmark saved')); }
  save('marks'); drawBar(); layout();
}
