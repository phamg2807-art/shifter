// Settings: one section at a time, with a search across all of them.
import { h, empty, ask, post, save, set, store, info, S, icon, ib, size, ENGINES, SITES, TINTS, hostOf, menu, toast, trust, wear, render, redraw, accent, SIDES, sideKind, setSide, openPage, plain, COMMANDS, float, closeLayer, pressed, copied } from './app.js';
import { moveView } from './move.js';
import { homeSet, BACKS, setBack } from './home.js';
import { openLab } from './lab.js';
import { goPrivate } from './extra.js';
import { keySheet } from './keys.js';
import { strokes } from './peek.js';
import { peopleView } from './many.js';
import { renew } from './renew.js';

let at = 'look', prefs = null;
const opt = (t, s, c) => h('div', { class: 'opt' }, h('div', {}, t, s ? h('small', {}, s) : null), c);
const seg = (now, opts, act) => h('div', { class: 'seg', role: 'group' }, opts.map(([v, t]) => h('button', { 'aria-pressed': now === v, onclick: b => { pressed(b); act(v); } }, t)));
const mine = (k, opts, then = () => {}) => seg(set[k], opts, v => { set[k] = v; save('settings'); then(v); });
const sw = (on, act, name) => h('input', { type: 'checkbox', class: 'sw', checked: on, 'aria-label': name, onchange: v => act(v.target.checked) });
const btn = (t, act, cls = '') => h('button', { class: `btn ${cls}`, onclick: act }, t);
const pref = async o => { prefs = await ask('prefs', { set: o }); return prefs; };
const PERM = { 1: 'Micro', 2: 'Camera', 3: 'Vị trí', 4: 'Thông báo', 5: 'Cảm biến', 6: 'Đọc bộ nhớ tạm', 7: 'Tải nhiều file', 8: 'Đọc và ghi file', 9: 'Tự phát', 10: 'Phông chữ trên máy', 11: 'MIDI', 12: 'Quản lý cửa sổ' };

/** The sections in the order they are listed. Those in APART start a new cluster. */
const APART = new Set(['start', 'shield', 'ai', 'move']);
const SECTIONS = {
  look: ['Giao diện', 'brush', () => [
    h('div', { class: 'looks', role: 'group', 'aria-label': 'Nền' }, [['light', 'Sáng'], ['dark', 'Tối'], ['oled', 'OLED'], ['auto', 'Theo Windows']].map(([k, n]) => h('button', { class: `lookbox ${k}`, 'aria-pressed': set.theme === k, onclick: b => { pressed(b); set.theme = k; save('settings'); redraw(); } }, h('i', { 'aria-hidden': true }, h('u'), h('u'), h('u'), h('b')), n))),
    h('p', { class: 's' }, 'OLED tắt hẳn điểm ảnh ở nền. Không gian Xem phim luôn tối.'),
    opt('Màu', 'Mỗi không gian có màu riêng, hoặc dùng một màu cho tất cả', h('div', { class: 'dots' }, [['', 'Theo không gian', ''], ...Object.entries(TINTS).map(([k, t]) => [k, t[0], accent(k)])].map(([k, n, c]) => h('button', { class: c ? '' : 'mix', title: n, 'aria-label': n, 'aria-pressed': set.oneTint === k, style: `--c:${c}`, onclick: b => { set.oneTint = k; save('settings'); wear(); pressed(b); } })))),
    opt('Độ trong của khung kính', 'Phần khung quanh trang để lộ màn hình phía sau', mine('glass', [['clear', 'Trong'], ['soft', 'Vừa'], ['solid', 'Đục']], wear)),
    opt('Bo góc', '', mine('round', [[11, 'Gọn'], [18, 'Vừa'], [26, 'Tròn']], render)),
    opt('Chuyển động', '', mine('motion', [['full', 'Uyển chuyển'], ['calm', 'Nhanh gọn'], ['off', 'Tắt']], wear)),
    opt('Sức máy', `${info.weak ? `Máy này có ${info.weak[0]} luồng xử lý và ${size(info.weak[1])} RAM. ` : ''}Chế độ nhẹ bỏ kính mờ và trời mây động, cho tab ngủ sớm.`, mine('perf', [[undefined, 'Tự chọn'], ['full', 'Đủ đẹp'], ['lite', 'Nhẹ nhất']], () => { redraw(); toast('Số tiến trình web đổi sau khi mở lại Shifter'); })),
    opt('Thanh bên', 'Tự ẩn: đưa chuột vào mép trái để hiện. Kéo mép để đổi độ rộng.', seg(sideKind(), Object.entries(SIDES), v => { setSide(v); render(); })),
    opt('Giao diện của các trang web', 'Trang nào hỗ trợ chế độ tối sẽ theo lựa chọn này', seg(prefs.set.scheme ?? 'ship', [['ship', 'Theo Shifter'], ['light', 'Sáng'], ['dark', 'Tối'], ['auto', 'Theo Windows']], v => pref({ scheme: v }))),
    opt('Cỡ mặc định của trang', 'Áp dụng cho trang mở từ bây giờ', seg(prefs.set.zoom ?? 1, [[.9, '90%'], [1, '100%'], [1.1, '110%'], [1.25, '125%']], v => pref({ zoom: v }))),
    opt('Dựng lại từ đầu', 'Đi lại các bước chọn màu, cách dùng và chuyển động', btn('Mở', () => openPage('hello'))),
  ]],
  home: ['Trang chủ', 'home', () => {
    const o = homeSet(), flip = (k, n, s) => opt(n, s, sw(o[k], v => { set.home = { ...homeSet(), [k]: v }; save('settings'); }, n));
    return [h('div', { class: 'swabs big' }, BACKS.map(([k, n]) => h('button', { class: `swab ${k}`, 'aria-pressed': o.back === k, onclick: async b => { const e = b.currentTarget; if (await setBack(k)) [...e.parentNode.children].forEach(x => x.setAttribute('aria-pressed', x === e)); } }, h('i'), n))),
      flip('clock', 'Đồng hồ'), flip('tray', 'Lối tắt', 'Bấm chuột phải để sửa, kéo để đổi chỗ'),
      opt('Đặt lại lối tắt', 'Quay về các trang bạn hay mở nhất', btn('Đặt lại', () => { set.tiles = null; save('settings'); toast('Lối tắt lại theo lịch sử'); }))];
  }],
  start: ['Khởi động và tab', 'bolt', () => [
    opt('Khi mở Shifter', '', mine('boot', [['last', 'Mở lại các tab'], ['new', 'Thêm trang chủ']])),
    opt('Ảnh xem trước khi rê vào tab', 'Ảnh chỉ nằm trong bộ nhớ, mất khi đóng Shifter', sw(set.card, v => { set.card = v; save('settings'); }, 'Ảnh xem trước')),
    opt('Cho tab nền ngủ sau', 'Tab ngủ không dùng CPU', mine('sleep', [[5, '5 phút'], [10, '10 phút'], [30, '30 phút'], [0, 'Không ngủ']])),
    opt('Trả hết RAM của tab ngủ sau', 'Tab sẽ tải lại khi bạn quay về', mine('drop', [[30, '30 phút'], [60, '1 giờ'], [240, '4 giờ'], [0, 'Không bao giờ']])),
    opt('Cử chỉ chuột phải', 'Giữ chuột phải rồi vạch một nét trên trang. Tắt nếu bạn hay kéo bằng chuột phải trong bản đồ hay game.', sw(!!set.strokes, v => { set.strokes = v; save('settings'); post('strokes', { on: v }); show(); }, 'Cử chỉ chuột phải')),
    set.strokes ? h('div', { class: 'keys' }, strokes().map(([k, n]) => h('div', {}, h('span', {}, n), h('kbd', {}, k)))) : '',
    ...Object.entries(set.rules ?? {}).map(([k, w]) => opt(k, `Luôn mở ở ${S.ws.find(x => x.id === w)?.name ?? 'một không gian đã xoá'}`, btn('Bỏ', () => { delete set.rules[k]; save('settings'); show(); }))),
    opt('Giữ Shifter chạy nền khi đóng cửa sổ', 'Workflow vẫn chạy đúng giờ. Các tab được cho ngủ, thoát hẳn từ biểu tượng ở khay hệ thống.', sw(!!set.stay, v => { set.stay = v; save('settings'); post('stay', { on: v }); }, 'Chạy nền')),
    opt('Mở cùng Windows', 'Shifter nằm sẵn ở khay hệ thống, không hiện cửa sổ', sw(!!info.autorun, async v => { info.autorun = await ask('autorun', { on: v }); if (v && !set.stay) { set.stay = true; save('settings'); post('stay', { on: true }); show(); } }, 'Mở cùng Windows')),
    opt('Trình duyệt mặc định', 'Đăng ký Shifter với Windows, rồi bạn chọn Shifter trong cửa sổ vừa mở', btn('Đặt', async () => { if (!await ask('default')) toast('Windows không cho đăng ký'); })),
    opt('Bảng chọn ảnh khi trang đòi tải ảnh lên', 'Cắt từ trang, dán từ bộ nhớ tạm hoặc lấy ảnh vừa chụp. Áp dụng cho tab mở sau đó.', sw(set.pick !== false, v => { set.pick = v; save('settings'); }, 'Bảng chọn ảnh')),
    opt('Thư mục tải xuống', prefs.folder, btn('Đổi', async () => { const d = await ask('folder'); if (d) { prefs.folder = d; show(); } })),
  ]],
  search: ['Tìm kiếm', 'search', () => [
    opt('Công cụ tìm kiếm', '', mine('engine', Object.entries(ENGINES).map(([k, v]) => [k, v[0]]))),
    opt('Gợi ý khi gõ', 'Gửi chữ bạn gõ tới Google để lấy gợi ý', sw(set.suggest, v => { set.suggest = v; save('settings'); }, 'Gợi ý khi gõ')),
    h('h2', {}, 'Tìm thẳng trên một trang'), h('p', { class: 's' }, 'Gõ từ khoá, dấu cách rồi nội dung. Gõ phép tính như 12,5*4 để ra kết quả ngay.'),
    h('div', { class: 'keys' }, Object.entries(SITES).map(([k, v]) => h('div', {}, h('span', {}, v[0]), h('kbd', {}, `${k} …`)))),
  ]],
  keys: ['Phím tắt', 'key', () => [opt('Phím cho GitHub và trang AI', 'Xem hết và đổi theo ý bạn. Ctrl+/ mở bảng này ở bất cứ trang nào.', btn('Mở', keySheet)), h('div', { class: 'keys' }, [...COMMANDS().filter(c => c.key).map(c => [c.text, c.key]), ['Đóng màn hình hoặc tab', 'Ctrl+W'], ['Thanh địa chỉ', 'Ctrl+L'], ['Lệnh nhanh', 'F2'], ['Chuyển màn hình trong tab', 'F6'], ['Tab kế tiếp', 'Ctrl+Tab'], ['Tab thứ 1 đến 9', 'Ctrl+1…9'], ['Không gian làm việc', 'Alt+1…9'], ['Dấu trang', 'Ctrl+D'], ['Tắt tiếng tab', 'Ctrl+Shift+M'], ['Kết quả tìm kế tiếp', 'F3'], ['YouTube: chậm, nhanh, về 1x', '[  ]  \\']].map(([t, k]) => h('div', {}, h('span', {}, t), h('kbd', {}, k))))]],
  shield: ['Riêng tư', 'shield', () => {
    const kinds = { history: ['Lịch sử', true], cache: ['Bộ nhớ đệm', true], cookies: ['Cookie và dữ liệu trang, bạn sẽ bị đăng xuất', false], passwords: ['Mật khẩu đã lưu', false], forms: ['Dữ liệu biểu mẫu', false] };
    const on = new Set(Object.keys(kinds).filter(k => kinds[k][1]));
    let span = 3600;
    return [
      opt('Duyệt ẩn danh', 'Hồ sơ riêng, xoá sạch khi đóng tab ẩn danh cuối cùng. Ctrl+Shift+N', btn('Mở', () => goPrivate())),
      opt('Bộ lọc quảng cáo', info.filters ? `EasyList, EasyPrivacy, uBlock và ABPVN. Đã chặn ${(info.blocked ?? 0).toLocaleString('vi-VN')}.` : 'Đang tải bộ lọc', btn('Cập nhật ngay', () => { post('filters'); toast('Đang cập nhật bộ lọc'); })),
      opt('Trang lừa đảo và mã độc', 'Luôn bị chặn, theo danh sách nằm trên máy bạn. Địa chỉ bạn vào không gửi đi đâu.'),
      opt('Bỏ mã theo dõi khỏi liên kết', 'Gỡ phần như fbclid, utm. Dùng kết nối mã hoá khi trang có, và báo mọi trang đừng bán dữ liệu của bạn. Có tác dụng với tab mở sau.', sw(prefs.set.clean !== false, v => pref({ clean: v }), 'Bỏ mã theo dõi')),
      opt('Chống theo dõi của Chromium', 'Mức chặt có thể làm hỏng một số trang đăng nhập', seg(prefs.set.track ?? 'balanced', [['none', 'Tắt'], ['balanced', 'Cân bằng'], ['strict', 'Chặt']], v => pref({ track: v }))),
      opt('Lưu mật khẩu', '', sw(prefs.set.passwords !== false, v => pref({ passwords: v }), 'Lưu mật khẩu')),
      opt('Lưu địa chỉ và biểu mẫu', '', sw(prefs.set.forms !== false, v => pref({ forms: v }), 'Lưu biểu mẫu')),
      h('h2', {}, 'Trang không chặn quảng cáo'),
      info.trusted.length ? info.trusted.map(t => h('div', { class: 'li' }, icon('globe'), h('span', { class: 'm' }, t), ib('x', `Chặn lại trên ${t}`, () => { trust(t, false); show(); }))) : h('p', { class: 's' }, 'Chưa có trang nào. Bấm hình ổ khoá trên thanh địa chỉ để thêm.'),
      h('h2', {}, 'Xoá dữ liệu duyệt web'),
      opt('Khoảng thời gian', '', seg(span, [[3600, '1 giờ'], [86400, '1 ngày'], [604800, '7 ngày'], [0, 'Tất cả']], v => { span = v; })),
      ...Object.entries(kinds).map(([k, [n]]) => h('label', { class: 'li' }, h('input', { type: 'checkbox', class: 'tick', checked: on.has(k), onchange: v => v.target.checked ? on.add(k) : on.delete(k) }), h('span', { class: 'm' }, n))),
      h('div', { class: 'row', style: 'margin-top:12px' }, btn('Xoá các mục đã chọn', b => { if (!on.size) return toast('Chọn ít nhất một mục'); menu([{ text: 'Xoá, không khôi phục được', icon: 'x', warn: true, run: async () => { await ask('clear', { kinds: [...on], since: span ? Math.floor(Date.now() / 1000) - span : 0 }); toast('Đã xoá dữ liệu đã chọn'); } }], b.currentTarget); }, 'warn')),
    ];
  }],
  perms: ['Quyền trang web', 'lock', () => {
    const box = h('div', {}, h('p', { class: 's' }, 'Đang đọc'));
    ask('perms').then(l => box.replaceChildren(...(l.length ? l.map(x => opt(hostOf(x.site) || x.site, PERM[x.kind] ?? 'Quyền khác', h('div', { class: 'row' }, seg(x.state, [[1, 'Cho phép'], [2, 'Chặn']], v => ask('permset', { ...x, state: v })), ib('x', 'Hỏi lại lần sau', async () => { await ask('permset', { ...x, state: 0 }); show(); })))) : [h('p', { class: 's' }, 'Khi bạn cho phép hoặc chặn một trang dùng camera, micro, vị trí hay thông báo, trang đó sẽ hiện ở đây.')])), () => box.replaceChildren(h('p', { class: 's' }, 'Không đọc được các quyền. Mở lại mục này để thử lần nữa.')));
    return [box];
  }],
  ai: ['AI và tiện ích', 'chip', () => [opt('Máy chủ và model', `${set.servers.length} máy chủ bạn thêm. LM Studio và Ollama được tự dò.`, btn('Mở', () => openLab('models'))), opt('Đang dùng', set.model?.id ?? 'Chưa chọn model'),
    opt('Trò chuyện', 'Ctrl+Shift+A mở Lab cạnh trang đang đọc', btn('Mở', () => openLab('chat'))), opt('Workflow', `${store.flows.filter(f => f.on).length} đang bật`, btn('Mở', () => openLab('flows'))),
    opt('Tiện ích', 'Tính năng của Shifter và tiện ích từ Chrome Web Store nằm trong thư viện', btn('Mở', () => openPage('exts')))]],
  move: ['Nhập dữ liệu', 'down', () => [moveView()]],
  people: ['Hồ sơ', 'user', () => [peopleView()]],
  about: ['Giới thiệu', 'info', () => {
    const disk = h('small', {}, 'Đang đo');
    ask('disk').then(b => { disk.textContent = `${size(b)} ở ${info.home}`; });
    return [opt('Shifter', `Phiên bản ${prefs.version}`, btn('Tìm bản mới', async b => { const v = b.currentTarget; v.disabled = true; await renew(true); v.disabled = false; })), opt('Tự tìm bản mới', 'Mỗi ngày hỏi GitHub một lần. Bạn luôn được chọn cập nhật hay bỏ qua.', sw(set.renew !== false, v => { set.renew = v; save('settings'); }, 'Tự tìm bản mới')), opt('Nhân web', `WebView2 ${prefs.engine}`), opt('Báo cáo lỗi', 'Chỉ nằm trên máy bạn, Shifter không tự gửi đi đâu', btn('Xem', async () => { const t = await ask('report'); float(h('div', { class: 'glass modal extbox', role: 'dialog', 'aria-label': 'Báo cáo lỗi' }, h('h3', {}, 'Báo cáo lỗi'), t ? h('pre', { class: 'out' }, t.slice(0, 6000)) : h('p', { class: 'soft' }, 'Chưa ghi nhận lỗi nào.'), h('div', { class: 'row end' }, t ? h('button', { class: 'btn', onclick: () => { copied(t, 'Đã sao chép báo cáo'); } }, 'Sao chép') : null, h('button', { class: 'btn', onclick: closeLayer }, 'Đóng')))); })), opt('Sao lưu', 'Mỗi ngày một bản, giữ năm bản gần nhất trong thư mục backup. Gồm tab, dấu trang, ghi chú, lịch sử và cài đặt.', btn('Mở thư mục', () => post('file', { path: `${info.home}\\backup` }))), h('div', { class: 'opt' }, h('div', {}, 'Dữ liệu', disk), btn('Mở thư mục', () => post('file', { path: info.home })))];
  }],
};

let show = () => {};
/** Opens the settings at one section. */
export const openSettings = k => { at = k; openPage('settings'); show(); };
export async function settingsPage(e) {
  const nav = h('nav', { 'aria-label': 'Mục cài đặt' }), body = h('div', { class: 'body' }), q = h('input', { class: 'field', placeholder: 'Tìm cài đặt', 'aria-label': 'Tìm cài đặt' });
  e.append(h('div', { class: 'prefs' }, h('aside', {}, h('h1', {}, 'Cài đặt'), q, nav), body));
  prefs = await ask('prefs');
  let pool = null;
  const search = () => {
    nav.replaceChildren(...Object.entries(SECTIONS).map(([k, [n, i]]) => h('button', { class: APART.has(k) ? 'apart' : '', 'aria-pressed': k === at && !q.value, onclick: () => { at = k; q.value = ''; show(); } }, icon(i), h('span', {}, n))));
    const k = plain(q.value.trim());
    if (!k) pool = null;
    if (!k) return body.replaceChildren(h('div', { class: 'in' }, h('h2', { class: 'big' }, SECTIONS[at][0]), SECTIONS[at][2]()));
    // Built once for a whole search: some sections ask the engine and measure the disk.
    pool ??= Object.values(SECTIONS).map(([n, , f]) => [n, f().flat(9).filter(x => x?.textContent)]);
    const hits = pool.flatMap(([n, l]) => { const all = plain(n).includes(k), some = l.filter(x => all || plain(x.textContent).includes(k)); return some.length ? [h('h2', {}, n), ...some] : []; });
    body.replaceChildren(h('div', { class: 'in' }, hits.length ? hits : empty('search', 'Không có cài đặt nào khớp', 'Thử một từ khác, có dấu hay không dấu đều được.')));
  };
  show = () => { pool = null; search(); };
  q.oninput = search;
  show();
  e.stop = () => { show = () => {}; };
}
