// Two parts of the library: history and downloads.
import { h, isWeb, ask, when, hostOf, ib, post, size, empty } from './base.js';
import { plain, title, paneOf, S, secret, closed, dls } from './state.js';
import { activate, reopen, openTab } from './tabs.js';
import { fav } from './skin.js';
import { drawBar } from './bar.js';
import { menu } from './float.js';
import { PRIV } from './extra.js';

const DAY = { weekday: 'long', day: 'numeric', month: 'long' };
/** "Hôm nay", "Hôm qua", or the full day. */
export function dayName(d, now = new Date()) {
  const ago = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5), full = d.toLocaleDateString('vi-VN', d.getFullYear() === now.getFullYear() ? DAY : { ...DAY, year: 'numeric' });
  return ago === 0 ? ['Hôm nay', full] : ago === 1 ? ['Hôm qua', full] : [full, ''];
}

export function historyPart(list) {
  let q = '', at = 0, day = '', busy = false, round = 0;
  const date = h('input', { type: 'date', tabIndex: -1, 'aria-hidden': true, max: new Date().toLocaleDateString('sv'), onchange: () => { until.lastChild.textContent = date.value ? `Trước ${new Date(`${date.value}T00:00`).toLocaleDateString('vi-VN')}` : 'Chọn ngày'; more(true); } });
  const until = h('button', { class: 'btn', title: 'Xem từ một ngày trở về trước', onclick: () => date.showPicker() }, date, h('span', {}, 'Chọn ngày'));
  // Tabs open or just closed come first: that is where a lost page usually is.
  const near = () => {
    const k = plain(q), hit = t => t.panes.some(p => isWeb(p.url) && plain(`${title(p)} ${p.url}`).includes(k)), row = (t, run, tail) => h('button', { class: 'li', title: paneOf(t).url, onclick: run }, fav(paneOf(t).url), h('span', { class: 'm' }, title(paneOf(t)) || paneOf(t).url), h('small', {}, tail));
    const open = k ? S.tabs.filter(t => (t.ws !== PRIV || secret()) && hit(t)).slice(0, 8) : [], shut = closed.filter(c => hit(c.t)).slice(k ? -8 : -4).reverse();
    return date.value ? [] : [open.length && h('h2', {}, 'Đang mở'), ...open.map(t => row(t, () => activate(t), 'Chuyển tới tab')), shut.length && h('h2', {}, 'Vừa đóng'), ...shut.map(c => row(c.t, () => reopen(c), 'Mở lại'))].filter(Boolean);
  };
  const more = async reset => {
    if (busy && !reset) return;
    busy = true;
    const turn = reset ? ++round : round;
    if (reset) at = 0;
    const rows = await ask('hist', { q, at, until: date.value ? new Date(`${date.value}T24:00`).getTime() / 1000 : 0 });
    if (turn !== round) return;
    if (reset) { day = ''; list.replaceChildren(...near()); }
    at += rows.length;
    if (!at && !list.children.length) list.append(q || date.value ? empty('search', 'Không có trang nào khớp', 'Thử ít chữ hơn, hoặc chọn một ngày khác.') : empty('clock', 'Chưa có trang nào', 'Các trang bạn mở sẽ hiện ở đây, theo từng ngày.'));
    for (const r of rows) {
      const [d, full] = dayName(new Date(r.last * 1000));
      if (d !== day) list.append(h('h2', {}, day = d, full ? h('small', {}, full) : null));
      const li = h('div', { class: 'li' }, fav(r.url), h('button', { class: 'm', title: r.url, onclick: v => openTab(r.url, { back: v.ctrlKey }) }, r.title || r.url), h('small', { class: 'cutoff' }, hostOf(r.url)), h('time', { class: 'num' }, when(r.last)), ib('x', 'Xoá khỏi lịch sử', () => { post('histdel', { url: r.url }); li.remove(); }));
      list.append(li);
    }
    busy = rows.length < 80;
  };
  more(true);
  return { hint: 'Tìm trong tab và lịch sử', find: k => { q = k; more(true); }, scroll: d => d.scrollTop + d.clientHeight > d.scrollHeight - 500 && more(), stop: () => { round++; },
    acts: [until, h('button', { class: 'btn', onclick: v => menu([{ text: 'Xoá toàn bộ lịch sử, không khôi phục được', icon: 'x', warn: true, run: async () => { await ask('histdel', { all: true }); more(true); } }], v.currentTarget) }, 'Xoá lịch sử')] };
}

export let drawDownloads = null;
const name = p => p.split(/[\\/]/).pop(), KINDS = [['pic', /^(png|jpe?g|gif|webp|avif|svg|psd|heic|bmp)$/], ['film', /^(mp4|mkv|webm|mov|avi|mp3|m4a|flac|wav|ogg)$/], ['doc', /^(pdf|docx?|txt|md|pptx?|xlsx?|csv|epub)$/], ['pack', /^(zip|rar|7z|tar|gz|iso)$/], ['app', /^(exe|msi|apk|dmg|appx|bat)$/]];
/** A small sheet with the kind of the file written on it. */
const sheet = p => { const x = /\.([a-z\d]{1,5})$/i.exec(name(p))?.[1].toLowerCase() ?? ''; return h('i', { class: `kind k-${KINDS.find(([, r]) => r.test(x))?.[0] ?? ''}`, 'aria-hidden': true }, x || '?'); };
export function downloadsPart(e) {
  const nowEl = h('div'), old = h('div');
  let q = '', rows = [];
  e.append(nowEl, old);
  const file = (path, r) => h('div', { class: 'li tall' }, sheet(path), h('button', { class: 'm', title: path, onclick: () => post('file', { path }) }, name(path)), h('small', {}, size(r.size)), h('time', { class: 'num' }, when(r.at)), ib('folder', 'Mở thư mục chứa file', () => post('file', { path, show: true })));
  const draw = () => {
    const l = q ? rows.filter(r => plain(name(r.path)).includes(plain(q))) : rows; let day = '';
    old.replaceChildren(...(l.length ? l.flatMap(r => { const [d, full] = dayName(new Date(r.at * 1000)), head = d !== day; day = d; return [head && h('h2', {}, d, full ? h('small', {}, full) : null), file(r.path, r)].filter(Boolean); })
      : q ? [empty('search', 'Không có file nào khớp', 'Tìm theo tên file hoặc đuôi như pdf, zip.')] : dls.size ? [] : [empty('down', 'Chưa có file nào', 'File bạn tải về sẽ nằm ở đây. Tải dở có thể dừng rồi tải tiếp.')]));
  };
  const past = async () => { rows = await ask('dls'); draw(); };
  let done = -1;
  drawDownloads = () => {
    // 26: cancelled by the user, 28: paused.
    const act = [...dls.values()].filter(d => d.state === 0 || d.state === 1 && d.why !== 26), n = [...dls.values()].filter(d => d.state === 2).length;
    nowEl.replaceChildren(...act.map(d => {
      const off = d.state === 1, held = d.why === 28, send = a => () => post('dl', { key: d.key, a });
      return h('div', { class: `dlitem${off ? ' held' : ''}` }, h('div', { class: 'row' }, sheet(d.path), h('span', { class: 'grow cutoff' }, name(d.path), off ? h('small', { class: held ? '' : 'bad' }, held ? 'Đang tạm dừng' : 'Bị ngắt giữa chừng') : null), h('span', { class: 'num', style: 'color:var(--dim)' }, d.all > 0 ? `${size(d.got)} / ${size(d.all)}` : size(d.got)),
        !off ? ib('pause', 'Tạm dừng', send('pause')) : d.more ? ib('play', 'Tải tiếp', send('resume')) : ib('reload', 'Tải lại từ đầu', () => { dls.delete(d.key); openTab(d.url); drawDownloads?.(); }),
        ib('x', 'Huỷ tải', () => { post('dl', { key: d.key, a: 'cancel' }); if (off) { dls.delete(d.key); drawDownloads?.(); drawBar(); } })), h('div', { class: 'barx' }, h('i', { style: `width:${d.all > 0 ? 100 * d.got / d.all : 40}%` })));
    }));
    if (n !== done) { done = n; past(); }
  };
  drawDownloads();
  return { hint: 'Tìm file đã tải', find: k => { q = k; draw(); }, stop: () => { drawDownloads = null; },
    acts: [h('button', { class: 'btn', onclick: async () => post('file', { path: (await ask('prefs')).folder }) }, 'Mở thư mục tải')] };
}
