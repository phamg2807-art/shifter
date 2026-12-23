// The Lab: AI servers and answers, processes, hardware meters, tasks and notes. Chat and workflows have their own files.
import { tr } from './words.js';
import { boardView } from './board.js';
import { chatView, attach, attachPicture } from './chat.js';
import { flowsView, startFlows } from './flow.js';
import { paint } from './talk.js';
import { lift, formula } from './math.js';
import { h, $, empty, info, ask, post, uid, icon, ib, size, set, store, save, toast, form, menu, cur, curPane, isWeb, openTab, openPage, hostOf, secret, spark, copied } from './app.js';

const TABS = [['home', tr('Overview')], ['chat', tr('Chat')], ['flows', tr('Workflows')], ['models', tr('Models')], ['jobs', tr('Processes')], ['board', tr('Tasks and notes')]];
let tab = 'home', root = null, known = null, bad = {};
export const running = new Set(), logs = new Map(), streams = new Map(), exits = new Map();
const hist = { cpu: [], ram: [], gpu: [], vram: [] };

export function labPage(e) {
  root = e;
  const body = h('section'), seg = h('div', { class: 'seg', role: 'tablist' });
  let stop = null;
  const show = t => {
    tab = t; stop?.(); stop = null;
    seg.replaceChildren(...TABS.map(([k, n]) => h('button', { role: 'tab', 'aria-pressed': k === t, onclick: () => show(k) }, n)));
    const s = h('section');
    $('section', lab).replaceWith(s);
    stop = { home, chat: chatView, flows: flowsView, models: modelsView, jobs: jobsView, board }[t](s, show);
  };
  const lab = h('div', { class: 'lab' }, h('header', {}, h('h1', {}, 'Lab'), seg), body);
  e.append(lab);
  e.show = show;
  show(tab);
  e.stop = () => { stop?.(); if (root === e) root = null; };
}
/** Tells every open board that jobs, automations or notes changed. */
const eyes = new Set();
export const watch = f => { eyes.add(f); return () => eyes.delete(f); };
watch.tell = t => eyes.forEach(f => f(t));
export const again = t => { if (root && tab === t && t !== 'home') root.show(t); watch.tell(t === 'home' ? 'jobs' : t); };
export function openLab(t) { tab = t; if (root) root.show(t); else openPage('lab'); }
again.tell = t => watch.tell(t); again.open = openLab;
/** Opens the chat beside the page with a picture of it and a question, for the user to send. */
export function attachPic(pic, name, q) {
  if (secret()) return toast(tr("AI doesn't read private tabs"));
  attachPicture(pic, name, q);
  tab = 'chat';
  if (root) root.show('chat'); else if (cur().panes.length < 4) openTab('ship:lab', { beside: true }); else openPage('lab');
}
/** Opens the chat beside the page being read, with that page attached. */
export function askPage(sel) {
  const p = curPane();
  if (secret()) return toast(tr("AI doesn't read private tabs"));
  if (isWeb(p.url)) attach(p, sel);
  tab = 'chat';
  if (root) root.show('chat'); else if (isWeb(p.url) && cur().panes.length < 4) openTab('ship:lab', { beside: true }); else openPage('lab');
}

// ---------------------------------------------------------------- overview
export function meters(s) {
  const names = { cpu: 'CPU', ram: 'RAM', gpu: tr('Graphics card'), vram: tr('Graphics memory') };
  const boxes = Object.fromEntries(Object.keys(names).map(k => [k, h('div', { class: 'meter' })]));
  s.className = 'meters'; s.append(...Object.values(boxes));
  const tick = async () => {
    if (document.hidden) return;
    const [a, g] = await Promise.all([ask('stats'), ask('gpu')]);
    const now = { cpu: [a.cpu, `${a.cpu.toFixed(0)}%`, tr('Shifter uses {0}', size(a.ship))], ram: [100 * a.ram / a.ramTotal, size(a.ram), tr('of {0}', size(a.ramTotal))], gpu: g ? [g.load, `${g.load}%`, `${g.temp}°C`] : null, vram: g ? [100 * g.used / g.total, size(g.used * 1048576), tr('of {0}', size(g.total * 1048576))] : null };
    for (const k in now) {
      if (!now[k]) { boxes[k].replaceChildren(h('small', {}, names[k]), h('div', { class: 'v' }, '–'), h('small', {}, tr('No NVIDIA card'))); continue; }
      hist[k].push(now[k][0]); if (hist[k].length > 60) hist[k].shift();
      boxes[k].replaceChildren(h('small', {}, names[k]), h('div', { class: 'v num' }, now[k][1]), h('small', { class: 'num' }, now[k][2]), spark(hist[k], 100));
    }
  };
  tick();
  const id = setInterval(tick, 2500);
  return () => clearInterval(id);
}
const home = s => boardView(s);

// ---------------------------------------------------------------- AI servers and models
const PRESETS = [['OpenRouter', 'https://openrouter.ai/api/v1'], ['OpenAI', 'https://api.openai.com/v1'], ['Google Gemini', 'https://generativelanguage.googleapis.com/v1beta/openai'], ['Groq', 'https://api.groq.com/openai/v1'], ['DeepSeek', 'https://api.deepseek.com/v1'], ['Mistral', 'https://api.mistral.ai/v1'], [tr('Other server'), '']];
const same = (a, b) => !!a && !!b && a.id === b.id && a.base === b.base && (a.srv || '') === (b.srv || '');
export const models = () => known;
export const nearby = u => /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[::1\])/.test(hostOf(u)) || hostOf(u).endsWith('.local');
let asking = null, askedAt = 0;
/** Every model that can answer now: usual local ports, then the user's own servers. */
export function findModels(fresh) {
  if (asking) return asking;
  if (known?.length && !fresh && Date.now() - askedAt < 20000) return Promise.resolve(known);
  return asking = ask('models', { servers: set.servers.map(({ id, base }) => ({ id, base })) }).then(r => {
    bad = r.bad; askedAt = Date.now();
    const typed = set.servers.flatMap(s => (s.models ?? []).map(id => ({ id, base: s.base, srv: s.id })));
    known = [...r.list, ...typed.filter(m => !r.list.some(x => same(x, m)))];
    if (known.length && !known.some(m => same(m, set.model))) { set.model = known[0]; save('settings'); }
    return known;
  }).finally(() => { asking = null; });
}
const place = m => set.servers.find(s => s.id === m.srv)?.name ?? tr('Port {0}', new URL(m.base).port || 80);
/** A list of models grouped by server. */
export function modelPick(now, act) {
  const e = h('select', { 'aria-label': 'Model', onchange: () => act(known[e.value]) });
  if (!known?.length) { e.append(h('option', {}, now?.id ?? (known ? tr('No models yet') : tr('Looking for models')))); return e; }
  const groups = Map.groupBy(known.map((m, i) => [m, i]), ([m]) => `${m.srv}|${m.base}`);
  for (const l of groups.values()) e.append(h('optgroup', { label: place(l[0][0]) }, l.map(([m, i]) => h('option', { value: i, selected: same(m, now) }, m.id))));
  return e;
}
export function modelBox() {
  const e = h('div', {}, h('p', { class: 'soft' }, tr('Looking for models')));
  findModels().then(l => e.replaceChildren(...(l.length ? l.slice(0, 6).map(m => h('div', { class: 'li' }, h('span', { class: `dot${same(m, set.model) ? ' run' : ''}` }), h('span', { class: 'm' }, m.id, h('small', {}, place(m))))) : [noModel()])));
  return e;
}
export const noModel = () => h('div', { style: 'display:grid;gap:12px;justify-items:center;color:var(--dim)' }, h('p', {}, tr('No models found. Start the server in LM Studio or Ollama, or connect an OpenAI-style server.')),
  h('div', { class: 'row wrap' }, h('button', { class: 'btn go', onclick: e => addServer(e.currentTarget) }, tr('Add server')), h('button', { class: 'btn', onclick: () => openTab('https://lmstudio.ai/') }, 'LM Studio'), h('button', { class: 'btn', onclick: () => openTab('https://ollama.com/download/windows') }, 'Ollama')));
export const addServer = at => menu(PRESETS.map(([name, base]) => ({ text: name, icon: base ? 'net' : 'plus', run: () => editServer(null, base ? { name, base } : {}) })), at);
export async function editServer(old, from = old ?? {}) {
  const has = old ? await ask('keyhas', { srv: old.id, base: old.base }) : false;
  form(old ? tr('Edit {0}', old.name) : tr('Add an AI server'), [{ k: 'name', label: tr('Name'), val: from.name, hint: tr('My server') }, { k: 'base', label: tr('OpenAI-style address, usually ending in /v1'), val: from.base, hint: 'https://api.example.com/v1' }, { k: 'key', label: has ? tr('API key, leave empty to keep the saved one') : tr('API key, leave empty if the server needs none'), type: 'password' }, { k: 'models', label: tr('Model names, separated by commas. Leave empty to fetch the list'), val: (from.models ?? []).join(', '), hint: 'llama-3.3-70b, qwen3-32b' }], tr('Save'), v => {
    const base = v.base.replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
    if (!v.name) return tr('Give the server a name');
    if (!/^https?:\/\//.test(base) || !URL.canParse(base)) return tr('The address must start with http:// or https://');
    if (v.key && base.startsWith('http:') && !nearby(base)) return tr('An API key is only ever sent over https');
    if (has && !v.key && base !== old.base) return tr('Enter the API key again when changing the address');
    const s = old ?? { id: uid() };
    Object.assign(s, { name: v.name, base, models: v.models.split(',').map(x => x.trim()).filter(Boolean) });
    if (!old) set.servers.push(s);
    save('settings');
    (v.key ? ask('keyset', { srv: s.id, base, key: v.key }) : Promise.resolve()).then(() => findModels(true)).then(() => { again(tab); eyes.forEach(f => f('models')); toast(bad[s.id] ? `${s.name}: ${bad[s.id]}` : tr('Connected to {0}', s.name)); }, x => toast(String(x)));
  });
}
/** Asks one server for its models, with the key kept for it, and says in words what came back. */
async function tryServer(v, b) {
  b.disabled = true; b.textContent = tr('Testing');
  try {
    const r = await ask('models', { servers: [{ id: v.id, base: v.base }] }), n = r.list.filter(m => m.srv === v.id).length, e = r.bad[v.id];
    if (e) bad[v.id] = e; else delete bad[v.id];
    toast(e ? `${v.name}: ${e}` : n ? tr('{0} works and has {1} {1|model|models}', v.name, n) : tr('{0} answers but has no models yet', v.name));
  } catch (x) { toast(String(x)); }
}
function modelsView(s) {
  const box = h('div'), key = h('div');
  const draw = () => {
    key.replaceChildren(...(set.servers.length ? set.servers.map(v => h('div', { class: 'li' }, h('span', { class: `dot${bad[v.id] ? ' bad' : known ? ' run' : ''}` }), h('span', { class: 'm' }, v.name, h('small', { class: bad[v.id] ? 'badtext' : '' }, bad[v.id] ?? v.base)), h('button', { class: 'btn', onclick: e => tryServer(v, e.currentTarget).then(draw) }, tr('Test')), h('button', { class: 'btn', onclick: () => editServer(v) }, tr('Edit')), ib('x', tr('Remove {0}', v.name), () => { set.servers.splice(set.servers.indexOf(v), 1); save('settings'); ask('keyset', { srv: v.id, base: v.base, key: '' }); findModels(true).then(draw); toast(tr('Removed {0} and its key', v.name)); }))) : [h('p', { class: 'soft' }, tr('LM Studio, Ollama and ports 1234, 11434, 8080 and 1337 are found automatically. Add other servers here.'))]));
    box.replaceChildren(...(known?.length ? known.slice(0, 400).map(m => { const on = same(m, set.model); return h('button', { class: 'li', onclick: () => { set.model = m; save('settings'); draw(); } }, h('span', { class: `dot${on ? ' run' : ''}` }), h('span', { class: 'm' }, m.id, h('small', {}, place(m))), on ? icon('check') : null); }) : [known ? noModel() : h('p', { class: 'soft' }, tr('Looking for models'))]));
  };
  draw(); findModels(true).then(draw);
  s.append(h('div', { class: 'bento' }, h('div', { class: 'card' }, h('h3', {}, tr('Server'), h('button', { class: 'btn', onclick: e => addServer(e.currentTarget) }, icon('plus'), tr('Add'))), key, h('p', { class: 'soft', style: 'margin-top:12px' }, tr("Windows encrypts API keys for your account alone, and each is sent only to its own server's address."))), h('div', { class: 'card' }, h('h3', {}, tr('Current model'), h('button', { class: 'btn', onclick: () => { known = null; draw(); findModels(true).then(draw); } }, tr('Search again'))), box)));
}

/** Streams one answer. `on` receives { text, think } so far; the end also brings the tools the model wants to use. */
export function stream(messages, { model: m = set.model, id = uid(), tools } = {}, on) {
  return new Promise((ok, no) => {
    if (!m) return no(tr('No AI model selected'));
    const now = { text: '', think: '', back: false, calls: [] };
    streams.set(id, v => {
      now.text += v.d ?? ''; now.think += v.think ?? ''; now.back ||= !!v.back;
      if (v.end) { streams.delete(id); now.calls = v.calls ?? []; return v.err ? no(v.err) : ok(now); }
      on?.(now);
    });
    post('ai', { id, base: m.base, srv: m.srv, body: { model: m.id, messages, stream: true, ...tools } });
  });
}
/** Ends an answer at once; the host hangs up as soon as the server sends its next piece. */
export function hush(id) { post('aistop', { id }); streams.get(id)?.({ end: true }); }
export const complete = (messages, onText, id, model) => stream(messages, { model, id }, v => onText?.(v.text)).then(v => v.text);

/** Markdown as page elements. Everything goes in as text, so an answer can never bring markup of its own. */
export function rich(text) {
  const out = []; let sums;
  const inline = t => t.split(/(\uE000\d+\uE001|`[^`\n]+`|\*\*[^*\n]+\*\*|\[[^\]\n]+\]\(https?:[^)\s]+\)|(?<![\w*])\*[^*\n]+\*(?![\w*]))/g).filter(Boolean).map(x => {
    const f = /^\uE000(\d+)\uE001$/.exec(x); if (f) return formula(...sums[f[1]]);
    const l = /^\[([^\]]+)\]\((https?:[^)\s]+)\)$/.exec(x);
    return l ? h('button', { class: 'link', title: l[2], onclick: () => openTab(l[2]) }, l[1]) : /^`.+`$/.test(x) ? h('code', {}, x.slice(1, -1)) : /^\*\*.+\*\*$/.test(x) ? h('b', {}, inline(x.slice(2, -2))) : /^\*.+\*$/.test(x) ? h('em', {}, inline(x.slice(1, -1))) : x;
  });
  text.split('```').forEach((part, i) => {
    if (i % 2) { const lang = /^([\w+#.-]*)\n/.exec(part)?.[1] ?? '', code = part.replace(/^[\w+#.-]*\n/, '').replace(/\n$/, ''); return out.push(h('div', { class: 'pre' }, lang ? h('small', {}, lang) : null, h('pre', {}, paint(code, lang).map(([k, t]) => k ? h('i', { class: k }, t) : t)), ib('copy', tr('Copy code'), () => { copied(code, tr('Code copied')); }))); }
    let list = null, rows = null;
    [part, sums] = lift(part.replace(/[\uE000\uE001]/g, ''));
    for (const line of part.split('\n')) {
      const li = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)/.exec(line), hd = /^(#{1,6})\s+(.*)/.exec(line), td = /^\s*\|(.+)\|\s*$/.exec(line);
      if (td) { list = null; if (/^[\s|:-]+$/.test(td[1])) continue; if (!rows) out.push(h('div', { class: 'tbl' }, rows = h('table'))); rows.append(h('tr', {}, td[1].split('|').map(c => h(rows.children.length ? 'td' : 'th', {}, inline(c.trim()))))); continue; }
      rows = null;
      if (li) { const tag = li[1] ? 'UL' : 'OL'; if (list?.tagName !== tag) out.push(list = h(tag, li[2] ? { start: +li[2] } : {})); list.append(h('li', {}, inline(li[3]))); continue; }
      if (!line.trim()) continue;
      list = null;
      out.push(hd ? h('h4', {}, inline(hd[2])) : /^\s*(---+|\*\*\*+)\s*$/.test(line) ? h('hr') : /^>\s?/.test(line) ? h('blockquote', {}, inline(line.replace(/^>\s?/, ''))) : h('p', {}, inline(line)));
    }
  });
  return out;
}

/** Runs a command to its end and gives back what it printed. */
export function runOnce(cmd, cwd, input) {
  const id = `auto-${uid()}`;
  return new Promise((ok, no) => {
    logs.set(id, []);
    const t = setTimeout(() => post('kill', { id }), 600000);
    exits.set(id, code => { clearTimeout(t); const out = logs.get(id).join('\n'); logs.delete(id); code ? no(tr('The command stopped with code {0}. {1}', code, out.slice(-300))) : ok(out); });
    ask('run', { id, cmd, cwd: cwd ?? '', input: input || undefined }).catch(e => { clearTimeout(t); exits.delete(id); logs.delete(id); no(e); });
  });
}
export function startLab() {
  if (set.aiBase) { set.servers.push({ id: uid(), name: tr('My server'), base: set.aiBase, models: [] }); set.aiBase = ''; save('settings'); }
  if (!info.win) store.jobs.filter(j => j.auto).forEach(start);
  ask('running').then(l => l.forEach(id => running.add(id)));
  startFlows();
}
function drop(list, x, k) {
  const i = list.indexOf(x);
  list.splice(i, 1); save(k); again(tab);
  toast(tr('Deleted {0}', x.name ?? x.title ?? tr('this item')), tr('Undo'), () => { list.splice(i, 0, x); save(k); again(tab); });
}

// ---------------------------------------------------------------- processes
async function start(j) {
  logs.set(j.id, []);
  try { await ask('run', { id: j.id, cmd: j.cmd, cwd: j.cwd ?? '' }); running.add(j.id); } catch (e) { toast(String(e)); }
  again(tab);
}
export const toggle = j => running.has(j.id) ? h('button', { class: 'btn', onclick: () => post('kill', { id: j.id }) }, tr('Stop')) : h('button', { class: 'btn', onclick: () => start(j) }, tr('Run'));
export function editJob(j) {
  form(j ? tr('Edit process') : tr('New process'), [{ k: 'name', label: tr('Name'), val: j?.name, hint: 'Server Ollama' }, { k: 'cmd', label: tr('Command'), val: j?.cmd, hint: 'ollama serve' }, { k: 'cwd', label: tr('Working folder'), val: j?.cwd, hint: 'D:\\du-an' }, { k: 'auto', label: tr('Start with Shifter'), val: j?.auto ? 'yes' : '', opts: [['', tr('No')], ['yes', tr('Yes')]] }], tr('Save'), v => {
    if (!v.name || !v.cmd) return tr('A name and a command are needed');
    v.auto = v.auto === 'yes';
    j ? Object.assign(j, v) : store.jobs.push({ id: uid(), ...v });
    save('jobs'); setTimeout(() => again('jobs'));
  });
}
function jobsView(s) {
  s.append(h('div', { class: 'row', style: 'margin-bottom:12px' }, h('p', { class: 'grow', style: 'color:var(--dim)' }, tr('All processes stop when you quit Shifter.')), h('button', { class: 'btn go', onclick: () => editJob() }, tr('Add a process'))),
    h('div', { class: 'bento' }, store.jobs.map(j => { const l = h('div', { class: 'log' }, (logs.get(j.id) ?? []).join('\n')); l.dataset.job = j.id; setTimeout(() => { l.scrollTop = l.scrollHeight; }); return h('div', { class: 'card w12' }, h('h3', {}, h('span', { class: 'row grow' }, h('span', { class: `dot${running.has(j.id) ? ' run' : ''}` }), j.name), toggle(j), h('button', { class: 'btn', onclick: () => editJob(j) }, tr('Edit')), h('button', { class: 'btn warn', disabled: running.has(j.id), onclick: () => drop(store.jobs, j, 'jobs') }, tr('Delete'))), h('code', { style: 'color:var(--dim)' }, j.cmd), logs.get(j.id)?.length ? l : null); })),
    store.jobs.length ? '' : empty('term', tr('No processes yet'), tr('Add commands you run often, such as a model server, a bot or a website you are building.')));
}

/** `ai` and `proc` events from the host. */
export function labEvent(m) {
  if (m.t === 'ai') return streams.get(m.id)?.(m.v);
  if ('line' in m) {
    const l = logs.get(m.id) ?? logs.set(m.id, []).get(m.id);
    l.push(m.line); if (l.length > 500) l.shift();
    const box = root && document.querySelector(`.log[data-job="${CSS.escape(m.id)}"]`);
    if (box) { const end = box.scrollHeight - box.scrollTop - box.clientHeight < 30; box.textContent = l.join('\n'); if (end) box.scrollTop = box.scrollHeight; } else if (l.length === 1) again('jobs');
    return;
  }
  const done = exits.get(m.id);
  if (done) { exits.delete(m.id); return done(m.exit); }
  running.delete(m.id);
  const j = store.jobs.find(j => j.id === m.id);
  if (j) toast(m.exit > 1 ? tr('{0} stopped with code {1}', j.name, m.exit) : tr('{0} stopped', j.name));
  again(tab);
}

// ---------------------------------------------------------------- tasks and notes
export function addNote(n) { store.notes.unshift({ id: uid(), at: Date.now(), ...n }); save('notes'); again('board'); }
export function editNote(n) {
  form(n ? tr('Notes') : tr('New note'), [{ k: 'title', label: tr('Title'), val: n?.title }, { k: 'text', label: tr('Content'), val: n?.text, area: 10 }], tr('Save'), v => {
    if (!v.title && !v.text) return tr('The note is empty');
    n ? Object.assign(n, v) : store.notes.unshift({ id: uid(), at: Date.now(), ...v });
    save('notes'); setTimeout(() => again('board'));
  });
}
function board(s) {
  const cols = [tr('To do'), tr('In progress'), tr('Done')];
  const card = t => h('div', { class: 'task', draggable: true, tabIndex: 0, ondragstart: e => { e.dataTransfer.setData('ship/task', t.id); e.dataTransfer.effectAllowed = 'move'; }, onkeydown: e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d && t.col + d >= 0 && t.col + d < 3) { t.col += d; save('tasks'); again('board'); } } }, h('span', {}, t.text), ib('x', tr('Delete task'), () => { const i = store.tasks.indexOf(t); store.tasks.splice(i, 1); save('tasks'); again('board'); toast(tr('Task deleted'), tr('Undo'), () => { store.tasks.splice(i, 0, t); save('tasks'); again('board'); }); }));
  s.append(h('div', { class: 'board' }, cols.map((c, i) => {
    const mine = store.tasks.filter(t => t.col === i);
    const e = h('div', { class: 'col', ondragover: v => { v.preventDefault(); e.classList.add('over'); }, ondragleave: () => e.classList.remove('over'), ondrop: v => { const t = store.tasks.find(t => t.id === v.dataTransfer.getData('ship/task')); if (!t) return; v.preventDefault(); v.stopPropagation(); t.col = i; store.tasks.push(...store.tasks.splice(store.tasks.indexOf(t), 1)); save('tasks'); again('board'); } },
      h('h3', {}, c, h('span', { class: 'num' }, String(mine.length))), mine.map(card),
      i === 0 ? h('input', { class: 'field', placeholder: tr('Type a task and press Enter'), id: 'newtask', onkeydown: v => { const x = v.target.value.trim(); if (v.key === 'Enter' && !v.isComposing && x) { store.tasks.push({ id: uid(), text: x, col: 0 }); save('tasks'); again('board'); $('#newtask').focus(); } } }) : null);
    return e;
  })), h('div', { class: 'row', style: 'margin-top:26px' }, h('h2', { class: 'grow', style: 'font-size:16px;font-weight:500' }, tr('Notes')), h('button', { class: 'btn', onclick: () => editNote() }, tr('Add note'))),
  h('div', { class: 'notes' }, store.notes.map(n => h('button', { class: 'note', onclick: () => editNote(n), oncontextmenu: e => { e.preventDefault(); menu([n.url && { text: tr('Open source page'), icon: 'out', run: () => openTab(n.url) }, { text: tr('Delete note'), icon: 'x', warn: true, run: () => drop(store.notes, n, 'notes') }], e); } }, n.title ? h('b', {}, n.title) : null, (n.text ?? '').slice(0, 700)))));
}
