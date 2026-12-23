// The bookmark tree: folders have `kids`, pages have `url`. Nothing here touches the screen, so all of it is tested.

/** The list an item sits in, and its place there. */
export function spot(list, x) {
  const i = list.indexOf(x);
  if (i >= 0) return [list, i];
  for (const m of list) if (m.kids) { const s = spot(m.kids, x); if (s) return s; }
  return null;
}
const holds = (m, x) => m === x || !!m.kids?.some(k => holds(k, x));
/** Moves an item before, after or into another. A folder cannot go inside itself. Returns whether anything moved. */
export function move(list, x, to, where) {
  if (holds(x, to)) return false;
  const [from, i] = spot(list, x) ?? [];
  if (!from || !spot(list, to)) return false;
  from.splice(i, 1);
  if (where === 'in' && to.kids) to.kids.push(x);
  else { const [l, j] = spot(list, to); l.splice(j + (where === 'after' ? 1 : 0), 0, x); }
  return true;
}
/** Every folder as [folder, its path in words]. */
export const folders = (list, up = '') => list.filter(m => m.kids).flatMap(m => { const n = up ? `${up} / ${m.title}` : m.title; return [[m, n], ...folders(m.kids, n)]; });
/** The tree with only what matches, folders kept where something in them does. */
export const sift = (list, hit) => list.flatMap(m => { if (!m.kids) return hit(m) ? [m] : []; if (hit(m)) return [m]; const kids = sift(m.kids, hit); return kids.length ? [{ ...m, kids, from: m }] : []; });

// ---------------------------------------------------------------- groups of tabs
/** Keeps the tabs of a group side by side, at the place of its first one. The rest keep their order. */
export function gather(tabs) {
  const seen = new Set(), out = [];
  for (const t of tabs) {
    if (!t.g || t.pin) { out.push(t); continue; }
    const k = `${t.ws}|${t.g}`;
    if (!seen.has(k)) { seen.add(k); out.push(...tabs.filter(x => x.g === t.g && x.ws === t.ws && !x.pin)); }
  }
  return out;
}
/** The group of a tab dropped between two others: in the middle of one it joins, away from its own it leaves. */
export function groupAt(t, prev, next, alone) {
  if (prev?.g && prev.g === next?.g) return prev.g;
  return t.g && (alone || prev?.g === t.g || next?.g === t.g) ? t.g : undefined;
}

// ---------------------------------------------------------------- lists shared by several windows
/**
 * Takes what another window saved into the list in use here. Things keep their object, because open pages hold on
 * to them. `hold(id)` marks what is being worked on here; `late` means this window has changes not yet written,
 * so its own version stays and only new things come in.
 */
export function meld(mine, theirs, { hold = () => false, late = false } = {}) {
  const ids = l => l.every(x => x && typeof x === 'object' && x.id != null);
  if (!ids(mine) || !ids(theirs)) { if (!late) mine.splice(0, mine.length, ...theirs); return mine; }
  const old = new Map(mine.map(x => [x.id, x])), now = new Set(theirs.map(x => x.id));
  const next = theirs.map(x => {
    const m = old.get(x.id);
    if (!m) return x;
    if (!late && !hold(x.id)) { for (const k of Object.keys(m)) if (!(k in x)) delete m[k]; Object.assign(m, x); }
    return m;
  });
  mine.splice(0, mine.length, ...mine.filter(x => !now.has(x.id) && (late || hold(x.id))), ...next);
  return mine;
}
