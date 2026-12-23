// The home page. Each workspace mode has its own: the user's own page under the clouds, an AI board, or what to watch.
import { tr } from './words.js';
import { sky, moodNow, MOODS } from './sky.js';
import { mode as modeNow, $, h, empty, ask, save, set, info, S, cur, paneOf, isWeb, hostOf, fav, icon, ib, go, openTab, omni, menu, form, toast, dark, oled, openPage, lite, pace, skin, leave, reopen, intro, closeLayer, redraw } from './app.js';
import { boardView } from './board.js';
import { watch } from './lab.js';
import { partsOf, known } from './widgets.js';
import { media, atHomeNow, music, playPause, playing, addSongs } from './songs.js';
import { town } from './weather.js';
import { skyFrom, pale, isHex } from './hue.js';
import { studio, pickMedia } from './studio.js';

export const COLS = { left: ['tray', 'recent'], mid: ['clock', 'find'], right: ['weather', 'tasks', 'notes'] };
const DEFAULTS = { back: 'day', sky: ['#3a6fd8', '#ffd9c2'], dim: 0, letters: 'auto' };
/** Where each part stands, with whatever an older version or another machine left there put right. */
export function colsOf(o) {
  let c = o.cols;
  if (!c) { const on = o.parts ?? ['weather', 'tasks', 'recent', 'notes']; c = { left: COLS.left.filter(k => k === 'tray' ? o.tray !== false : on.includes(k)), mid: COLS.mid.filter(k => k !== 'clock' || o.clock !== false), right: COLS.right.filter(k => on.includes(k)) }; }
  const seen = new Set(), out = {};
  for (const k in COLS) out[k] = (Array.isArray(c[k]) ? c[k] : []).filter(x => known(x) && !seen.has(x) && seen.add(x));
  if (!seen.has('find')) out.mid.push('find');
  return out;
}
export const homeSet = () => { const o = { ...DEFAULTS, ...set.home }; return { ...o, cols: colsOf(o) }; };
export const keepHome = o => { set.home = { ...homeSet(), ...o }; save('settings'); };
export const BACKS = [['day', tr('Follow theme')], ['dawn', tr('Sunrise')], ['dusk', tr('Sunset')], ['night', tr('Night')], ['auto', tr('Follow the clock')], ['own', tr('My colours')], ['photo', tr('My picture or video')], ['plain', tr('Plain')]];
export async function setBack(k, fresh) {
  const o = homeSet();
  if (k === 'photo' && (fresh || !o.wall && !info.wall)) { const wall = await pickMedia(); if (!wall) return false; o.wall = wall; }
  keepHome({ back: k, wall: o.wall });
  refresh();
  return true;
}

// One sky waits for the next home page instead of being painted anew, so coming back to the tab shows it at once.
let spare = null, last = {};
function heaven(e, mood) {
  const key = [mood, lite(), set.motion].join();
  if (spare && spare.key !== key) drop();
  const s = spare ?? { key, mood, c: h('canvas') };
  spare = null; clearTimeout(s.t);
  if (last[mood]) e.style.background = `center/100% 100% url(${last[mood]})`;
  e.append(s.c);
  if (!s.stop) { s.stop = sky(s.c, mood); s.c.addEventListener('webglcontextlost', () => { if (spare === s) spare = null; }); }
  return () => { if (spare) return s.stop(); spare = s; s.t = setTimeout(drop, 300000); };
}
/** After five minutes away the memory goes back; a small picture of the sky stays, to begin from. */
function drop() {
  const s = spare; spare = null;
  if (!s) return;
  clearTimeout(s.t);
  if (s.c.classList.contains('lit')) { const c = h('canvas', { width: 960, height: 540 }); c.getContext('2d').drawImage(s.c, 0, 0, 960, 540); last = { [s.mood]: c.toDataURL('image/jpeg', .86) }; }
  s.stop();
}
const met = new Set(); // panes whose home page has made its entrance

/** What the sky shows now: a mood, `own` colours, `photo` or `plain`. */
export function moodOf() {
  const o = homeSet(), b = o.back, back = b === 'photo' && !o.wall && !info.wall ? 'day' : b;
  if (back === 'own') MOODS.own = skyFrom(o.sky.every(isHex) ? o.sky : DEFAULTS.sky);
  return back === 'auto' ? moodNow() : back === 'day' && oled() ? 'plain' : back === 'day' && dark() ? 'night' : back;
}
/** Whether letters on the open sky are dark. */
export const inkOn = (o = homeSet(), mood = moodOf()) => mood === 'plain' ? !dark() : o.letters === 'dark' || o.letters !== 'light' && mood === 'own' && pale(o.sky[0]);
/** The user's picture or film. A film rests while nobody can see it. */
export function wallEl() {
  const w = homeSet().wall;
  if (!w?.film) return h('img', { class: 'wall', src: w ? media(w.f) : `wall?${info.wall}`, alt: '' });
  const v = h('video', { class: 'wall', src: media(w.f), muted: true, loop: true, playsInline: true, disablePictureInPicture: true, preload: 'auto' });
  const still = () => lite() || set.motion === 'off' || info.front === false || document.hidden;
  const mind = () => { if (!v.isConnected) return; if (still() ? !v.paused : v.paused) still() ? v.pause() : v.play().catch(() => {}); };
  // The first picture of the film shows even when it never plays.
  v.onloadeddata = mind; v.onerror = () => toast(tr("This video can't be played here. MP4 (H.264, AV1) and WebM work best."));
  const id = setInterval(mind, 1000);
  v.rest = () => { v.pause(); }; v.end = () => { clearInterval(id); v.removeAttribute('src'); v.load(); };
  return v;
}

let shown = null; // the home page on screen
/** Shows a changed look or order on the open home page, without building it again. */
export const refresh = () => { shown?.ground?.(); shown?.arrange?.(); skin(); };

export function homePage(e, p) {
  const mode = modeNow();
  e.oncontextmenu = v => { if (!v.defaultPrevented && !v.target.closest('textarea,.answer')) { v.preventDefault(); homeMenu(v, e, mode === 'web'); } };
  if (mode === 'lab' || mode === 'study') { e.classList.replace('start', 'desk'); const b = h('div', { class: 'doc' }); e.append(b); e.stop = boardView(b, p); return; }
  if (mode === 'cinema') { e.classList.replace('start', 'cine'); return cinema(e, p); }
  if (met.has(p.id)) e.classList.add('again'); else met.add(p.id);

  let under = null, key = '';
  const veil = h('div', { class: 'dimmer' });
  e.append(veil);
  e.ground = () => {
    const o = homeSet(), mood = moodOf(), k = JSON.stringify([mood, mood === 'own' && o.sky, mood === 'photo' && (o.wall?.f ?? info.wall), lite(), set.motion]);
    e.classList.toggle('inky', inkOn(o, mood));
    veil.style.opacity = mood === 'photo' ? o.dim / 100 : 0;
    if (k === key) return;
    key = k;
    const old = under, box = h('div', { class: 'ground' });
    for (const c of [...BACKS.map(x => x[0]), 'photo']) e.classList.toggle(c, c === mood);
    if (mood === 'own') { e.style.setProperty('--sky1', o.sky[0]); e.style.setProperty('--sky2', o.sky[1]); }
    old?.end();
    if (mood === 'own') drop(); // the sky put aside has the colours of before
    if (mood === 'photo') { const w = wallEl(); box.append(w); under = { box, end: () => { w.end?.(); box.remove(); }, rest: () => w.rest?.() }; }
    else if (mood !== 'plain') { const end = heaven(box, mood); under = { box, end: () => { end(); box.remove(); } }; }
    else under = null;
    if (under) e.prepend(box);
  };
  e.ground();

  const cols = Object.fromEntries(Object.keys(COLS).map(k => [k, h('div', { class: `lane ${k}` })])), hold = h('div', { class: 'hold' }, Object.values(cols)), els = new Map();
  let due = 0;
  // Columns that do not fit step back instead of squeezing the search field.
  const eye = new ResizeObserver(() => { const w = hold.clientWidth; if (w) { e.classList.toggle('two', w < 860 && w >= 640); e.classList.toggle('one', w < 640); } cancelAnimationFrame(due); due = requestAnimationFrame(() => trim()); });
  const fill = k => {
    const x = els.get(k), [, , draw, side] = partsOf()[k], again = () => fill(k);
    x.stop?.(); x.body.replaceChildren(); x.stop = null; x.body.removeAttribute('title');
    const stop = draw(x.body, p, again); if (typeof stop === 'function') x.stop = stop;
    x.side?.replaceChildren(...[side?.(again)].flat().filter(Boolean));
  };
  const make = k => {
    const [name, ic, , , o = {}] = partsOf()[k], body = h('div', { class: 'bodyx' }), side = o.bare ? null : h('span', { class: 'side' });
    const el = h('section', { class: `wg wg-${k}${o.bare ? ' bare' : ''}`, 'aria-label': name }, o.bare ? null : h('h3', {}, h('span', {}, name), side), body, h('span', { class: 'grip' }, icon(ic), name, o.stay ? null : ib('x', tr('Take off the page'), () => putPart(k, null))));
    el.k = k; el.addEventListener('pointerdown', v => lift(v, el)); el.addEventListener('keydown', v => nudge(v, k));
    els.set(k, { el, body, side }); fill(k); eye.observe(el);
    return el;
  };
  /** Puts every part where the choices say, and lets those that move glide there. */
  e.arrange = () => {
    const want = homeSet().cols, all = Object.values(want).flat(), was = spots();
    for (const [k, x] of els) if (!all.includes(k)) { x.stop?.(); eye.unobserve(x.el); leave(x.el, { opacity: 0, transform: 'scale(.94)' }, 190, e); els.delete(k); }
    for (const c in cols) { want[c].forEach((k, i) => { const el = els.get(k)?.el ?? make(k); if (cols[c].children[i] !== el) cols[c].insertBefore(el, cols[c].children[i] ?? null); }); cols[c].classList.toggle('none', !want[c].length); }
    glide(was); trim();
  };
  /** A column longer than the page scrolls by itself and fades at the end that has more. */
  const trim = () => {
    if (e.classList.contains('moving')) return;
    for (const lane of Object.values(cols)) {
      if (!lane.clientWidth) continue;
      const l = [...lane.children].filter(x => x.k), css = getComputedStyle(lane), need = l.reduce((n, x) => n + x.offsetHeight, 0) + parseFloat(css.rowGap) * (l.length - 1) + parseFloat(css.paddingTop) + parseFloat(css.paddingBottom);
      lane.classList.toggle('long', need > parseFloat(css.maxHeight) + 1);
      fade(lane);
    }
  };
  const fade = lane => { lane.style.setProperty('--a', `${Math.min(28, lane.scrollTop)}px`); lane.style.setProperty('--b', `${Math.max(0, Math.min(28, lane.scrollHeight - lane.clientHeight - lane.scrollTop))}px`); };
  for (const lane of Object.values(cols)) lane.addEventListener('scroll', () => fade(lane), { passive: true });
  e.trim = trim;
  const spots = () => new Map([...els.values()].map(x => [x.el, x.el.getBoundingClientRect()]));
  const glide = (was, but) => { if (pace(300)) for (const [el, a] of was) { if (el === but || !el.isConnected || !a.width) continue; const b = el.getBoundingClientRect(), x = a.x - b.x, y = a.y - b.y; if (Math.abs(x) + Math.abs(y) > 1) el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: pace(300), easing: 'cubic-bezier(.2,.85,.2,1)' }); } };

  /** Picks a part up: by its name at any time, anywhere on it while the page is being arranged. */
  function lift(v, el) {
    const free = e.classList.contains('arranging');
    if (v.button || v.target.closest('button,a,select') || !free && !v.target.closest('h3')) return;
    if (free) v.preventDefault();
    const x0 = v.clientX, y0 = v.clientY, r = el.getBoundingClientRect(), pg = e.getBoundingClientRect();
    let slot = null;
    const move = m => {
      if (!slot) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
        slot = h('div', { class: 'slot', style: `height:${r.height}px` });
        e.classList.add('moving'); el.replaceWith(slot); e.append(el); el.classList.add('held');
        el.style.cssText = `left:${r.x - pg.x}px;top:${r.y - pg.y}px;width:${r.width}px`;
      }
      el.style.translate = `${m.clientX - x0}px ${m.clientY - y0}px`;
      const to = Object.values(cols).find(c => { const b = c.getBoundingClientRect(); return b.width && m.clientX >= b.x - 12 && m.clientX <= b.right + 12; });
      if (!to) return;
      const mid = m.clientY - y0 + r.y + r.height / 2, next = [...to.children].find(c => { if (c === slot) return false; const b = c.getBoundingClientRect(); return mid < b.y + b.height / 2; }) ?? null;
      if (slot.parentNode === to && (slot.nextSibling === next || next === slot)) return;
      const was = spots(); to.insertBefore(slot, next); glide(was, el);
    };
    const drop = () => {
      removeEventListener('pointermove', move); removeEventListener('pointerup', drop); removeEventListener('pointercancel', drop);
      if (!slot) return;
      const a = el.getBoundingClientRect(); el.classList.remove('held'); el.style.cssText = ''; e.classList.remove('moving');
      slot.replaceWith(el);
      const b = el.getBoundingClientRect();
      if (pace(240)) el.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: pace(240), easing: 'cubic-bezier(.2,.85,.2,1)' });
      keepHome({ cols: Object.fromEntries(Object.entries(cols).map(([k, c]) => [k, [...c.children].map(x => x.k).filter(Boolean)])) });
      e.arrange();
    };
    addEventListener('pointermove', move); addEventListener('pointerup', drop); addEventListener('pointercancel', drop);
  }
  /** The same with the arrow keys. */
  function nudge(v, k) {
    const d = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[v.key];
    if (!d || !e.classList.contains('arranging') || v.target !== els.get(k)?.el) return;
    v.preventDefault();
    const c = homeSet().cols, names = Object.keys(c), from = names.find(n => c[n].includes(k)), to = names[names.indexOf(from) + d[0]];
    if (!to) return;
    const i = c[from].indexOf(k); c[from].splice(i, 1); c[to].splice(Math.max(0, d[0] ? Math.min(i, c[to].length) : i + d[1]), 0, k);
    keepHome({ cols: c }); e.arrange(); els.get(k).el.focus();
  }
  eye.observe(hold);
  e.append(hold);
  e.arrange();
  if (!set.hinted && !intro()) { set.hinted = true; save('settings'); setTimeout(() => toast(tr('Right-click the home page to change anything on it')), 2500); }
  const un = watch(t => { for (const k of els.keys()) if (partsOf()[k][4]?.on === t) fill(k); });
  shown = e; e.keep = true; atHomeNow(true);
  e.away = () => { if (shown === e) shown = null; under?.rest?.(); atHomeNow(false); };
  e.again = () => { shown = e; for (const k of ['recent', 'tabs']) if (els.has(k)) fill(k); atHomeNow(true); };
  e.stop = () => { if (shown === e) { shown = null; atHomeNow(false); } un(); eye.disconnect(); under?.end(); els.forEach(x => x.stop?.()); };
}
/** Puts a part on the page, or takes it off when `to` is null. */
export function putPart(k, to) {
  const c = homeSet().cols;
  for (const n in c) c[n] = c[n].filter(x => x !== k);
  if (to) c[to].push(k);
  keepHome({ cols: c }); shown?.arrange?.(); shown?.told?.();
}
export const homeNow = () => shown;

/** The home search field. Typing hands over to the address panel, which opens exactly on top of it. */
export function finder(hint) {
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
  tray.add = () => edit();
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
    oncontextmenu: v => { v.preventDefault(); menu([{ text: tr('Open in a pane beside'), icon: 'split', run: () => openTab(t.url, { beside: true }) }, { text: tr('Edit'), icon: 'edit', run: () => edit(t) }, { text: tr('Remove from home'), icon: 'x', warn: true, run: () => keep(list.filter(x => x !== t)) }], v); } }, fav(t.url, false, 26), h('span', {}, t.name));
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

/** Everything the home page can do, under the right button. On a part, what can be done with that part comes first. */
function homeMenu(v, e, own) {
  const o = homeSet(), all = partsOf(), k = own && v.target.closest('.wg')?.k, at = { clientX: v.clientX, clientY: v.clientY }, tray = e.querySelector('.tray');
  const fold = (i, t, kids) => h('details', {}, h('summary', {}, icon(i), t, icon('chev')), h('div', { class: 'folded' }, kids));
  const row = (i, t, run, on) => h('button', { role: 'menuitem', class: on ? 'on' : '', onclick: () => { closeLayer(); run(); } }, icon(i), t, on ? icon('check') : null);
  const where = k && Object.keys(COLS).find(c => o.cols[c].includes(k)), free = Object.entries(all).filter(([x, p]) => known(x) && !p[4]?.stay && !Object.values(o.cols).flat().includes(x));
  const look = oled() ? 'oled' : set.theme, theme = (x, t, i) => h('button', { title: t, 'aria-label': t, 'aria-pressed': x === look, onclick: () => { set.theme = x; save('settings'); closeLayer(); redraw(); } }, i ? icon(i) : x === 'auto' ? t : h('i', { class: 'sw3 oled' }));
  const part = !k ? [] : [h('div', { class: 'menuhead' }, icon(all[k][1]), all[k][0]),
    k === 'weather' && row('place', set.town ? tr('Change the town') : tr('Choose a town'), () => town(at)),
    ...k === 'clock' ? [row('clock', tr('12-hour clock'), () => { keepHome({ h12: !o.h12 }); }, o.h12), row('pulse', tr('Seconds'), () => { keepHome({ secs: !o.secs }); }, o.secs)] : [],
    h('div', { class: 'moves', role: 'group', 'aria-label': tr('Move') }, [['left', tr('Left')], ['mid', tr('Middle')], ['right', tr('Right')]].map(([c, t]) => h('button', { role: 'menuitem', 'aria-pressed': c === where, onclick: () => { closeLayer(); if (c !== where) putPart(k, c); } }, t))),
    !all[k][4]?.stay && { text: tr('Take off the page'), icon: 'x', run: () => putPart(k, null) }, '-'];
  menu([...part,
    own && row('brush', tr('Personalize'), () => studio(e, 'look')),
    own && fold('sun', tr('Background'), BACKS.map(([b, t]) => row(b === 'photo' ? 'crop' : b === 'plain' ? 'square' : b === 'own' ? 'brush' : b === 'night' ? 'moon' : b === 'auto' ? 'clock' : 'sun', t, () => setBack(b, b === 'photo' && o.back === b), o.back === b))),
    own && free.length && fold('plus', tr('Add a part'), free.map(([x, p]) => row(p[1], p[0], () => putPart(x, x === 'clock' ? 'mid' : o.cols.left.length <= o.cols.right.length ? 'left' : 'right')))),
    own && row('grid', tr('Arrange the page'), () => studio(e, 'parts')),
    tray?.add && row('link', tr('Add shortcut'), () => tray.add()),
    own && (music().list.length ? row(playing() ? 'pause' : 'play', playing() ? tr('Pause the music') : tr('Play music'), playPause) : row('sound', tr('Add songs'), () => { studio(e, 'sound'); addSongs().then(() => { if (music().list.length && !Object.values(homeSet().cols).flat().includes('music')) putPart('music', 'left'); studio(e, 'sound'); }); })),
    '-', { text: tr('New tab'), icon: 'plus', key: 'Ctrl+T', run: () => openTab() }, { text: tr('Reopen closed tab'), icon: 'reopen', key: 'Ctrl+Shift+T', run: () => reopen() }, { text: tr('Settings'), icon: 'gear', run: () => openPage('settings') },
    h('div', { class: 'shipfoot' }, h('div', { class: 'seg', role: 'group', 'aria-label': tr('Appearance') }, theme('light', tr('Light'), 'sun'), theme('dark', tr('Dark'), 'moon'), theme('oled', 'OLED'), theme('auto', tr('Auto'))))], at).classList.add('homemenu');
}

/** Opens the home page with everything on it that can be changed. */
export function homePanel() {
  if (modeNow() !== 'web') { if (cur().panes[0].url !== 'ship:start') openPage('settings'); else toast(tr("Click the space's name to change the kind of home page")); return; }
  if (!shown) openTab();
  if (shown) studio(shown);
}
