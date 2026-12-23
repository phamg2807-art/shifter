// The AI workspace board: widgets the user picks, sizes and orders. Each workspace keeps its own.
import { tr } from './words.js';
import { h, save, set, store, S, cur, paneOf, icon, ib, menu, form, toast, openTab, openSet, space, fav, title, hostOf, uid, when, copied, leave } from './app.js';
import { places } from './home.js';
import { meters, complete, findModels, modelBox, toggle, running, rich, watch, addNote, editNote, editJob, openLab } from './lab.js';
import { timer, cards, cardSide, days, addDay } from './study.js';
import { whenText, nextRun, openFlow, busy } from './flow.js';

const AI = [['Claude', 'https://claude.ai/new'], ['ChatGPT', 'https://chatgpt.com/'], ['Gemini', 'https://gemini.google.com/app'], ['Perplexity', 'https://www.perplexity.ai/'], ['Hugging Face', 'https://huggingface.co/models'], ['AI Studio', 'https://aistudio.google.com/']];
const PROMPTS = [[tr('Summarise'), tr('Summarise the following in 5 key points:\n')], [tr('Explain code'), tr('Explain the following code: what each part does and whether it has any bugs:\n')], [tr('Rewrite'), tr('Rewrite the following to be concise and clear, keeping the meaning:\n')], [tr('Translate to English'), tr('Translate into natural English:\n')]];
export const LAYOUTS = {
  lab: [tr('Control room'), [['ask', 8], ['sites', 4], ['meters', 12], ['models', 4], ['jobs', 4], ['autos', 4]]],
  write: [tr('Writing and research'), [['ask', 8], ['prompts', 4], ['notes', 8], ['sets', 4], ['sites', 6], ['tasks', 6]]],
  study: [tr('Study corner'), [['focus', 4], ['cards', 8], ['tasks', 4], ['days', 4], ['notes', 4], ['tiles', 12]]],
  code: [tr('Coding'), [['tasks', 4], ['jobs', 8], ['sets', 4], ['ask', 8], ['meters', 12]]],
};
const soft = t => h('p', { class: 'soft' }, t);
const more = (t, run) => h('button', { onclick: run }, t);
let prompt = null; // fills the question box, when the board has one

export const W = {
  ask: [tr('Ask AI'), 'chat', e => {
    const box = h('textarea', { rows: 2, placeholder: tr('Ask the selected model'), 'aria-label': tr('Question') }), who = h('small', { class: 'soft grow cutoff' }), out = h('div', { class: 'msg answer', hidden: true }), acts = h('div', { class: 'row', hidden: true });
    const send = h('button', { class: 'btn go', 'aria-label': tr('Send'), onclick: () => run() }, icon('send'));
    let last = '';
    const run = async () => {
      const q = box.value.trim();
      if (!q || send.disabled) return;
      send.disabled = true; out.hidden = false; acts.hidden = true; out.className = 'msg answer busy'; out.replaceChildren();
      try { last = await complete([{ role: 'user', content: q }], t => out.replaceChildren(...rich(t))); acts.hidden = false; out.className = 'msg answer'; } catch (x) { out.className = 'msg answer bad'; out.textContent = String(x); }
      send.disabled = false;
    };
    box.onkeydown = v => { if (v.key === 'Enter' && !v.shiftKey && !v.isComposing) { v.preventDefault(); run(); } };
    acts.append(h('button', { class: 'btn', onclick: () => { addNote({ title: box.value.trim().slice(0, 80), text: last }); toast(tr('Saved to notes')); } }, tr('Save as note')), h('button', { class: 'btn', onclick: () => { copied(last, tr('Answer copied')); } }, tr('Copy')));
    e.append(h('div', { class: 'ask' }, box, h('div', { class: 'row', style: 'padding:2px 4px 4px 11px' }, who, send)), out, acts);
    findModels().then(() => { who.textContent = set.model?.id ?? tr('No model yet. Add one in Lab, under Models.'); });
    prompt = t => { box.value = t; box.focus(); box.setSelectionRange(t.length, t.length); };
    return () => { prompt = null; };
  }, () => more(tr('Longer chat'), () => openLab('chat'))],
  meters: [tr('Machine stats'), 'pulse', meters],
  models: [tr('Models'), 'chip', e => { e.append(modelBox()); }, () => more(tr('Manage'), () => openLab('models')), 'models'],
  jobs: [tr('Processes'), 'term', e => { e.append(...store.jobs.length ? store.jobs.map(j => h('div', { class: 'li' }, h('span', { class: `dot${running.has(j.id) ? ' run' : ''}` }), h('span', { class: 'm' }, j.name), toggle(j))) : [soft(tr('Model servers, bots, scripts. Start and stop them from here.')), h('button', { class: 'btn', onclick: () => editJob() }, tr('Add a process'))]); }, () => more(tr('Manage'), () => openLab('jobs')), 'jobs'],
  autos: [tr('Workflows'), 'bolt', e => { const l = [...store.flows].sort((a, b) => b.on - a.on); e.append(...l.length ? l.slice(0, 6).map(f => h('button', { class: 'li', onclick: () => openFlow(f) }, h('span', { class: `dot${busy.has(f.id) ? ' run' : f.ok === false ? ' bad' : f.on ? ' run' : ''}` }), h('span', { class: 'm' }, f.name, h('small', {}, whenText(f))), nextRun(f, h('time', { class: 'num' }), t => when(t / 1000)))) : [soft(tr('Shifter reads pages, asks AI, runs commands and reports back when you want it to.')), h('button', { class: 'btn', onclick: () => openLab('flows') }, tr('Create a workflow'))]); }, () => more(tr('Manage'), () => openLab('flows')), 'autos'],
  tasks: [tr('Tasks'), 'check', (e, p, most = 7) => {
    const list = h('div'), add = h('input', { class: 'line', placeholder: tr('Type a task and press Enter'), 'aria-label': tr('Add a task') });
    const draw = () => list.replaceChildren(...store.tasks.filter(t => t.col < 2).slice(0, most).map(t => h('label', { class: 'li' }, h('input', { type: 'checkbox', class: 'tick', onchange: () => { t.col = 2; save('tasks'); setTimeout(draw, 260); } }), h('span', { class: 'm' }, t.text))));
    add.onkeydown = v => { const x = add.value.trim(); if (v.key !== 'Enter' || v.isComposing || !x) return; store.tasks.unshift({ id: uid(), text: x, col: 0 }); save('tasks'); add.value = ''; draw(); };
    draw(); e.append(list, add);
  }, () => more(tr('Open board'), () => openLab('board'))],
  notes: [tr('Notes'), 'edit', (e, p, most = 5) => { e.append(...store.notes.length ? store.notes.slice(0, most).map(n => h('button', { class: 'li', onclick: () => editNote(n) }, h('span', { class: 'm' }, n.title || (n.text ?? '').slice(0, 90)))) : [soft(tr('Notes from AI, from web pages and your own.'))]); }, () => more(tr('Add'), () => editNote()), 'board'],
  prompts: [tr('Saved prompts'), 'book', e => {
    const list = set.prompts ??= PROMPTS.map(([name, text]) => ({ name, text }));
    const use = p => { if (prompt) return prompt(p.text); copied(p.text, tr('Prompt copied')); };
    e.append(...list.map(p => h('div', { class: 'li' }, h('button', { class: 'm', style: 'text-align:left', title: p.text, onclick: () => use(p) }, p.name), ib('edit', tr('Edit {0}', p.name), () => editPrompt(p)))));
  }, () => more(tr('Add'), () => editPrompt()), 'prompts'],
  sites: [tr('AI sites'), 'globe', e => { e.append(h('div', { class: 'tray' }, AI.map(([n, u]) => h('button', { class: 'tile', title: u, onclick: () => openTab(u) }, fav(u), h('span', {}, n))))); }, () => more(tr('Open 3 side by side'), () => openSet({ panes: AI.slice(0, 3).map(x => x[1]) }))],
  sets: [tr('Pane sets'), 'split', e => {
    const l = set.sets ?? [];
    e.append(...l.length ? l.map(s => h('div', { class: 'li' }, h('span', { class: 'row', style: 'gap:3px' }, s.panes.map(u => fav(u))), h('button', { class: 'm', style: 'text-align:left', onclick: () => openSet(s) }, s.name), ib('x', tr('Delete {0}', s.name), () => { l.splice(l.indexOf(s), 1); save('settings'); watch.tell('sets'); }))) : [soft(tr('Save the pages you have side by side and reopen them all with one click.'))]);
  }, () => more(tr('Save the open set'), b => {
    const l = S.tabs.filter(t => t.panes.length > 1);
    l.length ? menu(l.map(t => ({ text: t.panes.map(title).join(' + ').slice(0, 60), icon: 'split', run: () => saveSet(t) })), b.currentTarget) : toast(tr('No tab is split right now'));
  }), 'sets'],
  focus: [tr('Focus'), 'clock', timer],
  cards: [tr('Flashcards'), 'cards', cards, cardSide, 'cards'],
  days: [tr('Exam dates'), 'cap', days, () => more(tr('Add'), addDay), 'days'],
  tiles: [tr('Shortcuts#home'), 'star', (e, p) => { const t = h('div', { class: 'tray' }); e.append(t); places(t, p); }],
};

export function saveSet(t) {
  form(tr('Save this set'), [{ k: 'name', label: tr('Name'), val: t.panes.map(p => hostOf(p.url) || title(p)).join(', ').slice(0, 60) }], tr('Save'), v => {
    if (!v.name) return tr('Give this set a name');
    (set.sets ??= []).push({ name: v.name, panes: t.panes.map(p => p.url), x: t.x, y: t.y, rows: t.rows });
    save('settings'); setTimeout(() => watch.tell('sets')); toast(tr('Set saved'));
  });
}
function editPrompt(p) {
  form(p ? tr('Edit prompt') : tr('New prompt'), [{ k: 'name', label: tr('Name'), val: p?.name }, { k: 'text', label: tr('Content'), val: p?.text, area: 6 }], tr('Save'), v => {
    if (!v.name || !v.text) return tr('A name and some content are needed');
    p ? Object.assign(p, v) : set.prompts.push(v);
    save('settings'); setTimeout(() => watch.tell('prompts'));
  });
}

/** Draws the board into `root`; returns what stops it. */
export function boardView(root, p = paneOf(cur())) {
  const w = space(), grid = h('div', { class: 'bento widgets' }), bar = h('div', { class: 'row deskbar' });
  let edit = false, held = null, last = null;
  const stops = new Map(), els = new Map();
  w.board ??= (LAYOUTS[w.mode] ?? LAYOUTS.lab)[1].map(x => [...x]);
  const keep = () => { save(); draw(); };
  const fill = (x, body) => { stops.get(x)?.(); body.replaceChildren(); stops.set(x, W[x[0]][2](body, p)); };
  const card = x => {
    const [name, ic, , side] = W[x[0]], body = h('div');
    const e = h('section', { class: 'card widget' }, h('h3', {}, h('span', { class: 'row' }, icon(ic), name), h('span', { class: 'side' }, side?.())), body);
    e.body = body;
    // Plain pointer events: the card follows no ghost, it moves as soon as it is over another one.
    e.onpointerdown = v => { if (!edit || v.button || v.target.closest('button')) return; held = x; e.setPointerCapture(v.pointerId); e.classList.add('drag'); };
    e.onpointermove = v => {
      if (held !== x) return;
      const o = w.board.find(q => { if (q === x) return false; const r = els.get(q).getBoundingClientRect(), dx = v.clientX - r.x, dy = v.clientY - r.y; return dx > r.width * .2 && dx < r.width * .8 && dy > r.height * .15 && dy < r.height * .85; });
      if (!o || o === last) { if (!o) last = null; return; }
      last = o; const l = w.board, b = l.indexOf(o); l.splice(l.indexOf(x), 1); l.splice(b, 0, x); order();
      e.setPointerCapture(v.pointerId); // moving a node in the page drops its capture
    };
    e.onpointerup = e.onpointercancel = () => { if (held !== x) return; held = last = null; e.classList.remove('drag'); keep(); };
    fill(x, body);
    return e;
  };
  const move = (x, d) => { const l = w.board, i = l.indexOf(x), j = i + d; if (j < 0 || j >= l.length) return; l.splice(i, 1); l.splice(j, 0, x); keep(); };
  const tools = x => h('span', { class: 'side row', style: 'gap:0' }, ib('back', tr('Move earlier'), () => move(x, -1)), ib('fwd', tr('Move later'), () => move(x, 1)), ib('full', tr('Change width'), () => { x[1] = { 4: 6, 6: 8, 8: 12 }[x[1]] ?? 4; keep(); }), ib('x', tr('Remove from board'), () => { w.board.splice(w.board.indexOf(x), 1); keep(); }));
  /** Puts cards in place and lets each one slide from where it was. */
  const order = () => {
    const from = new Map([...grid.children].map(c => [c, c.getBoundingClientRect()]));
    w.board.forEach((x, i) => { const e = els.get(x); e.style.setProperty('--n', x[1]); if (grid.children[i] !== e) grid.insertBefore(e, grid.children[i] ?? null); });
    if (set.motion !== 'off') for (const [c, a] of from) { const b = c.getBoundingClientRect(); if (a.x !== b.x || a.y !== b.y) c.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.85,.2,1)' }); }
  };
  const draw = () => {
    for (const [x, e] of els) if (!w.board.includes(x)) { stops.get(x)?.(); stops.delete(x); els.delete(x); leave(e, { opacity: 0, transform: 'scale(.95)' }, 170); }
    for (const x of w.board) { if (!els.has(x)) els.set(x, card(x)); const e = els.get(x); e.querySelector('.side').replaceWith(edit ? tools(x) : h('span', { class: 'side' }, W[x[0]][3]?.())); }
    grid.classList.toggle('edit', edit);
    order();
    const left = Object.keys(W).filter(k => !w.board.some(x => x[0] === k));
    bar.replaceChildren(h('h1', { class: 'grow' }, w.name),
      ...(edit ? [h('button', { class: 'btn', onclick: b => menu(Object.entries(LAYOUTS).map(([, [n, l]]) => ({ text: n, icon: 'max', run: () => { w.board = l.map(x => [...x]); keep(); } })), b.currentTarget) }, tr('Ready-made layouts')),
        h('button', { class: 'btn', disabled: !left.length, onclick: b => menu(left.map(k => ({ text: W[k][0], icon: W[k][1], run: () => { w.board.push([k, 4]); keep(); } })), b.currentTarget) }, icon('plus'), tr('Add a widget'))] : []),
      h('button', { class: `btn${edit ? ' go' : ''}`, onclick: () => { edit = !edit; draw(); } }, icon(edit ? 'check' : 'edit'), edit ? tr('Done') : tr('Arrange')));
  };
  const un = watch(t => { for (const [x, e] of els) if (W[x[0]][4] === t) fill(x, e.body); });
  root.append(bar, grid);
  draw();
  return () => { un(); stops.forEach(f => f?.()); };
}
