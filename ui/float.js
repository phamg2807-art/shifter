// What floats above everything: panels, menus, messages, forms and tooltips.
import { tr } from './words.js';
import { icon } from './icons.js';
import { post, $, h, clamp } from './base.js';
import { exam, pace } from './state.js';
import { focusPage } from './tabs.js';
import { over } from './hull.js';
import { ctx, arrows } from './extra.js';
import { isleNote } from './island.js';

/** The engine keeps a page waiting while its menu is open, so every way of closing the menu says so. */
const endCtx = () => { if (ctx.open) { ctx.open = false; post('ctx'); } };
/** Takes a piece off the screen the way it came, instead of in one blink. It is dead at once: no click, no focus, no longer found where it was. */
export function leave(e, to = { opacity: 0 }, ms = 150, home = $('#gone')) {
  if (!e?.isConnected) return;
  const go = pace(ms);
  if (!go) return e.remove();
  const css = getComputedStyle(e), r = e.getBoundingClientRect();
  if (/static|relative|sticky/.test(css.position)) { const o = home.getBoundingClientRect(); Object.assign(e.style, { position: 'absolute', left: `${r.x - o.x}px`, top: `${r.y - o.y}px`, width: `${r.width}px`, height: `${r.height}px`, margin: 0, right: 'auto', bottom: 'auto' }); }
  e.inert = true; e.classList.add('going');
  // Moved whole, a piece keeps its scroll and its half-played entrance; the way out starts from there.
  home.moveBefore ? home.moveBefore(e, null) : home.append(e);
  e.animate(to, { duration: go, easing: 'cubic-bezier(.4,0,.6,1)', fill: 'forwards' }).finished.catch(() => {}).then(() => e.remove());
}
/** What lies on the layer goes: the address panel folds back into the search field it came from, the rest shrinks a little and fades. */
function clear(but) {
  const l = $('#layer'), e = l.children[1];
  if (e && e !== but) {
    if (e.matches('.omni.at')) leave(e, [{ clipPath: 'inset(0 0 0 0 round 26px)', opacity: 1 }, { clipPath: 'inset(0 0 calc(100% - 52px) 0 round 26px)', opacity: 1, offset: .82 }, { clipPath: 'inset(0 0 calc(100% - 52px) 0 round 26px)', opacity: 0 }], 260);
    else if (e.matches('.omni')) leave(e, { opacity: 0, translate: '0 -6px' }, 140);
    else if (e.matches('.glass')) { const t = getComputedStyle(e).transform; leave(e, { opacity: 0, transform: `${t === 'none' ? '' : t} scale(.965)` }, 140); }
    else leave(e, { opacity: 0 }, 170);
  }
  l.replaceChildren();
}
export function closeLayer() { endCtx(); if (!$('#layer').firstChild) return; clear(); over(); }
export function float(e, at, { focus = true } = {}) {
  const old = document.activeElement;
  endCtx();
  clear(e);
  $('#layer').append(h('div', { class: 'veil', onpointerdown: () => { closeLayer(); focusPage(); } }), e);
  if (at) {
    const r = at.getBoundingClientRect?.() ?? { left: at.clientX, right: at.clientX, top: at.clientY, bottom: at.clientY - 6 };
    const w = e.offsetWidth, z = e.offsetHeight;
    e.style.left = `${clamp(r.left + (at.getBoundingClientRect ? r.width / 2 - w / 2 : 0), 10, innerWidth - w - 10)}px`;
    e.style.top = `${r.bottom + 8 + z > innerHeight - 10 ? Math.max(10, r.top - z - 8) : r.bottom + 8}px`;
  }
  post('win', { a: 'ui' });
  if (focus) (e.querySelector('input,textarea,button') ?? e).focus?.({ preventScroll: true });
  e.addEventListener('keydown', k => { if (k.key === 'Escape') { k.stopPropagation(); closeLayer(); old?.isConnected ? old.focus() : focusPage(); } });
  over();
  return e;
}
/** `kind` is a class of its own; it is there before the menu is measured, so the menu lands where its real size belongs. */
export function menu(items, at, kind = '') {
  const e = h('div', { class: `glass menu ${kind}`, role: 'menu' }, items.filter(Boolean).map(i => i === '-' ? h('hr') : i instanceof Node ? i : h('button', { role: 'menuitem', class: i.warn ? 'warn' : '', onclick: () => { closeLayer(); i.run(); } }, icon(i.icon ?? 'chev'), i.text, i.key ? h('span', { class: 'k' }, i.key) : null)));
  arrows(e);
  return float(e, at);
}
export function toast(text, act, run, force) {
  if (exam.on && !force) return void exam.held.push([text, act, run]);
  if (!force && isleNote({ text, act, run })) return;
  const e = h('div', { class: 'glass toast' }, text, act ? h('button', { onclick: () => { run(); bye(); } }, act) : null);
  const bye = () => { e.classList.add('bye'); setTimeout(() => { e.remove(); over(); }, 220); };
  $('#toasts').append(e);
  setTimeout(over, 20);
  setTimeout(bye, act ? 8000 : 3600);
}
/** Puts text on the clipboard and says so. */
export const copied = (text, say) => { navigator.clipboard.writeText(text); toast(say); };
export function form(heading, fields, ok, done) {
  const get = {}, body = fields.map(f => {
    const e = f.opts ? h('select', { class: 'field' }, f.opts.map(([v, t]) => h('option', { value: v, selected: v === f.val }, t))) : f.area ? h('textarea', { class: 'field', value: f.val ?? '', placeholder: f.hint ?? '', rows: f.area }) : h('input', { class: 'field', value: f.val ?? '', placeholder: f.hint ?? '', type: f.type ?? 'text' });
    get[f.k] = () => e.value.trim();
    return h('label', { class: 'f' }, f.label, e);
  });
  const e = h('form', { class: 'glass modal', onsubmit: v => { v.preventDefault(); const o = Object.fromEntries(Object.entries(get).map(([k, g]) => [k, g()])); const err = done(o); if (err) return toast(err); closeLayer(); } }, h('h3', {}, heading), body,
    h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { type: 'button', class: 'btn', onclick: closeLayer }, tr('Cancel')), h('button', { class: 'btn go' }, ok)));
  return float(e);
}

let tipE, tipOf, tipT, tipSeen = 0;
const noTip = () => { clearTimeout(tipT); if (tipE) { leave(tipE, { opacity: 0 }, 90); tipE = null; tipSeen = Date.now(); } };
document.addEventListener('pointerover', e => {
  const t = e.target.closest?.('[title],[data-tip]');
  if (t === tipOf) return;
  noTip(); tipOf = t;
  if (!t) return;
  if (t.title) { t.dataset.tip = t.title; if (!t.hasAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', t.title); t.removeAttribute('title'); }
  tipT = setTimeout(() => {
    if (!t.isConnected || !t.dataset.tip) return;
    const [, name, key] = /^(.*?)(?: \(((?:Ctrl|Alt|Shift|Esc|Enter|F\d)[^()]*)\))?$/s.exec(t.dataset.tip) ?? [, t.dataset.tip], r = t.getBoundingClientRect();
    tipE = document.body.appendChild(h('div', { class: 'tip', role: 'tooltip' }, h('span', {}, name), key ? h('kbd', {}, key) : null));
    const w = tipE.offsetWidth, z = tipE.offsetHeight, beside = t.closest('#side.rail');
    tipE.style.left = `${beside ? r.right + 10 : clamp(r.left + r.width / 2 - w / 2, 8, innerWidth - w - 8)}px`;
    tipE.style.top = `${beside ? clamp(r.top + r.height / 2 - z / 2, 8, innerHeight - z - 8) : r.bottom + 8 + z > innerHeight - 8 ? r.top - z - 8 : r.bottom + 8}px`;
  }, Date.now() - tipSeen < 400 ? 60 : 480);
});
for (const k of ['pointerdown', 'wheel', 'keydown']) document.addEventListener(k, noTip, { capture: true, passive: true });
document.documentElement.addEventListener('pointerleave', () => { noTip(); tipOf = null; });
