// Bringing data over from other browsers. Everything that can go wrong is found out before Shifter restarts, never after.
import { h, ask, post, save, set, store, info, S, ib, float, closeLayer, over, redraw, allMarks, uid, saved, secret, toast } from './app.js';

const num = n => n.toLocaleString('vi-VN');
/** Bookmarks, history, notes and tabs: read while both browsers stay open. Returns what came over, in words. */
async function take(s) {
  const r = await ask('import', { from: s.id });
  const have = new Set(allMarks().map(m => m.url)), fresh = l => l.map(m => m.kids ? { ...m, kids: fresh(m.kids) } : m).filter(m => m.kids ? m.kids.length : !have.has(m.url));
  const marks = fresh(r.marks), old = new Set(store.notes.map(n => n.title + n.text)), notes = r.notes.filter(n => !old.has(n.title + n.text));
  if (marks.length) { store.marks.push(...marks); save('marks'); }
  if (notes.length) { store.notes.push(...notes.map(n => ({ id: uid(), at: Date.now(), ...n }))); save('notes'); }
  const open = new Set(S.tabs.flatMap(t => t.panes.map(p => p.url))), tabs = r.tabs.filter(t => !open.has(t.url) && open.add(t.url));
  S.tabs.push(...tabs.map(t => ({ id: uid(), ws: secret() ? S.ws[0].id : S.cur, pin: t.pinned, panes: [{ id: uid(), url: t.url, title: t.title }], focus: 0, x: .5, y: .5 })));
  set.welcomed = true; save('settings'); save();
  const got = [[allMarks(marks).length, 'dấu trang'], [r.hist, 'trang lịch sử'], [r.cookies ?? 0, 'cookie'], [notes.length, 'ghi chú'], [tabs.length, 'tab']].filter(x => x[0]).map(([n, t]) => `${num(n)} ${t}`).join(', ');
  return [got ? `Đã nhập ${got}.` : 'Không có gì mới để nhập.', ...r.errors].join(' ');
}
/** Restarts Shifter to move sealed data, once everything has been checked. */
export function restart(what) { S.imported = true; post('save', { k: 'settings', v: set }); post('save', { k: 'state', v: saved() }); post('sealed', what); }

/** In the first run nothing restarts at once: what needs a restart is noted in `later` and done when the user goes in. */
export function moveView(later) {
  const box = h('div', { class: 'move' }), body = h('div'), list = info.sources ?? [];
  const row = (t, s, b) => { const say = h('small', {}, s); const e = h('div', { class: 'opt' }, h('div', {}, t, say), b); e.say = x => { say.textContent = x; over(); }; return e; };
  const btn = (t, run, c = '') => h('button', { class: `btn ${c}`, onclick: b => run(b.currentTarget) }, t);
  const show = async s => {
    [...pick.children].forEach((b, i) => b.setAttribute('aria-pressed', list[i] === s));
    const open = row(s.fox ? 'Dấu trang, lịch sử, tab, cookie' : `Dấu trang, lịch sử, tab${s.id === 'vivaldi' ? ', ghi chú' : ''}`, 'Không cần đóng gì. Nhập lại không tạo bản trùng.', btn('Nhập', async b => {
      b.disabled = true; open.say('Đang nhập');
      try { open.say(await take(s)); } catch (x) { open.say(String(x)); }
      b.disabled = false; b.textContent = 'Nhập lại'; redraw();
    }, 'go'));
    body.replaceChildren(open);
    if (s.fox) return over();
    const booked = () => { go.disabled = false; go.textContent = 'Bỏ hẹn'; sealed.say(`Đã hẹn. Phần này sang khi bạn bấm Vào Shifter, lúc đó Shifter tự mở lại một lần.`); };
    const go = btn('Nhập', async b => {
      if (later?.from === s.id) { delete later.from; return show(s); }
      const c = await ask('check', { from: s.id });
      if (!c.ok) { b.remove(); return sealed.say(c.why); }
      if (c.busy && b.dataset.shut !== '1') { b.dataset.shut = '1'; b.textContent = `Đóng ${s.name} và nhập`; return sealed.say(`${s.name} đang mở và giữ dữ liệu. Lưu việc đang làm trong đó trước khi đóng.`); }
      b.disabled = true;
      if (c.busy) {
        sealed.say(`Đang chờ ${s.name} đóng`);
        await ask('shut', { from: s.id });
        if ((await ask('check', { from: s.id })).busy) { b.disabled = false; return sealed.say(`${s.name} vẫn chạy ngầm. Thoát hẳn nó bằng biểu tượng cạnh đồng hồ rồi bấm lại.`); }
      }
      if (later) { later.from = s.id; return booked(); }
      sealed.say('Đang mở lại Shifter'); restart({ from: s.id });
    });
    const sealed = row('Cookie, mật khẩu, biểu mẫu', 'Đang kiểm tra', go);
    go.hidden = true; body.append(sealed);
    if (later?.from === s.id) { go.hidden = false; booked(); return over(); }
    const c = await ask('check', { from: s.id });
    if (!sealed.isConnected) return;
    if (c.ok) { go.hidden = false; sealed.say(`Chép nguyên bản đã mã hoá, Shifter không đọc nội dung.${later ? '' : ' Shifter tự mở lại một lần.'}${c.bound ? ` Phần ${s.name} khoá riêng sẽ không sang được.` : ''}`); } else { go.remove(); sealed.say(c.why); }
    over();
  };
  const pick = h('div', { class: 'seg wrapseg', role: 'group', 'aria-label': 'Trình duyệt' }, list.map(s => h('button', { onclick: () => show(s) }, s.name)));
  const file = row('Mật khẩu từ file CSV', 'Mọi trình duyệt và trình quản lý mật khẩu đều xuất được file này.', btn('Chọn file', async b => {
    if (b.dataset.path && later) { later.csv = b.dataset.path; b.disabled = true; b.textContent = 'Đã hẹn'; return file.say('Mật khẩu sẽ sang khi bạn bấm Vào Shifter.'); }
    if (b.dataset.path) { b.disabled = true; file.say('Đang mở lại Shifter'); return restart({ csv: b.dataset.path }); }
    const [path] = await ask('files', { exts: '.csv' });
    if (!path) return;
    try { const n = await ask('csv', { path }); if (!n) return file.say('File này không có mật khẩu nào.'); b.dataset.path = path; b.textContent = 'Nhập'; b.classList.add('go'); file.say(`${num(n)} mật khẩu. Tên đã có trong Shifter được giữ nguyên.${later ? '' : ' Shifter tự mở lại một lần.'}`); } catch (x) { file.say(String(x)); }
  }));
  box.append(list.length ? pick : h('p', { class: 's' }, 'Không thấy trình duyệt nào khác trên máy này.'), body, file);
  if (list.length) show(list[0]);
  return box;
}
export const importAll = () => { float(h('div', { class: 'glass modal movebox', role: 'dialog', 'aria-label': 'Nhập dữ liệu' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'Mang dữ liệu sang Shifter'), ib('x', 'Đóng (Esc)', closeLayer)), moveView()), null, { focus: false }); };
/** What the sealed import did, told once after the restart. */
export function told() {
  const r = store.import_sealed ?? {}, n = [[r.cookies, 'cookie'], [r.logins, 'mật khẩu'], [r.forms, 'mục biểu mẫu']].filter(x => x[0]).map(([n, t]) => `${num(n)} ${t}`).join(', ');
  toast(r.errors?.length ? `Nhập chưa trọn: ${r.errors.join('; ')}` : r.csv ? `${n ? `Đã nhập ${n}` : 'Mọi tên trong file đã có sẵn'}. Hãy xoá file CSV vì mật khẩu trong đó không được mã hoá` : n ? `Đã nhập ${n}${r.from ? ` từ ${r.from}` : ''}` : 'Không có gì mới để nhập');
}
