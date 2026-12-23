// Extensions: Shifter's own packs, and those from the Chrome and Edge stores.
import { $, h, empty, ask, S, set, save, icon, PACKS, MODES, has, curPane, openTab, openPage, float, closeLayer, toast, redraw, over, uid, secret } from './app.js';
import { startLab } from './lab.js';

/** The extension a store page is about. */
export function storeOf(url) {
  const m = /^https:\/\/chromewebstore\.google\.com\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(url);
  if (m) return { id: m[1], edge: false };
  const e = /^https:\/\/microsoftedge\.microsoft\.com\/addons\/detail\/(?:[^/?#]+\/)?([a-p]{32})(?:[/?#]|$)/.exec(url);
  return e && { id: e[1], edge: true };
}

const MAY = { tabs: 'Biết các tab đang mở và địa chỉ của chúng', history: 'Đọc và sửa lịch sử', bookmarks: 'Đọc và sửa dấu trang', cookies: 'Đọc và sửa cookie, gồm cả phiên đăng nhập', downloads: 'Quản lý file tải xuống', clipboardRead: 'Đọc bộ nhớ tạm', clipboardWrite: 'Ghi vào bộ nhớ tạm', webRequest: 'Xem các yêu cầu mạng', declarativeNetRequest: 'Chặn yêu cầu mạng', proxy: 'Đổi đường kết nối mạng', nativeMessaging: 'Nói chuyện với ứng dụng khác trên máy', debugger: 'Điều khiển mọi thứ trên trang', management: 'Quản lý tiện ích khác', geolocation: 'Biết vị trí của bạn', notifications: 'Hiện thông báo', privacy: 'Đổi cài đặt riêng tư', desktopCapture: 'Quay màn hình', tabCapture: 'Ghi hình và tiếng của tab', identity: 'Đăng nhập bằng tài khoản của bạn' };
const WIDE = /^(<all_urls>|(\*|https?):\/\/\*\/.*)$/;
/** What an extension may do, in words, the widest first. */
export function wishes(x) {
  const hosts = [...new Set([...(x.hosts ?? []), ...(x.perms ?? []).filter(p => /:\/\/|<all_urls>/.test(p))])], out = [];
  if (hosts.some(p => WIDE.test(p))) out.push('Đọc và sửa mọi trang web bạn mở');
  else if (hosts.length) { const l = [...new Set(hosts.map(p => p.replace(/^[^:]*:\/\//, '').replace(/\/.*$/, '').replace(/^\*\./, '')))]; out.push(`Đọc và sửa dữ liệu trên ${l.slice(0, 4).join(', ')}${l.length > 4 ? ` và ${l.length - 4} trang khác` : ''}`); }
  return [...out, ...(x.perms ?? []).filter(p => MAY[p]).map(p => MAY[p])];
}

let busy = false;
/** Fetches an extension, says what it wants, and adds it only after a yes. */
export async function install(s, found) {
  if (busy) return;
  busy = true;
  const box = h('div', { class: 'glass modal extbox', role: 'dialog', 'aria-label': 'Thêm tiện ích' }, h('h3', {}, 'Đang tải tiện ích'), h('p', { class: 'soft' }, 'Shifter kiểm tra chữ ký trước khi hỏi bạn.'));
  float(box);
  try {
    const x = found ?? await ask('extget', s);
    if (!box.isConnected) return;
    if (x.mv < 3) throw 'Tiện ích này viết theo chuẩn cũ (Manifest V2). Nhân Chromium hiện tại không chạy chuẩn đó nữa.';
    const l = wishes(x), go = h('button', { class: 'btn go', onclick: async () => {
      go.disabled = true; go.textContent = 'Đang thêm';
      try { await ask('extadd', { id: x.id, dir: x.dir }); closeLayer(); toast(`Đã thêm ${x.name}. Tải lại trang đang mở để dùng.`, 'Quản lý', () => openPage('exts')); again(); storeBar(); }
      catch (e) { box.replaceChildren(h('h3', {}, 'Không thêm được'), h('p', { class: 'soft' }, String(e))); }
    } }, 'Thêm vào Shifter');
    box.replaceChildren(h('h3', {}, `Thêm ${x.name}?`), h('p', { class: 'soft' }, `Phiên bản ${x.version}. ${l.length ? 'Tiện ích này sẽ có thể:' : 'Tiện ích này không xin quyền nào đáng chú ý.'}`), l.length ? h('ul', { class: 'may' }, l.map(t => h('li', {}, t))) : null, h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: closeLayer }, 'Không'), go));
    go.focus();
  } catch (e) { if (box.isConnected) box.replaceChildren(h('h3', {}, 'Không thêm được'), h('p', { class: 'soft' }, String(e)), h('div', { class: 'row end' }, h('button', { class: 'btn', onclick: closeLayer }, 'Đóng'))); }
  finally { busy = false; }
}

/** On a store page, the way to add what it shows. The page cannot draw or press it. */
let had = '';
export function storeBar() {
  const p = curPane(), s = !secret() && p && storeOf(p.url), k = s ? s.id : '';
  if (k === had && !!$('#storebar') === !!k) return;
  had = k; $('#storebar')?.remove();
  if (s) document.body.append(h('div', { id: 'storebar', class: 'float' }, icon('puzzle'), h('span', { class: 'cutoff' }, 'Cài được vào Shifter'), h('button', { class: 'btn go', onclick: () => install(s) }, 'Thêm tiện ích')));
  over();
}

const STORE = 'https://chromewebstore.google.com/category/extensions';
let again = () => {};
function pack(k) {
  const [n, i, s] = PACKS[k], on = has(k);
  return h('div', { class: `pack${on ? ' on' : ''}` }, h('i', { class: 'pic' }, icon(i)), h('div', { class: 'm' }, h('b', {}, n), h('p', { class: 'soft' }, s)),
    h('input', { type: 'checkbox', class: 'sw', checked: on, 'aria-label': n, title: on ? 'Gỡ khỏi Shifter' : 'Thêm vào Shifter', onchange: () => turn(k, !on) }));
}
/** Adds or removes a pack. What the user made with it stays saved. */
function turn(k, on) {
  const now = Object.keys(PACKS).filter(has);
  set.packs = on ? [...now, k] : now.filter(x => x !== k);
  save('settings');
  if (on && MODES[k] && !S.ws.some(w => w.mode === k)) S.ws.push({ id: uid(), mode: k, name: PACKS[k][0], icon: MODES[k][1], tint: { lab: 'iris', study: 'leaf', cinema: 'coral' }[k] });
  if (on && k === 'lab') startLab();
  redraw(); again();
  toast(on ? `Đã thêm ${PACKS[k][0]}` : `Đã gỡ ${PACKS[k][0]}. Dữ liệu của nó vẫn giữ nguyên.`, on ? null : 'Hoàn tác', () => turn(k, true));
}

export function extPart(e) {
  const own = h('div', { class: 'packs' }), mine = h('div', {}, h('p', { class: 's' }, 'Đang đọc')), rest = h('div');
  const opt = (x, s, ...b) => h('div', { class: 'opt' }, h('div', {}, x.name, h('small', {}, s)), h('div', { class: 'row' }, b)), btn = (t, f, c = '') => h('button', { class: `btn ${c}`, onclick: f }, t);
  const draw = async () => {
    own.replaceChildren(...Object.keys(PACKS).map(pack));
    const { have, others } = await ask('exts'), ids = new Set(have.map(x => x.id));
    mine.replaceChildren(...have.map(x => opt(x, `${x.version ? `Phiên bản ${x.version}. ` : ''}${wishes(x)[0] ?? ''}`,
      x.popup && x.on ? btn('Mở', () => openTab(`chrome-extension://${x.id}/${x.popup.replace(/^\//, '')}`, { beside: true })) : null, x.options && x.on ? btn('Tuỳ chọn', () => openTab(`chrome-extension://${x.id}/${x.options.replace(/^\//, '')}`)) : null,
      btn('Gỡ', async () => { await ask('extdel', { id: x.id }); setTimeout(draw, 300); }, 'warn'),
      h('input', { type: 'checkbox', class: 'sw', checked: x.on, 'aria-label': `Bật ${x.name}`, onchange: async e => { await ask('exton', { id: x.id, on: e.target.checked }); setTimeout(draw, 300); } }))),
      ...(have.length ? [] : [empty('puzzle', 'Chưa có tiện ích nào', 'Mở cửa hàng, vào trang của một tiện ích rồi bấm Thêm. Shifter hỏi bạn trước khi cho nó quyền gì.', btn('Mở Chrome Web Store', () => openTab(STORE), 'go'))]));
    const l = others.filter(x => !ids.has(x.id));
    rest.replaceChildren(...(l.length ? [h('h2', {}, 'Có trong trình duyệt khác'), ...l.map(x => opt(x, `Từ ${x.from}`, btn('Thêm', () => install(null, x))))] : []));
  };
  again = () => { if (own.isConnected) draw().catch(() => {}); };
  draw().catch(e => toast(String(e)));
  e.classList.add('extv');
  e.append(h('h2', {}, 'Của Shifter'), own, h('h2', {}, 'Từ cửa hàng'), mine, rest);
  return { hint: 'Tìm trên Chrome Web Store, nhấn Enter', find: () => {}, enter: q => openTab(`https://chromewebstore.google.com/search/${encodeURIComponent(q)}`), acts: [btn('Kiểm tra bản mới', async v => { const b = v.currentTarget; b.disabled = true; const n = await freshen(true); b.disabled = false; toast(n ? `Đã cập nhật ${n} tiện ích` : 'Không có bản mới nào được cài'); draw(); })] };
}

/** Once a day: newer versions of store extensions. One that wants more than before waits for the user. */
export async function freshen(now) {
  if (now !== true && Date.now() - (set.extAt ?? 0) < 864e5) return 0;
  const { have } = await ask('exts').catch(() => ({ have: [] }));
  let n = 0;
  for (const x of have) try {
    if (!x.version || !await ask('extnew', { id: x.id, edge: x.edge, have: x.version }) || busy) continue;
    const y = await ask('extget', { id: x.id, edge: x.edge }), old = new Set([...(x.perms ?? []), ...(x.hosts ?? [])]);
    if ([...y.perms, ...y.hosts].every(p => old.has(p))) { await ask('extadd', { id: x.id, dir: y.dir }); if (!x.on) await ask('exton', { id: x.id, on: false }); n++; }
    else toast(`Bản mới của ${x.name} xin thêm quyền`, 'Xem', () => install({ id: x.id, edge: x.edge }));
  } catch { /* no network, or gone from the store: the version at hand stays */ }
  set.extAt = Date.now(); save('settings');
  return n;
}
