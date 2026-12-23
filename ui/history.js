// Two parts of the library: history and downloads.
import { tr, LOCALE } from './words.js';
import { h, isWeb, ask, when, hostOf, ib, post, size, empty } from './base.js';
import { plain, title, paneOf, S, secret, closed, dls } from './state.js';
import { activate, reopen, openTab } from './tabs.js';
import { fav } from './skin.js';
import { drawBar } from './bar.js';
import { menu } from './float.js';
import { PRIV } from './extra.js';
import { nameOf, sheet, openFile, openFolder, onDown, past, rowsIn, running } from './down.js';

const DAY = { weekday: 'long', day: 'numeric', month: 'long' };
/** "Today", "Yesterday", or the full day. */
export function dayName(d, now = new Date()) {
  const ago = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5), full = d.toLocaleDateString(LOCALE, d.getFullYear() === now.getFullYear() ? DAY : { ...DAY, year: 'numeric' });
  return ago === 0 ? [tr('Today'), full] : ago === 1 ? [tr('Yesterday'), full] : [full, ''];
}

export function historyPart(list) {
  let q = '', at = 0, day = '', busy = false, round = 0;
  const date = h('input', { type: 'date', tabIndex: -1, 'aria-hidden': true, max: new Date().toLocaleDateString('sv'), onchange: () => { until.lastChild.textContent = date.value ? tr('Before {0}', new Date(`${date.value}T00:00`).toLocaleDateString(LOCALE)) : tr('Pick a date'); more(true); } });
  const until = h('button', { class: 'btn', title: tr('Show pages from a date and earlier'), onclick: () => date.showPicker() }, date, h('span', {}, tr('Pick a date')));
  // Tabs open or just closed come first: that is where a lost page usually is.
  const near = () => {
    const k = plain(q), hit = t => t.panes.some(p => isWeb(p.url) && plain(`${title(p)} ${p.url}`).includes(k)), row = (t, run, tail) => h('button', { class: 'li', title: paneOf(t).url, onclick: run }, fav(paneOf(t).url), h('span', { class: 'm' }, title(paneOf(t)) || paneOf(t).url), h('small', {}, tail));
    const open = k ? S.tabs.filter(t => (t.ws !== PRIV || secret()) && hit(t)).slice(0, 8) : [], shut = closed.filter(c => hit(c.t)).slice(k ? -8 : -4).reverse();
    return date.value ? [] : [open.length && h('h2', {}, tr('Open now')), ...open.map(t => row(t, () => activate(t), tr('Go to tab'))), shut.length && h('h2', {}, tr('Recently closed')), ...shut.map(c => row(c.t, () => reopen(c), tr('Reopen')))].filter(Boolean);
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
    if (!at && !list.children.length) list.append(q || date.value ? empty('search', tr('No pages match'), tr('Try fewer letters, or pick another date.')) : empty('clock', tr('No pages yet'), tr('Pages you open will be listed here, day by day.')));
    for (const r of rows) {
      const [d, full] = dayName(new Date(r.last * 1000));
      if (d !== day) list.append(h('h2', {}, day = d, full ? h('small', {}, full) : null));
      const li = h('div', { class: 'li' }, fav(r.url), h('button', { class: 'm', title: r.url, onclick: v => openTab(r.url, { back: v.ctrlKey }) }, r.title || r.url), h('small', { class: 'cutoff' }, hostOf(r.url)), h('time', { class: 'num' }, when(r.last)), ib('x', tr('Remove from history'), () => { post('histdel', { url: r.url }); li.remove(); }));
      list.append(li);
    }
    busy = rows.length < 80;
  };
  more(true);
  return { hint: tr('Search tabs and history'), find: k => { q = k; more(true); }, scroll: d => d.scrollTop + d.clientHeight > d.scrollHeight - 500 && more(), stop: () => { round++; },
    acts: [until, h('button', { class: 'btn', onclick: v => menu([{ text: tr("Delete all history, this can't be undone"), icon: 'x', warn: true, run: async () => { await ask('histdel', { all: true }); more(true); } }], v.currentTarget) }, tr('Clear history'))] };
}

/** The library's part: files on their way first, then every file of the past under its day. */
export function downloadsPart(e) {
  const nowEl = h('div', { class: 'nowdl' }), old = h('div'), sync = rowsIn(nowEl);
  let q = '', rows = [], n = -1;
  e.append(nowEl, old);
  const file = r => h('div', { class: 'li tall' }, sheet(r.path), h('button', { class: 'm', title: r.path, onclick: () => openFile(r.path) }, nameOf(r.path)), h('small', {}, size(r.size)), h('time', { class: 'num' }, when(r.at)), ib('folder', tr('Show in folder'), () => openFile(r.path, true)), ib('x', tr('Take off the list'), async () => { await ask('dlsdel', { path: r.path }); load(); }));
  const draw = () => {
    const l = q ? rows.filter(r => plain(nameOf(r.path)).includes(plain(q))) : rows; let day = '';
    old.replaceChildren(...(l.length ? l.flatMap(r => { const [d, full] = dayName(new Date(r.at * 1000)), head = d !== day; day = d; return [head && h('h2', {}, d, full ? h('small', {}, full) : null), file(r)].filter(Boolean); })
      : q ? [empty('search', tr('No files match'), tr('Search by file name or by type, such as pdf or zip.'))] : running().length ? [] : [empty('down', tr('No files yet'), tr('Files you download will be here. An unfinished download can be paused and resumed.'))]));
  };
  const load = async () => { rows = await past(); draw(); };
  const tell = () => { sync(running().reverse()); const done = [...dls.values()].filter(d => d.state === 2).length; if (done !== n) { n = done; load(); } };
  const off = onDown(tell);
  tell();
  return { hint: tr('Search downloads'), find: k => { q = k; draw(); }, stop: off,
    acts: [h('button', { class: 'btn', onclick: openFolder }, tr('Open downloads folder')), h('button', { class: 'btn', onclick: v => menu([{ text: tr("Clear the whole list, the files stay"), icon: 'x', warn: true, run: async () => { await ask('dlsdel'); for (const [k, d] of dls) if (d.state === 2) dls.delete(k); await load(); drawBar(); } }], v.currentTarget) }, tr('Clear the list'))] };
}
