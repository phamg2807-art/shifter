// What the home page can hold. Every part has a name, an icon, what draws it, and maybe a button beside its name.
import { tr, LOCALE } from './words.js';
import { h, ask, save, set, S, cur, isWeb, hostOf, fav, icon, ib, go, openTab, form, toast, openPage, allMarks, has, uid, menu } from './app.js';
import { W } from './board.js';
import { weather } from './weather.js';
import { places, homeSet, finder } from './home.js';
import { player, media } from './songs.js';
import { pickMedia } from './studio.js';

const keep = o => { set.home = { ...homeSet(), ...o }; save('settings'); };
const more = (t, run) => h('button', { onclick: run }, t), soft = t => h('p', { class: 'soft' }, t);
const hello = t => t < 5 ? tr('Good night') : t < 12 ? tr('Good morning') : t < 18 ? tr('Good afternoon') : tr('Good evening');
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Redraws a part from inside, and again whenever its clock ticks. */
const beat = (ms, f) => { f(); const id = setInterval(f, ms); return () => clearInterval(id); };

function clock(e) {
  const time = h('div', { class: 'time num' }), date = h('div', { class: 'date' });
  e.append(h('div', { class: 'now' }, time, date));
  return beat(1000, () => {
    const d = new Date(), o = homeSet(), t = d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: o.secs ? '2-digit' : undefined, hour12: !!o.h12 }), day = tr('{0}. It is {1}.', o.name ? `${hello(d.getHours())}, ${o.name}` : hello(d.getHours()), d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }));
    if (time.textContent !== t) time.textContent = t;
    if (date.textContent !== day) date.textContent = day;
  });
}
/** The last pages of different sites that are not open now. */
async function recent(e, p) {
  const seen = new Set(S.tabs.flatMap(t => t.panes.map(x => x.url))), sites = new Set();
  const l = (await ask('hist', { q: '', n: 80 })).filter(r => { const k = hostOf(r.url); return r.title && !seen.has(r.url) && !sites.has(k) && sites.add(k); }).slice(0, 5);
  e.replaceChildren(h('div', {}, l.length ? l.map(r => link(r.url, r.title.replace(/^\(\d+\) /, ''), p)) : soft(tr('Pages you visit will be here to return to.'))));
}
const link = (url, name, p) => h('button', { class: 'li', title: url, onclick: v => v.ctrlKey ? openTab(url, { back: true }) : go(p, url) }, fav(url), h('span', { class: 'm' }, name));

function calendar(e) {
  const now = new Date(); let at = new Date(now.getFullYear(), now.getMonth(), 1);
  const draw = () => {
    const days = new Date(at.getFullYear(), at.getMonth() + 1, 0).getDate(), pad = (at.getDay() + 6) % 7, today = iso(new Date()), marks = new Set((set.home?.dates ?? []).map(x => x.on));
    const names = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(LOCALE, { weekday: 'narrow' }));
    e.replaceChildren(h('div', { class: 'row calhead' }, h('b', { class: 'grow' }, at.toLocaleDateString(LOCALE, { month: 'long', year: 'numeric' })), ib('back', tr('Month before'), () => turn(-1)), ib('fwd', tr('Next month'), () => turn(1))),
      h('div', { class: 'cal num' }, names.map(n => h('small', {}, n)), Array.from({ length: pad }, () => h('i')), Array.from({ length: days }, (_, i) => { const k = iso(new Date(at.getFullYear(), at.getMonth(), i + 1)); return h('span', { class: `${k === today ? 'today' : ''}${marks.has(k) ? ' marked' : ''}` }, i + 1); })));
  };
  const turn = d => { at = new Date(at.getFullYear(), at.getMonth() + d, 1); draw(); };
  let day = iso(now); draw();
  return beat(30000, () => { if (day !== (day = iso(new Date()))) draw(); });
}

function countdown(e, p, again) {
  const l = (homeSet().dates ?? []).map(x => ({ ...x, n: Math.round((new Date(`${x.on}T00:00`) - new Date(`${iso(new Date())}T00:00`)) / 864e5) })).sort((a, b) => a.n - b.n);
  e.append(...l.length ? l.map(x => h('div', { class: 'li' }, h('b', { class: 'num daysleft' }, Math.abs(x.n)), h('span', { class: 'm' }, x.name, h('small', {}, x.n > 0 ? tr('days left') : x.n ? tr('days ago') : tr('today'))), ib('x', tr('Remove {0}', x.name), () => { keep({ dates: homeSet().dates.filter(y => y.id !== x.id) }); again(); }))) : [soft(tr('Count the days to a birthday, a trip, a release.'))]);
}
const addDate = (_, again) => form(tr('Countdown'), [{ k: 'name', label: tr('What') }, { k: 'on', label: tr('Date'), type: 'date' }], tr('Save'), v => { if (!v.name || !v.on) return tr('A name and a date are needed'); keep({ dates: [...homeSet().dates ?? [], { id: uid(), ...v }] }); again(); });

const ZONES = ['Asia/Ho_Chi_Minh', 'Europe/London', 'America/New_York'], city = z => z.split('/').at(-1).replaceAll('_', ' ').replace('Saigon', 'Ho Chi Minh');
function world(e, p, again) {
  const l = homeSet().zones ?? ZONES, rows = l.map(z => {
    const t = h('b', { class: 'num' }), d = h('small', {});
    return { z, t, d, e: h('div', { class: 'li' }, h('span', { class: 'm' }, city(z), d), t, ib('x', tr('Remove {0}', city(z)), () => { keep({ zones: l.filter(x => x !== z) }); again(); })) };
  });
  e.append(...rows.length ? rows.map(r => r.e) : [soft(tr('Add a city to see its time.'))]);
  return beat(5000, () => { const now = new Date(); for (const r of rows) { r.t.textContent = now.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', hour12: !!homeSet().h12, timeZone: r.z }); r.d.textContent = now.toLocaleDateString(LOCALE, { weekday: 'short', timeZone: r.z }); } });
}
const addZone = (_, again) => form(tr('World clock'), [{ k: 'z', label: tr('City'), val: 'Asia/Tokyo', opts: Intl.supportedValuesOf('timeZone').filter(z => z.includes('/')).map(z => [z, `${city(z)} (${z.split('/')[0]})`]).sort((a, b) => a[1].localeCompare(b[1])) }], tr('Add'), v => { keep({ zones: [...new Set([...homeSet().zones ?? ZONES, v.z])] }); again(); });

function pad(e) { e.append(h('textarea', { class: 'pad', value: homeSet().pad ?? '', placeholder: tr('Write anything. It stays here.'), 'aria-label': tr('Scratch pad'), spellcheck: false, oninput: v => keep({ pad: v.target.value }) })); }
function picture(e, p, again) {
  const f = homeSet().pic;
  e.append(f ? (f.film ? h('video', { class: 'pic', src: media(f.f), muted: true, loop: true, autoplay: true, playsInline: true }) : h('img', { class: 'pic', src: media(f.f), alt: f.name ?? '' })) : h('button', { class: 'btn', style: 'justify-self:start', onclick: () => newPic(null, again) }, tr('Choose a picture')));
}
const newPic = async (_, again) => { const f = await pickMedia(); if (f) { keep({ pic: f }); again(); } };

/** A week of small promises: tap a day that was kept. */
function habits(e, p, again) {
  const l = homeSet().habits ?? [], week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
  e.append(...l.length ? l.map(x => h('div', { class: 'li habit' }, h('span', { class: 'm' }, x.name), h('span', { class: 'row' }, week.map(d => { const k = iso(d); return h('button', { class: 'day', title: d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' }), 'aria-label': `${x.name}, ${k}`, 'aria-pressed': x.on.includes(k), onclick: b => { const on = !x.on.includes(k); x.on = on ? [...x.on, k].slice(-60) : x.on.filter(y => y !== k); b.currentTarget.setAttribute('aria-pressed', on); keep({ habits: l }); } }); })), ib('x', tr('Remove {0}', x.name), () => { keep({ habits: l.filter(y => y !== x) }); again(); }))) : [soft(tr('Drink water, read, move. Tap a day when you did it.'))]);
}
const addHabit = (_, again) => form(tr('New habit'), [{ k: 'name', label: tr('Name') }], tr('Add'), v => { if (!v.name) return tr('Give it a name'); keep({ habits: [...homeSet().habits ?? [], { name: v.name, on: [] }] }); again(); });

function marks(e, p) { const l = allMarks().slice(0, 7); e.append(...l.length ? l.map(m => link(m.url, m.title || hostOf(m.url), p)) : [soft(tr('Press Ctrl+D on a page to keep it here.'))]); }
function tabs(e, p) {
  const l = S.tabs.filter(t => t.ws === S.cur && t !== cur() && t.panes.some(x => isWeb(x.url))).slice(0, 7);
  e.append(...l.length ? l.map(t => { const x = t.panes.find(x => isWeb(x.url)); return h('button', { class: 'li', onclick: () => import('./app.js').then(a => a.activate(t)) }, fav(x.url), h('span', { class: 'm' }, x.title || hostOf(x.url))); }) : [soft(tr('No other tabs are open.'))]);
}

const lab = () => has('lab'), study = () => has('study'), of = (k, most, need) => [W[k][0], W[k][1], (e, p) => W[k][2](e, p, most), () => W[k][3]?.(), { on: W[k][4], need }];
/** name, icon, draw(body, pane, again), side(again), { bare: no plate under it, stay: cannot be taken off, on: redrawn when this changes, need } */
let made;
export const partsOf = () => made ??= {
  clock: [tr('Clock'), 'clock', clock, null, { bare: true }],
  find: [tr('Search'), 'search', e => { e.append(finder(tr('Search or enter an address'))); }, null, { bare: true, stay: true }],
  tray: [tr('Shortcuts#home'), 'star', (e, p) => { const t = h('div', { class: 'tray' }); e.append(t); places(t, p); }],
  recent: [tr('Pick up where you left off'), 'reopen', recent, () => more(tr('History'), () => openPage('history'))],
  weather: [tr('Weather'), 'sun', weather, () => weather.side()],
  tasks: of('tasks', 5),
  notes: of('notes', 4),
  music: [tr('Music'), 'sound', player],
  calendar: [tr('Calendar'), 'grid', calendar],
  count: [tr('Countdown'), 'bolt', countdown, again => more(tr('Add'), () => addDate(null, again))],
  world: [tr('World clock'), 'globe', world, again => more(tr('Add'), () => addZone(null, again))],
  habits: [tr('Habits'), 'check', habits, again => more(tr('Add'), () => addHabit(null, again))],
  pad: [tr('Scratch pad'), 'edit', pad],
  picture: [tr('Picture'), 'crop', picture, again => homeSet().pic && more(tr('Change#it'), () => newPic(null, again))],
  marks: [tr('Bookmarks'), 'book', marks, () => more(tr('See all'), () => openPage('marks'))],
  tabs: [tr('Open tabs'), 'copy', tabs],
  sets: of('sets'),
  meters: of('meters'),
  ask: of('ask', 0, lab),
  sites: of('sites', 0, lab),
  autos: of('autos', 0, lab),
  focus: of('focus', 0, study),
  cards: of('cards', 0, study),
  days: of('days', 0, study),
};
export const known = k => { const x = partsOf()[k]; return !!x && (!x[4]?.need || x[4].need()); };
