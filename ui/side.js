// The sidebar: spaces, pins, tabs and groups, with their menus and dragging.
import { tr } from './words.js';
import { icon, mark } from './icons.js';
import { $, h, ib, uid, hostOf, clamp, isWeb, pressed } from './base.js';
import { S, pace, accent, space, dark, oled, cur, title, paneOf, live, set, save, TINTS, SPACE_ICONS, MODES, has } from './state.js';
import { newTab, goSpace, activate, closeTab, kill, doze, undoable, act, openTab } from './tabs.js';
import { sideKind, tongue, sideW, setSide, layout, drag, geo, rects, over } from './hull.js';
import { fav, wear, iconRev } from './skin.js';
import { toggleRail, drawBar } from './bar.js';
import { closeLayer, menu, toast, copied, leave } from './float.js';
import { render, redraw } from './pages.js';
import { overview, tabCard, dropCard } from './quick.js';
import { renewRow } from './renew.js';
import { shipMenu, PRIV, outside, pausePrivate, endPrivate } from './extra.js';
import { gather, groupAt } from './tree.js';
import { moveOut, giveMenu } from './many.js';
import { addDock } from './dock.js';

const PIECES = '.lg,.top .ib,.wsname,.pin,.tab,.group,.new,.newrow .ib,.space,.dock .add', spots = side => new Map([...side.querySelectorAll(PIECES)].map(e => [e, e.getBoundingClientRect()]));
/** Folding the sidebar moves its pieces from where they were to where they belong, together with its edge. */
function glideFrom(side, was) {
  for (const e of side.querySelectorAll(PIECES)) {
    const a = was.get(e), b = e.getBoundingClientRect();
    if (!a?.width || !b.width) { if (b.width) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: pace(260) }); continue; }
    const x = a.x - b.x, y = a.y - b.y;
    if (Math.abs(x) + Math.abs(y) > 1) e.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }], { duration: pace(320), easing: 'cubic-bezier(.2,.85,.2,1)' });
  }
}
const els = new Map(); // tab id -> element, kept so moves can be animated
export function drawSide() {
  const side = $('#side');
  const kind = sideKind();
  const places = side.firstChild && side.classList.contains('rail') !== (kind === 'rail') && kind !== 'hide' && !side.classList.contains('hide') && !$('#sizer.on') && pace(320) ? spots(side) : null;
  side.classList.toggle('rail', kind === 'rail'); side.classList.toggle('hide', kind === 'hide'); side.style.setProperty('--w', `${sideW()}px`);
  if (kind !== 'hide') side.classList.remove('peek', 'glass');
  if (!side.firstChild) {
    side.append(h('div', { class: 'top' }), h('div', { class: 'pins' }), h('div', { id: 'tabs', role: 'tablist', onscroll: () => tongue(0) }),
      h('div', { class: 'newrow' }, h('button', { class: 'new', title: tr('New tab (Ctrl+T)'), onclick: newTab }, icon('plus'), h('span', { class: 't' }, tr('New tab'))), ib('grid', tr('Tab overview (Ctrl+Shift+O)'), overview)), h('div', { class: 'gap', ondblclick: newTab }), h('div', { class: 'dock', role: 'group', 'aria-label': tr('Spaces#nav') }));
    document.body.append(h('div', { id: 'sizer', title: tr('Drag to change the width, double-click to fold'), ondblclick: toggleRail, onpointerdown: resizeSide }));
  }
  const [top, pins, list] = side.children, dock = $('.dock', side);
  const inside = w => S.tabs.filter(t => t.ws === w.id), sings = w => w.id !== S.cur && inside(w).some(t => t.panes.some(p => live.get(p.id)?.audio));
  const chip = w => { const on = w.id === S.cur; return h('button', { class: `space${on ? ' on' : ''}`, 'data-ws': w.id, title: `${w.name}, ${tr('{0} {0|tab|tabs}', inside(w).length)} (Alt+${S.ws.indexOf(w) + 1})`, 'aria-label': tr('Space: {0}', w.name), 'aria-pressed': on, style: `--c:${accent(w.tint)}`, onclick: e => on ? chipMenu(w, e.currentTarget) : goSpace(w), oncontextmenu: e => { e.preventDefault(); chipMenu(w, e.currentTarget); } }, icon(w.icon), on ? h('span', { class: 't' }, w.name) : sings(w) ? h('i', { class: 'sings' }) : null); };
  if (!top.firstChild) top.append(h('button', { class: 'lg', title: tr('Shifter menu'), 'aria-label': tr('Shifter menu'), onclick: e => shipMenu(e.currentTarget) }, mark()), h('span', { class: 'pagekeys', role: 'group', 'aria-label': tr('Page buttons') }),
    h('button', { class: 'wsname', title: tr("Change the space's name, icon and colour"), onclick: e => chipMenu(space(), e.currentTarget) }), ib('side', tr('Fold the sidebar (Ctrl+B)'), toggleRail));
  const sig = JSON.stringify([S.ws, S.cur, dark(), oled(), S.ws.map(w => [inside(w).length, sings(w)])]);
  if (dock.dataset.sig !== sig) { dock.dataset.sig = sig; $('.wsname', top).textContent = space().name; dock.replaceChildren(...S.ws.map(chip), ib('plus', tr('Add a space'), e => spaceMenu(null, e.currentTarget), 'add')); }

  S.tabs = gather(S.tabs);
  const mine = S.tabs.filter(t => t.ws === S.cur);
  const held = mine.filter(t => t.pin), pinned = JSON.stringify(held.map(t => { const p = paneOf(t); return [t.id, t === cur(), p.url, title(p), live.get(p.id)?.load, iconRev.get(hostOf(p.url))]; }));
  if (pins.sig !== pinned) pins.sig = pinned, pins.replaceChildren(...held.map(t => h('button', { class: `pin${t === cur() ? ' on' : ''}`, title: title(paneOf(t)), 'aria-label': title(paneOf(t)), onclick: () => activate(t), onauxclick: e => e.button === 1 && closeTab(t), oncontextmenu: e => { e.preventDefault(); tabMenu(t, e); } }, fav(paneOf(t).url, live.get(paneOf(t).id)?.load))));
  pins.hidden = !pins.children.length;

  const before = new Map([...list.children].map(e => [e, e.offsetTop]));
  const tabs = [];
  let last = null;
  for (const t of mine.filter(t => !t.pin)) {
    const g = groupOf(t);
    if (g && g !== last) tabs.push(drawGroup(g, mine.filter(x => x.g === g.id && !x.pin)));
    last = g;
    if (g?.shut && t !== cur()) continue; // a folded group still shows the open tab
    const e = drawTab(t); tabs.push(e);
    e.classList.toggle('ing', !!g); if (g) e.style.setProperty('--g', accent(g.tint));
  }
  // A closed tab slides out while the others close up.
  for (const [id, e] of els) if (!S.tabs.some(t => t.id === id)) { els.delete(id); if (e.parentNode === list && e.getBoundingClientRect().height) { e.classList.remove('on'); leave(e, { opacity: 0, transform: 'translateX(-18px)' }, 170, side); } }
  [...list.children].filter(e => !tabs.includes(e)).forEach(e => e.remove());
  tabs.forEach((e, i) => { if (list.children[i] !== e) list.insertBefore(e, list.children[i] ?? null); });
  if (set.motion !== 'off') for (const e of tabs) {
    const y = before.get(e);
    if (y == null) e.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: pace(260), easing: 'cubic-bezier(.2,.85,.2,1)' });
    else if (y !== e.offsetTop) e.animate([{ transform: `translateY(${y - e.offsetTop}px)` }, { transform: 'none' }], { duration: pace(320), easing: 'cubic-bezier(.2,.85,.2,1)' });
  }
  renewRow();
  if (places) glideFrom(side, places);
}
const groupOf = t => t.g && !t.pin ? S.groups?.find(g => g.id === t.g) ?? null : null, heads = new Map();
function drawGroup(g, l) {
  for (const k of heads.keys()) if (!S.groups.some(x => x.id === k)) heads.delete(k);
  let e = heads.get(g.id);
  const flip = () => { g.shut = !g.shut; render(); };
  if (!e) heads.set(g.id, e = h('button', { class: 'group', onclick: flip, oncontextmenu: ev => { ev.preventDefault(); groupMenu(g, ev); } }));
  e.dataset.g = g.id; e.style.setProperty('--g', accent(g.tint));
  e.title = `${g.name}, ${tr('{0} {0|tab|tabs}', l.length)}`; e.setAttribute('aria-expanded', !g.shut);
  e.replaceChildren(h('i'), h('span', { class: 't' }, g.name), h('small', { class: 'num' }, l.length), icon('chev'));
  return e;
}
function groupMenu(g, at) {
  const mine = () => S.tabs.filter(t => t.g === g.id), name = h('input', { class: 'field', value: g.name, 'aria-label': tr('Group name'), style: 'margin:4px 6px;width:calc(100% - 12px)' });
  name.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) closeLayer(); };
  name.oninput = () => { g.name = name.value.trim() || tr('Group'); drawSide(); save(); };
  menu([name, h('div', { class: 'grid' }, Object.entries(TINTS).map(([k, t]) => h('button', { type: 'button', title: t[0], 'aria-label': tr('{0} colour', t[0]), 'aria-pressed': g.tint === k, style: `--c:${accent(k)}`, onclick: b => { g.tint = k; pressed(b); drawSide(); save(); } }, h('i', { class: 'swatch' })))),
    { text: g.shut ? tr('Open group') : tr('Fold group'), icon: 'chev', run: () => { g.shut = !g.shut; render(); } }, { text: tr('Put the group to sleep'), icon: 'moon', run: () => { doze(mine().filter(t => t !== cur()).flatMap(t => t.panes)); } },
    { text: tr('Ungroup, keep the tabs'), icon: 'out', run: () => { mine().forEach(t => delete t.g); render(); } }, '-', { text: tr('Close the group'), icon: 'x', warn: true, run: () => undoable(n => tr('Closed {0} {0|tab|tabs}', n), () => mine().forEach(closeTab)) }], at);
  name.select();
}
function newGroup(t, at) {
  const used = new Set((S.groups ?? []).map(g => g.tint)), g = { id: uid(), name: /^([a-z][a-z\d-]*)\.[^\d]/.test(hostOf(paneOf(t).url)) ? hostOf(paneOf(t).url).split('.').at(-2) : tr('Group'), tint: Object.keys(TINTS).find(k => !used.has(k)) ?? 'sea' };
  (S.groups = (S.groups ?? []).filter(x => S.tabs.some(t => t.g === x.id))).push(g);
  t.g = g.id; render();
  groupMenu(g, heads.get(g.id) ?? at);
}
function resizeSide(d) {
  const e = d.currentTarget, x0 = d.clientX, from = sideW();
  e.setPointerCapture(d.pointerId); e.classList.add('on');
  e.onpointermove = m => {
    const w = from + m.clientX - x0, rail = w < 150;
    if (rail !== (sideKind() === 'rail')) { setSide(rail ? 'rail' : 'full'); drawSide(); }
    if (!rail) S.side = clamp(w, 196, 400);
    layout(false); drawBar();
  };
  e.onpointerup = e.onpointercancel = () => { e.onpointermove = null; e.classList.remove('on'); save(); };
}
function drawTab(t) {
  let e = els.get(t.id);
  if (!e) els.set(t.id, e = h('div', { role: 'tab', tabIndex: 0, onpointerenter: () => tabCard(t, e), onpointerleave: () => tabCard(null), onpointerdown: ev => { dropCard(); dragTab(t, e, ev); }, onauxclick: ev => ev.button === 1 && closeTab(t), oncontextmenu: ev => { ev.preventDefault(); tabMenu(t, ev); }, onkeydown: ev => { if (ev.key === 'Enter') activate(t); if (ev.key === 'Delete') closeTab(t); } }));
  const p = paneOf(t), on = t === cur(), n = t.panes.length, loud = t.panes.find(p => live.get(p.id)?.audio || live.get(p.id)?.muted);
  const rest = q => isWeb(q.url) && (!live.has(q.id) || live.get(q.id).asleep);
  const sig = JSON.stringify([on, t.focus, iconRev.size && t.panes.map(q => iconRev.get(hostOf(q.url))), t.panes.map(q => [q.url, title(q), live.get(q.id)?.load, rest(q)]), loud && [loud.id, live.get(loud.id).muted]]);
  e.classList.add('tab'); e.classList.toggle('on', on); e.classList.toggle('multi', n > 1);
  if (e.sig === sig) return e;
  e.sig = sig;
  e.setAttribute('aria-label', t.panes.map(title).join(', '));
  e.setAttribute('aria-selected', on);
  // A split tab shows every page it holds, side by side like the panes themselves.
  e.replaceChildren(...t.panes.map((q, i) => h('span', { class: `half${q === p && n > 1 ? ' at' : ''}${!on && rest(q) ? ' asleep' : ''}`, 'data-i': i }, fav(q.url, live.get(q.id)?.load), n < 3 || q === p ? h('span', { class: 't' }, title(q)) : null)),
    ...[loud && h('button', { class: 'snd', title: live.get(loud.id).muted ? tr('Unmute') : tr('Mute'), 'aria-label': tr('Sound'), onclick: () => mute(loud) }, icon(live.get(loud.id).muted ? 'mute' : 'sound')),
      h('button', { class: 'x', title: n > 1 ? tr('Close the group') : tr('Close tab'), 'aria-label': tr('Close tab'), onclick: () => closeTab(t) }, icon('x'))].filter(Boolean));
  return e;
}
export const mute = p => { const l = live.get(p.id); l.muted = !l.muted; act(l.muted ? 'mute' : 'unmute', p); drawSide(); };

/** Dragging a tab: the card is lifted and glides after the pointer, the others make room, and on release it settles into its place. */
function dragTab(t, e, d) {
  if (d.button || d.target.closest('button')) return;
  const side = $('#side'), list = $('#tabs'), x0 = d.clientX, y0 = d.clientY, still = set.motion === 'off';
  const was = { tabs: [...S.tabs], g: t.g };
  let ghost, zone, spot = null, into = null, at = [x0, y0], grab, pos, raf = 0, done = false;
  // The sidebar holds the pointer, not the tab: a tab that moves in the list would let go of it.
  side.setPointerCapture(d.pointerId);
  const inside = () => at[0] <= (sideKind() === 'hide' ? S.side : geo.side) + 10;
  /** Where a tab rests, whatever it is doing on the way there. */
  const rest = x => { const b = list.getBoundingClientRect(); return b.top + x.offsetTop - list.offsetTop - list.scrollTop; };
  const lift = () => {
    const r = e.getBoundingClientRect();
    grab = [x0 - r.left, y0 - r.top]; pos = [r.left, r.top];
    drag.on = true;
    ghost = e.cloneNode(true);
    ghost.className = `tab ghost${t.panes.length > 1 ? ' multi' : ''}`;
    ghost.style.width = `${r.width}px`;
    document.body.append(ghost);
    e.classList.add('drag');
    over();
    raf = requestAnimationFrame(glide);
  };
  /** Inside the sidebar the card keeps to its column; outside it is free. */
  const want = () => {
    if (!inside() || into) return [at[0] - grab[0], at[1] - grab[1]];
    const b = list.getBoundingClientRect(), slot = e.offsetLeft - list.offsetLeft + b.left;
    return [slot + clamp((at[0] - x0) * .12, -8, 8), clamp(at[1] - grab[1], b.top - 6, b.bottom - e.offsetHeight + 6)];
  };
  const glide = () => {
    const w = want(), k = still ? 1 : .38;
    pos = pos.map((p, i) => p + (w[i] - p) * k);
    ghost.style.transform = `translate(${pos[0]}px,${pos[1]}px)`;
    // Held near an end of a long list, the list comes along.
    const b = list.getBoundingClientRect(), y = at[1], push = !inside() ? 0 : y < b.top + 26 ? y - b.top - 26 : y > b.bottom - 26 ? y - b.bottom + 26 : 0;
    if (push && list.scrollHeight > list.clientHeight) { const s = list.scrollTop; list.scrollTop += clamp(push * .3, -12, 12); if (s !== list.scrollTop) sort(); }
    raf = requestAnimationFrame(glide);
  };
  const sort = () => {
    const mid = at[1] - grab[1] + e.offsetHeight / 2, l = [...list.children].filter(x => x !== e), i = l.findIndex(x => mid < rest(x) + x.offsetHeight / 2);
    const id = i < 0 ? null : [...els].find(([, x]) => x === l[i])?.[0], mine = S.tabs.filter(x => x.ws === t.ws && !x.pin);
    const next = id ? S.tabs.find(x => x.id === id) : l[i]?.dataset.g ? mine.find(x => x.g === l[i].dataset.g && x !== t) : null;
    if (mine[mine.indexOf(t) + 1] === (next ?? undefined)) return;
    S.tabs.splice(S.tabs.indexOf(t), 1);
    next ? S.tabs.splice(S.tabs.indexOf(next), 0, t) : S.tabs.push(t);
    const now = S.tabs.filter(x => x.ws === t.ws && !x.pin), j = now.indexOf(t), g = groupAt(t, now[j - 1], now[j + 1], !now.some(x => x !== t && x.g === t.g));
    g ? t.g = g : delete t.g;
    drawSide();
    els.get(t.id).classList.add('drag');
    tongue();
  };
  const move = m => {
    at = [m.clientX, m.clientY];
    if (!ghost) { if (Math.hypot(at[0] - x0, at[1] - y0) < 6) return; lift(); }
    const target = cur(), chip = document.elementFromPoint(...at)?.closest('.space');
    spot = null;
    // Over another space's button the tab goes there.
    into?.removeAttribute('data-into');
    into = chip && chip.dataset.ws !== t.ws && chip.dataset.ws !== PRIV && t.ws !== PRIV ? chip : null;
    if (into) { into.dataset.into = ''; zone?.remove(); zone = null; return; }
    // The open tab itself makes room for a second page beside it.
    if (!inside() && target.panes.length + (target === t ? 1 : t.panes.length) <= 4) {
      const a = rects({ ...target, panes: [0] })[0], left = at[0] < a.x + a.w / 2;
      spot = left ? 'left' : 'right';
      zone ??= document.body.appendChild(h('div', { class: 'drop' }));
      zone.style.cssText = `left:${left ? a.x : a.x + a.w / 2}px;top:${a.y}px;width:${a.w / 2}px;height:${a.h}px`;
    } else { zone?.remove(); zone = null; if (inside()) sort(); }
  };
  /** Ends the drag once, whichever way it ends. `keep` is false when it was called off. */
  const end = (v, keep) => {
    if (done) return;
    done = true;
    for (const [k, f] of on) (k === 'keydown' ? window : side).removeEventListener(k, f, true);
    if (side.hasPointerCapture(d.pointerId)) side.releasePointerCapture(d.pointerId);
    cancelAnimationFrame(raf); zone?.remove();
    if (!ghost) { if (keep) { const i = d.target.closest('.half')?.dataset.i; if (i && t.panes[i]) t.focus = +i; activate(t); } return; }
    drag.on = false; into?.removeAttribute('data-into');
    const to = keep && into && S.ws.find(w => w.id === into.dataset.ws);
    if (to) { t.ws = to.id; delete t.g; if (S.active[S.cur] === t.id) delete S.active[S.cur]; toast(tr('Moved to {0}', to.name), tr('View'), () => activate(t)); }
    const out = keep && !spot && (at[0] < -12 || at[1] < -12 || at[0] > innerWidth + 12 || at[1] > innerHeight + 12);
    if (!keep) { S.tabs.splice(0, S.tabs.length, ...was.tabs); was.g ? t.g = was.g : delete t.g; }
    else if (spot) {
      const target = cur(), own = target === t;
      if (own) e.classList.remove('drag'); else S.tabs.splice(S.tabs.indexOf(t), 1);
      // Dropped on the left the open tab stays there, and the new page comes to its right.
      const first = (spot === 'left') !== own;
      target.panes[first ? 'unshift' : 'push'](...own ? [{ id: uid(), url: 'ship:start', title: '' }] : t.panes);
      target.focus = first ? 0 : target.panes.length - 1;
    }
    render(); over();
    const home = !spot && !out && els.get(t.id), land = () => { ghost.remove(); home && home.classList.remove('drag'); };
    if (still || !home?.isConnected) { land(); if (out) moveOut(t, at); return; }
    home.classList.add('drag');
    ghost.animate([{ transform: ghost.style.transform }, { transform: `translate(${home.offsetLeft - list.offsetLeft + list.getBoundingClientRect().left}px,${rest(home)}px)` }], { duration: 220, easing: 'cubic-bezier(.2,.85,.2,1)', fill: 'forwards' }).finished.then(land, land);
  };
  const on = [['pointermove', move], ['pointerup', v => { at = [v.clientX, v.clientY]; end(v, true); }], ['pointercancel', v => end(v, false)], ['lostpointercapture', v => end(v, false)], ['keydown', v => { if (v.key === 'Escape' && ghost) { v.preventDefault(); v.stopPropagation(); end(v, false); } }]];
  for (const [k, f] of on) (k === 'keydown' ? window : side).addEventListener(k, f, true);
}

const chipMenu = (w, at) => w.id === PRIV ? menu([{ text: tr('Back to {0}', outside().name), icon: 'back', run: pausePrivate }, { text: tr('New private tab'), icon: 'plus', key: 'Ctrl+T', run: newTab }, { text: tr('Close all and erase the session'), icon: 'x', warn: true, run: endPrivate }], at) : spaceMenu(w, at);
function spaceMenu(w, at) {
  const make = !w;
  w ??= { id: uid(), icon: SPACE_ICONS.find(f => !S.ws.some(x => x.icon === f)) ?? 'globe', tint: Object.keys(TINTS).find(k => !S.ws.some(x => x.tint === k)) ?? 'sea', name: '' };
  const name = h('input', { class: 'field', value: w.name, placeholder: tr('Space name'), style: 'margin:4px 6px;width:calc(100% - 12px)' });
  w.mode ??= 'web';
  const keep = () => { w.name = name.value.trim() || tr('New space'); if (make && !S.ws.includes(w)) S.ws.push(w); if (make) S.cur = w.id; closeLayer(); render(); };
  name.onkeydown = e => e.key === 'Enter' && keep();
  const pick = (kids, on, act) => h('div', { class: 'grid' }, kids.map(([k, t, body, style]) => h('button', { type: 'button', title: t, 'aria-label': t, 'aria-pressed': on() === k, style, onclick: b => { act(k); pressed(b); if (!make) { wear(); drawSide(); save(); } } }, body)));
  const modes = h('div', { class: 'modes', role: 'group', 'aria-label': tr('Kind of space') }, Object.entries(MODES).filter(([k]) => has(k)).map(([k, [n, i, s]]) => h('button', { type: 'button', title: s, 'aria-pressed': w.mode === k, onclick: b => { w.mode = k; pressed(b); if (!make) redraw(); } }, icon(i), n)));
  const m = menu([name, modes, pick(SPACE_ICONS.map(k => [k, tr('{0} icon', k), icon(k)]), () => w.icon, k => { w.icon = k; }), pick(Object.entries(TINTS).map(([k, t]) => [k, tr('{0} colour', t[0]), h('i', { class: 'swatch' }), `--c:${accent(k)}`]), () => w.tint, k => { w.tint = k; }),
    { text: make ? tr('Create space') : tr('Done'), icon: 'check', run: keep },
    !make && S.ws.indexOf(w) > 0 && { text: tr('Move left'), icon: 'back', run: () => { const i = S.ws.indexOf(w); S.ws.splice(i - 1, 0, S.ws.splice(i, 1)[0]); render(); } },
    !make && { text: tr('Put the space to sleep to free RAM'), icon: 'moon', run: () => doze(S.tabs.filter(t => t.ws === w.id && t !== cur()).flatMap(t => t.panes)) }, !make && S.ws.filter(x => x.id !== PRIV).length > 1 && { text: tr('Delete the space and its tabs'), icon: 'x', warn: true, run: () => undoable(n => tr('Deleted {0} and {1} {1|tab|tabs}', w.name, n), () => { S.tabs.filter(t => t.ws === w.id).forEach(t => t.panes.forEach(kill)); S.tabs = S.tabs.filter(t => t.ws !== w.id); S.ws.splice(S.ws.indexOf(w), 1); if (S.cur === w.id) S.cur = S.ws[0].id; render(); }) }], at);
  name.focus();
  return m;
}
function tabMenu(t, at) {
  const p = paneOf(t), web = isWeb(p.url), c = cur(), priv = t.ws === PRIV, others = () => S.tabs.filter(x => x.ws === t.ws && x !== t && !x.pin).forEach(closeTab), away = S.ws.filter(w => w.id !== t.ws && w.id !== PRIV && !priv);
  menu([
    { text: t.pin ? tr('Unpin') : tr('Pin tab'), icon: 'pin', run: () => { t.pin = !t.pin; delete t.g; render(); } },
    ...(t.pin || priv ? [] : groupOf(t) ? [{ text: tr('Leave group'), icon: 'out', run: () => { delete t.g; const l = S.tabs.filter(x => x !== t), e = l.findLastIndex(x => x.ws === t.ws); l.splice(e + 1, 0, t); S.tabs = l; render(); } }] : [{ text: tr('Put in a new group'), icon: 'folder', run: () => newGroup(t, at) }, ...(S.groups ?? []).filter(g => S.tabs.some(x => x.g === g.id && x.ws === t.ws)).slice(0, 6).map(g => ({ text: tr('Add to {0}', g.name), icon: 'folder', run: () => { t.g = g.id; S.tabs.push(...S.tabs.splice(S.tabs.indexOf(t), 1)); render(); } }))]),
    t !== c && c.panes.length + t.panes.length <= 4 && { text: tr('Put beside the current page'), icon: 'split', run: () => { S.tabs.splice(S.tabs.indexOf(t), 1); c.panes.push(...t.panes); c.focus = c.panes.length - 1; render(); } },
    web && !priv && { text: tr('Keep in the side panel'), icon: 'side', run: () => addDock(p.url) }, web && { text: tr('Duplicate tab'), icon: 'copy', run: () => openTab(p.url) }, web && { text: tr('Copy address'), icon: 'copy', run: () => { copied(p.url, tr('Address copied')); } },
    web && live.has(p.id) && { text: live.get(p.id).muted ? tr('Unmute') : tr('Mute'), icon: 'mute', run: () => mute(p) }, t !== c && !priv && { text: tr('Put tab to sleep to free RAM'), icon: 'moon', run: () => doze(t.panes) },
    ...giveMenu(t, at), away.length > 0 && '-', ...away.map(w => ({ text: tr('Move to {0}', w.name), icon: 'out', run: () => { t.ws = w.id; delete t.g; if (S.active[S.cur] === t.id) delete S.active[S.cur]; render(); } })), '-',
    web && !priv && S.ws.filter(w => w.id !== PRIV).length > 1 && (set.rules?.[hostOf(p.url)] === t.ws ? { text: tr('Stop always opening {0} here', hostOf(p.url)), icon: 'x', run: () => { delete set.rules[hostOf(p.url)]; save('settings'); toast(tr('This site opens in the current space again')); } } : { text: tr('Always open {0} in this space', hostOf(p.url)), icon: 'pin', run: () => { (set.rules ??= {})[hostOf(p.url)] = t.ws; save('settings'); toast(tr('{0} will always open in {1}', hostOf(p.url), S.ws.find(w => w.id === t.ws)?.name)); } }),
    { text: tr('Close other tabs'), icon: 'x', run: () => priv ? others() : undoable(n => tr('Closed {0} {0|tab|tabs}', n), others) }, { text: tr('Close tab'), icon: 'x', key: 'Ctrl+W', warn: true, run: () => closeTab(t) },
  ], at);
}
