// Several windows, and a separate Shifter for each person.
import { tr } from './words.js';
import { h, ask, S, save, icon, ib, menu, form, toast, title, paneOf, render, kill, accent, TINTS, openPage } from './app.js';
import { PRIV } from './extra.js';

const why = e => toast(String(e));
/** A further window with these tabs. It gets the workspace the tabs came from, so colours and mode stay. */
async function openWindow(tabs, at) {
  const w = { ...(S.ws.find(x => x.id === (tabs[0]?.ws ?? S.cur) && x.id !== PRIV) ?? S.ws.find(x => x.id !== PRIV)) }, list = tabs.map(t => { const n = { ...structuredClone(t), ws: w.id }; delete n.g; delete n.from; return n; });
  await ask('window', { state: { ws: [w], cur: w.id, tabs: list, active: { [w.id]: list[0]?.id }, rail: S.rail, hide: S.hide, side: S.side }, x: at?.[0], y: at?.[1] });
}
export const newWindow = () => openWindow([]).catch(why);

/** Takes a tab away from this window without counting it as closed. */
function letGo(t) {
  const l = S.tabs.filter(x => x.ws === t.ws && !x.pin), i = l.indexOf(t);
  t.panes.forEach(kill);
  S.tabs.splice(S.tabs.indexOf(t), 1);
  if (S.active[t.ws] === t.id) S.active[t.ws] = (l[i + 1] ?? l[i - 1] ?? S.tabs.find(x => x.ws === t.ws))?.id;
  render(); save();
}
const alone = t => !S.tabs.some(x => x !== t && x.ws === t.ws);
export async function moveOut(t, at) {
  if (t.ws === PRIV) return toast(tr("Private tabs can't move to another window"));
  if (alone(t)) return toast(tr('This space has only one tab'));
  try { await openWindow([t], at); letGo(t); } catch (e) { why(e); }
}
async function give(t, n) {
  if (alone(t)) return toast(tr('This space has only one tab'));
  try { await ask('give', { n, tabs: [structuredClone(t)] }); letGo(t); } catch (e) { why(e); }
}
const label = w => { const s = w.state, t = s?.tabs?.find(t => t.id === s.active?.[s.cur]); return `${w.n ? tr('Window {0}', w.n) : tr('First window')}${t ? `: ${title(paneOf(t)).slice(0, 28)}` : ''}`; };
export const giveMenu = (t, at) => t.ws === PRIV || alone(t) ? [] : [{ text: tr('Move to window'), icon: 'out', run: async () => {
  const l = await ask('windows');
  if (!l.length) return moveOut(t);
  menu([{ text: tr('New window'), icon: 'plus', run: () => moveOut(t) }, '-', ...l.map(w => ({ text: label(w), icon: 'copy', run: () => give(t, w.n) }))], at);
} }];

// ---------------------------------------------------------------- people
const dot = (p, o) => h('i', { class: 'face', style: `--g:${accent(p.tint)}`, ...o }, (p.name || '?').trim()[0].toUpperCase());
const enter = id => ask('person', { do: 'open', id }).catch(why);
function add(done) {
  form(tr('New profile'), [{ k: 'name', label: tr('Name') }, { k: 'tint', label: tr('Colour'), val: 'iris', opts: Object.entries(TINTS).map(([k, t]) => [k, t[0]]) }], tr('Create and open'), v => {
    if (!v.name) return tr('The profile needs a name');
    ask('person', { do: 'add', ...v }).then(() => done?.()).catch(why);
  });
}
export async function manyMenu(at) {
  const { now, list } = await ask('people');
  menu([...list.map(p => ({ text: p.id === now ? tr('{0} (in use)', p.name) : p.name, icon: 'user', run: () => p.id === now || enter(p.id) })), '-', { text: tr('New profile'), icon: 'plus', run: () => add() }, { text: tr('Manage profiles'), icon: 'gear', run: () => openPage('settings') }], at);
}
export function peopleView() {
  const e = h('div', { class: 'people' });
  const draw = async () => {
    const { now, list } = await ask('people');
    const edit = p => form(tr('Edit profile'), [{ k: 'name', label: tr('Name'), val: p.name }, { k: 'tint', label: tr('Colour'), val: p.tint, opts: Object.entries(TINTS).map(([k, t]) => [k, t[0]]) }], tr('Save'), v => { if (!v.name) return tr('The profile needs a name'); ask('person', { do: 'name', id: p.id, ...v }).then(draw).catch(why); });
    const drop = p => form(tr('Delete the profile {0}?', p.name), [{ k: 'ok', label: tr('Bookmarks, passwords, history and all other data of this profile will go to the Windows Recycle Bin. Type {0} to confirm.', p.name) }], tr('Delete profile'), v => { if (v.ok !== p.name) return tr("The name doesn't match"); ask('person', { do: 'drop', id: p.id }).then(() => { toast(tr('Profile moved to the Recycle Bin')); draw(); }).catch(why); });
    e.replaceChildren(h('p', { class: 's' }, tr('Each profile has its own accounts, bookmarks, history, extensions and settings, and runs as a separate Shifter, so it uses more RAM. Profiles are not locked: anyone using this Windows account can open them.')),
      ...list.map(p => h('div', { class: 'li' }, dot(p), h('span', { class: 'm' }, p.name, h('small', {}, p.id === now ? tr('In use') : p.open ? tr('Open now') : '')), p.id === now ? null : h('button', { class: 'btn', onclick: () => enter(p.id) }, tr('Open')), p.id ? ib('edit', tr('Edit the profile {0}', p.name), () => edit(p)) : null, p.id && p.id !== now ? ib('x', tr('Delete the profile {0}', p.name), () => drop(p)) : null)),
      h('div', { class: 'row', style: 'margin-top:12px' }, h('button', { class: 'btn go', onclick: () => add(draw) }, tr('New profile'))));
  };
  draw();
  return e;
}
