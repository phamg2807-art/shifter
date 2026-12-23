// The AI conversations: several at once, each with its own model, instructions, attachments and tools.
import { tr, LOCALE } from './words.js';
import { h, uid, held, icon, ib, set, store, save, toast, form, menu, live, title, fav, cur as tabNow, curPane, isWeb, hostOf, secret, exam, lite, over, ask, leave } from './app.js';
import { stream, hush, findModels, rich, modelPick, noModel, addNote, models, openLab } from './lab.js';
import { toApi, tokens, fork, flip, needs, urlsIn, byDay, stuck, planOf } from './talk.js';
import { TOOLS, SPEC, RULES, takeBack, openPages, readPane, look } from './tools.js';
import { paneFor, wake, facts, shoot } from './hands.js';

const ROUNDS = 40, CALLS = 8; // enough for real work, short enough to end a model that runs in circles
let cur = null, add = [], view = null; // the open conversation, what waits to be sent with the next question, the view on screen
const run = new Map(); // conversation id -> { sid, stop }
const asks = new Map(); // tool call -> answers its question
const given = new Map(); // conversation id -> addresses Shifter itself told the model
const hands = new Map(); // conversation id -> { host: 'all' | 'step' }, until Shifter closes
const noTools = new Set(), noEyes = new Set(), keyOf = m => `${m?.srv || ''}|${m?.base}|${m?.id}`;
const keep = () => { store.chats = store.chats.slice(0, 60); store.chats.slice(12).forEach(c => c.msgs.forEach(m => { delete m.pics; })); save('chats'); };
let ready = false;
function first() {
  if (ready) return;
  ready = true;
  // The single conversation of earlier versions moves into the list once.
  if (Array.isArray(store.chat) && store.chat.length && !set.chatted) store.chats.push({ id: uid(), title: tr('Earlier chat'), at: Date.now(), msgs: store.chat.map(({ role, content, show, bad }) => ({ role, content, show, bad })) });
  if (!set.chatted) { set.chatted = true; save('settings'); }
  // An answer cut off by closing Shifter is no longer being written.
  for (const c of store.chats) for (const m of c.msgs) { delete m.busy; m.rounds?.forEach(r => r.calls.forEach(k => { if (k.state === 'ask' || k.state === 'run') { k.state = 'bad'; k.out ||= tr('Stopped'); } })); }
}
/** A picture and a question about it, ready in a new conversation. The user presses send. */
export const attachPicture = (pic, name, q) => { cur = null; add = [{ pic, name }]; draft = q; };
let draft = '';
export function attach(p, sel) { cur = null; add = [sel ? { text: sel.slice(0, 20000), name: tr('Excerpt: {0}', title(p)) } : { p }]; }

// ---------------------------------------------------------------- answering
const modelOf = c => c?.model && models()?.find(m => keyOf(m) === keyOf(c.model)) || c?.model || set.model;
const known = c => [...given.get(c.id) ?? [], ...c.msgs.flatMap(m => m.role === 'user' ? [...urlsIn(m.show ?? m.content ?? ''), ...(m.pages ?? []).map(p => p.url)] : [])];

const question = async (c, m, k, why) => { k.state = 'ask'; k.why = why; paint(c, m); band(c, k); requestAnimationFrame(() => document.querySelector('.grant')?.scrollIntoView({ block: 'nearest' })); const v = await new Promise(ok => asks.set(k, ok)); asks.delete(k); band(c, k); return v; };
/** One step on a page: the site first, then the step itself, then a fresh look at what it did. */
async function handle(c, job, m, k, t, a) {
  const p = paneFor(a.id), may = hands.get(c.id) ?? hands.set(c.id, {}).get(c.id);
  k.host = hostOf(p.url); k.state = 'run'; paint(c, m);
  await wake(p);
  const read = () => facts(p, t.ref ? a.ref ?? '' : null);
  let f = await read(), waited = false;
  k.host = f.host; k.f = { name: f.name };
  if (!may[f.host]) {
    const v = await question(c, m, k, 'hands');
    if (!v) throw job.stop ? tr('Stopped') : tr('The user did not allow this page to be controlled');
    may[f.host] = v; c.may = true; waited = true;
  }
  if (f.off && t.ref) throw tr('This item is disabled');
  const [level, why] = await ask('care', { act: t.act, key: a.key, f: { ...f, name: (f.name ?? '').normalize('NFC'), away: !!f.href && URL.canParse(f.href) && new URL(f.href).host !== f.host } });
  if (level === 'never') throw tr('{0} Use ask_user so the user does it themselves.', why);
  if (level === 'ask' || may[f.host] === 'step' && !['look', 'scroll', 'wait'].includes(t.act)) {
    k.f = { name: f.name, why, fields: f.submits || t.act === 'press' ? f.form?.fields : null };
    if (!await question(c, m, k, 'risk')) throw job.stop ? tr('Stopped') : tr('The user did not allow this step');
    waited = true;
  }
  if (waited) { const now = await read(); if (now.host !== f.host || now.name !== f.name || now.href !== f.href || now.form?.to !== f.form?.to) throw tr('The page changed while waiting. Use look again.'); f = now; }
  if (job.stop) throw tr('Stopped');
  k.state = 'run'; paint(c, m); band(c, k);
  await t.run(p, a, f);
  const v = await look(p);
  if (!may[v.host]) { k.out = tr('Step done. The tab moved to {0}, which you may not see yet. Call look to ask for permission.', v.host); return; }
  k.out = `${t.act === 'look' ? '' : tr('Step done. The page now:\n')}${v.say}`;
  // Kept off the saved conversation: a picture of a page is only for now.
  if (job.eyes) await shoot(p, v).then(shot => Object.defineProperty(k, 'shot', { value: shot, configurable: true }), x => { k.out += tr('\n\n(Could not take a picture: {0})', x); });
}
/** Says over any page that the AI is at work there, with the way to stop it. */
function band(c, k) {
  const old = document.querySelector('#aihand:not(.going)'), on = k && run.has(c.id) && !run.get(c.id).stop && (k.host || k.state === 'ask');
  if (on) old?.remove(); else leave(old, { opacity: 0, transform: 'translateY(14px)' }, 170);
  if (on) {
    const need = k.state === 'ask';
    if (need && view) return over(); // the question itself is in sight
    document.body.append(h('div', { id: 'aihand', class: `float${need ? ' need' : ''}`, role: 'status' }, h('i'), h('span', { class: 'cutoff' }, need ? tr('AI is waiting for your answer') : tr('AI is controlling {0}', k.host)), need && !view ? h('button', { class: 'btn', onclick: () => { cur = c; openLab('chat'); } }, tr('View')) : null, h('button', { class: 'btn go', onclick: () => halt(c) }, tr('Stop'))));
  }
  over();
}

async function useTool(c, job, m, k) {
  const t = TOOLS[k.name];
  try {
    if (!t) throw tr('There is no tool called {0}', k.name);
    let a;
    try { a = JSON.parse(k.args || '{}'); } catch { throw tr('The tool arguments are malformed'); }
    if (job.stop) throw tr('Stopped');
    if (exam.on || secret()) throw tr('Tools do not run in exam mode or in private tabs');
    for (let why; (why = needs(t.kind, t.url && String(a[t.url] ?? ''), c.may, known(c)));) {
      const yes = await question(c, m, k, why);
      if (!yes) throw job.stop ? tr('Stopped') : tr('The user did not allow it');
      if (why === 'url') { given.set(c.id, [...given.get(c.id) ?? [], a[t.url]]); if (t.kind === 'read') c.may = true; } else c.may = true;
    }
    if (k.name === 'ask_user') { const v = await question(c, m, k, 'user'); if (!v) throw job.stop ? tr('Stopped') : tr('The user did not answer'); k.out = tr('The user answered: {0}', v); k.said = v; k.state = 'ok'; return paint(c, m); }
    if (k.name === 'plan') m.plan = planOf(a.steps);
    if (t.kind === 'act') { await handle(c, job, m, k, t, a); k.state = 'ok'; return paint(c, m); }
    k.state = 'run'; paint(c, m);
    const r = await t.run(a, u => given.set(c.id, [...given.get(c.id) ?? [], u]));
    [k.out, k.undo] = Array.isArray(r) ? r : [r];
    k.state = 'ok';
  } catch (x) { k.out = tr('Error: {0}', x); k.state = 'bad'; }
  paint(c, m);
}
async function answer(c, alts) {
  const model = modelOf(c), m = { role: 'assistant', content: '', busy: true, by: model?.id, ...alts }, job = { stop: false };
  c.msgs.push(m); run.set(c.id, job); held.add(c.id); show(c);
  try {
    for (let n = 0; ;) {
      const can = set.tools !== false && !noTools.has(keyOf(model)), eyes = job.eyes = set.eyes !== false && !noEyes.has(keyOf(model)), shown = eyes && m.rounds?.some(r => r.calls.some(k => k.shot)), sys = [can && RULES(), c.sys].filter(Boolean).join('\n\n');
      job.sid = uid(); m.content = '';
      let r;
      try { r = await stream(toApi(c.msgs, sys, can, eyes), { model, id: job.sid, tools: can ? { tools: SPEC, ...(n >= ROUNDS ? { tool_choice: 'none' } : {}) } : {} }, v => { m.content = v.text; m.think = v.think; view?.grow(c, m); }); } catch (x) {
        if (shown && !m.content && /image|vision|visual|multi.?modal|content.{0,40}(string|text)|unsupported/i.test(String(x))) { noEyes.add(keyOf(model)); continue; }
        if (can && !m.content && /tool|function.?call/i.test(String(x))) { noTools.add(keyOf(model)); m.plain = true; continue; }
        throw x;
      }
      m.content = r.text; m.think = r.think;
      if (!can) r.calls = []; // never run what was not offered
      if (r.calls.length && n >= ROUNDS) m.err = tr('AI used tools {0} times in a row without finishing, so Shifter stopped it.', ROUNDS);
      if (job.stop || !r.calls.length || n >= ROUNDS) break;
      const round = { say: r.text, think: r.think, back: r.back, calls: r.calls.slice(0, CALLS).map(k => ({ ...k, id: k.id || uid(), state: 'run' })) };
      (m.rounds ??= []).push(round); m.content = m.think = '';
      paint(c, m); n++;
      for (const k of round.calls) await useTool(c, job, m, k);
      if (job.stop) break;
      if (job.note) { round.note = job.note; job.note = ''; paint(c, m); }
      if (stuck(m.rounds)) { m.err = tr('AI repeated the same step three times and nothing changed, so Shifter stopped it.'); break; }
    }
    if (!m.content && !m.rounds && !job.stop) m.err = tr('The model gave no answer.');
    if (job.stop) m.cut = true;
  } catch (x) { m.err = String(x); }
  delete m.busy; run.delete(c.id); held.delete(c.id); c.at = Date.now(); keep();
  band(c);
  view?.end(c, m);
  if (job.note && !job.stop) { c.msgs.push({ role: 'user', show: job.note, content: job.note }); return answer(c); }
  if (c.auto && !m.err && !m.cut) name(c, model);
}
async function name(c, model) {
  delete c.auto;
  const t = await stream([{ role: 'user', content: tr('Give the following conversation a short title of at most 6 words, in the language the question is written in (if it is only a few words, in {2}). Return only the title, no quotes.\n\nQuestion: {0}\nAnswer: {1}', c.msgs[0].show.slice(0, 500), c.msgs[1]?.content.slice(0, 500) ?? '', new Intl.DisplayNames('en', { type: 'language' }).of(LOCALE.slice(0, 2))) }], { model }).then(r => r.text.split('\n')[0].replace(/^["“*#\s]+|["”*.\s]+$/g, '').slice(0, 60), () => '');
  if (t) { c.title = t; keep(); view?.names(); }
}
function halt(c) {
  const job = run.get(c.id);
  if (!job) return;
  job.stop = true; hush(job.sid); band(c);
  c.msgs.at(-1).rounds?.at(-1).calls.forEach(k => asks.get(k)?.(false));
}
const paint = (c, m) => view?.paint(c, m), show = c => view?.show(c);

// ---------------------------------------------------------------- attachments
const small = async file => { // pictures travel no larger than a model can use
  const b = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(b.width, b.height)), cv = new OffscreenCanvas(Math.max(1, b.width * k), Math.max(1, b.height * k)), x = cv.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(b, 0, 0, cv.width, cv.height);
  const blob = await cv.convertToBlob({ type: 'image/jpeg', quality: .85 });
  return new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
};
async function take(files) {
  for (const f of files) {
    try {
      if (add.length >= 10) return toast(tr('A question can carry up to 10 attachments'));
      if (f.type.startsWith('image/')) { add.push({ pic: await small(f), name: f.name }); continue; }
      if (f.size > 2e6) { toast(tr('{0} is larger than 2 MB', f.name)); continue; }
      const t = await f.text();
      if (t.includes('\0') || t.startsWith('%PDF')) { toast(tr("{0} can't be read. Shifter takes images and text files.", f.name)); continue; }
      add.push({ text: t.slice(0, 60000), name: f.name });
    } catch { toast(tr("Couldn't read {0}", f.name)); }
  }
}

// ---------------------------------------------------------------- the view
export function chatView(s) {
  s.classList.add('flat');
  if (secret()) { s.append(h('div', { class: 'empty' }, icon('mask'), h('p', {}, tr('AI chat is off in private tabs, because chats are saved and AI may not read private tabs.')))); return () => {}; }
  first();
  cur ??= add.length ? null : store.chats[0] ?? null;
  const els = new Map(); // message -> its element
  const box = h('div', { class: 'talkbox' }), names = h('div', { class: 'names' }), look = h('input', { class: 'field', placeholder: tr('Search chats'), 'aria-label': tr('Search chats'), oninput: () => drawNames() });
  const msgs = h('div', { class: 'msgs', role: 'log', tabIndex: -1 }), scroll = h('div', { class: 'scroll', onscroll: () => { pinned = close(); near(); } }, msgs), top = h('div', { class: 'talkhead' }), hi = h('div', { class: 'greet' });
  const chips = h('div', { class: 'chips' }), who = h('span', { class: 'who' }), cost = h('small', { class: 'soft num' });
  const input = h('textarea', { rows: 1, placeholder: tr('Ask AI'), 'aria-label': tr('Question'), oninput: () => btn() });
  if (draft) { input.value = draft; draft = ''; }
  const files = h('input', { type: 'file', multiple: true, hidden: true, onchange: async () => { await take([...files.files]); files.value = ''; drawChips(); input.focus(); } });
  const send = h('button', { class: 'sendb', onclick: () => busy() && !input.value.trim() ? halt(cur) : go() }), down = h('button', { class: 'todown', 'aria-label': tr('Jump to the end'), title: tr('Jump to the end'), hidden: true, onclick: () => end(true) }, icon('dn'));
  const busy = () => cur && run.has(cur.id);
  const start = () => { cur = null; add = []; box.classList.remove('peek'); draw(); input.focus(); };

  // ---- the list of conversations
  const rowMenu = (c, at) => menu([{ text: tr('Rename'), icon: 'edit', run: () => form(tr('Rename'), [{ k: 'n', label: tr('Name'), val: c.title }], tr('Save'), v => { if (!v.n) return tr('The name is empty'); c.title = v.n; delete c.auto; keep(); drawNames(); drawTop(); }) },
    { text: tr('Instructions for AI'), icon: 'gear', run: rules },
    { text: tr('Save the whole chat as a note'), icon: 'book', run: () => { addNote({ title: c.title, text: c.msgs.map(m => `${m.role === 'user' ? tr('Question#said') : tr('Answer')}: ${m.show ?? m.content}`).join('\n\n') }); toast(tr('Saved to notes')); } },
    { text: tr('Delete this chat'), icon: 'x', warn: true, run: () => { halt(c); const i = store.chats.indexOf(c); store.chats.splice(i, 1); if (cur === c) cur = null; keep(); draw(); toast(tr('Chat deleted'), tr('Undo'), () => { store.chats.splice(i, 0, c); keep(); drawNames(); }); } }].filter(x => x.text !== tr('Instructions for AI') || c === cur), at);
  const drawNames = () => {
    const q = look.value.trim().toLowerCase(), l = store.chats.filter(c => !q || c.title.toLowerCase().includes(q) || c.msgs.some(m => (m.show ?? m.content ?? '').toLowerCase().includes(q)));
    names.replaceChildren(...byDay(l).flatMap(([day, cs]) => [h('h4', {}, day), ...cs.map(c => h('div', { class: `talk${c === cur ? ' on' : ''}` }, h('button', { class: 'm cutoff', onclick: () => { cur = c; add = []; box.classList.remove('peek'); draw(); } }, c.title), run.has(c.id) ? h('span', { class: 'dot run' }) : null, ib('gear', tr('Options for {0}', c.title), e => rowMenu(c, e.currentTarget))))]), l.length ? '' : h('p', { class: 'soft none' }, q ? tr('No chats match.') : tr('Your chats will be listed here.')));
  };
  const rules = () => form(tr('Instructions for AI'), [{ k: 'sys', label: cur ? tr('AI follows this in this chat') : tr('AI follows this in every new chat'), val: cur?.sys ?? set.sys ?? '', area: 7, hint: tr('Keep answers short. When writing code, use Rust.') }], tr('Save'), v => { if (cur) { cur.sys = v.sys; keep(); } else { set.sys = v.sys; save('settings'); } });
  const drawTop = () => top.replaceChildren(...[ib('side', tr('Chat list'), () => { if (s.closest('.pg')?.classList.contains('slim')) box.classList.toggle('peek'); else { set.talks = set.talks === false; box.classList.toggle('shut', set.talks === false); save('settings'); } }), h('b', { class: 'grow cutoff' }, cur?.title ?? ''), cur ? ib('edit', tr('New chat'), start) : null, cur ? ib('gear', tr('Options for this chat'), e => rowMenu(cur, e.currentTarget)) : null].filter(Boolean));

  // ---- one message
  const step = k => {
    const t = TOOLS[k.name];
    let a = {}; try { a = JSON.parse(k.args || '{}'); } catch { /* shown by its name alone */ }
    const say = t?.say(a, k.f) ?? k.name, reply = yes => () => asks.get(k)?.(yes);
    if (k.name === 'plan') return null;
    if (k.state === 'ask' && k.why === 'user') { const own = h('input', { class: 'field', placeholder: tr('Answer#do'), 'aria-label': tr('Answer AI'), onkeydown: e => { if (e.key === 'Enter' && !e.isComposing && own.value.trim()) asks.get(k)?.(own.value.trim()); } }), l = String(a.options ?? '').split('\n').map(x => x.replace(/^[-*\d.\s]+/, '').trim()).filter(Boolean).slice(0, 6); return h('div', { class: 'grant', role: 'group', 'aria-label': tr('AI asks') }, h('b', {}, a.question ?? tr('AI needs you')), h('div', { class: 'row wrap' }, (l.length ? l : [tr('Done#past')]).map(x => h('button', { class: 'btn', onclick: reply(x) }, x)), h('button', { class: 'btn', onclick: reply(false) }, tr('Skip'))), own); }
    if (k.state === 'ask' && k.why === 'hands') return h('div', { class: 'grant', role: 'group', 'aria-label': tr('AI asks for control') }, h('b', {}, tr('Let AI control {0}?', k.host)), h('p', { class: 'soft' }, tr('AI will look at this page, take pictures, scroll, click and type, using the account you are signed in to. Pictures and text from the page are sent to {0}. Buttons that send, delete or post still ask you each time. Passwords, cards and payments are always left to you.', modelOf(cur)?.id ?? tr('the current model'))), h('div', { class: 'row wrap' }, h('button', { class: 'btn go', onclick: reply('all') }, tr('Allow on this site')), h('button', { class: 'btn', onclick: reply('step') }, tr('Ask at every step')), h('button', { class: 'btn', onclick: reply(false) }, tr('No'))));
    if (k.state === 'ask' && k.why === 'risk') return h('div', { class: 'grant', role: 'group', 'aria-label': tr('AI asks to do a step') }, h('b', {}, tr('{0} on {1}?', say, k.host)), k.f.why ? h('p', { class: 'soft' }, `${k.f.why}.`) : null, k.f.fields?.length ? h('dl', {}, k.f.fields.map(([n, v]) => [h('dt', {}, n || tr('Unnamed')), h('dd', {}, v)])) : null, h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: reply(true) }, tr('Do this step')), h('button', { class: 'btn', onclick: reply(false) }, tr('No'))));
    if (k.state === 'ask') return h('div', { class: 'grant', role: 'group', 'aria-label': tr('AI asks for permission') }, h('b', {}, k.why === 'url' ? tr("AI wants to open an address you didn't give it") : say), k.why === 'url' ? h('code', {}, String(a[t.url])) : null,
      h('p', { class: 'soft' }, k.why === 'url' ? tr('This address came from the model or from another web page. An unfamiliar address can carry away what AI has just read.') : tr('If you allow this, AI can read your open tabs, search the web, and search your history, bookmarks and notes during this chat. What it reads is sent to {0}. Private tabs are never read.', modelOf(cur)?.id ?? tr('the current model'))),
      h('div', { class: 'row' }, h('button', { class: 'btn go', onclick: reply(true) }, k.why === 'url' ? tr('Open this once') : tr('Allow in this chat')), h('button', { class: 'btn', onclick: reply(false) }, tr('No'))));
    const d = h('details', { class: `step ${k.state}` }, h('summary', {}, icon(t?.icon ?? 'bolt'), h('span', { class: 'cutoff' }, say), k.state === 'run' ? h('span', { class: 'spin', role: 'status', 'aria-label': tr('In progress') }) : k.state === 'bad' ? h('small', {}, tr('failed')) : null), h('div', { class: 'out' }, k.shot ? h('img', { src: k.shot, alt: tr('Picture AI has seen') }) : null, (k.out ?? '').slice(0, 3000)));
    return k.undo ? h('div', { class: 'made' }, d, h('button', { class: 'btn', onclick: () => { takeBack(k.undo); delete k.undo; k.out = tr('{0} The user undid this.', k.out); keep(); repaint(k); } }, tr('Undo'))) : d;
  };
  const repaint = k => { const m = cur?.msgs.find(m => m.rounds?.some(r => r.calls.includes(k))); if (m) paintOne(m); };
  const thought = (t, busy) => t ? h('details', { class: 'think' }, h('summary', {}, busy ? tr('Thinking') : tr('Thoughts')), h('div', {}, t)) : null;
  const pager = m => m.alts ? h('span', { class: 'pager num' }, ib('back', tr('Previous version'), () => turnTo(m, m.at - 1), m.at ? '' : 'off'), `${m.at + 1}/${m.alts.length}`, ib('fwd', tr('Next version'), () => turnTo(m, m.at + 1), m.at < m.alts.length - 1 ? '' : 'off')) : null;
  const turnTo = (m, to) => { if (busy() || !m.alts[to]) return; const at = scroll.scrollTop; flip(cur.msgs, cur.msgs.indexOf(m), to); keep(); draw(); scroll.scrollTop = at; };
  const again = (m, model) => { if (busy()) return; if (model) { cur.model = model; set.model = model; save('settings'); pick(); } answer(cur, fork(cur.msgs, cur.msgs.indexOf(m))); };
  const retry = (m, at) => { const l = (models() ?? []).filter(x => keyOf(x) !== keyOf(modelOf(cur))).slice(0, 12); l.length ? menu([{ text: tr('Answer again'), icon: 'reload', run: () => again(m) }, '-', ...l.map(x => ({ text: x.id, icon: 'chip', run: () => again(m, x) }))], at) : again(m); };
  const edit = (m, e) => {
    if (busy()) return;
    const t = h('textarea', { value: m.show ?? m.content, 'aria-label': tr('Edit question') }), ok = () => { const q = t.value.trim(); if (!q) return; const { alts, at, ...old } = m, v = fork(cur.msgs, cur.msgs.indexOf(m)); cur.msgs.push({ ...old, show: q, content: q, ...v }); answer(cur); };
    t.onkeydown = k => { if (k.key === 'Enter' && !k.shiftKey && !k.isComposing) { k.preventDefault(); ok(); } else if (k.key === 'Escape') { k.stopPropagation(); paintOne(m); } };
    e.replaceChildren(h('div', { class: 'ask redo' }, t, h('div', { class: 'row', style: 'justify-content:flex-end' }, h('button', { class: 'btn', onclick: () => paintOne(m) }, tr('Cancel')), h('button', { class: 'btn go', onclick: ok }, tr('Send again'))))); t.focus();
  };
  const copy = (t, what) => ib('copy', tr('Copy {0}', what), () => { navigator.clipboard.writeText(t); toast(tr('Copied {0}', what)); });
  let type = null; // writes the answer that is arriving
  const one = m => {
    if (m.role === 'user') {
      const e = h('div', { class: 'turn mine' });
      e.append(...[m.pics?.length ? h('div', { class: 'shots' }, m.pics.map(src => h('img', { src, alt: tr('Attached image') }))) : null, (m.pages ?? m.from)?.length ? h('div', { class: 'chips' }, (m.pages ?? m.from.map(title => ({ title }))).map(p => h('span', { class: 'chip2', title: p.url ?? p.title }, p.url ? fav(p.url) : icon('book'), h('span', { class: 'cutoff' }, p.title)))) : null, h('div', { class: 'msg me' }, m.show ?? m.content), h('div', { class: 'acts' }, pager(m), copy(m.show ?? m.content, tr('question')), m.show != null && (m.pages || !m.from) ? ib('edit', tr('Edit and send again'), () => edit(m, e)) : null)].filter(Boolean));
      return e;
    }
    const e = h('div', { class: 'turn' }), body = h('div', { class: 'msg md' });
    if (m.plan?.length) e.append(h('ol', { class: 'plan', 'aria-label': tr("AI's plan") }, m.plan.map(([s, t]) => h('li', { class: s === 'x' ? 'done' : s === '>' ? 'now' : '' }, t))));
    for (const r of m.rounds ?? []) e.append(...[thought(r.think), r.say ? h('div', { class: 'msg md' }, rich(r.say)) : null, ...r.calls.map(step), r.note ? h('div', { class: 'msg me aside' }, r.note) : null].filter(Boolean));
    if (m.busy) { type = typer(m, e, body); return e; }
    if (m.content) body.append(...(m.bad ? [m.content] : rich(m.content)));
    e.append(...[thought(m.think), m.content ? body : null, m.err ? h('div', { class: 'fail' }, h('p', {}, m.err), h('div', { class: 'row wrap' }, h('button', { class: 'btn', onclick: () => again(m) }, tr('Try again')), h('button', { class: 'btn', onclick: x => retry(m, x.currentTarget) }, tr('Change model')))) : null, m.cut ? h('small', { class: 'soft' }, tr('You stopped this answer.')) : null, m.plain ? h('small', { class: 'soft' }, tr("{0} doesn't support tools, so it can only answer in text.", m.by)) : null,
      h('div', { class: 'acts' }, pager(m), m.content && !m.bad ? copy(m.content, tr('answer')) : null, m.content && !m.bad ? ib('book', tr('Save as note#it'), () => { addNote({ title: cur.title, text: m.content }); toast(tr('Saved to notes')); }) : null, m.err ? null : ib('reload', tr('Answer again'), x => retry(m, x.currentTarget)), m.by ? h('small', { class: 'cutoff' }, m.by) : null)].filter(Boolean));
    return e;
  };
  /** Finished paragraphs are drawn once and only the last one again and again, so a long answer stays cheap. */
  const typer = (m, e, body) => {
    const tail = h('div', { class: 'msg md busy' }), wait = h('div', { class: 'wait', role: 'status' }, h('i'), h('i'), h('i')), mind = h('details', { class: 'think' }, h('summary', {}, tr('Thinking')), h('div')), asking = m.rounds?.at(-1)?.calls.some(k => k.state === 'ask' || k.state === 'run');
    let shown = 0, done = 0, next = 0;
    mind.hidden = true;
    e.append(mind, body, tail);
    if (!asking) e.append(wait);
    const draw = () => {
      next = 0;
      if (!e.isConnected || !m.busy) return;
      const stick = pinned, all = m.content;
      if (m.think) { mind.hidden = false; mind.lastChild.textContent = m.think; }
      shown = lite() ? all.length : Math.min(all.length, shown + Math.max(3, Math.ceil((all.length - shown) / 7)));
      const t = all.slice(0, shown);
      let cutAt = t.lastIndexOf('\n\n');
      while (cutAt > done && (t.slice(done, cutAt).split('```').length % 2 === 0)) cutAt = t.lastIndexOf('\n\n', cutAt - 1);
      if (cutAt > done) { body.append(...rich(t.slice(done, cutAt))); done = cutAt; }
      tail.replaceChildren(...rich(t.slice(done)));
      if (all) wait.remove();
      if (stick) end();
      if (shown < all.length) next = requestAnimationFrame(draw);
    };
    return { m, more: () => { next ||= requestAnimationFrame(draw); } };
  };
  const paintOne = m => { const old = els.get(m), stick = pinned, open = old && [...old.querySelectorAll('details')].map(d => d.open), e = one(m); if (!old) return; e.querySelectorAll('details').forEach((d, i) => { d.open = !!open[i]; }); old.replaceWith(e); els.set(m, e); if (stick) end(); e.querySelector('.grant .btn')?.focus({ preventScroll: true }); };

  // ---- scrolling
  let pinned = true; // the reader is at the end, so new text keeps the end in sight
  const close = () => scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 80;
  const end = smooth => { pinned = true; scroll.scrollTo({ top: scroll.scrollHeight, behavior: smooth ? 'smooth' : 'instant' }); near(); };
  const near = () => { down.hidden = pinned || close() || !cur?.msgs.length; };

  // ---- the box to write in
  const btn = () => { const n = input.value.trim(), b = busy() && !n; send.replaceChildren(icon(b ? 'square' : 'send')); send.setAttribute('aria-label', b ? tr('Stop') : tr('Send')); send.title = b ? tr('Stop') : tr('Send'); send.disabled = !b && !n; };
  const drawChips = () => {
    chips.replaceChildren(...add.map(x => h('span', { class: `chip2${x.pic ? ' shot' : ''}` }, x.pic ? h('img', { src: x.pic, alt: x.name }) : x.p ? fav(x.p.url) : icon('book'), x.pic ? null : h('span', { class: 'cutoff' }, x.p ? title(x.p) : x.name), ib('x', tr('Remove this item'), () => { add.splice(add.indexOf(x), 1); drawChips(); }))));
    const n = add.reduce((a, x) => a + (x.text ? tokens(x.text) : x.p ? 0 : 1000), 0);
    cost.textContent = n ? tr('about {0} tokens', n.toLocaleString(LOCALE)) : '';
  };
  const addTab = p => { if (!add.some(x => x.p === p)) add.push({ p }); drawChips(); input.focus(); };
  const plus = e => { const l = openPages().filter(p => !add.some(x => x.p === p)); menu([{ text: tr('Image or text file'), icon: 'folder', run: () => files.click() }, ...tabNow().panes.filter(p => isWeb(p.url) && !secret()).map(p => ({ text: tr('Screenshot of {0}', title(p).slice(0, 40)), icon: 'crop', run: () => shoot(p, { w: 1, marks: [] }).then(pic => { add.push({ pic, name: title(p) }); drawChips(); input.focus(); }, x => toast(String(x))) })), l.length && '-', ...l.slice(0, 12).map(p => ({ text: title(p).slice(0, 54), icon: 'globe', run: () => addTab(p) }))], e.currentTarget); };
  const pick = () => who.replaceChildren(modelPick(modelOf(cur), m => { if (cur) { cur.model = m; keep(); } set.model = m; save('settings'); drawTools(); }));
  const toolb = h('button', { class: 'ib', onclick: () => { set.tools = set.tools === false; save('settings'); drawTools(); toast(set.tools ? tr('AI may use tools') : tr('AI answers in text only')); } }, icon('bolt'));
  const drawTools = () => { const no = noTools.has(keyOf(modelOf(cur))), on = set.tools !== false && !no; toolb.setAttribute('aria-pressed', on); toolb.title = no ? tr("This model doesn't support tools") : on ? tr('Tools are on: read tabs, search the web, create notes') : tr('Tools are off'); toolb.setAttribute('aria-label', toolb.title); };
  const go = async (q = input.value.trim()) => {
    if (!q || go.on) return;
    if (busy()) { const job = run.get(cur.id); job.note = job.note ? `${job.note}\n${q}` : q; input.value = ''; btn(); return toast(tr('AI will read this message right after the step it is on')); }
    if (!modelOf(cur)) return toast(tr('No AI model yet. Add a server or start LM Studio.'));
    go.on = true;
    const use = add; add = []; input.value = ''; drawChips(); btn();
    try {
      const tabs = use.filter(x => x.p), room = Math.floor(24000 / Math.max(1, tabs.length));
      const pages = [...await Promise.all(tabs.map(async ({ p }) => ({ title: title(p), url: p.url, text: (await readPane(p).catch(() => '') || tr("Couldn't read this page.")).slice(0, room) }))), ...use.filter(x => x.text != null).map(x => ({ title: x.name, text: x.text }))], pics = use.filter(x => x.pic).map(x => x.pic);
      if (!cur) { cur = { id: uid(), title: q.replace(/\s+/g, ' ').slice(0, 60), auto: true, at: Date.now(), msgs: [], sys: set.sys ?? '', model: set.model }; store.chats.unshift(cur); } else { store.chats.splice(store.chats.indexOf(cur), 1); store.chats.unshift(cur); }
      cur.at = Date.now();
      cur.msgs.push({ role: 'user', show: q, content: q, ...(pages.length ? { pages } : {}), ...(pics.length ? { pics } : {}) });
      answer(cur);
    } finally { go.on = false; }
  };
  input.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(); } };
  input.onpaste = async e => { const f = [...e.clipboardData.files]; if (!f.length) return; e.preventDefault(); await take(f); drawChips(); };

  const greet = () => {
    if (models() && !models().length) return hi.replaceChildren(h('h2', {}, tr('Connect an AI to begin')), noModel());
    const l = openPages(), p = add.find(x => x.p)?.p ?? (l.includes(curPane()) ? curPane() : l.filter(p => live.has(p.id)).sort((a, b) => live.get(b.id).seen - live.get(a.id).seen)[0]);
    const idea = (i, t, f) => h('button', { onclick: f }, icon(i), h('span', { class: 'cutoff' }, t));
    hi.replaceChildren(h('h2', {}, tr('What would you like to do?')), h('div', { class: 'ideas' }, p ? idea('book', tr('Summarise “{0}”', title(p).slice(0, 40)), () => { addTab(p); go(tr('Summarise the key points of this page.')); }) : null, l.length > 1 ? idea('grid', tr('Compare {0} open tabs', Math.min(l.length, 3)), () => { l.slice(-3).forEach(addTab); go(tr('Compare these pages: what is alike, what differs, and which one to choose.')); }) : null, p ? idea('bolt', tr('Do something for me on this page'), () => { addTab(p); input.value = tr('On this page, please '); input.focus(); btn(); }) : null, idea('search', tr('Search the web, then answer'), () => { input.value = tr('Search the web: '); input.focus(); btn(); }), idea('check', tr('Turn an idea into tasks'), () => { input.value = tr('Break this down into steps and add them to my task list: '); input.focus(); btn(); })));
  };
  const draw = () => {
    type = null; els.clear();
    msgs.replaceChildren(...(cur?.msgs ?? []).map(m => { const e = one(m); els.set(m, e); return e; }));
    box.classList.toggle('fresh', !cur?.msgs.length);
    if (!cur?.msgs.length) greet();
    drawNames(); drawTop(); drawChips(); pick(); drawTools(); btn(); end(); type?.more();
  };
  view = {
    show: c => { if (c === cur) draw(); else drawNames(); },
    grow: (c, m) => { if (c === cur && type?.m === m) type.more(); },
    paint: (c, m) => { if (c === cur) paintOne(m); },
    end: (c, m) => { if (c === cur) { paintOne(m); btn(); drawTools(); } drawNames(); },
    names: () => { drawNames(); drawTop(); },
  };
  const mine = view;
  box.classList.toggle('shut', set.talks === false);
  box.ondragover = e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); e.stopPropagation(); } };
  box.ondrop = async e => { const f = [...e.dataTransfer.files]; if (!f.length) return; e.preventDefault(); e.stopPropagation(); await take(f); drawChips(); };
  box.append(h('aside', { class: 'talks' }, h('button', { class: 'btn', onclick: start }, icon('plus'), tr('New chat')), look, names), h('div', { class: 'chat' }, top, scroll, hi, h('div', { class: 'foot' }, down, h('div', { class: 'ask' }, chips, input, h('div', { class: 'row' }, ib('plus', tr('Attach a tab, image or file'), plus), toolb, ib('gear', tr('Instructions for AI'), rules), files, cost, h('span', { class: 'grow' }), who, send)))));
  // Messages out of sight have only a guessed height until they are scrolled to.
  const grew = new ResizeObserver(() => { if (pinned) end(); });
  grew.observe(msgs); grew.observe(scroll);
  s.append(box);
  draw();
  const seek = () => findModels().then(() => { if (view !== mine) return; pick(); btn(); if (!cur?.msgs.length) greet(); });
  seek();
  // Someone who has just turned a local server on should not have to look for a button.
  const poll = setInterval(() => { if (!models()?.length && !document.hidden) seek(); }, 6000);
  input.focus();
  return () => { clearInterval(poll); grew.disconnect(); if (view === mine) view = null; };
}
