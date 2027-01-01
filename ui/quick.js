// Small helpers around the open tabs: page pictures, tab cards, the overview, find in page.
import { tr } from './words.js';
import { intro, lite, $, h, ask, post, S, live, cur, curPane, paneOf, title, hostOf, isWeb, paneRect, fav, icon, ib, float, closeLayer, leave, over, activate, closeTab, plain, accent, set, secret, findPane, focusPage } from './app.js';
import { PRIV } from './extra.js';

// ---------------------------------------------------------------- pictures of pages, kept in memory only
const shots = new Map(); // pane id -> { src, at }
export const clearPreviews = () => shots.clear();
const shown = () => cur()?.panes.filter(p => isWeb(p.url) && live.has(p.id) && !live.get(p.id).load) ?? [];
/** Takes a small picture of a page on screen. Hidden pages draw nothing, so they keep their last one. */
async function snap(p) {
  if (lite()) return;
  const old = shots.get(p.id);
  if (old && old.url === p.url && Date.now() - old.at < 4000) return;
  const url = p.url;
  const pending = { ...(old?.url === url ? old : {}), url, priv: findPane(p.id)[0]?.ws === PRIV, at: Date.now() };
  shots.set(p.id, pending);
  if (shots.size > 60) shots.delete(shots.keys().next().value);
  try {
    const { data } = await ask('cdp', { id: p.id, m: 'Page.captureScreenshot', p: { format: 'jpeg', quality: 55, optimizeForSpeed: true } });
    if (lite() || shots.get(p.id) !== pending || p.url !== url) return;
    const img = new Image();
    img.src = `data:image/jpeg;base64,${data}`;
    await img.decode();
    if (lite() || shots.get(p.id) !== pending || p.url !== url || findPane(p.id)[1] !== p) return;
    const c = h('canvas', { width: 480, height: Math.round(480 * img.height / img.width) }), g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, 0, 0, c.width, c.height);
    shots.delete(p.id); // newest last, so the oldest goes first
    shots.set(p.id, { url, priv: findPane(p.id)[0]?.ws === PRIV, at: Date.now(), src: c.toDataURL('image/jpeg', .72) });
  } catch { /* the page went away; the card shows its icon instead */ }
}
/** Drops the pictures of private pages. */
export const forget = () => { for (const [k, s] of shots) if (s.priv) shots.delete(k); };
export const snapSoon = p => !lite() && setTimeout(() => shown().includes(p) && snap(p), 1200);
const snapNow = () => Promise.race([Promise.all(shown().map(snap)), new Promise(r => setTimeout(r, 260))]);

const picture = p => {
  const s = !lite() && shots.get(p.id), src = s?.url === p.url && s.src;
  return h('span', { class: `pic${src ? '' : ' none'}` }, src ? h('img', { src, alt: '', draggable: false }) : fav(p.url, false, 32));
};
const kind = t => {
  const l = t.panes.map(p => live.get(p.id));
  if (l.some(x => x?.audio && !x.muted)) return 'sound';
  return t.panes.every(p => isWeb(p.url) && (!live.has(p.id) || live.get(p.id).asleep)) ? 'moon' : '';
};

const state = t => ({ sound: tr('Playing sound'), moon: tr('Asleep') })[kind(t)] || '';

// ---------------------------------------------------------------- card beside the tab under the pointer
let card, cardT;
export function tabCard(t, e) {
  clearTimeout(cardT);
  if (!t || !set.card) { cardT = setTimeout(dropCard, 90); return; }
  const show = () => {
    if (!e.isConnected || !e.matches(':hover') || intro() || $('#layer').firstChild || $('.ghost')) return;
    const p = paneOf(t), fresh = !card, note = [...new Set(t.panes.map(q => hostOf(q.url)).filter(Boolean))].join(', ');
    card ??= document.body.appendChild(h('div', { class: 'glass tabcard' }));
    card.replaceChildren(lite() ? '' : h('div', { class: `pics n${t.panes.length}` }, t.panes.map(picture)), h('b', {}, title(p)), h('small', {}, note || tr('Shifter pages'), state(t) ? h('i', {}, state(t)) : null));
    const r = e.getBoundingClientRect(), s = $('#side').getBoundingClientRect();
    card.style.left = `${s.right + 10}px`;
    card.style.top = `${Math.max(54, Math.min(r.top - 8, innerHeight - card.offsetHeight - 12))}px`;
    if (fresh) card.animate([{ opacity: 0, transform: 'translateX(-10px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: set.motion === 'off' ? 0 : 240, easing: 'cubic-bezier(.2,.85,.2,1)' });
    over();
  };
  card ? show() : cardT = setTimeout(show, 420);
}
export const dropCard = () => { clearTimeout(cardT); if (card) { leave(card, { opacity: 0, transform: 'translateX(-8px) scale(.98)' }, 130); card = null; over(); } };

// ---------------------------------------------------------------- every open tab on one sheet
export const refreshOverview = () => $('#layer .sheet-all')?.dispatchEvent(new Event('tabstate'));
export function overview() {
  if ($('#layer .sheet-all')) return closeLayer();
  dropCard();
  const input = h('input', { placeholder: tr('Search open tabs'), 'aria-label': tr('Search tabs'), spellcheck: false });
  const body = h('div', { class: 'all' }), count = h('span', { class: 'num' });
  let only = '';
  const filters = [['', tr('All')], ['sound', tr('Playing sound')], ['moon', tr('Asleep')]].map(([key, label]) => {
    const total = h('span', { class: 'num' });
    const button = h('button', { onclick: () => { only = key; draw(); input.focus(); } }, key && icon(key), label, total);
    return { key, total, button };
  });
  const e = h('div', { class: 'sheet-all', role: 'dialog', 'aria-label': tr('Tab overview') },
    h('div', { class: 'allbar' }, ib('back', tr('Back to the page (Esc)'), () => { closeLayer(); focusPage(); }), count, h('label', { class: 'find' }, icon('search'), input)),
    h('div', { class: 'seg tabfilters', role: 'group', 'aria-label': tr('Filter tabs') }, filters.map(f => f.button)), body);
  let at = cur()?.id;
  const cards = () => [...body.querySelectorAll('.tcard')];
  const mark = () => cards().forEach(c => { const on = c.dataset.id === at; c.setAttribute('aria-selected', on); if (on) c.scrollIntoView({ block: 'nearest' }); });
  const open = t => { closeLayer(); activate(t); };
  const draw = () => {
    const words = plain(input.value.trim()).split(/\s+/).filter(Boolean);
    const privateView = secret(), totals = { '': 0, sound: 0, moon: 0 }, groups = new Map();
    const ws = S.ws.filter(w => w.id !== PRIV || privateView).sort((a, b) => (b.id === S.cur) - (a.id === S.cur));
    for (const w of ws) groups.set(w.id, []);
    for (const t of S.tabs) {
      if (!groups.has(t.ws)) continue;
      if (words.length) {
        const text = plain(t.panes.map(p => `${title(p)} ${p.url}`).join(' '));
        if (!words.every(w => text.includes(w))) continue;
      }
      const status = kind(t);
      totals['']++;
      if (status) totals[status]++;
      if (!only || status === only) groups.get(t.ws).push(t);
    }
    for (const { key, button, total } of filters) {
      button.setAttribute('aria-pressed', key === only);
      total.textContent = totals[key];
    }
    const found = [...groups.values()].flat();
    if (!found.some(t => t.id === at)) at = found[0]?.id;
    count.textContent = tr('{0} {0|tab|tabs}', found.length);
    body.replaceChildren(...ws.map(w => {
      const l = groups.get(w.id);
      return l.length ? h('section', { style: `--c:${accent(w.tint)}` }, h('h2', {}, icon(w.icon), w.name), h('div', { class: 'allgrid' }, l.map(t => {
        const c = h('div', { class: 'tcard', role: 'option', tabIndex: -1, onclick: () => open(t), onauxclick: v => v.button === 1 && shut(t) },
          lite() ? null : h('div', { class: `pics n${t.panes.length}` }, t.panes.map(picture)),
          h('div', { class: 'cap' }, fav(paneOf(t).url), h('span', { class: 'cutoff' }, t.panes.map(title).join(', ')), ib('x', tr('Close tab'), v => { v.stopPropagation(); shut(t); })));
        c.dataset.id = t.id;
        return c;
      }))) : '';
    }).filter(Boolean));
    if (!found.length) body.append(h('p', { class: 'soft none' }, only ? tr('No matching tabs. Try another filter.') : tr('No tabs match. Delete some letters to see them all again.')));
    mark();
  };
  const shut = t => { closeTab(t); post('win', { a: 'ui' }); input.focus(); draw(); };
  let frame;
  e.addEventListener('tabstate', () => {
    frame ??= requestAnimationFrame(() => {
      frame = undefined;
      if (e === $('#layer .sheet-all')) draw();
    });
  });
  input.oninput = draw;
  input.onkeydown = v => {
    const l = cards(), i = l.findIndex(c => c.dataset.id === at), here = l[i]?.getBoundingClientRect();
    let n = -1;
    if (v.key === 'Enter') { const t = S.tabs.find(t => t.id === at); if (t) open(t); return; }
    if (v.key === 'Delete' && input.selectionStart === input.value.length) { const t = S.tabs.find(t => t.id === at); if (t) { at = (l[i + 1] ?? l[i - 1])?.dataset.id; shut(t); } return; }
    if (v.key === 'ArrowRight' && !input.value) n = i + 1; else if (v.key === 'ArrowLeft' && !input.value) n = i - 1;
    else if (here && (v.key === 'ArrowDown' || v.key === 'ArrowUp')) {
      const d = v.key === 'ArrowDown' ? 1 : -1; let best = 1e9;
      l.forEach((c, k) => { const r = c.getBoundingClientRect(), dy = (r.top - here.top) * d; if (dy < 8) return; const s = dy * 4 + Math.abs(r.left - here.left); if (s < best) { best = s; n = k; } });
    } else return;
    v.preventDefault();
    if (l[n]) { at = l[n].dataset.id; mark(); }
  };
  draw();
  float(e, null);
  input.focus({ preventScroll: true });
  mark();
  // The open page has its newest picture a moment later.
  const t = cur();
  if (lite()) clearPreviews();
  else snapNow().then(() => body.querySelector(`[data-id="${t?.id}"] .pics`)?.replaceChildren(...t.panes.map(picture)));
}

// ---------------------------------------------------------------- find in page
let seek;
export function closeFind() {
  if (!seek) return;
  post('find', { id: seek.id, a: 'stop' });
  leave(seek.e, { opacity: 0, translate: '0 -8px' }, 140); seek = null; over();
}
export function find() {
  const p = curPane();
  if (!isWeb(p.url)) return $(`.pg[data-id="${p.id}"] input`)?.focus();
  if (seek?.id === p.id && document.activeElement === seek.input && document.hasFocus()) { closeFind(); return post('act', { id: p.id, a: 'focus' }); }
  if (seek?.id === p.id) { post('win', { a: 'ui' }); seek.input.focus(); return seek.input.select(); }
  closeFind();
  const input = h('input', { placeholder: tr('Find in page'), 'aria-label': tr('Find in page'), spellcheck: false, value: find.last ?? '' }), n = h('span', { class: 'num soft' });
  const step = a => input.value && post('find', { id: p.id, a, q: input.value });
  let wait;
  input.oninput = () => { find.last = input.value; clearTimeout(wait); wait = setTimeout(() => { if (input.value) step('go'); else { n.textContent = ''; post('find', { id: p.id, a: 'stop' }); } }, 120); };
  const e = h('div', { class: 'glass float seek', role: 'search', onkeydown: v => {
    if (v.key === 'Escape') { closeFind(); post('act', { id: p.id, a: 'focus' }); } else if (v.key === 'Enter') { v.preventDefault(); step(v.shiftKey ? 'prev' : 'next'); }
  } }, icon('search'), input, n, ib('up', tr('Previous result (Shift+Enter)'), () => step('prev')), ib('dn', tr('Next result (Enter, F3)'), () => step('next')), ib('x', tr('Close (Esc)'), closeFind));
  document.body.append(e);
  seek = { id: p.id, e, input, n, step };
  placeFind();
  post('win', { a: 'ui' });
  input.focus(); input.select();
  if (input.value) step('go');
  setTimeout(over, 20);
}
export const findNext = () => seek ? seek.step('next') : find();
/** Keeps the find box in the corner of its page, and closes it when that page leaves the screen. */
export function placeFind() {
  if (!seek) return;
  if (!cur().panes.some(p => p.id === seek.id)) return closeFind();
  const r = paneRect(seek.id);
  if (r) { seek.e.style.left = `${Math.max(r.x + 8, r.x + r.w - seek.e.offsetWidth - 22)}px`; seek.e.style.top = `${r.y + 12}px`; }
}
export function found(m) {
  if (seek?.id !== m.id) return;
  seek.n.textContent = m.n ? `${Math.max(1, m.i)}/${m.n}` : tr('Not found');
  seek.e.classList.toggle('miss', !m.n);
}
