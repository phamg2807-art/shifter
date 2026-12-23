// The address bar's list: commands, sums, tabs, marks, history and suggestions.
import { icon } from './icons.js';
import { isWeb, h, clamp, hostOf, ask } from './base.js';
import { set, save, curPane, title, has, plain, ENGINES, S, cur, secret, paneOf, closed } from './state.js';
import { newTab, reopen, splitNew, labBeside, devBeside, openPage, sleepAll, toggleFull, act, focusPage, openTab, go, toUrl, activate } from './tabs.js';
import { addrBox, over } from './hull.js';
import { fav } from './skin.js';
import { copyUrl, toggleRail, flipTheme } from './bar.js';
import { closeLayer, float, copied } from './float.js';
import { redraw } from './pages.js';
import { read } from './read.js';
import { newWindow } from './many.js';
import { overview, find } from './quick.js';
import { toggleDock } from './dock.js';
import { openSettings } from './settings.js';
import { goPrivate, PRIV } from './extra.js';
import { capture } from './crop.js';
import { examPanel } from './study.js';
import { keySheet, pageCommands, pretty } from './keys.js';
import { homePanel } from './home.js';
import { askPage, addNote } from './lab.js';

export const COMMANDS = () => [['Chế độ đọc', 'book', () => read(), 'F9'], ['Tab mới', 'plus', newTab, 'Ctrl+T'], ['Cửa sổ mới', 'copy', () => newWindow(), 'Ctrl+N'], ['Mở lại tab vừa đóng', 'back', reopen, 'Ctrl+Shift+T'], ['Toàn cảnh các tab', 'grid', overview, 'Ctrl+Shift+O'], ['Tìm trong trang', 'search', find, 'Ctrl+F'], ['Sao chép địa chỉ', 'link', copyUrl, 'Ctrl+Shift+C'], ['Chia màn hình', 'split', splitNew, 'Ctrl+\\'], ['Mở Lab bên cạnh trang này', 'lab', labBeside, 'Ctrl+Shift+A'], ['Bảng web bên cạnh', 'side', toggleDock, 'Ctrl+Shift+B'], ['Thu gọn thanh bên', 'side', toggleRail, 'Ctrl+B'], ['Dev Tools của trang này', 'pulse', devBeside, 'Ctrl+Shift+I'], ['Lab', 'lab', () => openPage('lab')], ['Lịch sử', 'clock', () => openPage('history'), 'Ctrl+H'], ['Dấu trang', 'book', () => openPage('marks')], ['Tải xuống', 'down', () => openPage('downloads'), 'Ctrl+J'], ['Cài đặt', 'gear', () => openPage('settings'), 'Ctrl+,'], ['Tiện ích', 'puzzle', () => openPage('exts')], ['Nhập từ trình duyệt khác', 'down', () => openSettings('move')], ['Cho mọi tab nền ngủ', 'moon', sleepAll], ['Mở tab ẩn danh', 'mask', () => goPrivate(), 'Ctrl+Shift+N'], ['Chụp và cắt trang này', 'crop', () => capture(), 'Ctrl+Shift+S'], ['Vào chế độ làm bài', 'cap', examPanel, 'Ctrl+Shift+E'], ['Bảng phím tắt', 'key', keySheet, 'Ctrl+/'], ['Toàn màn hình', 'full', toggleFull, 'F11'], ['DevTools gốc của Chromium', 'code', () => act('dev'), 'F12'], ['Tuỳ biến trang chủ', 'home', () => homePanel()], ['Hỏi AI về trang này', 'chat', () => askPage()], ['Đổi giao diện sáng hoặc tối', 'moon', flipTheme], ['Giao diện OLED', 'moon', () => { set.theme = 'oled'; save('settings'); redraw(); }], ['Dựng lại Shifter từ đầu', 'brush', () => openPage('hello')], ['Ghi chú trang này', 'edit', () => { const p = curPane(); addNote({ title: title(p), text: '', url: isWeb(p.url) ? p.url : '' }); openPage('lab'); }], ...pageCommands()]
  .filter(([t]) => (has('lab') || !/\bLab\b|Hỏi AI|Ghi chú trang/.test(t)) && (has('study') || t !== 'Vào chế độ làm bài') && (has('dev') || !/^Dev Tools/.test(t)))
  .map(([text, i, run, key]) => ({ text, icon: i, run, first: key, key: set.combos?.[text] === undefined ? key : set.combos[text] && pretty(set.combos[text]) }));

/** Marks the part of a suggestion that the typed text matches. */
function hint(t, q) {
  const k = plain(q.trim()), flat = [...t].map(c => plain(c)[0] ?? ' ').join(''), i = k ? flat.indexOf(k) : -1, c = [...t];
  return i < 0 ? [t] : [c.slice(0, i).join(''), h('mark', {}, c.slice(i, i + k.length).join('')), c.slice(i + k.length).join('')];
}
/** Words that search one site directly: "yt nhạc lofi". */
export const SITES = { yt: ['YouTube', 'https://www.youtube.com/results?search_query='], gh: ['GitHub', 'https://github.com/search?q='], wiki: ['Wikipedia', 'https://vi.wikipedia.org/w/index.php?search='], map: ['Google Maps', 'https://www.google.com/maps/search/'], img: ['Google Hình ảnh', 'https://www.google.com/search?udm=2&q='], dich: ['Google Dịch', 'https://translate.google.com/?sl=auto&tl=vi&text='], hf: ['Hugging Face', 'https://huggingface.co/models?search='] };
export function omni(text, only, box) {
  if (!box && !only && text == null && document.body.classList.contains('home')) return focusPage();
  const p = curPane(), [x, w] = box ? [box.x, box.width] : addrBox();
  let rows = [], at = 0, turn = 0;
  const input = h('input', { value: text ?? (isWeb(p.url) ? p.url : ''), placeholder: only ? 'Gõ lệnh, tên tab hoặc trang' : 'Tìm kiếm hoặc nhập địa chỉ', spellcheck: false, 'aria-label': 'Địa chỉ', role: 'combobox', 'aria-expanded': true });
  const list = h('ul', { role: 'listbox' });
  const wide = Math.min(box ? w : Math.max(w, 460), innerWidth - 16), e = h('div', { class: `glass omni${box ? ' at' : ''}`, style: `left:${clamp(x + w / 2 - wide / 2, 8, innerWidth - wide - 8)}px;top:${box ? box.y : 4}px;width:${wide}px` }, h('div', { class: 'in' }, icon('search'), input), list);
  const pick = (r, beside) => { closeLayer(); r.run ? r.run() : beside ? openTab(r.url, { beside: true }) : go(curPane(), r.url); };
  const draw = () => {
    list.replaceChildren(...rows.map((r, i) => h('li', { class: 'sug', role: 'option', 'aria-selected': i === at, onpointermove: () => { if (at !== i) { at = i; mark(); } }, onclick: v => pick(r, v.ctrlKey) }, r.icon ? icon(r.icon) : fav(r.url), h('span', { class: 'm' }, hint(r.text, input.value), r.sub ? h('small', {}, r.sub) : null), h('span', { class: `k${r.key ? '' : ' go'}` }, r.key ?? 'Enter'))));
    over();
  };
  const mark = () => [...list.children].forEach((c, i) => c.setAttribute('aria-selected', i === at));
  const find = async first => {
    const q = first ? '' : input.value.trim(), n = ++turn, k = plain(q), hit = s => k.split(/\s+/).every(w => plain(s).includes(w));
    const cmds = COMMANDS().filter(c => q && (only ? hit(c.text) : q.length > 1 && ` ${plain(c.text)}`.includes(` ${k}`))), typed = q && !only ? [{ text: q, icon: toUrl(q).startsWith(ENGINES[set.engine][1]) ? 'search' : 'out', url: toUrl(q), sub: toUrl(q).startsWith(ENGINES[set.engine][1]) ? `Tìm bằng ${ENGINES[set.engine][0]}` : 'Mở địa chỉ' }] : [];
    const tabs = S.tabs.filter(t => t !== cur() && (t.ws !== PRIV || secret()) && t.panes.some(p => p.url !== 'ship:start') && (q || only) && hit(t.panes.map(p => `${title(p)} ${p.url}`).join(' '))).slice(0, only ? 8 : 3).map(t => ({ text: title(paneOf(t)), sub: 'Chuyển tới tab', url: paneOf(t).url, run: () => activate(t) }));
    if (q) tabs.push(...closed.filter(c => c.t.panes.some(p => isWeb(p.url) && hit(`${title(p)} ${p.url}`))).slice(only ? -4 : -1).reverse().map(c => ({ text: title(paneOf(c.t)), sub: 'Mở lại tab vừa đóng', url: paneOf(c.t).url, run: () => reopen(c) })));
    const [, word, rest] = /^(\w+)\s+(.+)/.exec(q) ?? [], site1 = !only && Object.hasOwn(SITES, word ?? '') && SITES[word];
    const show = (more, base = []) => { const seen = new Set(); rows = [...base, ...more].filter(r => r.run || !seen.has(r.url) && seen.add(r.url)).slice(0, only ? 24 : 11); at = Math.min(at, Math.max(0, rows.length - 1)); draw(); };
    if (!q && !only) { const hs = await ask('hist', { q: '', best: true, n: 8 }); if (n === turn) show(hs.filter(v => v.url !== p.url).map(v => ({ text: v.title || v.url, sub: hostOf(v.url), url: v.url }))); return; }
    const row = v => ({ text: v.title || v.url, sub: hostOf(v.url), url: v.url }), found = await ask('seek', { q });
    if (n !== turn) return;
    const hs = found.hist.map(row), marks = found.marks.map(row), total = only ? null : found.sum;
    const smart = [total != null && { text: `= ${total.toLocaleString('vi-VN', { maximumFractionDigits: 10 })}`, icon: 'copy', sub: 'Sao chép kết quả', run: () => { copied(String(total), 'Đã sao chép kết quả'); } }, site1 && { text: rest, sub: `Tìm trên ${site1[0]}`, url: site1[1] + encodeURIComponent(rest) }].filter(Boolean);
    const base = [...smart, ...typed, ...(only ? [] : cmds.slice(0, 1)), ...tabs, ...(only ? (q ? cmds : COMMANDS()) : []), ...marks];
    // The start of a site you know opens that site, not a search.
    const site = !only && /^[\w.-]{2,}$/.test(q) && hs.find(v => hostOf(v.url).startsWith(q.toLowerCase()));
    if (site && base[0] === typed[0] && typed[0].icon === 'search') base.unshift({ text: hostOf(site.url), sub: 'Mở trang', url: new URL(site.url).origin });
    show(hs, base);
    if (only || !set.suggest || secret() || q.length < 2 || /^[a-z-]+:|^localhost/i.test(q)) return;
    await new Promise(r => setTimeout(r, 120));
    if (n !== turn) return;
    const net = await ask('suggest', { q });
    if (n === turn && Array.isArray(net)) show([...hs.slice(0, 4), ...net.filter(s => s !== q).slice(0, 5).map(s => ({ text: s, icon: 'search', url: ENGINES[set.engine][1] + encodeURIComponent(s) }))], base);
  };
  input.oninput = () => { at = 0; find(); };
  input.onkeydown = v => {
    if (v.key === 'ArrowDown' || v.key === 'ArrowUp') { v.preventDefault(); at = (at + (v.key === 'ArrowDown' ? 1 : -1) + rows.length) % rows.length; mark(); list.children[at]?.scrollIntoView({ block: 'nearest' }); }
    else if (v.key === 'Enter' && !v.isComposing) { const q = input.value.trim(); if (rows[at]) pick(rows[at], v.altKey); else if (q) pick({ url: toUrl(q) }); }
  };
  float(e, null);
  input.focus(); if (box) input.setSelectionRange(input.value.length, input.value.length); else input.select();
  // The address itself is selected: Enter keeps it until a suggestion is chosen.
  if (isWeb(p.url) && text == null) { at = -1; find(true); } else find();
}
