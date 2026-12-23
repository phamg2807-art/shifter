// The bar above the page: address, downloads, splitting and the panel about a site.
import { icon } from './icons.js';
import { isWeb, hostOf, $, h, ib, post, uid, ask } from './base.js';
import { curPane, live, info, atHome, marked, PAGES, title, win, dls, mode, save, cur, has, S, set, dark, oled, allMarks, store } from './state.js';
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

export function drawBar() {
  storeBar();
  const p = curPane(), l = live.get(p.id) ?? {}, web = isWeb(p.url), host = hostOf(p.url), safe = !info.trusted?.includes(host), bar = $('#bar');
  let path = '';
  if (web) try { const u = new URL(p.url); path = decodeURI(u.pathname + u.search).replace(/^\/$/, ''); } catch {}
  document.body.classList.toggle('home', atHome()); tellKeys();
  const has = marked(p), zoom = Math.round((l.zoom ?? 1) * 100);
  const secure = p.url.startsWith('https:') || /^http:\/\/(localhost|127\.)/.test(p.url);
  const addr = h('div', { class: `addr${l.load ? ' busy' : ''}` },
    web ? ib(secure ? 'lock' : 'open', secure ? 'Kết nối an toàn. Bấm để xem trang này' : 'Kết nối không mã hoá. Bấm để xem trang này', e => sitePanel(e.currentTarget), secure ? '' : 'bad') : h('span', { class: 'ib' }, icon(p.url === 'ship:start' ? 'search' : PAGES[p.url.slice(5)]?.[1] ?? 'search')),
    h('button', { class: 'txt', title: 'Tìm hoặc nhập địa chỉ (Ctrl+L)', onclick: () => omni() }, web ? [h('b', {}, host || p.url), path] : p.url === 'ship:start' ? 'Tìm kiếm hoặc nhập địa chỉ' : [h('b', {}, title(p))]),
    web && zoom !== 100 ? h('button', { class: 'chip num', title: 'Về 100%', onclick: () => post('zoom', { id: p.id, z: 1 }) }, `${zoom}%`) : null,
    web ? [special(p) ? ib('key', 'Phím tắt cho trang này (Ctrl+/)', e => keyMenu(e.currentTarget)) : null, ib('star', has ? 'Bỏ dấu trang (Ctrl+D)' : 'Lưu dấu trang (Ctrl+D)', () => toggleMark(), has ? 'on full' : ''), ib(l.load ? 'stop' : 'reload', l.load ? 'Dừng tải (Esc)' : 'Tải lại (F5)', () => act(l.load ? 'stop' : 'reload'))] : null,
    h('span', { class: 'prog' }));
  const b = (n, t, f, off) => { const e = ib(n, t, f); e.disabled = !!off; return e; };
  const wc = (n, t, a, c = '') => h('button', { class: `wc ${c}`, title: t, 'aria-label': t, onclick: () => post('win', { a }) }, icon(n));
  bar.replaceChildren(
    h('div', { class: 'left' }, sideKind() === 'hide' ? ib('side', 'Hiện thanh bên (Ctrl+B)', toggleRail) : '', b('back', 'Trang trước (Alt+Trái)', () => act('back'), !l.back), l.fwd ? b('fwd', 'Trang sau (Alt+Phải)', () => act('fwd')) : ''),
    h('div', { class: 'mid' }, addr),
    h('div', { class: 'right' }, dlButton(), ib('split', 'Chia màn hình (Ctrl+\\)', e => splitMenu(e.currentTarget)), h('span', { class: 'wcs' }, wc('min', 'Thu nhỏ', 'min'), wc(win.max ? 'restore' : 'max', win.max ? 'Khôi phục' : 'Phóng to', 'max'), wc('x', 'Đóng Shifter', 'close', 'close'))));
  geo.barL = bar.firstChild.offsetWidth + 8; geo.barR = bar.lastChild.offsetWidth + 2;
}
/** Shown only while there is something to show: files taken down since Shifter was opened. */
function dlButton() {
  const l = [...dls.values()], on = l.filter(d => d.state === 0);
  if (!l.length) return '';
  const all = on.reduce((a, d) => a + Math.max(d.all, 0), 0), b = ib('down', on.length ? `Đang tải ${on.length} file (Ctrl+J)` : 'Tải xuống (Ctrl+J)', () => openPage('downloads'));
  if (on.length) b.append(h('span', { class: 'barx' }, h('i', { style: `width:${all > 0 ? 100 * on.reduce((a, d) => a + d.got, 0) / all : 40}%` })));
  return b;
}
export function toggleRail() { setSide(sideKind() !== 'full' ? 'full' : mode() === 'cinema' ? 'hide' : 'rail'); drawSide(); layout(); save(); }
function splitMenu(at) {
  const t = cur();
  menu([t.panes.length < 4 && { text: 'Thêm màn hình bên cạnh', icon: 'split', key: 'Ctrl+\\', run: splitNew }, has('lab') && t.panes.length < 4 && { text: 'Thêm Lab bên cạnh', icon: 'lab', key: 'Ctrl+Shift+A', run: labBeside },
    t.panes.length === 2 && { text: t.rows ? 'Xếp cạnh nhau' : 'Xếp trên dưới', icon: 'max', run: () => { t.rows = !t.rows; render(); } }, t.panes.length > 1 && { text: 'Chia đều', icon: 'max', run: () => { t.x = t.y = .5; render(); } },
    t.panes.length > 1 && { text: 'Tách hết thành tab', icon: 'out', run: () => { const i = S.tabs.indexOf(t); S.tabs.splice(i + 1, 0, ...t.panes.splice(1).map(p => ({ id: uid(), ws: t.ws, pin: false, panes: [p], focus: 0, x: .5, y: .5 }))); t.focus = 0; render(); } }, setMenus(t).length > 0 && '-', ...setMenus(t)], at);
}
const setMenus = t => [...(set.sets ?? []).map(s => ({ text: s.name, icon: 'folder', run: () => openSet(s) })), t.panes.length > 1 && t.ws !== PRIV && { text: 'Lưu bộ màn hình này', icon: 'star', run: () => saveSet(t) }].filter(Boolean);
export const copyUrl = () => { const p = curPane(); if (!isWeb(p.url)) return; copied(p.url, 'Đã sao chép địa chỉ'); };

async function sitePanel(at) {
  const p = curPane(), host = hostOf(p.url), on = !info.trusted.includes(host), l = live.get(p.id) ?? {}, z = l.zoom ?? 1;
  const zoom = v => { post('zoom', { id: p.id, z: v }); closeLayer(); }, cookies = h('small');
  float(h('div', { class: 'glass panel' }, h('div', { class: 'row' }, fav(p.url), h('h3', { class: 'grow cutoff' }, host)),
    h('p', { class: 'soft' }, p.url.startsWith('https:') ? 'Kết nối được mã hoá.' : 'Kết nối này không được mã hoá.'),
    h('label', { class: 'opt' }, h('div', {}, 'Chặn quảng cáo', h('small', { class: 'num' }, `${(l.blocked ?? 0).toLocaleString('vi-VN')} trên trang này, tổng ${(info.blocked ?? 0).toLocaleString('vi-VN')}`)), h('input', { type: 'checkbox', class: 'sw', checked: on, onchange: e => { trust(host, !e.target.checked); closeLayer(); act('reload'); drawBar(); } })),
    h('div', { class: 'opt' }, h('div', {}, 'Thu phóng'), h('div', { class: 'seg' }, h('button', { 'aria-label': 'Thu nhỏ', onclick: () => zoom(z - .1) }, '−'), h('button', { class: 'num', onclick: () => zoom(1) }, `${Math.round(z * 100)}%`), h('button', { 'aria-label': 'Phóng to', onclick: () => zoom(z + .1) }, '+'))),
    h('div', { class: 'opt' }, h('div', {}, 'Cookie', cookies), h('button', { class: 'btn', onclick: async () => { closeLayer(); await wipeSite(p); toast(`Đã xoá dữ liệu của ${host}`); act('reload', p); } }, 'Xoá dữ liệu')),
    h('button', { class: 'btn', style: 'margin-top:14px;width:100%;justify-content:center', onclick: () => { closeLayer(); if (!cur().panes.some(x => x.url === 'ship:dev')) devBeside(); } }, icon('pulse'), 'Xem runtime và tiến trình')), at);
  const c = await ask('cdp', { id: p.id, m: 'Network.getCookies', p: { urls: [p.url] } }).catch(() => null);
  if (c) cookies.textContent = `${c.cookies.length} mục`;
}
export function flipTheme() { if (dark()) set.night = oled() ? 'oled' : 'dark'; set.theme = dark() ? 'light' : set.night ?? 'dark'; save('settings'); redraw(); if (mode() === 'cinema') toast('Không gian Xem phim luôn dùng nền tối'); }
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
  else { store.marks.push({ title: title(p), url: p.url }); toast('Đã lưu dấu trang'); }
  save('marks'); drawBar();
}
