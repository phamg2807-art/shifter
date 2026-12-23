// Personalize: the page beside this panel is the user's own to colour, fill and arrange, and every change shows at once.
import { tr } from './words.js';
import { $, h, ask, set, save, space, icon, ib, form, menu, toast, uid, TINTS, accent, tintOf, wear, render, pressed, info, post } from './app.js';
import { homeSet, keepHome, setBack, BACKS, COLS, putPart, refresh } from './home.js';
import { partsOf, known } from './widgets.js';
import { music, keepMusic, addSongs, dropSong, pickSong } from './songs.js';
import { hexOf, lchOf, isHex } from './hue.js';

/** Asks for one picture or film; null when the user changed their mind. */
export const pickMedia = () => ask('media', {}).then(l => l[0] ?? null, x => (toast(String(x)), null));

// ---------------------------------------------------------------- themes
const sky = (back, a, b) => ({ back, sky: a ? [a, b] : undefined });
/** Ready to wear. Each one is made of the same choices the user has. */
export const READY = [
  { id: 'r0', name: tr('Shifter'), theme: 'light', oneTint: '', glass: 'soft', round: 18, home: sky('day') },
  { id: 'r1', name: tr('Peach morning'), theme: 'light', oneTint: '#c2553f', frame: '#f0a37e', glass: 'soft', round: 26, home: sky('own', '#f5a98f', '#ffe9d6') },
  { id: 'r2', name: tr('Lagoon'), theme: 'light', oneTint: '#00808f', frame: '#3fc1c0', glass: 'clear', round: 22, home: sky('own', '#0f8fa8', '#c9f3ea') },
  { id: 'r3', name: tr('Lavender'), theme: 'light', oneTint: '#7a55c7', frame: '#b79ae8', glass: 'soft', round: 26, home: sky('own', '#7d6bd0', '#f6dcee') },
  { id: 'r4', name: tr('Pine'), theme: 'dark', oneTint: '#5fbf8f', frame: '#2f7a5c', glass: 'soft', round: 18, home: sky('own', '#0c2b2a', '#4e8c78') },
  { id: 'r5', name: tr('Plum night'), theme: 'dark', oneTint: '#e07ab0', frame: '#8a3f7c', glass: 'soft', round: 26, home: sky('own', '#1b1035', '#8d4a86') },
  { id: 'r6', name: tr('Ink'), theme: 'oled', oneTint: '#9fb4ff', frame: '#9fb4ff', glass: 'solid', round: 11, home: sky('night') },
];
const HOME = ['back', 'sky', 'wall', 'dim', 'letters'];
const now = () => { const o = homeSet(); return { theme: set.theme, oneTint: set.oneTint, frame: set.frame, glass: set.glass, round: set.round, home: Object.fromEntries(HOME.map(k => [k, o[k]])) }; };
export function wearTheme(t) {
  Object.assign(set, { theme: t.theme, oneTint: t.oneTint, frame: t.frame, glass: t.glass, round: t.round, wearing: t.id });
  keepHome({ dim: 0, letters: 'auto', ...Object.fromEntries(Object.entries(t.home).filter(x => x[1] !== undefined)) });
  render(); refresh();
}
/** Something was changed by hand: a theme of the user's own follows, a ready one is left as it was. */
function changed() {
  const t = (set.themes ?? []).find(t => t.id === set.wearing);
  if (t) Object.assign(t, now()); else set.wearing = '';
  save('settings');
}
/** Files a look, a part or the music still needs; every other copy goes. Called once at the start. */
export function sweep() {
  if (info.win) return;
  const o = homeSet();
  post('sweep', { keep: [o.wall?.f, o.pic?.f, ...(set.themes ?? []).map(t => t.home?.wall?.f), ...music().list.map(s => s.f)].filter(Boolean) });
}

// ---------------------------------------------------------------- choosing colours
/** Three lines to drag for one colour: hue, colourfulness, lightness. Its code can be typed as well. */
function dye(name, hex, act, light = true) {
  let [l, c, u] = lchOf(hex);
  const code = h('input', { class: 'code num', value: hex, maxLength: 7, spellcheck: false, 'aria-label': tr('Colour code'), onchange: () => { const v = code.value.trim().replace(/^#?/, '#').toLowerCase(); if (!isHex(v)) { code.value = hex; return; } hex = v; [l, c, u] = lchOf(v); show(); act(hex); } }), dot = h('i');
  const line = (t, max, get, put, paint) => { const i = h('input', { type: 'range', class: 'hues', min: 0, max, step: max / 200, 'aria-label': `${name}, ${t}`, oninput: () => { put(+i.value); hex = hexOf([l, c, u]); show(); act(hex); } }); i.show = () => { if (document.activeElement !== i || +i.value !== get()) i.value = get(); i.style.setProperty('--g', paint()); }; return i; };
  const row = (n, f) => `linear-gradient(90deg,${Array.from({ length: n }, (_, i) => hexOf(f(i / (n - 1)))).join()})`;
  const lines = [line(tr('Hue'), 360, () => u, v => { u = v; if (c < .03) c = .12; }, () => row(13, x => [Math.max(.6, Math.min(.75, l)), .14, x * 360])), line(tr('Vividness'), .26, () => c, v => { c = v; }, () => row(5, x => [Math.max(.5, Math.min(.8, l)), x * .26, u])), light ? line(tr('Lightness'), 1, () => l, v => { l = v; }, () => row(7, x => [x, c, u])) : null].filter(Boolean);
  const show = () => { code.value = hex; dot.style.background = hex; lines.forEach(i => i.show()); };
  show();
  return h('div', { class: 'dye' }, h('div', { class: 'row' }, dot, h('span', { class: 'grow' }, name), code), lines);
}
const seg = (at, opts, act) => h('div', { class: 'seg', role: 'group' }, opts.map(([v, t]) => h('button', { 'aria-pressed': at === v, onclick: b => { pressed(b); act(v); } }, t)));
const sw = (name, on, act, small) => h('label', { class: 'opt' }, h('div', {}, name, small ? h('small', {}, small) : null), h('input', { type: 'checkbox', class: 'sw', checked: on, onchange: v => act(v.target.checked) }));
const part = (name, ...kids) => h('section', {}, h('h3', {}, name), kids);
const slide = (name, v, max, act) => { const i = h('input', { type: 'range', class: 'glider', min: 0, max, value: v, 'aria-label': name, oninput: () => { i.style.setProperty('--p', `${i.value / max * 100}%`); act(+i.value); } }); i.style.setProperty('--p', `${v / max * 100}%`); return h('div', { class: 'opt' }, h('div', {}, name), i); };

/** A theme as a small window: its ground, its frame, its colour. */
function face(t) {
  const o = t.home, [a, b] = { day: t.theme === 'light' ? ['#2c72e6', '#e6f1ff'] : ['#080f30', '#253d78'], dawn: ['#6385dd', '#ffd9ca'], dusk: ['#3f4299', '#f0a68c'], night: ['#080f30', '#253d78'], auto: ['#2c72e6', '#f0a68c'], own: o.sky, plain: t.theme === 'light' ? ['#fff', '#fff'] : ['#14151a', '#14151a'], photo: ['#7f9f8b', '#cfe0d4'] }[o.back] ?? ['#2c72e6', '#e6f1ff'];
  const k = tintOf(t.oneTint || space().tint, t.frame), [, ...c] = k[2][2];
  return h('i', { class: 'face2', style: `--a:${a};--b:${b};--f:${t.theme === 'light' ? `rgb(${c.join()})` : '#20222a'};--c:${k[t.theme === 'light' ? 1 : 3]};--r:${t.round / 3}px` }, h('u'));
}

const TABS = { look: [tr('Theme#own'), look], parts: [tr('Layout#home'), parts], sound: [tr('Music'), sound] };
let tab = 'look';
/** Opens beside the home page `e`; asked again, closes. */
export function studio(e, at) {
  if (e.querySelector('.studio')) return at || shut(e);
  if (at) tab = at;
  const box = h('div', { class: 'studiobody' }), names = h('div', { class: 'seg', role: 'group' });
  const show = (k = tab) => {
    const top = tab === k ? box.scrollTop : 0;
    tab = k;
    names.replaceChildren(...Object.entries(TABS).map(([n, [t]]) => h('button', { 'aria-pressed': n === k, onclick: () => show(n) }, t)));
    box.replaceChildren(...TABS[k][1](() => show()).filter(Boolean)); box.scrollTop = top;
    e.classList.toggle('arranging', k === 'parts'); e.trim?.();
    for (const w of e.querySelectorAll('.wg')) w.tabIndex = k === 'parts' ? 0 : -1;
  };
  e.told = () => { if (tab === 'parts') show(); };
  e.append(h('aside', { class: 'studio', 'aria-label': tr('Personalize'), onkeydown: v => { if (v.key === 'Escape') shut(e); } }, h('div', { class: 'row' }, h('h2', { class: 'grow' }, tr('Personalize')), ib('x', tr('Done'), () => shut(e))), names, box));
  e.classList.add('tuning'); show();
  names.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
}
function shut(e) { e.told = null; e.classList.remove('tuning', 'arranging'); e.trim?.(); const s = e.querySelector('.studio'); if (!s) return; s.classList.add('bye'); setTimeout(() => s.remove(), 200); }

function look(show) {
  const o = homeSet(), mine = set.themes ?? [], tint = set.oneTint, own = isHex(tint) ? tint : accentHex();
  const put = f => { f(); changed(); wear(); render(); refresh(); };
  const card = (t, my) => { const b = h('button', { class: 'theme', 'aria-pressed': set.wearing === t.id, onclick: () => { wearTheme(t); show(); } }, face(t), h('span', { class: 'cutoff' }, t.name)); if (my) b.oncontextmenu = v => { v.preventDefault(); edit(t, v, show); }; return h('div', { class: 'themebox' }, b, my ? ib('gear', tr('Edit {0}', t.name), v => edit(t, v.currentTarget, show)) : null); };
  return [
    part(tr('Themes'), h('div', { class: 'themes' }, mine.map(t => card(t, true)), h('div', { class: 'themebox' }, h('button', { class: 'theme new2', onclick: () => fresh(show) }, h('i', { class: 'face2' }, icon('plus')), h('span', {}, tr('Save this look')))), READY.map(t => card(t)))),
    part(tr('Background'), h('div', { class: 'swabs' }, BACKS.map(([k, n]) => h('button', { class: `swab ${k}`, 'aria-pressed': o.back === k, style: k === 'own' ? `--a:${o.sky[0]};--b:${o.sky[1]}` : null, onclick: async () => { if (await setBack(k, k === 'photo' && o.back === 'photo')) { changed(); show(); } } }, h('i'), n))),
      o.back === 'own' ? [dye(tr('Top of the sky'), o.sky[0], v => { keepHome({ sky: [v, homeSet().sky[1]] }); changed(); refresh(); }), dye(tr('Horizon'), o.sky[1], v => { keepHome({ sky: [homeSet().sky[0], v] }); changed(); refresh(); })] : null,
      o.back === 'photo' ? [h('p', { class: 'soft' }, o.wall?.film ? tr('Playing {0}. Videos up to 4K at 120 fps run on the graphics card and rest when Shifter is not in front.', o.wall.name ?? '') : tr('Pictures and videos both work, up to 4K at 120 fps.')), h('button', { class: 'btn', onclick: async () => { if (await setBack('photo', true)) { changed(); show(); } } }, tr('Choose another')), slide(tr('Dim'), o.dim, 70, v => { keepHome({ dim: v }); changed(); refresh(); })] : null,
      o.back === 'plain' ? null : h('div', { class: 'opt' }, h('div', {}, tr('Letters')), seg(o.letters, [['auto', tr('Auto')], ['light', tr('Light')], ['dark', tr('Dark')]], v => { keepHome({ letters: v }); changed(); refresh(); }))),
    part(tr('Colour'), h('div', { class: 'dots' }, [['', tr('By space'), ''], ...Object.entries(TINTS).map(([k, t]) => [k, t[0], accent(k)])].map(([k, n, c]) => h('button', { class: c ? '' : 'mix', title: n, 'aria-label': n, 'aria-pressed': tint === k, style: `--c:${c}`, onclick: () => { put(() => { set.oneTint = k; set.frame = ''; }); show(); } }))),
      dye(tr('My colour'), own, v => put(() => { set.oneTint = v; }), false), dye(tr('Frame'), isHex(set.frame) ? set.frame : own, v => put(() => { if (!isHex(set.oneTint)) set.oneTint = own; set.frame = v; }), false)),
    part(tr('Window'), h('div', { class: 'opt' }, h('div', {}, tr('Theme')), seg(set.theme, [['light', tr('Light')], ['dark', tr('Dark')], ['oled', 'OLED'], ['auto', tr('Auto')]], v => { put(() => { set.theme = v; }); show(); })),
      h('div', { class: 'opt' }, h('div', {}, tr('Glass frame')), seg(set.glass, [['clear', tr('Clear')], ['soft', tr('Medium')], ['solid', tr('Solid')]], v => put(() => { set.glass = v; }))),
      slide(tr('Corners'), set.round, 32, v => put(() => { set.round = v; }))),
  ];
}
const accentHex = () => tintOf(set.oneTint || space().tint)[1];
function fresh(show) {
  form(tr('Save this look'), [{ k: 'name', label: tr('Name'), val: tr('My theme {0}', (set.themes?.length ?? 0) + 1) }], tr('Save'), v => { if (!v.name) return tr('Give it a name'); const t = { id: uid(), name: v.name, ...now() }; set.themes = [t, ...set.themes ?? []]; set.wearing = t.id; save('settings'); show(); toast(tr('Saved. Changes you make now go into {0}.', v.name)); });
}
const edit = (t, at, show) => menu([
  { text: tr('Rename'), icon: 'edit', run: () => form(tr('Rename'), [{ k: 'name', label: tr('Name'), val: t.name }], tr('Save'), v => { if (!v.name) return tr('Give it a name'); t.name = v.name; save('settings'); show(); }) },
  { text: tr('Make a copy'), icon: 'copy', run: () => { set.themes = [{ ...structuredClone(t), id: uid(), name: tr('{0} copy', t.name) }, ...set.themes]; save('settings'); show(); } },
  { text: tr('Delete'), icon: 'x', warn: true, run: () => { const old = set.themes; set.themes = old.filter(x => x !== t); save('settings'); show(); toast(tr('Deleted {0}', t.name), tr('Undo'), () => { set.themes = old; save('settings'); show(); }); } }], at);

function parts(show) {
  const o = homeSet(), on = Object.values(o.cols).flat(), spare = c => o.cols[c].length;
  const add = k => { putPart(k, k === 'clock' ? 'mid' : spare('left') <= spare('right') ? 'left' : 'right'); $(`.wg-${k}`)?.scrollIntoView({ block: 'nearest' }); };
  return [
    h('p', { class: 'soft' }, tr('Drag any part on the page to another place or column. With the keyboard, select one and press the arrow keys.')),
    part(tr('Parts'), h('div', { class: 'partlist' }, Object.entries(partsOf()).filter(([k, x]) => known(k) && !x[4]?.stay).map(([k, [n, i]]) => h('button', { 'aria-pressed': on.includes(k), onclick: () => on.includes(k) ? putPart(k, null) : add(k) }, icon(i), h('span', { class: 'cutoff' }, n), icon(on.includes(k) ? 'check' : 'plus'))))),
    part(tr('Clock'), sw(tr('12-hour clock'), !!o.h12, v => { keepHome({ h12: v }); }), sw(tr('Seconds'), !!o.secs, v => { keepHome({ secs: v }); }),
      h('label', { class: 'f' }, tr('Your name in the greeting'), h('input', { class: 'field', value: o.name ?? '', maxLength: 30, oninput: v => keepHome({ name: v.target.value.trim() }) }))),
    h('button', { class: 'btn', style: 'justify-self:start', onclick: () => { const was = homeSet().cols; keepHome({ cols: COLS }); refresh(); show(); toast(tr('The first layout is back'), tr('Undo'), () => { keepHome({ cols: was }); refresh(); show(); }); } }, tr('Back to the first layout')),
  ];
}
function sound(show) {
  const m = music();
  return [
    part(tr('Your songs'), m.list.length ? h('div', { class: 'songlist' }, m.list.map((s, i) => h('div', { class: 'li' }, h('button', { class: 'm', style: 'text-align:left', 'aria-current': i === m.at, onclick: () => { pickSong(i); show(); } }, s.name), ib('x', tr('Remove {0}', s.name), () => { dropSong(i); show(); })))) : h('p', { class: 'soft' }, tr('MP3, M4A, FLAC, WAV, OGG. Shifter keeps a copy, so the originals can move.')),
      h('button', { class: 'btn go', style: 'justify-self:start', onclick: () => addSongs().then(() => { if (music().list.length && !Object.values(homeSet().cols).flat().includes('music')) putPart('music', 'left'); show(); }) }, icon('plus'), tr('Add songs'))),
    part(tr('Playing'), slide(tr('Volume'), Math.round(m.vol * 100), 100, v => keepMusic({ vol: v / 100 })),
      sw(tr('Start with the home page'), m.auto, v => keepMusic({ auto: v })), sw(tr('Keep playing on other tabs'), m.stay, v => keepMusic({ stay: v }), tr('It always goes quiet while a tab plays sound.')), sw(tr('Shuffle'), m.mix, v => keepMusic({ mix: v }))),
  ];
}
