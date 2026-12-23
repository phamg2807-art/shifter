// The bookmarks part of the library: find, edit, sort into folders, take along.
import { h, ask, post, store, save, hostOf, fav, icon, ib, openTab, menu, form, toast, plain, render, empty } from './app.js';
import { spot, move, folders, sift } from './tree.js';
import { openSettings } from './settings.js';

export function marksPart(e) {
  const list = h('div', { class: 'marks' });
  let q = '';
  const shut = new Set(); // folders the user closed
  const keep = () => { save('marks'); draw(); };
  const where = (now, but) => [['', 'Ngoài cùng'], ...folders(store.marks).filter(([f]) => f !== but && !(but?.kids && folders([but]).some(x => x[0] === f))).map(([f, n], i) => [String(i), n, f])];
  const edit = m => {
    const all = where(m, m), [home] = m ? spot(store.marks, m) : [store.marks], now = all.find(x => x[2]?.kids === home)?.[0] ?? '', dir = m ? !!m.kids : false;
    form(m ? dir ? 'Sửa thư mục' : 'Sửa dấu trang' : 'Dấu trang mới', [{ k: 'title', label: 'Tên', val: m?.title }, ...(dir ? [] : [{ k: 'url', label: 'Địa chỉ', val: m?.url }]), { k: 'in', label: 'Thư mục', val: now, opts: all.map(([v, t]) => [v, t]) }], 'Lưu', v => {
      if (dir && !v.title) return 'Thư mục cần có tên';
      if (!dir) { if (!/^[a-z][a-z\d+.-]*:/i.test(v.url)) v.url = `https://${v.url}`; if (!URL.canParse(v.url) || /^javascript:/i.test(v.url)) return 'Địa chỉ chưa đúng'; }
      const x = m ?? {}, to = all.find(o => o[0] === v.in)?.[2]?.kids ?? store.marks;
      x.title = v.title || hostOf(v.url); if (!dir) x.url = v.url;
      if (!m) to.push(x); else if (to !== home) { home.splice(home.indexOf(m), 1); to.push(m); }
      keep();
    });
  };
  const folder = () => form('Thư mục mới', [{ k: 'title', label: 'Tên' }], 'Tạo', v => { if (!v.title) return 'Thư mục cần có tên'; store.marks.unshift({ title: v.title, kids: [] }); keep(); });
  const drop = m => { const [l, i] = spot(store.marks, m); l.splice(i, 1); keep(); toast(`Đã xoá ${m.title || 'dấu trang'}`, 'Hoàn tác', () => { l.splice(i, 0, m); keep(); }); };
  const inside = m => m.kids.flatMap(k => k.kids ? inside(k) : [k]);
  const more = (m, at) => menu([m.kids ? { text: `Mở cả ${inside(m).length} trang`, icon: 'out', run: () => { const l = inside(m); if (l.length > 25) return toast('Thư mục có hơn 25 trang, hãy mở từng phần'); l.forEach(k => openTab(k.url, { back: true })); render(); } } : { text: 'Mở cạnh trang này', icon: 'split', run: () => openTab(m.url, { beside: true }) }, { text: 'Sửa', icon: 'edit', run: () => edit(m) }, '-', { text: 'Xoá', icon: 'x', warn: true, run: () => drop(m) }], at);

  // Dragging: the upper and lower edge of a row place beside it, the middle of a folder places inside.
  let held = null, mark = null;
  const zone = (ev, row, m) => { const r = row.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height; return m.kids && y > .25 && y < .75 ? 'in' : y < .5 ? 'before' : 'after'; };
  const clear = () => { mark?.removeAttribute('data-drop'); mark = null; };
  const drags = (row, m) => q ? row : Object.assign(row, {
    draggable: true,
    ondragstart: ev => { held = m; ev.dataTransfer.setData('text/plain', m.url ?? m.title); ev.dataTransfer.effectAllowed = 'move'; row.classList.add('lift'); }, ondragend: () => { held = null; clear(); row.classList.remove('lift'); },
    ondragover: ev => { if (!held || held === m) return; ev.preventDefault(); if (mark !== row) clear(); mark = row; row.dataset.drop = zone(ev, row, m); },
    ondrop: ev => { ev.preventDefault(); ev.stopPropagation(); const x = held, w = zone(ev, row, m); clear(); if (x && move(store.marks, x, m, w)) keep(); },
  });
  const node = m => {
    const real = m.from ?? m, tail = [ib('edit', 'Sửa, mở, xoá', b => more(real, b.currentTarget)), ib('x', `Xoá ${m.title || m.url}`, () => drop(real))];
    if (!m.kids) return drags(h('div', { class: 'li', oncontextmenu: ev => { ev.preventDefault(); ev.stopPropagation(); more(real, ev); } }, fav(m.url), h('button', { class: 'm', title: m.url, onclick: v => openTab(m.url, { back: v.ctrlKey }) }, m.title || m.url), h('small', { class: 'cutoff' }, hostOf(m.url)), ...tail), real);
    const open = !!q || !shut.has(real);
    return h('div', { class: 'dir' }, drags(h('div', { class: 'li' }, h('button', { class: 'm', 'aria-expanded': open, onclick: () => { shut.has(real) ? shut.delete(real) : shut.add(real); draw(); } }, h('i', { class: 'turn' }, icon('chev')), icon('folder'), h('b', {}, m.title || 'Không tên')), h('small', {}, `${inside(m).length} trang`), ...tail), real), open ? h('div', { class: 'kids' }, m.kids.map(node)) : null);
  };
  function draw() {
    const k = plain(q), l = k ? sift(store.marks, m => plain(`${m.title} ${m.url ?? ''}`).includes(k)) : store.marks;
    list.replaceChildren(...(l.length ? l.map(node) : [k ? empty('search', 'Không có dấu trang nào khớp', 'Tìm theo tên trang hoặc địa chỉ.') : empty('star', 'Chưa lưu trang nào', 'Bấm ngôi sao trên thanh địa chỉ để lưu trang đang xem, hoặc mang dấu trang từ trình duyệt cũ sang.', h('button', { class: 'btn', onclick: () => openSettings('move') }, 'Nhập từ trình duyệt khác'))]));
  }
  const take = async () => {
    if (!store.marks.length) return toast('Chưa có dấu trang nào');
    try { const path = await ask('markfile', { marks: store.marks, day: new Date().toLocaleDateString('sv') }); toast(`Đã xuất ra ${path}`, 'Mở thư mục', () => post('file', { path, show: true })); } catch (x) { toast(String(x)); }
  };
  e.append(list);
  draw();
  return { hint: 'Tìm dấu trang', find: k => { q = k; draw(); }, acts: [h('button', { class: 'btn', onclick: v => menu([{ text: 'Dấu trang mới', icon: 'book', run: () => edit() }, { text: 'Thư mục mới', icon: 'folder', run: folder }, '-', { text: 'Xuất ra file cho trình duyệt khác', icon: 'out', run: take }], v.currentTarget) }, icon('plus'), 'Thêm')] };
}
