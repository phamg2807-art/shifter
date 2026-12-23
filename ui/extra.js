// Private browsing, the menu inside pages and the menu behind Shifter's mark.
import { newWindow, manyMenu } from './many.js';
import { info, copied } from './app.js';
import { h, ask, post, S, set, save, live, cur, curPane, title, hostOf, isWeb, icon, ib, fav, float, closeLayer, toast, openTab, openPage, act, render, redraw, oled, kill, paneRect, findPane, toggleMark, marked, reopen, devBeside, size, dls, omni, ENGINES, over, sleepAll, exam, has } from './app.js';
import { forget } from './quick.js';
import { openPeek } from './peek.js';
import { read } from './read.js';
import { capture, cropUrl } from './crop.js';
import { sendTo, aiName, keySheet } from './keys.js';
import { addNote, askPage } from './lab.js';
import { examPanel, newCard } from './study.js';

// ---------------------------------------------------------------- private browsing
export const PRIV = 'priv';
let before = null; // the workspace to go back to
export function goPrivate(url) {
  if (!S.ws.some(w => w.id === PRIV)) S.ws.push({ id: PRIV, mode: 'web', icon: 'mask', tint: 'iris', name: 'Ẩn danh' });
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
export function endPrivate() { leavePrivate(); render(); toast('Đã đóng và xoá phiên ẩn danh'); }
let hidden = false;
export function privateHome(e, p) {
  e.classList.replace('start', 'veil-home');
  const input = h('input', { placeholder: 'Tìm hoặc nhập địa chỉ', 'aria-label': 'Tìm hoặc nhập địa chỉ', spellcheck: false, autocomplete: 'off' }), find = h('label', { class: 'find' }, icon('search'), input);
  input.oninput = () => { const t = input.value; if (!t.trim()) return; input.value = ''; omni(t, false, find.getBoundingClientRect()); };
  const li = (i, t) => h('li', {}, icon(i), t);
  e.append(h('div', { class: 'doc' }, h('div', { class: 'veilbox' }, h('div', { class: 'veilmark' }, icon('mask')), h('h1', {}, 'Ẩn danh'), find,
    h('div', { class: 'veilcols' },
      h('section', {}, h('h2', {}, 'Shifter không giữ lại'), h('ul', {}, li('check', 'Lịch sử, biểu tượng trang, tab đã đóng'), li('check', 'Cookie, đăng nhập, bộ nhớ đệm khi đóng tab ẩn danh cuối'), li('check', 'Chữ bạn gõ: không gửi đi lấy gợi ý'), li('check', 'Đuôi theo dõi như fbclid, utm trong địa chỉ'), li('check', 'Kết nối không mã hoá: tự chuyển sang https'))),
      h('section', {}, h('h2', {}, 'Người khác vẫn thấy'), h('ul', {}, li('globe', 'Trang web thấy địa chỉ IP của bạn'), li('net', 'Nhà mạng, trường, công ty thấy bạn vào trang nào'), li('down', 'File tải về vẫn nằm trong máy'), li('lock', 'Đăng nhập ở đâu, nơi đó biết bạn là ai')))),
    h('label', { class: 'opt' }, h('div', {}, 'Ẩn cửa sổ khỏi ảnh chụp và quay màn hình', h('small', {}, 'Cả Windows Recall cũng không thấy. Tự tắt khi hết phiên ẩn danh.')), h('input', { type: 'checkbox', class: 'sw', checked: hidden, onchange: async v => { hidden = v.target.checked; if (!await ask('unseen', { on: hidden })) { v.target.checked = hidden = false; toast('Windows không cho ẩn cửa sổ'); } } })),
    h('div', { class: 'row', style: 'margin-top:18px' }, h('button', { class: 'btn', onclick: pausePrivate }, icon('back'), `Quay lại ${outside().name}`), h('button', { class: 'btn', onclick: endPrivate }, icon('x'), 'Đóng hết và xoá')))));
}

// ---------------------------------------------------------------- the menu inside pages
const NAMES = { undo: ['Hoàn tác', 'back'], redo: ['Làm lại', 'fwd'], cut: ['Cắt', 'cut'], copy: ['Sao chép', 'copy'], paste: ['Dán', 'paste'], pasteAndMatchStyle: ['Dán không định dạng', 'paste'], selectAll: ['Chọn tất cả', 'grid'], emoji: ['Biểu tượng cảm xúc', 'star'],
  saveAs: ['Lưu trang', 'down'], print: ['In', 'print'], saveLinkAs: ['Lưu liên kết', 'down'], saveImageAs: ['Lưu ảnh', 'down'], copyImage: ['Sao chép ảnh', 'copy'], copyImageLocation: ['Sao chép địa chỉ ảnh', 'link'], saveMediaAs: ['Lưu video hoặc âm thanh', 'down'], copyMediaLocation: ['Sao chép địa chỉ video', 'link'], copyVideoFrame: ['Sao chép khung hình', 'crop'],
  magnifyImage: ['Phóng to ảnh', 'full'], moreTools: ['Công cụ khác', 'gear'], voiceTyping: ['Gõ bằng giọng nói', 'sound'], loop: ['Lặp lại', 'reload'], showAllControls: ['Hiện nút điều khiển', 'gear'], showControls: ['Hiện nút điều khiển', 'gear'], pictureInPicture: ['Cửa sổ nổi', 'split'], inspectElement: ['Kiểm tra phần tử', 'code'], copyLinkToHighlight: ['Sao chép liên kết tới đoạn này', 'link'] };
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
  else if (sel) bar = strip([own('copy', 1), ['search', `Tìm bằng ${ENGINES[set.engine][0]}`, done(() => openTab(toUrlQuery(sel)))], ['lang', 'Dịch sang tiếng Việt', done(() => openTab(`https://translate.google.com/?sl=auto&tl=vi&text=${encodeURIComponent(sel.slice(0, 4000))}`, { beside: true }))], !priv && ['edit', 'Lưu thành ghi chú', done(() => { addNote({ title: title(p), text: sel, url: p.url }); toast('Đã lưu ghi chú'); })], !priv && ['cards', 'Tạo thẻ học', done(() => newCard({ q: '', a: sel }))]]);
  else bar = strip([['back', 'Trang trước (Alt+Trái)', done(() => act('back', p)), !l.back], ['fwd', 'Trang sau (Alt+Phải)', done(() => act('fwd', p)), !l.fwd], ['reload', 'Tải lại (F5)', done(() => act('reload', p))], ['star', marked(p) ? 'Bỏ dấu trang' : 'Lưu dấu trang (Ctrl+D)', done(() => toggleMark(p)), false, marked(p)], ['crop', 'Chụp và cắt (Ctrl+Shift+S)', done(() => capture(p))]]);
  if (m.link) {
    head = h('div', { class: 'ctxhead' }, isWeb(m.link) && /^http/.test(m.link) ? fav(m.link) : icon('link'), h('span', { class: 'cutoff' }, (m.linkText ?? '').trim() || hostOf(m.link) || m.link));
    if (/^http/.test(m.link)) group(['full', 'Xem nhanh', done(() => openPeek(m.link)), 'Alt+bấm'], ['plus', 'Mở trong tab mới', done(() => openTab(m.link, { back: true }))], cur().panes.length < 4 && ['split', 'Mở ở màn hình bên cạnh', done(() => openTab(m.link, { beside: true }))], !priv && ['mask', 'Mở ẩn danh', done(() => goPrivate(m.link))], ['link', 'Sao chép liên kết', done(() => copied(m.link, 'Đã sao chép liên kết'))], own('saveLinkAs'));
    else group(['link', 'Sao chép', done(() => copied(m.link.replace(/^(mailto|tel):/, ''), 'Đã sao chép'))]);
  }
  if (img) group(['crop', 'Cắt ảnh này', done(() => cropUrl(p, m.src))], own('copyImage'), own('saveImageAs'), /^https?:/.test(m.src) && ['search', 'Tìm bằng hình ảnh', done(() => openTab(`https://lens.google.com/uploadbyurl?url=${encodeURIComponent(m.src)}`))], /^https?:/.test(m.src) && ['out', 'Mở ảnh trong tab mới', done(() => openTab(m.src))]);
  if (media) group(own('pictureInPicture'), own('copyVideoFrame'), own('loop'), own('showAllControls') ?? own('showControls'), own('saveMediaAs'), own('copyMediaLocation'));
  if (m.edit) group(own('pasteAndMatchStyle'), own('selectAll'));
  if (sel && !exam.on) group(['search', `Tìm “${short}”`, done(() => openTab(toUrlQuery(sel)))], has('lab') && ['chat', 'Hỏi AI về đoạn này', done(() => askPage(sel))], ['send', `Gửi sang ${aiName()}`, done(() => sendTo(sel, p)), 'Alt+G'], own('copyLinkToHighlight'));
  if (!sel && !m.link && !img && !media && !m.edit) group(['book', 'Chế độ đọc', done(() => read(p)), 'F9'], ['lang', 'Dịch trang sang tiếng Việt', done(() => openTab(`https://translate.google.com/translate?sl=auto&tl=vi&u=${encodeURIComponent(p.url)}`, { beside: true }))], has('lab') && !exam.on && ['chat', 'Hỏi AI về trang này', done(() => askPage())], own('saveAs'), own('print'));
  const code = own('inspectElement');
  for (const k of ['print', 'saveAs', 'emoji']) all.delete(k);
  // What is left comes from extensions and pages: kept, one step away when there is a lot of it.
  const rest = [...all.values()].flatMap(x => x.kids?.length || x.name === 'moreTools' ? x.kids.filter(k => !k.sep && k.on && !SKIP.has(k.name)) : [x]).filter(x => x.label).map(x => row([NAMES[x.name]?.[1] ?? (x.check ? 'check' : 'chev'), NAMES[x.name]?.[0] ?? x.label, native(x), x.key]));
  if (rest.length) out.push(rest.length <= 4 ? rest : [h('details', { ontoggle: over }, h('summary', {}, icon('chev'), 'Thêm'), rest)]);
  group(code);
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
  const num = h('button', { class: 'num', title: 'Về 100%', onclick: () => zoom(1) }, `${Math.round((live.get(p.id)?.zoom ?? 1) * 100)}%`), step = d => () => zoom(Math.min(5, Math.max(.25, Math.round((parseInt(num.textContent) + d) / 10) / 10)));
  const mem = h('b', { class: 'num' }, '…');
  const e = h('div', { class: 'glass menu ship', role: 'menu' },
    h('div', { class: 'apps' }, app('book', 'Dấu trang', () => openPage('marks')), app('clock', 'Lịch sử', () => openPage('history'), 'Ctrl+H'), app('down', 'Tải xuống', () => openPage('downloads'), 'Ctrl+J'), app('puzzle', 'Tiện ích', () => openPage('exts')), has('lab') ? app('lab', 'Lab', () => openPage('lab')) : app('user', 'Hồ sơ', () => manyMenu(at)), app('gear', 'Cài đặt', () => openPage('settings'), 'Ctrl+,')),
    h('hr'),
    [['copy', 'Cửa sổ mới', () => newWindow(), 'Ctrl+N'], ['mask', 'Tab ẩn danh', () => goPrivate(), 'Ctrl+Shift+N'], ['reopen', 'Mở lại tab vừa đóng', reopen, 'Ctrl+Shift+T'], ['bolt', 'Tìm lệnh', () => omni('', true), 'F2']].map(([i, t, f, k]) => row([i, t, go(f), k])),
    h('hr'),
    [web && ['crop', 'Chụp và cắt trang', () => capture(), 'Ctrl+Shift+S'], web && has('study') && ['cap', 'Chế độ làm bài', examPanel, 'Ctrl+Shift+E'], has('dev') && ['pulse', 'Dev Tools', devBeside, 'Ctrl+Shift+I'], has('lab') && ['user', info.who ? `Hồ sơ ${info.who}` : 'Hồ sơ', () => manyMenu(at)], ['key', 'Phím tắt', keySheet, 'Ctrl+/']].filter(Boolean).map(([i, t, f, k]) => row([i, t, go(f), k])),
    h('button', { class: 'mem', title: 'Cho mọi tab nền ngủ để trả lại RAM', onclick: go(sleepAll) }, h('span', {}, 'Đang dùng ', mem, '. Bấm để giảm.')),
    h('div', { class: 'shipfoot' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Giao diện' }, look('light', 'Sáng', 'sun'), look('dark', 'Tối', 'moon'), look('oled', 'OLED')),
      web ? h('div', { class: 'seg', role: 'group', 'aria-label': 'Thu phóng' }, h('button', { 'aria-label': 'Thu nhỏ', onclick: step(-10) }, '−'), num, h('button', { 'aria-label': 'Phóng to', onclick: step(10) }, '+')) : null));
  arrows(e);
  float(e, at, { focus: false });
  ask('stats').then(s => { mem.textContent = size(s.ship); });
}
