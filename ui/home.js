// The home page. Each workspace mode has its own: a quiet search over the clouds, an AI board, or what to watch.
import { tr, LOCALE } from './words.js';
import { sky, moodNow } from './sky.js';
import { mode as modeNow, $, h, empty, ask, save, set, info, S, cur, paneOf, isWeb, hostOf, fav, icon, ib, go, openTab, omni, menu, float, form, toast, redraw, dark, oled, openPage } from './app.js';
import { boardView } from './board.js';

const DEFAULTS = { clock: true, tray: true, back: 'day' };
export const homeSet = () => ({ ...DEFAULTS, ...set.home });
export const BACKS = [['day', tr('Follow theme')], ['dawn', tr('Sunrise')], ['dusk', tr('Sunset')], ['night', tr('Night')], ['auto', tr('Follow the clock')], ['plain', tr('Plain')], ['photo', tr('My picture')]];
export async function setBack(k) {
  if (k === 'photo') { const got = await ask('wall').catch(e => (toast(String(e)), null)); if (got) info.wall = Date.now(); else if (!info.wall) return false; }
  set.home = { ...homeSet(), back: k };
  save('settings');
  return true;
}

/** What the sky shows now: a mood, `photo` or `plain`. */
export function moodOf() {
  const b = homeSet().back, back = b === 'photo' && !info.wall ? 'day' : b;
  return back === 'auto' ? moodNow() : back === 'day' && oled() ? 'plain' : back === 'day' && dark() ? 'night' : back;
}

export function homePage(e, p) {
  const mode = modeNow();
  if (mode === 'lab' || mode === 'study') { e.classList.replace('start', 'desk'); const b = h('div', { class: 'doc' }); e.append(b); e.stop = boardView(b, p); return; }
  if (mode === 'cinema') { e.classList.replace('start', 'cine'); return cinema(e, p); }

  const o = homeSet(), stops = [], mood = moodOf();
  e.classList.add(mood);
  if (mood === 'photo') e.append(h('img', { class: 'wall', src: `wall?${info.wall}`, alt: '' }));
  else if (mood !== 'plain') { const c = h('canvas'); e.append(c); stops.push(sky(c, mood)); }

  const deck = h('div', { class: 'deck' }), find = finder(tr('Search or enter an address'));
  e.append(h('div', { class: 'hold' }, deck), ib('gear', tr('Customise home'), b => homePanel(b.currentTarget), 'tune'));
  if (o.clock) {
    const time = h('div', { class: 'time num' }), date = h('div', { class: 'date' });
    deck.append(h('div', { class: 'now' }, time, date));
    const tick = () => { const d = new Date(); time.textContent = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' }); date.textContent = d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }); };
    tick();
    const id = setInterval(tick, 5000);
    stops.push(() => clearInterval(id));
  }
  deck.append(find);
  if (o.tray) { const tray = h('div', { class: 'tray' }); deck.append(tray); places(tray, p); }
  e.stop = () => stops.forEach(f => f());
}

/** The home search field. Typing hands over to the address panel, which opens exactly on top of it. */
function finder(hint) {
  const input = h('input', { placeholder: hint, 'aria-label': hint, spellcheck: false, autocomplete: 'off' }), find = h('label', { class: 'find' }, icon('search'), input);
  input.oninput = () => { const t = input.value; if (!t.trim()) return; input.value = ''; omni(t, false, find.getBoundingClientRect()); };
  input.onkeydown = v => { if (v.key === 'ArrowDown') omni('', false, find.getBoundingClientRect()); };
  return find;
}

export async function places(tray, p) {
  let list = set.tiles;
  if (!list) {
    const top = await ask('hist', { q: '', best: true, n: 60 }), seen = new Set();
    list = [...S.tabs.filter(t => t.pin).map(paneOf).filter(x => isWeb(x.url)), ...top].filter(v => { const k = hostOf(v.url); return k && !seen.has(k) && seen.add(k); }).slice(0, 7).map(v => ({ url: new URL(v.url).origin, name: nameOf(v.url) }));
  }
  const keep = l => { set.tiles = l; save('settings'); places(tray, p); };
  const edit = t => form(t ? tr('Edit shortcut') : tr('Add shortcut'), [{ k: 'url', label: tr('Address'), val: t?.url, hint: 'https://github.com' }, { k: 'name', label: tr('Name'), val: t?.name, hint: tr('Leave empty to name it automatically') }], tr('Save'), v => {
    const url = /^[a-z]+:/i.test(v.url) ? v.url : `https://${v.url}`;
    if (!v.url || !URL.canParse(url)) return tr("This address isn't valid");
    const n = { url, name: v.name || nameOf(url) };
    keep(t ? list.map(x => x === t ? n : x) : [...list, n]);
  });
  let held = null;
  const tile = t => h('button', { class: 'tile', title: t.url, draggable: true, onclick: v => v.ctrlKey ? openTab(t.url, { back: true }) : go(p, t.url), onauxclick: v => v.button === 1 && openTab(t.url, { back: true }),
    ondragstart: v => { held = t; v.dataTransfer.setData('ship/tile', t.url); }, ondragover: v => held && v.preventDefault(), ondrop: v => { if (!held) return; v.preventDefault(); v.stopPropagation(); const l = list.filter(x => x !== held); l.splice(list.indexOf(t), 0, held); keep(l); },
    oncontextmenu: v => { v.preventDefault(); menu([{ text: tr('Open in a pane beside'), icon: 'split', run: () => openTab(t.url, { beside: true }) }, { text: tr('Edit'), icon: 'edit', run: () => edit(t) }, { text: tr('Remove from home'), icon: 'x', warn: true, run: () => keep(list.filter(x => x !== t)) }], v); } }, fav(t.url), h('span', {}, t.name));
  tray.replaceChildren(...list.map(tile), h('button', { class: 'tile more', title: tr('Add shortcut'), onclick: () => edit() }, h('span', { class: 'fav' }, icon('plus')), h('span', {}, tr('Add'))));
}
const nameOf = u => { if (/^[\d.:[\]]+$|^localhost/.test(hostOf(u))) return hostOf(u); const k = hostOf(u).split('.');
  // On hosts shared by many sites the first word is the name: sipium.vercel.app, mail.google.com.
  if (k.length > 2 && /(^|\.)(vercel\.app|netlify\.app|github\.io|pages\.dev|web\.app|google\.com)$/.test(hostOf(u))) return k[0] === 'mail' ? 'Gmail' : k[0][0].toUpperCase() + k[0].slice(1); const n = k.length > 2 && k.at(-2).length <= 3 ? k.at(-3) : k.at(-2) ?? k[0]; return n ? n[0].toUpperCase() + n.slice(1) : u; };

/** Cinema home: the last video fills the top, the others wait below it. */
async function cinema(e, p) {
  const q = h('input', { placeholder: tr('Search YouTube'), 'aria-label': tr('Search YouTube'), spellcheck: false });
  q.onkeydown = v => { if (v.key === 'Enter' && !v.isComposing && q.value.trim()) go(p, `https://www.youtube.com/results?search_query=${encodeURIComponent(q.value.trim())}`); };
  const tray = h('div', { class: 'tray' }), shelf = h('div', { class: 'shelf' }), top = h('div', { class: 'feature' });
  e.append(h('div', { class: 'doc' }, h('div', { class: 'row wrap reel' }, h('label', { class: 'find' }, icon('search'), q), tray), top, shelf));
  places(tray, p);
  const seen = new Set(), id = u => { try { const x = new URL(u); return x.pathname === '/watch' ? x.searchParams.get('v') : null; } catch { return null; } };
  const vids = (await ask('hist', { q: 'youtube.com/watch', n: 200 })).map(r => ({ ...r, v: id(r.url) })).filter(r => r.v && !seen.has(r.v) && seen.add(r.v)).slice(0, 13);
  const name = r => (r.title || 'Video YouTube').replace(/^\(\d+\) /, '').replace(/ - YouTube$/, ''), pic = (v, n) => `https://i.ytimg.com/vi/${v}/${n}.jpg`;
  const open = r => v => v.ctrlKey ? openTab(r.url, { back: true }) : go(p, r.url);
  if (!vids.length) return top.replaceWith(empty('play', tr('The cinema is empty'), tr('Videos you watch on YouTube will be here to watch again.'), h('button', { class: 'btn go', onclick: () => go(p, 'https://www.youtube.com/') }, tr('Open YouTube'))));
  const [a, ...rest] = vids, big = h('img', { src: pic(a.v, 'maxresdefault'), alt: '' });
  big.onload = () => { if (big.naturalWidth <= 120) big.src = pic(a.v, 'hqdefault'); };
  top.append(h('button', { class: 'lead', title: name(a), onclick: open(a) }, big, h('span', {}, h('small', {}, tr('Watch again')), h('b', {}, name(a)))));
  shelf.append(...rest.map(r => h('button', { class: 'clip', title: name(r), onclick: open(r) }, h('img', { src: pic(r.v, 'mqdefault'), alt: '', loading: 'lazy' }), h('span', {}, name(r)))));
}

/** Quick choices for the home page, from its own corner or from a command. */
export function homePanel(at) {
  if (modeNow() !== 'web') { if (cur().panes[0].url !== 'ship:start') openPage('settings'); else toast(tr("Click the space's name to change the kind of home page")); return; }
  const flip = (k, name) => h('label', { class: 'opt' }, h('div', {}, name), h('input', { type: 'checkbox', class: 'sw', checked: homeSet()[k], onchange: v => { set.home = { ...homeSet(), [k]: v.target.checked }; save('settings'); redraw(); } }));
  float(h('div', { class: 'glass panel' }, h('h3', {}, tr('Home')), flip('clock', tr('Clock')), flip('tray', tr('Shortcuts#home')),
    h('div', { class: 'swabs' }, BACKS.map(([k, n]) => h('button', { class: `swab ${k}`, title: n, 'aria-label': n, 'aria-pressed': homeSet().back === k, onclick: async b => { const e = b.currentTarget; if (await setBack(k)) { redraw(); [...e.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === e)); } } }, h('i'), n)))), at ?? $('#bar .right'));
}
