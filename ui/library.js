// The library: bookmarks, history, downloads and extensions behind one head, under a strip of the home page's sky.
// Each part builds its list and gives back { hint, find, enter, acts, stop }; the head stays still while the parts change.
import { tr } from './words.js';
import { icon } from './icons.js';
import { h } from './base.js';
import { PAGES, lite } from './state.js';
import { go } from './tabs.js';
import { moodOf, wallEl, inkOn, homeSet } from './home.js';
import { sky } from './sky.js';
import { marksPart } from './marks.js';
import { historyPart, downloadsPart } from './history.js';
import { extPart } from './ext.js';

const PARTS = { marks: marksPart, history: historyPart, downloads: downloadsPart, exts: extPart };
export const inLibrary = url => Object.hasOwn(PARTS, url.slice(5));

export function libraryPage(e, p) {
  const mood = moodOf(), names = h('nav', { class: 'libnav', 'aria-label': tr('Library') }, Object.keys(PARTS).map(k => h('button', { 'data-k': k, onclick: () => go(p, `ship:${k}`) }, icon(PAGES[k][1]), h('span', {}, PAGES[k][0]))));
  const q = h('input', { spellcheck: false }), acts = h('div', { class: 'row acts2' }), band = h('div', { class: `band ${mood}${inkOn(undefined, mood) ? ' inky' : ''}`, style: mood === 'own' ? `--sky1:${homeSet().sky[0]};--sky2:${homeSet().sky[1]}` : null }), body = h('div', { class: 'in' });
  const doc = h('div', { class: 'doc lib', onscroll: () => { band.classList.toggle('low', doc.scrollTop > 8); part?.scroll?.(doc); } }, band, body);
  let part = null, now = '', wait = 0, stopSky = () => {};
  if (mood === 'photo') { const w = wallEl(); band.append(w); stopSky = () => w.end?.(); }
  else if (mood !== 'plain' && !lite()) { const c = h('canvas'); band.append(c); stopSky = sky(c, mood, true); }
  band.append(h('div', { class: 'in' }, names, h('div', { class: 'row libfind' }, h('label', { class: 'find' }, icon('search'), q), acts)));
  q.oninput = () => { clearTimeout(wait); wait = setTimeout(() => part.find(q.value.trim()), 120); };
  q.onkeydown = v => { if (v.key === 'Enter' && !v.isComposing && q.value.trim()) part.enter?.(q.value.trim()); if (v.key === 'Escape' && q.value) { v.stopPropagation(); q.value = ''; part.find(''); } };
  e.append(doc);
  e.show = name => {
    if (name === now) return;
    const all = Object.keys(PARTS), way = all.indexOf(name) >= all.indexOf(now) ? 1 : -1;
    clearTimeout(wait); part?.stop?.(); q.value = ''; doc.scrollTop = 0;
    for (const b of names.children) b.toggleAttribute('aria-current', b.dataset.k === name);
    const s = h('section', { class: 'libpart', style: `--way:${now ? way * 26 : 0}px` });
    now = name; body.replaceChildren(s);
    part = PARTS[name](s);
    q.placeholder = part.hint; q.setAttribute('aria-label', part.hint);
    acts.replaceChildren(...part.acts ?? []);
  };
  e.stop = () => { clearTimeout(wait); part?.stop?.(); stopSky(); };
}
