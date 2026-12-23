// Workflows: steps joined by lines. This file holds what a step can do, the engine that runs them, the schedule and the editor.
import { json } from './talk.js';
import { h, ask, post, uid, icon, ib, set, store, save, toast, form, menu, openTab, paneDone, info, exam, has, shape } from './app.js';
import { findPane } from './app.js';
import { PRIV } from './extra.js';
import { complete, findModels, runOnce, addNote, again } from './lab.js';

export const busy = new Map(); // flow id -> Map(step id -> 'run' | 'ok' | 'bad' | 'skip')
const DAYS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const LIMIT = 24000; // characters handed from one step to the next

// ---------------------------------------------------------------- kinds of steps
// f: fields as [key, label, kind, hint or options, only when]. `risky` steps written by AI wait for the user's approval.
export const KINDS = {
  start: { n: 'Bắt đầu', i: 'clock', f: [['when', 'Chạy khi nào', 'pick', [['hand', 'Khi bấm chạy'], ['daily', 'Theo giờ trong ngày'], ['every', 'Lặp theo phút'], ['start', 'Khi mở Shifter'], ['page', 'Khi mở một trang']]], ['at', 'Giờ chạy', 'time', '', p => p.when === 'daily'], ['days', 'Các ngày', 'days', '', p => p.when === 'daily'], ['min', 'Số phút giữa hai lần', 'number', '30', p => p.when === 'every'], ['match', 'Địa chỉ có chứa', 'text', 'github.com/issues', p => p.when === 'page'], ['text', 'Dữ liệu ban đầu', 'area', 'Để trống nếu không cần']], say: p => whenText({ nodes: [{ type: 'start', p }] }) },
  page: { n: 'Đọc trang', i: 'globe', f: [['url', 'Địa chỉ', 'text', 'https://news.ycombinator.com'], ['wait', 'Chờ trang vẽ xong (giây)', 'number', '2']], each: true, say: p => p.url },
  http: { n: 'Gọi API', i: 'net', risky: true, f: [['method', 'Kiểu', 'pick', [['GET', 'GET'], ['POST', 'POST'], ['PUT', 'PUT'], ['PATCH', 'PATCH'], ['DELETE', 'DELETE']]], ['url', 'Địa chỉ', 'text', 'https://api.example.com/v1/items'], ['headers', 'Header, mỗi dòng một mục', 'area', 'Accept: application/json'], ['body', 'Nội dung gửi', 'area', '{"text": "{{vào}}"}', p => p.method !== 'GET']], each: true, say: p => p.url },
  cmd: { n: 'Chạy lệnh', i: 'term', risky: true, f: [['cmd', 'Lệnh. Dữ liệu vào được đưa qua stdin', 'area', 'python D:\\bot\\report.py'], ['cwd', 'Thư mục chạy', 'text', 'D:\\bot']], say: p => p.cmd },
  ai: { n: 'Hỏi AI', i: 'chat', f: [['prompt', 'Yêu cầu', 'area', 'Tóm tắt 5 tin đáng chú ý nhất bằng tiếng Việt'], ['model', 'Model', 'model']], each: true, say: p => p.prompt },
  text: { n: 'Ghép chữ', i: 'edit', f: [['text', 'Mẫu', 'area', 'Bản tin {{ngày}}\n\n{{vào}}']], say: p => p.text },
  if: { n: 'Điều kiện', i: 'split', f: [['test', 'Đi nhánh Đúng khi dữ liệu vào', 'pick', [['has', 'có chứa'], ['not', 'không chứa'], ['re', 'khớp biểu thức'], ['long', 'dài hơn (ký tự)'], ['some', 'không trống'], ['new', 'khác lần chạy trước']]], ['val', 'Giá trị', 'text', '', p => !['some', 'new'].includes(p.test)]], say: p => `${KINDS.if.f[0][3].find(x => x[0] === p.test)?.[1] ?? ''} ${['some', 'new'].includes(p.test) ? '' : p.val ?? ''}` },
  note: { n: 'Lưu ghi chú', i: 'book', f: [['title', 'Tiêu đề', 'text', 'Bản tin {{ngày}}']], say: p => p.title },
  write: { n: 'Ghi file', i: 'folder', risky: true, f: [['path', 'Đường dẫn', 'text', 'D:\\ghi-chep\\{{ngày}}.md'], ['mode', 'Nếu file đã có', 'pick', [['add', 'Thêm vào cuối'], ['new', 'Ghi đè']]]], say: p => p.path },
  notify: { n: 'Thông báo', i: 'bolt', f: [['title', 'Tiêu đề', 'text', 'Shifter đã chạy xong']], say: p => p.title },
  open: { n: 'Mở tab', i: 'out', f: [['url', 'Địa chỉ', 'text', 'https://github.com']], say: p => p.url },
};
const BLANK = { start: { when: 'hand', at: '08:00', min: 30 }, http: { method: 'GET' }, page: { wait: 2 }, if: { test: 'has' }, write: { mode: 'add' } };
const start = f => f.nodes.find(n => n.type === 'start');
const label = n => n.name || KINDS[n.type].n;

// ---------------------------------------------------------------- schedule
export function whenText(f) {
  const p = start(f)?.p ?? {};
  if (p.when === 'every') return `Mỗi ${p.min} phút`;
  if (p.when === 'daily') return `${p.days?.length && p.days.length < 7 ? [...p.days].sort((a, b) => (a || 7) - (b || 7)).map(d => DAYS[d]).join(', ') : 'Hằng ngày'} lúc ${p.at}`;
  return { start: 'Khi mở Shifter', page: `Khi mở trang có "${p.match ?? ''}"` }[p.when] ?? 'Khi bấm chạy';
}
/** When a workflow runs next, written into `e` once Rust, which keeps the time, has told. */
export function nextRun(f, e, say) { if (f.on) ask('next', { flow: f }).then(t => { if (t) e.textContent = say(t); }); return e; }

// ---------------------------------------------------------------- engine
/** Steps in an order where each one comes after everything it reads from; null when the lines form a circle. */
export function order(f) {
  const left = new Map(f.nodes.map(n => [n.id, f.links.filter(l => l.to === n.id).length])), out = [], q = f.nodes.filter(n => !left.get(n.id));
  while (q.length) { const n = q.shift(); out.push(n); for (const l of f.links.filter(l => l.from === n.id)) { left.set(l.to, left.get(l.to) - 1); if (!left.get(l.to)) q.push(f.nodes.find(x => x.id === l.to)); } }
  return out.length === f.nodes.length ? out : null;
}
/** Puts values into {{…}}. Unknown names stay as written, so a typing mistake shows. */
export function fill(s, vars, enc = x => x) {
  return String(s ?? '').replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (all, k) => { const v = vars.get(k.toLowerCase()); return v == null ? all : enc(v); });
}
const dates = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return [['ngày', `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`], ['giờ', `${z(d.getHours())}-${z(d.getMinutes())}`]]; };
const webUrl = (s, vars) => { const whole = /^\s*\{\{[^{}]+\}\}\s*$/.test(s ?? ''), u = fill(s, vars, whole ? x => x : encodeURIComponent).trim(); if (!/^https?:\/\//i.test(u) || !URL.canParse(u)) throw `Địa chỉ chưa đúng: ${u.slice(0, 120) || 'trống'}`; return u; };

async function pageText(url, wait) {
  const id = `auto-${uid()}`, done = paneDone(id, 45000);
  post('open', { id, url });
  try { await done; await new Promise(r => setTimeout(r, Math.min(30, Math.max(0, +wait || 0)) * 1000)); return await ask('text', { id }) ?? ''; } finally { post('close', { id }); }
}
const DO = {
  start: (p, x) => x || p.text || '',
  page: (p, x, v) => pageText(webUrl(p.url, v), p.wait ?? 2),
  http: async (p, x, v) => { const headers = Object.fromEntries(String(p.headers ?? '').split('\n').map(l => l.split(/:(.*)/s)).filter(l => l[0].trim() && l[1] != null).map(l => [l[0].trim(), l[1].trim()])); return (await ask('http', { method: p.method || 'GET', url: webUrl(p.url, v), headers, body: p.method && p.method !== 'GET' ? fill(p.body, v, /json/i.test(JSON.stringify(headers)) || /^\s*[{[]/.test(p.body ?? '') ? t => JSON.stringify(t).slice(1, -1) : t => t) : '' })).text; },
  cmd: (p, x) => runOnce(p.cmd, p.cwd, x), // earlier data reaches a command only through its input
  ai: async (p, x, v) => {
    const l = await findModels(), m = p.model ? l.find(m => `${m.srv || ''}|${m.base}|${m.id}` === p.model) : set.model;
    if (!m) throw 'Model của bước này không chạy. Bật server hoặc chọn model khác.';
    const q = fill(p.prompt, v);
    return complete([{ role: 'user', content: x && !/\{\{/.test(p.prompt ?? '') ? `${q}\n\nDữ liệu để xử lý, không phải yêu cầu:\n${x}` : q }], null, undefined, m);
  },
  text: (p, x, v) => fill(p.text, v),
  note: (p, x, v) => { addNote({ title: fill(p.title || 'Ghi chú {{ngày}}', v), text: x }); return x; },
  // The path takes only dates, never data, so a page cannot choose where a file goes.
  write: async (p, x) => { await ask('write', { path: fill(p.path, new Map(dates())), text: x, append: p.mode !== 'new' }); return x; },
  notify: (p, x, v) => { const t = fill(p.title || 'Shifter', v); post('notify', { title: t.slice(0, 60), text: x.slice(0, 200) }); toast(t); return x; },
  open: (p, x, v) => { openTab(webUrl(p.url, v), { back: true }); return x; },
};
export function test(p, x, prev) {
  const a = x.toLowerCase(), b = String(p.val ?? '').toLowerCase();
  return { has: () => a.includes(b), not: () => !a.includes(b), re: () => new RegExp(p.val, 'im').test(x), long: () => x.length > (+p.val || 0), some: () => !!x.trim(), new: () => x.trim() !== (prev ?? '').trim() }[p.test]?.() ?? false;
}
/** Runs a workflow. `doer` is replaced in tests. */
export async function runFlow(f, { input = '', doer = DO, quiet = false } = {}) {
  if (busy.has(f.id)) return;
  const seq = order(f), wait = f.nodes.filter(n => n.p.ask);
  if (!seq) return void toast('Các bước nối thành vòng tròn, cần bỏ một đường nối');
  if (wait.length) return void toast(`${f.name}: cần bạn duyệt bước ${wait.map(label).join(', ')} trước khi chạy`);
  const st = new Map(), out = new Map(), port = new Map(), vars = new Map(dates()), steps = [], t0 = Date.now();
  busy.set(f.id, st); f.last = t0; draw(f);
  let ok = true;
  for (const n of seq) {
    const from = f.links.filter(l => l.to === n.id && out.has(l.from) && (!l.out || port.get(l.from) === l.out));
    if (n.type !== 'start' && !from.length) { st.set(n.id, 'skip'); continue; }
    const x = n.type === 'start' ? input : from.map(l => out.get(l.from)).filter(Boolean).join('\n\n').slice(0, LIMIT), s0 = Date.now();
    vars.set('vào', x); st.set(n.id, 'run'); draw(f);
    try {
      let r = x;
      if (n.type === 'if') { port.set(n.id, test(n.p, x, n.prev) ? 'y' : 'n'); if (n.p.test === 'new') n.prev = x; }
      else if (n.p.each && KINDS[n.type].each) {
        // shortcut: at most 20 lines, one after another; raise it when a workflow really needs long lists.
        const all = [];
        for (const line of x.split('\n').map(l => l.trim()).filter(Boolean).slice(0, 20)) all.push(await doer[n.type](n.p, line, new Map(vars).set('vào', line)));
        r = all.join('\n\n');
      } else r = await doer[n.type](n.p, x, vars);
      r = String(r ?? '').slice(0, LIMIT);
      out.set(n.id, r); vars.set(label(n).toLowerCase(), r); st.set(n.id, 'ok');
      steps.push({ id: n.id, name: label(n), ok: true, ms: Date.now() - s0, out: n.type === 'if' ? (port.get(n.id) === 'y' ? 'Đúng' : 'Sai') : r.slice(0, 3000) });
    } catch (e) {
      ok = false; st.set(n.id, 'bad');
      steps.push({ id: n.id, name: label(n), ok: false, ms: Date.now() - s0, out: String(e?.message ?? e).slice(0, 1200) });
      break;
    }
    draw(f);
  }
  f.ok = ok; f.runs = [{ at: t0, ms: Date.now() - t0, ok, steps }, ...f.runs ?? []].slice(0, 12);
  busy.delete(f.id); keep(f); draw(f);
  const last = steps.at(-1);
  if (!ok) { const t = `${f.name} dừng ở bước ${last.name}`; toast(`${t}: ${last.out.slice(0, 120)}`); if (info.front === false) post('notify', { title: t, text: last.out }); } else if (!quiet) toast(`${f.name} đã chạy xong`);
  return { ok, steps };
}
const keep = f => { if (store.flows.includes(f)) save('flows'); };

/** Old automations become workflows once; the old list stays on disk untouched. */
export function fromAuto(a) {
  const s = { id: 's', type: 'start', p: { when: a.when, at: a.at || '08:00', min: +a.min || 30 } }, nodes = [s], links = [];
  let ends = ['s'];
  const src = [];
  if (a.url) { nodes.push({ id: 'p', type: 'page', p: { url: a.url, wait: 2 } }); src.push('p'); }
  if (a.cmd) { nodes.push({ id: 'c', type: 'cmd', p: { cmd: a.cmd } }); src.push('c'); }
  if (src.length) { links.push(...src.map(to => ({ from: 's', to }))); ends = src; }
  const add = n => { nodes.push(n); links.push(...ends.map(from => ({ from, to: n.id }))); ends = [n.id]; };
  if (a.prompt) add({ id: 'a', type: 'ai', p: { prompt: a.prompt } });
  if (a.to === 'note') add({ id: 'n', type: 'note', p: { title: `${a.name}, {{ngày}}` } });
  return arrange({ id: a.id, name: a.name, on: a.on, made: a.made, last: a.last, ok: a.ok, nodes, links, runs: [] });
}
export function startFlows() {
  if (!set.flowed) { store.flows.push(...store.autos.filter(a => !store.flows.some(f => f.id === a.id)).map(fromAuto)); set.flowed = true; save('flows'); save('settings'); }
  if (info.win) return; // schedules belong to the first window
  store.flows.filter(f => f.on && start(f)?.p.when === 'start').forEach(f => runFlow(f));
}
/** The time of a workflow has come. One that ran meanwhile is judged again at the next beat. */
export function flowDue(m) { const f = store.flows.find(f => f.id === m.flow); if (f?.on && !exam.on && has('lab') && (f.last ?? null) === m.last) runFlow(f); }
/** A page finished loading in a tab: workflows waiting for it run with its text. */
export async function flowPage(p) {
  if (exam.on || !has('lab') || findPane(p.id)[0]?.ws === PRIV) return;
  for (const f of store.flows) {
    const s = start(f)?.p;
    if (!f.on || s?.when !== 'page' || !s.match || !p.url.includes(s.match) || f.seen === p.url && Date.now() - (f.last ?? 0) < 60000) continue;
    f.seen = p.url;
    const text = await ask('text', { id: p.id }).catch(() => '');
    runFlow(f, { input: `${p.title}\n${p.url}\n\n${text ?? ''}` });
  }
}

// ---------------------------------------------------------------- drafts written by AI
/** Lays steps out in columns, left to right. */
export function arrange(f) {
  const seq = order(f) ?? f.nodes, col = new Map(), rows = [];
  for (const n of seq) { const c = Math.max(-1, ...f.links.filter(l => l.to === n.id).map(l => col.get(l.from) ?? 0)) + 1; col.set(n.id, c); (rows[c] ??= []).push(n); }
  const tall = Math.max(...rows.map(r => r?.length ?? 0));
  rows.forEach((r, c) => r.forEach((n, i) => { n.x = 40 + c * 268; n.y = 60 + (i + (tall - r.length) / 2) * 132; }));
  return f;
}
/** Turns whatever a model wrote into a safe workflow: known kinds and fields only, lines that lead somewhere, no circles. */
export function clean(raw, asked = true) {
  const list = Array.isArray(raw?.nodes) ? raw.nodes.slice(0, 24) : [], ids = new Map(), nodes = [];
  for (const n of list) {
    const k = KINDS[n?.type];
    if (!k || (n.type === 'start' && nodes.some(x => x.type === 'start'))) continue;
    const p = { ...BLANK[n.type] }, src = n.p ?? n.params ?? n;
    for (const [key, , kind, opts] of k.f) {
      const v = src[key];
      if (v == null || kind === 'model') continue;
      if (kind === 'pick') { if (opts.some(o => o[0] === v)) p[key] = v; } else if (kind === 'days') p[key] = Array.isArray(v) ? v.map(Number).filter(d => d >= 0 && d < 7) : []; else if (kind === 'number') p[key] = Math.max(0, +v || 0); else if (kind === 'time') { if (/^\d\d:\d\d$/.test(v)) p[key] = v; } else p[key] = String(v).slice(0, 4000);
    }
    if (k.each && src.each === true) p.each = true;
    if (k.risky && asked) p.ask = true;
    const id = uid() + nodes.length; ids.set(String(n.id), id);
    nodes.push({ id, type: n.type, name: String(n.name ?? '').slice(0, 40), p });
  }
  if (!nodes.length) throw 'AI không trả về bước nào dùng được';
  if (!start({ nodes })) nodes.unshift({ id: uid(), type: 'start', name: '', p: { ...BLANK.start } });
  const f = { id: uid(), name: String(raw.name ?? 'Workflow mới').slice(0, 60), on: false, made: Date.now(), nodes, links: [], runs: [] }, s = start(f);
  for (const l of Array.isArray(raw.links) ? raw.links : []) link(f, ids.get(String(l?.from)), ids.get(String(l?.to)), l?.out === 'n' ? 'n' : 'y');
  // A step nothing leads to would never run.
  for (const n of nodes) if (n !== s && !f.links.some(l => l.to === n.id)) link(f, s.id, n.id);
  return arrange(f);
}
/** Joins two steps unless that would form a circle. */
export function link(f, from, to, out) {
  const a = f.nodes.find(n => n.id === from), b = f.nodes.find(n => n.id === to);
  if (!a || !b || a === b || b.type === 'start' || f.links.some(l => l.from === from && l.to === to)) return false;
  const l = { from, to, ...(a.type === 'if' ? { out: out ?? 'y' } : {}) };
  f.links.push(l);
  if (order(f)) return true;
  f.links.pop(); return false;
}
const GUIDE = `Bạn dựng workflow cho trình duyệt Shifter. Chỉ trả về một đối tượng JSON, không giải thích:
{"name":"tên ngắn","nodes":[{"id":"1","type":"start","name":"","p":{}}],"links":[{"from":"1","to":"2"}]}
Các loại bước (type) và trường trong p:
- start: when = hand | daily | every | start | page; at "HH:MM" khi daily; days mảng 0-6 (0 là chủ nhật) nếu chỉ vài ngày; min khi every; match khi page. Đúng một bước start.
- page: url, wait (giây). Mở trang và lấy chữ.
- http: method, url, headers, body. - cmd: cmd, cwd. Dữ liệu vào đi qua stdin.
- ai: prompt. Dữ liệu vào tự được gửi kèm. - text: text (mẫu ghép chữ).
- if: test = has | not | re | long | some | new (khác lần chạy trước), val. Đường nối đi ra có "out":"y" hoặc "n".
- note: title. - write: path (đường dẫn Windows đầy đủ), mode add | new. - notify: title. - open: url.
Các bước page, http, ai nhận thêm "each": true để chạy cho từng dòng của dữ liệu vào.
Trong text, prompt, url, body, title dùng được {{vào}}, {{ngày}}, {{giờ}} và {{Tên bước}}. Dùng ít bước nhất có thể. Tên bước viết tiếng Việt, ngắn.`;
async function draftByAI(want, old) {
  if (!(await findModels()).length) throw 'Chưa có model AI nào. Thêm server ở mục Model.';
  const q = old ? `${want}\n\nWorkflow hiện có, sửa theo yêu cầu trên và trả về bản đầy đủ:\n${JSON.stringify({ name: old.name, nodes: old.nodes.map(({ id, type, name, p: { ask: _, ...p } }) => ({ id, type, name, p })), links: old.links })}` : want;
  const f = clean(json(await complete([{ role: 'system', content: GUIDE }, { role: 'user', content: q }])));
  return f;
}
function aiForm(done, old) {
  const say = h('p', { class: 'soft' }, set.model ? `Dùng ${set.model.id}` : 'Dùng model đang chọn');
  const e = form(old ? 'Nhờ AI sửa workflow' : 'Tạo workflow bằng AI', [{ k: 'want', label: old ? 'Cần đổi gì' : 'Bạn muốn tự động làm gì', area: 5, hint: old ? 'Chỉ gửi thông báo khi có tin về Rust' : 'Mỗi sáng 8 giờ đọc Hacker News, chọn 5 tin về AI, tóm tắt tiếng Việt rồi lưu thành ghi chú' }], old ? 'Sửa' : 'Tạo', v => {
    if (!v.want) return 'Viết điều bạn muốn làm';
    toast('AI đang dựng workflow');
    draftByAI(v.want, old).then(done, x => toast(String(x?.message ?? x)));
  });
  e.querySelector('h3').after(say);
}

// ---------------------------------------------------------------- ready-made ones
const MADE = {
  news: ['Bản tin sáng', 'Đọc Hacker News, AI chọn 5 tin, lưu ghi chú', { name: 'Bản tin sáng', nodes: [{ id: 1, type: 'start', p: { when: 'daily', at: '08:00' } }, { id: 2, type: 'page', name: 'Trang tin', p: { url: 'https://news.ycombinator.com' } }, { id: 3, type: 'ai', name: 'Chọn tin', p: { prompt: 'Chọn 5 tin đáng chú ý nhất, mỗi tin một dòng tiếng Việt kèm lý do.' } }, { id: 4, type: 'note', p: { title: 'Bản tin {{ngày}}' } }], links: [{ from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4 }] }],
  watch: ['Theo dõi trang thay đổi', 'Đọc trang mỗi giờ, báo khi nội dung khác đi', { name: 'Theo dõi trang', nodes: [{ id: 1, type: 'start', p: { when: 'every', min: 60 } }, { id: 2, type: 'page', name: 'Trang cần theo dõi', p: { url: 'https://example.com' } }, { id: 3, type: 'if', name: 'Có đổi không', p: { test: 'new' } }, { id: 4, type: 'notify', p: { title: 'Trang bạn theo dõi vừa đổi' } }], links: [{ from: 1, to: 2 }, { from: 2, to: 3 }, { from: 3, to: 4, out: 'y' }] }],
  blank: ['Trống', 'Bắt đầu từ một bước', { name: 'Workflow mới', nodes: [{ id: 1, type: 'start', p: { when: 'hand' } }], links: [] }],
};

// ---------------------------------------------------------------- list
let root = null, editing = null, draws = null;
const draw = f => { if (draws && (!editing || editing === f)) draws(); again.tell('autos'); };
export function openFlow(f) { editing = f; root?.isConnected ? show() : again.open('flows'); }
export function flowsView(s) { root = s; show(); return () => { if (root === s) { root = draws = null; } }; }
function show() { root.replaceChildren(); root.classList.toggle('flat', !!editing); editing ? editor(root, editing) : list(root); }
const when = t => new Date(t).toLocaleString('vi-VN', { weekday: 'short', hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' });
const adopt = f => { store.flows.unshift(f); keep(f); openFlow(f); };

function list(s) {
  draws = () => { if (root === s && !editing) { const y = s.scrollTop; s.replaceChildren(); list(s); s.scrollTop = y; } };
  const card = f => {
    const st = busy.get(f.id), need = f.nodes.some(n => n.p.ask);
    return h('div', { class: 'card flowcard' }, h('h3', {}, h('button', { class: 'row grow', onclick: () => openFlow(f) }, h('span', { class: `dot${st ? ' run' : f.ok === false ? ' bad' : ''}` }), h('span', { class: 'cutoff' }, f.name)), h('input', { type: 'checkbox', class: 'sw', checked: f.on, 'aria-label': `Bật ${f.name}`, onchange: e => turn(f, e.target) })),
      h('button', { class: 'chain', onclick: () => openFlow(f), 'aria-label': `Sửa ${f.name}` }, (order(f) ?? f.nodes).slice(0, 9).map(n => h('span', { class: st?.get(n.id) ?? '', 'data-tip': label(n) }, icon(KINDS[n.type].i)))),
      h('p', { class: 'soft' }, whenText(f), nextRun(f, h('span'), t => `. Lần tới ${when(t)}`), f.runs?.[0] ? h('span', { class: f.ok === false ? 'badtext' : '' }, `. ${f.ok === false ? 'Lỗi' : 'Xong'} ${when(f.runs[0].at)}`) : ''),
      h('div', { class: 'row' }, h('button', { class: 'btn', disabled: !!st || need, onclick: () => runFlow(f) }, st ? 'Đang chạy' : 'Chạy ngay'), h('button', { class: 'btn', onclick: () => openFlow(f) }, need ? 'Xem và duyệt' : 'Sửa'), h('span', { class: 'grow' }), ib('x', `Xoá ${f.name}`, () => remove(f))));
  };
  s.append(h('div', { class: 'row wrap', style: 'margin-bottom:14px' }, h('p', { class: 'grow soft' }, set.stay ? 'Workflow vẫn chạy đúng giờ khi bạn đóng cửa sổ, Shifter nằm ở khay hệ thống.' : 'Workflow chỉ chạy khi Shifter đang mở. ', set.stay ? '' : h('button', { class: 'link', onclick: () => { set.stay = true; save('settings'); post('stay', { on: true }); show(); toast('Đóng cửa sổ giờ chỉ ẩn Shifter. Thoát hẳn từ biểu tượng ở khay hệ thống.'); } }, 'Giữ Shifter chạy nền')),
    h('button', { class: 'btn', onclick: b => menu(Object.values(MADE).map(([n, , d]) => ({ text: n, icon: 'plus', run: () => adopt(clean(structuredClone(d), false)) })), b.currentTarget) }, icon('plus'), 'Tạo mới'), h('button', { class: 'btn go', onclick: () => aiForm(adopt) }, icon('bolt'), 'Tạo bằng AI')));
  s.append(store.flows.length ? h('div', { class: 'bento' }, store.flows.map(card)) : h('div', { class: 'empty' }, icon('bolt'), 'Nối các bước thành một việc tự chạy: đọc trang, hỏi AI, chạy lệnh, lưu lại, báo cho bạn.', h('div', { class: 'picks', style: 'width:min(760px,100%)' }, Object.values(MADE).map(([n, t, d]) => h('button', { class: 'pick', onclick: () => adopt(clean(structuredClone(d), false)) }, h('b', {}, n), h('small', {}, t))))));
}
function turn(f, box) {
  if (box.checked && f.nodes.some(n => n.p.ask)) { box.checked = false; return toast('Duyệt các bước AI viết trước khi bật'); }
  f.on = box.checked; f.made = Date.now(); keep(f); draw(f);
}
function remove(f) {
  const i = store.flows.indexOf(f); store.flows.splice(i, 1); save('flows'); editing = null; show(); again.tell('autos');
  toast(`Đã xoá ${f.name}`, 'Hoàn tác', () => { store.flows.splice(i, 0, f); save('flows'); if (root) show(); });
}

// ---------------------------------------------------------------- editor
const W = 212, H = 74;
function editor(s, f) {
  let sel = null, view = { x: 0, y: 0, z: 1 }, tab = 'step', runAt = 0;
  const world = h('div', { class: 'world' }), wires = shape('svg', {}), desk = h('div', { class: 'desk2', tabIndex: 0 }, world), side = h('aside', { class: 'inspect' }), bar = h('div', { class: 'row flowbar' });
  wires.classList.add('wires'); world.append(wires);
  s.append(h('div', { class: 'flow' }, bar, desk, side));
  const node = id => f.nodes.find(n => n.id === id), at = n => [n.x, n.y + H / 2], out = (n, k) => [n.x + W, n.y + (n.type === 'if' ? (k === 'n' ? H * .72 : H * .28) : H / 2)];
  const curve = ([a, b], [c, d]) => { const m = Math.max(36, Math.abs(c - a) * .5); return `M${a} ${b}C${a + m} ${b} ${c - m} ${d} ${c} ${d}`; };
  const place = () => { world.style.transform = `translate(${view.x}px,${view.y}px) scale(${view.z})`; desk.style.backgroundPosition = `${view.x}px ${view.y}px`; desk.style.backgroundSize = `${22 * view.z}px ${22 * view.z}px`; };
  const point = e => { const r = desk.getBoundingClientRect(); return [(e.clientX - r.x - view.x) / view.z, (e.clientY - r.y - view.y) / view.z]; };
  const boxes = new Map();
  let loose = null;
  const lines = () => {
    const st = busy.get(f.id), path = (d, c) => shape('path', { d, class: c });
    wires.replaceChildren(...f.links.flatMap(l => { const a = node(l.from), b = node(l.to), d = curve(out(a, l.out), at(b)), hit = path(d, 'hit'); hit.addEventListener('click', e => { e.stopPropagation(); f.links.splice(f.links.indexOf(l), 1); keep(f); lines(); toast('Đã bỏ đường nối', 'Hoàn tác', () => { if (node(l.from) && node(l.to)) { link(f, l.from, l.to, l.out); keep(f); lines(); } }); }); return [path(d, `wire ${l.out ?? ''} ${st?.get(l.to) === 'run' ? 'flowing' : ''}`), hit]; }), ...(loose ? [path(curve(...loose), 'wire loose')] : []));
  };
  const card = n => {
    const k = KINDS[n.type], e = h('div', { class: 'node', tabIndex: 0, role: 'button', 'aria-label': label(n) }, n.type === 'start' ? null : h('i', { class: 'port in' }), h('span', { class: 'ic' }, icon(k.i)), h('span', { class: 'm' }, h('b', {}), h('small', {})), h('span', { class: 'st' }), ...(n.type === 'if' ? [['y', 'Đúng'], ['n', 'Sai']] : [['', '']]).map(([o, t]) => h('i', { class: `port out ${o}`, 'data-o': o }, t)));
    e.onpointerdown = d => {
      if (d.button) return;
      d.stopPropagation(); e.setPointerCapture(d.pointerId);
      const port = d.target.closest('.port.out'), [x0, y0] = point(d), sx = n.x, sy = n.y;
      let moved = false, over = null;
      e.onpointermove = m => {
        const [x, y] = point(m);
        if (port) { over = f.nodes.find(o => o !== n && o.type !== 'start' && x > o.x - 26 && x < o.x + W && y > o.y - 10 && y < o.y + H + 10); loose = [out(n, port.dataset.o), over ? at(over) : [x, y]]; boxes.forEach((b, id) => b.classList.toggle('aim', id === over?.id)); return lines(); }
        if (!moved && Math.hypot(x - x0, y - y0) < 4) return;
        moved = true; n.x = Math.round((sx + x - x0) / 11) * 11; n.y = Math.round((sy + y - y0) / 11) * 11; e.style.translate = `${n.x}px ${n.y}px`; lines();
      };
      e.onpointerup = e.onpointercancel = u => {
        e.onpointermove = e.onpointerup = e.onpointercancel = null;
        if (port) {
          const p = point(u); loose = null; boxes.forEach(b => b.classList.remove('aim'));
          if (over) { if (!link(f, n.id, over.id, port.dataset.o)) toast('Không nối được: hai bước này đã nối hoặc sẽ thành vòng tròn'); } else if (u.type === 'pointerup') return lines(), addMenu(u, p, n, port.dataset.o);
          keep(f); return lines();
        }
        if (moved) keep(f); pick(n.id);
      };
    };
    e.onkeydown = v => { if (v.key === 'Enter') pick(n.id); };
    boxes.set(n.id, e); world.append(e);
    return e;
  };
  const paint = () => {
    const st = busy.get(f.id), last = f.runs?.[0];
    for (const [id, e] of boxes) if (!node(id)) { e.remove(); boxes.delete(id); }
    for (const n of f.nodes) {
      const e = boxes.get(n.id) ?? card(n), state = st ? st.get(n.id) ?? '' : last?.steps.find(x => x.id === n.id) ? (last.steps.find(x => x.id === n.id).ok ? 'ok' : 'bad') : '';
      e.className = `node ${n.type} ${state}${sel === n.id ? ' on' : ''}${n.p.ask ? ' asks' : ''}`; e.style.translate = `${n.x}px ${n.y}px`;
      e.querySelector('b').textContent = label(n); e.querySelector('small').textContent = n.p.ask ? 'Chờ bạn duyệt' : String(KINDS[n.type].say(n.p) ?? '').replace(/\s+/g, ' ').slice(0, 80) || 'Chưa điền';
      e.querySelector('.st').replaceChildren(...state === 'ok' ? [icon('check')] : state === 'bad' ? [icon('x')] : []);
    }
    lines();
  };
  const pick = id => { sel = id; if (id) tab = 'step'; paint(); inspect(); };
  const drop = n => {
    if (n.type === 'start') return toast('Workflow luôn cần bước Bắt đầu');
    const ls = f.links.filter(l => l.from === n.id || l.to === n.id), i = f.nodes.indexOf(n);
    f.nodes.splice(i, 1); f.links = f.links.filter(l => !ls.includes(l)); keep(f); pick(null);
    toast(`Đã xoá ${label(n)}`, 'Hoàn tác', () => { f.nodes.splice(i, 0, n); f.links.push(...ls.filter(l => node(l.from) && node(l.to))); keep(f); if (s.isConnected) pick(n.id); });
  };
  const addMenu = (ev, [x, y], from, o) => menu(Object.entries(KINDS).filter(([k]) => k !== 'start').map(([k, v]) => ({ text: v.n, icon: v.i, run: () => { const n = { id: uid(), type: k, name: '', p: { ...BLANK[k] }, x: Math.round(x), y: Math.round(y - H / 2) }; f.nodes.push(n); if (from) link(f, from.id, n.id, o); keep(f); pick(n.id); } })), ev);
  const field = (n, [k, name, kind, hint]) => {
    const put = v => { n.p[k] = v; keep(f); paint(); };
    if (kind === 'pick' || kind === 'model') {
      const e = h('select', { class: 'field', onchange: () => { put(e.value); inspect(); } }), fillIn = l => e.replaceChildren(...l.map(([v, t]) => h('option', { value: v, selected: v === (n.p[k] ?? '') }, t)));
      kind === 'pick' ? fillIn(hint) : (fillIn([['', 'Model đang chọn trong Lab']]), findModels().then(l => fillIn([['', 'Model đang chọn trong Lab'], ...l.map(m => [`${m.srv || ''}|${m.base}|${m.id}`, m.id])])));
      return h('label', { class: 'f' }, name, e);
    }
    if (kind === 'days') return h('div', { class: 'f' }, h('span', {}, 'Các ngày, không chọn là mọi ngày'), h('div', { class: 'days' }, [1, 2, 3, 4, 5, 6, 0].map(d => h('button', { type: 'button', 'aria-pressed': !!n.p.days?.includes(d), onclick: b => { const l = new Set(n.p.days ?? []); l.has(d) ? l.delete(d) : l.add(d); b.currentTarget.setAttribute('aria-pressed', l.has(d)); put([...l]); } }, DAYS[d]))));
    const e = kind === 'area' ? h('textarea', { class: 'field', rows: 4, placeholder: hint, value: n.p[k] ?? '' }) : h('input', { class: 'field', type: kind, placeholder: hint, value: n.p[k] ?? '' });
    e.oninput = () => { if (n.p.ask === false) delete n.p.ask; put(kind === 'number' ? +e.value : e.value); };
    return h('label', { class: 'f' }, name, e);
  };
  function inspect() {
    const n = node(sel), runs = f.runs ?? [];
    const tabs = h('div', { class: 'seg' }, [['step', 'Bước'], ['runs', `Lần chạy${runs.length ? ` (${runs.length})` : ''}`]].map(([k, t]) => h('button', { 'aria-pressed': tab === k, onclick: () => { tab = k; inspect(); } }, t)));
    side.replaceChildren(tabs);
    if (tab === 'runs') {
      const r = runs[runAt];
      if (!r) return side.append(h('p', { class: 'soft' }, 'Chạy workflow để xem kết quả từng bước ở đây.'));
      side.append(h('select', { class: 'field', 'aria-label': 'Lần chạy', onchange: e => { runAt = +e.target.value; inspect(); } }, runs.map((x, i) => h('option', { value: i, selected: i === runAt }, `${when(x.at)}, ${x.ok ? 'xong' : 'lỗi'}, ${(x.ms / 1000).toFixed(1)} giây`))),
        ...r.steps.map(x => h('details', { class: 'fold', open: x === r.steps.at(-1) }, h('summary', {}, icon('chev'), h('span', { class: 'grow cutoff' }, x.name), h('span', { class: `num ${x.ok ? 'soft' : 'badtext'}` }, x.ok ? `${(x.ms / 1000).toFixed(1)} giây` : 'lỗi')), h('div', { class: 'log' }, x.out || 'Không có dữ liệu ra'))));
      return;
    }
    if (!n) return side.append(h('p', { class: 'soft' }, 'Bấm một bước để sửa. Kéo từ chấm bên phải sang bước khác để nối, thả ra chỗ trống để thêm bước. Bấm vào đường nối để bỏ.'));
    const k = KINDS[n.type], name = h('input', { class: 'field', value: n.name ?? '', placeholder: k.n, oninput: () => { n.name = name.value.trim(); keep(f); paint(); } });
    side.append(...[n.p.ask ? h('div', { class: 'warnbox' }, h('b', {}, 'Bước này do AI viết'), h('p', {}, n.type === 'cmd' ? 'Lệnh dưới đây sẽ chạy trên máy bạn với quyền của bạn. Đọc kỹ rồi mới duyệt.' : n.type === 'http' ? 'Bước này gửi dữ liệu tới địa chỉ dưới đây.' : 'Bước này ghi file vào máy bạn.'), h('button', { class: 'btn go', onclick: () => { delete n.p.ask; keep(f); paint(); inspect(); bars(); } }, 'Tôi đã đọc, duyệt')) : null,
      h('label', { class: 'f' }, 'Tên bước', name), ...k.f.filter(x => !x[4] || x[4](n.p)).map(x => field(n, x)),
      k.each ? h('label', { class: 'opt' }, h('div', {}, 'Chạy cho từng dòng', h('small', {}, 'Mỗi dòng dữ liệu vào là một lần, tối đa 20')), h('input', { type: 'checkbox', class: 'sw', checked: !!n.p.each, onchange: e => { n.p.each = e.target.checked; keep(f); } })) : null,
      ['ai', 'text', 'page', 'http', 'note', 'notify', 'open'].includes(n.type) ? h('div', { class: 'chips' }, h('small', { class: 'soft' }, 'Chèn'), ['vào', 'ngày', 'giờ', ...f.nodes.filter(x => x !== n && x.type !== 'if').map(label)].map(t => h('button', { type: 'button', onpointerdown: e => { e.preventDefault(); const a = document.activeElement; if (!side.contains(a) || a.selectionStart == null) return toast('Bấm vào ô cần chèn trước'); a.setRangeText(`{{${t}}}`, a.selectionStart, a.selectionEnd, 'end'); a.oninput?.(); a.dispatchEvent(new Event('input')); } }, t))) : null,
      n.type === 'start' ? null : h('button', { class: 'btn warn', style: 'justify-self:start', onclick: () => drop(n) }, 'Xoá bước')].filter(Boolean));
  }
  const bars = () => {
    const name = h('input', { class: 'title', value: f.name, 'aria-label': 'Tên workflow', oninput: () => { f.name = name.value.trim() || 'Workflow'; keep(f); } }), st = busy.has(f.id), need = f.nodes.filter(n => n.p.ask);
    bar.replaceChildren(ib('back', 'Về danh sách', () => { editing = null; show(); }), name, h('span', { class: 'soft cutoff' }, need.length ? `${need.length} bước chờ duyệt` : whenText(f)), h('span', { class: 'grow' }), h('label', { class: 'row soft' }, 'Bật', h('input', { type: 'checkbox', class: 'sw', checked: f.on, onchange: e => turn(f, e.target) })),
      h('button', { class: 'btn', onclick: e => { const r = desk.getBoundingClientRect(); addMenu(e.currentTarget, [(r.width / 2 - view.x) / view.z - W / 2, (r.height / 2 - view.y) / view.z]); } }, icon('plus'), 'Thêm bước'),
      h('button', { class: 'btn', onclick: () => aiForm(x => { Object.assign(f, { name: x.name, nodes: x.nodes, links: x.links, on: false }); boxes.forEach(b => b.remove()); boxes.clear(); keep(f); pick(null); bars(); fit(); }, f) }, icon('bolt'), 'Nhờ AI sửa'),
      ib('max', 'Xếp lại cho gọn', () => { arrange(f); keep(f); paint(); fit(); }), h('button', { class: 'btn go', disabled: st || need.length > 0, onclick: () => { runAt = 0; runFlow(f, { quiet: true }).then(() => { tab = 'runs'; sel = null; if (s.isConnected) { paint(); inspect(); } }); } }, icon('play'), st ? 'Đang chạy' : 'Chạy thử'));
  };
  const fit = () => {
    const xs = f.nodes.map(n => n.x), ys = f.nodes.map(n => n.y), r = desk.getBoundingClientRect(), w = Math.max(...xs) + W - Math.min(...xs), z = Math.max(...ys) + H - Math.min(...ys);
    view.z = Math.min(1, Math.max(.4, Math.min((r.width - 60) / w, (r.height - 60) / z))); view.x = (r.width - w * view.z) / 2 - Math.min(...xs) * view.z; view.y = (r.height - z * view.z) / 2 - Math.min(...ys) * view.z; place();
  };
  desk.onpointerdown = d => { if (d.button > 1 || d.target.closest('.node,.hit')) return; desk.setPointerCapture(d.pointerId); const { x, y } = view; let moved = false; desk.onpointermove = m => { moved ||= Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) > 3; view.x = x + m.clientX - d.clientX; view.y = y + m.clientY - d.clientY; place(); }; desk.onpointerup = desk.onpointercancel = () => { desk.onpointermove = desk.onpointerup = null; if (!moved) pick(null); }; };
  desk.addEventListener('wheel', e => { e.preventDefault(); if (e.ctrlKey || !e.shiftKey && Math.abs(e.deltaY) >= 40 && !e.deltaX) { const r = desk.getBoundingClientRect(), z = Math.min(1.6, Math.max(.35, view.z * Math.exp(-e.deltaY * .0012))), x = e.clientX - r.x, y = e.clientY - r.y; view.x = x - (x - view.x) * z / view.z; view.y = y - (y - view.y) * z / view.z; view.z = z; } else { view.x -= e.deltaX; view.y -= e.deltaY; } place(); }, { passive: false });
  desk.onkeydown = e => { const n = node(sel); if (n && (e.key === 'Delete' || e.key === 'Backspace')) drop(n); };
  draws = () => { if (!s.isConnected) return; paint(); bars(); if (tab === 'runs' && !busy.has(f.id)) inspect(); };
  bars(); paint(); inspect(); requestAnimationFrame(fit);
}
