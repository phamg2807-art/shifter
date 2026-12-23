// Bookmarks as tabs along the bottom edge. The one that is open grows out of the sheet, as the open tab does at the side.
import { tr } from './words.js';
import { $, h, hostOf, isWeb } from './base.js';
import { S, store, set, save, cur, curPane, exam, intro, secret, allMarks } from './state.js';
import { icon } from './icons.js';
import { fav, iconRev } from './skin.js';
import { openTab, activate, openPage } from './tabs.js';
import { menu, toast, closeLayer } from './float.js';
import { layout } from './hull.js';
import { drawBar } from './bar.js';

const ROOM = 32, MOST = 60;
/** The height the strip takes from the sheet, which is none without bookmarks. */
export const stripH = () => set.strip !== false && store.marks?.length && !exam.on && !intro() && !secret() ? ROOM : 0;
/** An address without what sites like to change by themselves. */
const key = u => u.replace(/#.*$/, '').replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const nameOf = m => m.title || hostOf(m.url ?? '') || tr('Untitled');

function go(m, back) {
  const t = S.tabs.find(t => t.ws === S.cur && t.panes.some(p => key(p.url) === key(m.url)));
  if (t && !back) { t.focus = t.panes.findIndex(p => key(p.url) === key(m.url)); return activate(t); }
  openTab(m.url, { back });
}
const items = l => l.length ? l.flatMap(m => m.kids ? allMarks(m.kids).map(x => ({ x, of: m.title })) : [{ x: m }]).slice(0, MOST).map(({ x, of }) => h('button', { role: 'menuitem', title: x.url, onclick: v => { closeLayer(); go(x, v.ctrlKey); } }, fav(x.url), h('span', { class: 'cutoff' }, nameOf(x)), of ? h('span', { class: 'k' }, of) : null)) : [h('p', { class: 'soft' }, tr('This folder is empty'))];
const list = (l, at) => menu(items(l), at).classList.add('stripmenu');
export function showStrip(on) { set.strip = on; save('settings'); drawStrip(); layout(); }

const redo = () => { save('marks'); drawBar(); layout(); };
function edit(v, m) {
  v.preventDefault();
  menu([...m.kids ? [] : [{ text: tr('Open in a new tab'), icon: 'plus', run: () => openTab(m.url) }, { text: tr('Open beside'), icon: 'split', run: () => openTab(m.url, { beside: true }) }, '-'],
    { text: tr('Edit bookmarks'), icon: 'book', run: () => openPage('marks') },
    { text: tr('Delete'), icon: 'x', warn: true, run: () => { const was = store.marks, cut = l => l.filter(x => x !== m).map(x => x.kids ? { ...x, kids: cut(x.kids) } : x); store.marks = cut(was); redo(); toast(tr('Deleted {0}', nameOf(m)), tr('Undo'), () => { store.marks = was; redo(); }); } },
    '-', { text: tr('Hide the bookmark tabs'), icon: 'x', run: () => { showStrip(false); toast(tr('Bookmark tabs are hidden. Settings, Startup and tabs brings them back.')); } }], v);
}

let drawn = '';
export function drawStrip() {
  const e = $('#strip'), l = store.marks ?? [], on = !!stripH();
  e.hidden = !on;
  if (!on) return void (drawn = '');
  const now = JSON.stringify(l.slice(0, MOST).map(m => [m, iconRev.get(hostOf(m.url ?? ''))])), here = cur()?.panes.length === 1 && isWeb(curPane().url) ? key(curPane().url) : '';
  if (now !== drawn) {
    drawn = now;
    const more = h('button', { class: 'mk more', 'aria-label': tr('More bookmarks'), title: tr('More bookmarks'), 'aria-haspopup': 'menu', onclick: v => { const top = e.firstChild.offsetTop, k = [...e.querySelectorAll('.mk:not(.more)')].filter(b => b.offsetTop > top + 4).length; list(l.slice(l.slice(0, MOST).length - k), v.currentTarget); } }, icon('chev'));
    e.replaceChildren(h('div', { class: 'mks' }, l.slice(0, MOST).map(m => {
      const b = h('button', { class: 'mk', title: m.kids ? nameOf(m) : `${nameOf(m)}\n${m.url}`, onclick: v => m.kids ? list(m.kids, b) : go(m, v.ctrlKey), onauxclick: v => { if (v.button === 1 && !m.kids) go(m, true); }, oncontextmenu: v => edit(v, m) }, m.kids ? icon('folder') : fav(m.url), h('span', { class: 'cutoff' }, nameOf(m)));
      if (m.kids) b.setAttribute('aria-haspopup', 'menu');
      b.url = m.kids ? '' : key(m.url);
      return b;
    })), more);
  }
  const box = e.firstChild; let found = false;
  for (const b of box.children) { const is = !found && !!here && b.url === here; found ||= is; b.classList.toggle('open', is); is ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }
  // What does not fit wraps out of sight and is found under the last button.
  e.lastChild.hidden = box.scrollHeight <= box.clientHeight + 4 && l.length <= MOST;
}
/** Where the open bookmark stands, or nothing when it is not in sight. */
export function stripAt() {
  const b = $('#strip .mk.open');
  if (!b || $('#strip').hidden || b.offsetTop > b.parentNode.firstChild.offsetTop + 4) return null;
  return { x: b.offsetLeft, w: b.offsetWidth };
}
