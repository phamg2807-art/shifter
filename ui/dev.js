// Dev Tools: what every open website is doing right now, read from its process and over the DevTools protocol.
import { h, empty, ask, post, S, live, cur, title, hostOf, isWeb, fav, icon, ib, size, toast, activate, act, kill, render, wipeSite, menu, spark, pressed, copied } from './app.js';

const TABS = [['sum', 'Tổng quan', 'pulse'], ['net', 'Mạng', 'net'], ['log', 'Console', 'term'], ['store', 'Lưu trữ', 'db'], ['proc', 'Tiến trình', 'chip']];
let tab = 'sum', pick = null, root = null;
const seen = new Map(); // pane id -> { net: Map, log: [], hist: {}, t0 }
const data = id => seen.get(id) ?? seen.set(id, { net: new Map(), log: [], hist: { cpu: [], mem: [], heap: [], fps: [] } }).get(id);
const cdp = (m, p = {}, id = pick) => ask('cdp', { id, m, p });
/** Runs an expression in the page and returns its plain value. */
const run = async (expression, more = {}) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...more })).result?.value;
const pages = () => S.tabs.flatMap(t => t.panes.filter(p => isWeb(p.url)).map(p => [t, p]));
const ms = v => v == null || !isFinite(v) ? '–' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`;
const num = v => v == null ? '–' : Math.round(v).toLocaleString('vi-VN');

export function devPage(e) {
  root = e;
  const beside = cur().panes.find(p => isWeb(p.url));
  if (beside) pick = beside.id;
  if (!pages().some(([, p]) => p.id === pick)) pick = pages().find(([, p]) => live.has(p.id))?.[1].id ?? null;
  const list = h('div', { class: 'sites' }), total = h('p', { class: 'soft num' }), head = h('header'), body = h('section');
  e.append(h('div', { class: 'dt' }, h('aside', {}, h('h1', {}, 'Dev Tools'), total, list), h('div', { class: 'main' }, head, body)));
  let procs = [], stop = null, watched = null, page, dead = false;

  const ofPane = id => procs.filter(p => p.frames.some(f => f.pane === id));
  // A page that slept comes back as a new one, which has to be asked for its events again.
  const watch = id => { const now = live.get(id); if (watched === id && page === now) return; page = now; if (watched) post('watch', { id: watched, on: false }); watched = id; if (id && live.has(id)) post('watch', { id, on: true }); };
  const drawList = () => {
    const all = pages();
    total.textContent = `${all.filter(([, p]) => live.has(p.id)).length} trang đang mở, ${procs.length} tiến trình, ${size(procs.reduce((a, p) => a + p.mem, 0))}`;
    list.replaceChildren(...all.map(([t, p]) => {
      const mine = ofPane(p.id), on = live.has(p.id) && !live.get(p.id).asleep;
      return h('button', { class: 'site', 'aria-pressed': p.id === pick, title: p.url, onclick: () => choose(p.id), ondblclick: () => activate(t) }, fav(p.url), h('span', { class: 'm' }, h('b', {}, title(p)), h('small', { class: 'num' }, mine.length ? `${mine.reduce((a, x) => a + x.cpu, 0).toFixed(1)}% CPU, ${size(mine.reduce((a, x) => a + x.mem, 0))}` : on ? 'Đang nối' : 'Đang ngủ')), h('span', { class: `dot${on ? ' run' : ''}` }));
    }), );
  };
  const drawHead = () => {
    const p = pages().find(([, p]) => p.id === pick)?.[1];
    head.replaceChildren(h('div', { class: 'row who' }, p ? fav(p.url) : icon('globe'), h('div', { class: 'grow cutoff' }, h('b', {}, p ? title(p) : 'Chưa chọn trang'), p ? h('small', {}, p.url) : null),
      p ? [ib('reload', 'Tải lại, bỏ qua bộ nhớ đệm', () => act('hard', p)), ib('moon', 'Cho ngủ để trả RAM', () => { if (cur().panes.includes(p)) return toast('Trang này đang hiện trên màn hình'); kill(p); render(); drawAll(); }), ib('code', 'Mở DevTools gốc của Chromium', () => act('dev', p))] : null),
      h('div', { class: 'seg', role: 'tablist' }, TABS.map(([k, n, i]) => h('button', { role: 'tab', 'aria-pressed': k === tab, title: n, onclick: () => { tab = k; drawAll(); } }, icon(i), h('span', {}, n)))));
  };
  const drawAll = () => {
    stop?.(); stop = null;
    drawList(); drawHead();
    body.className = `v-${tab}`;
    if (tab === 'proc') { stop = VIEW.proc(body, () => procs); return; }
    if (!pick) return body.replaceChildren(empty('pulse', 'Chưa chọn trang nào', 'Mở một trang web, rồi chọn nó ở danh sách bên trái để xem mạng, console và bộ nhớ của riêng nó.'));
    if (!live.has(pick)) return body.replaceChildren(empty('moon', 'Trang này đang ngủ', 'Tab ngủ không có tiến trình nào để xem.', h('button', { class: 'btn', onclick: () => activate(pages().find(([, p]) => p.id === pick)[0]) }, 'Mở trang')));
    watch(pick);
    stop = VIEW[tab](body, () => ofPane(pick));
  };
  const choose = id => { pick = id; drawAll(); };
  e.redraw = drawAll;
  const tick = async () => {
    if (dead || document.hidden) return;
    procs = await ask('procs').catch(() => procs);
    if (dead) return;
    const mine = ofPane(pick), d = pick && data(pick);
    const open = new Set(pages().map(([, p]) => p.id));
    for (const k of seen.keys()) if (!open.has(k)) seen.delete(k);
    if (d && mine.length) { push(d.hist.cpu, mine.reduce((a, x) => a + x.cpu, 0)); push(d.hist.mem, mine.reduce((a, x) => a + x.mem, 0)); }
    drawList();
    e.dispatchEvent(new Event('procs'));
  };
  drawAll(); tick();
  const id = setInterval(tick, 1500);
  e.stop = () => { dead = true; clearInterval(id); stop?.(); watch(null); if (root === e) root = null; };
}
const push = (l, v) => { l.push(v); if (l.length > 60) l.shift(); };

const VIEW = {
  sum(s, mine) {
    const names = { cpu: 'CPU của trang', mem: 'RAM của trang', heap: 'Bộ nhớ JavaScript', fps: 'Khung hình mỗi giây' }, box = Object.fromEntries(Object.keys(names).map(k => [k, h('div', { class: 'meter' })]));
    const load = h('div', { class: 'card' }), run_ = h('div', { class: 'card' }), about = h('div', { class: 'card w12' }), frames = h('div', { class: 'card w12' }), d = data(pick), id = pick;
    s.replaceChildren(h('div', { class: 'bento' }, h('div', { class: 'card meters w12' }, Object.values(box)), load, run_, about, frames));
    const rows = l => h('dl', {}, l.filter(Boolean).map(([k, v]) => [h('dt', {}, k), h('dd', { class: 'num', title: String(v) }, v)]));
    let last = null, dead = false;
    const slow = async () => {
      const v = await run(`(async()=>{const n=performance.getEntriesByType('navigation')[0]||{},r=performance.getEntriesByType('resource'),f=performance.getEntriesByName('first-contentful-paint')[0];
        const seen=t=>new Promise(o=>{let v=null;try{const p=new PerformanceObserver(l=>{for(const e of l.getEntries())v=t==='layout-shift'?(v||0)+(e.hadRecentInput?0:e.value):e.startTime});p.observe({type:t,buffered:true});setTimeout(()=>{p.disconnect();o(v)},60)}catch{o(null)}});
        const [lcp,cls,long]=[await seen('largest-contentful-paint'),await seen('layout-shift'),performance.getEntriesByType('longtask').length];
        const w=window,has=[['React',w.React||document.querySelector('[data-reactroot],#__next,#root')&&[...document.querySelectorAll('body *')].slice(0,60).some(e=>Object.keys(e).some(k=>k.startsWith('__react')))],['Next.js',w.__NEXT_DATA__||w.next],['Vue',w.__VUE__||w.Vue||document.querySelector('[data-v-app]')],['Nuxt',w.__NUXT__],['Angular',document.querySelector('[ng-version]')],['Svelte',document.querySelector('[class*="svelte-"]')],['jQuery',w.jQuery],['WordPress',document.querySelector('link[href*="wp-content"],script[src*="wp-content"]')],['Polymer',w.Polymer],['Shopify',w.Shopify]].filter(x=>x[1]).map(x=>x[0]);
        let reg=0;try{reg=(await navigator.serviceWorker.getRegistrations()).length}catch{}
        return {dns:n.domainLookupEnd-n.domainLookupStart,tcp:n.connectEnd-n.connectStart,wait:n.responseStart-n.requestStart,get:n.responseEnd-n.responseStart,dom:n.domContentLoadedEventEnd,all:n.loadEventEnd,fcp:f&&f.startTime,lcp,cls,proto:n.nextHopProtocol,bytes:r.reduce((a,x)=>a+(x.transferSize||0),n.transferSize||0),count:r.length+1,has,reg,view:innerWidth+' × '+innerHeight,dpr:devicePixelRatio,lang:document.documentElement.lang,set:document.characterSet,up:performance.now(),scripts:document.scripts.length,css:document.styleSheets.length,imgs:document.images.length}})()`).catch(() => null);
      if (dead || !v) return;
      const parts = [['DNS', v.dns, 'a'], ['Kết nối', v.tcp, 'b'], ['Chờ máy chủ', v.wait, 'c'], ['Nhận dữ liệu', v.get, 'd']], sum = parts.reduce((a, x) => a + Math.max(0, x[1] || 0), 0) || 1;
      load.replaceChildren(h('h3', {}, 'Tải trang'), h('div', { class: 'parts' }, parts.map(([n, x, c]) => h('i', { class: c, title: `${n}: ${ms(x)}`, style: `flex:${Math.max(.01, x / sum)}` }))),
        rows([...parts.map(([n, x]) => [n, ms(x)]), ['Hiện nội dung đầu tiên', ms(v.fcp)], ['Hiện phần lớn nhất', ms(v.lcp)], ['DOM sẵn sàng', ms(v.dom)], ['Tải xong', v.all ? ms(v.all) : 'Chưa xong'], ['Độ xô lệch bố cục', v.cls == null ? '–' : v.cls.toFixed(3)]]));
      const p = pages().find(([, p]) => p.id === id)?.[1];
      about.replaceChildren(h('h3', {}, 'Thông tin trang'), rows([['Máy chủ', hostOf(p?.url ?? '')], ['Giao thức', { h2: 'HTTP/2', h3: 'HTTP/3', 'http/1.1': 'HTTP/1.1' }[v.proto] ?? (v.proto || '–')], ['Công nghệ nhận ra', v.has.join(', ') || 'Không rõ'], ['Đã tải', `${size(v.bytes)} qua ${num(v.count)} yêu cầu`], ['Script, stylesheet, ảnh', `${v.scripts}, ${v.css}, ${v.imgs}`], ['Khung nhìn', `${v.view} ở ${v.dpr}x`], ['Ngôn ngữ, bảng mã', `${v.lang || 'không khai báo'}, ${v.set}`], ['Service worker', v.reg ? `${v.reg} đang đăng ký` : 'Không có'], ['Mở được', ms(v.up)]]));
    };
    const quick = async () => {
      if (document.hidden) return;
      const [m, fps] = await Promise.all([cdp('Performance.getMetrics', {}, id), run('new Promise(r=>{let n=0;const t=performance.now(),f=()=>{n++;performance.now()-t<500?requestAnimationFrame(f):r(Math.round(n*1000/(performance.now()-t)))};document.hidden?r(null):requestAnimationFrame(f);setTimeout(()=>r(n?n*2:null),900)})')]).catch(() => [null]);
      if (dead || !m) return;
      const v = Object.fromEntries(m.metrics.map(x => [x.name, x.value])), was = last; last = v;
      push(d.hist.heap, v.JSHeapUsedSize); if (fps != null) push(d.hist.fps, fps);
      const now = { cpu: [`${(d.hist.cpu.at(-1) ?? 0).toFixed(1)}%`, 'trên toàn bộ CPU'], mem: [size(d.hist.mem.at(-1) ?? 0), `${mine().length} tiến trình`], heap: [size(v.JSHeapUsedSize), `trên ${size(v.JSHeapTotalSize)}`], fps: [fps ?? '–', fps == null ? 'trang đang ẩn' : 'đo trong nửa giây'] };
      for (const k in now) box[k].replaceChildren(h('small', {}, names[k]), h('div', { class: 'v num' }, String(now[k][0])), h('small', { class: 'num' }, now[k][1]), spark(d.hist[k]));
      const span = was ? v.Timestamp - was.Timestamp : 0, part = k => span ? `${Math.max(0, 100 * (v[k] - was[k]) / span).toFixed(1)}%` : '–';
      run_.replaceChildren(h('h3', {}, 'Runtime'), rows([['Luồng chính bận', part('TaskDuration')], ['Chạy JavaScript', part('ScriptDuration')], ['Tính bố cục', part('LayoutDuration')], ['Tính style', part('RecalcStyleDuration')], ['Phần tử DOM', num(v.Nodes)], ['Bộ lắng nghe sự kiện', num(v.JSEventListeners)], ['Tài liệu và khung', `${num(v.Documents)}, ${num(v.Frames)}`], ['Lần tính bố cục', num(v.LayoutCount)], ['Lần tính style', num(v.RecalcStyleCount)]]));
    };
    const drawFrames = () => frames.replaceChildren(h('h3', {}, 'Tiến trình đang chạy trang này'), ...(mine().length ? mine().map(p => procRow(p, id)) : [h('p', { class: 'soft' }, 'Đang đọc')]));
    quick(); slow(); drawFrames();
    const a = setInterval(quick, 1500), b = setInterval(slow, 6000);
    root.addEventListener('procs', drawFrames);
    const r = root;
    return () => { dead = true; clearInterval(a); clearInterval(b); r.removeEventListener('procs', drawFrames); };
  },

  net(s) {
    const d = data(pick), q = h('input', { class: 'field', placeholder: 'Lọc theo địa chỉ', 'aria-label': 'Lọc yêu cầu' }), rows = h('div', { class: 'rows' }), sum = h('span', { class: 'soft num' }), more = h('div', { class: 'detail' });
    let kind = '', open = null, raf = 0;
    const KIND = [['', 'Tất cả'], ['Document', 'Trang'], ['Script', 'JS'], ['Stylesheet', 'CSS'], ['XHR Fetch', 'API'], ['Image Media', 'Ảnh'], ['bad', 'Lỗi']];
    const bad = r => r.fail && !r.cut || r.status >= 400 && !r.cut;
    const draw = () => {
      raf = 0;
      const all = [...d.net.values()], list = all.filter(r => (!q.value || r.url.toLowerCase().includes(q.value.toLowerCase())) && (!kind || (kind === 'bad' ? bad(r) : kind.split(' ').includes(r.type)))), t0 = all[0]?.at ?? 0, t1 = Math.max(t0 + .5, ...all.map(r => r.end ?? r.at));
      sum.textContent = `${list.length} yêu cầu, ${size(list.reduce((a, r) => a + (r.size ?? 0), 0))}, ${all.filter(r => r.cut).length} bị Shifter chặn`;
      const end = rows.scrollHeight - rows.scrollTop - rows.clientHeight < 40;
      rows.replaceChildren(...(list.length ? list.slice(-600).map(r => { let name = r.url; try { const u = new URL(r.url); name = u.pathname.split('/').filter(Boolean).pop() || u.host; } catch {} return h('button', { class: `req${bad(r) ? ' bad' : r.cut ? ' cut' : ''}`, 'aria-pressed': r === open, title: r.url, onclick: () => { open = r; draw(); detail(r); } },
        h('span', { class: 'st num' }, r.cut ? 'chặn' : r.fail ? 'lỗi' : r.status ?? '…'), h('span', { class: 'm' }, name, h('small', {}, hostOf(r.url))), h('span', { class: 'ty' }, r.type), h('span', { class: 'sz num' }, r.cache ? 'đệm' : r.size ? size(r.size) : ''), h('span', { class: 'du num' }, r.end ? ms((r.end - r.at) * 1000) : ''),
        h('span', { class: 'wf' }, h('i', { style: `left:${100 * (r.at - t0) / (t1 - t0)}%;width:${Math.max(.6, 100 * ((r.end ?? t1) - r.at) / (t1 - t0))}%` }))); }) : [h('div', { class: 'empty' }, d.net.size ? 'Không có yêu cầu nào khớp' : 'Shifter ghi lại từ lúc mở mục này.', h('button', { class: 'btn', onclick: () => { d.net.clear(); act('hard', pages().find(([, p]) => p.id === pick)[1]); } }, 'Tải lại trang để ghi từ đầu'))]));
      if (end) rows.scrollTop = rows.scrollHeight;
    };
    const detail = async r => {
      const heads = (t, o) => o && Object.keys(o).length ? h('details', { class: 'fold', open: t === 'Phản hồi' }, h('summary', {}, icon('chev'), t), h('dl', {}, Object.entries(o).map(([k, v]) => [h('dt', {}, k), h('dd', { title: v }, v)]))) : null, body = h('div', { class: 'log' }, 'Đang đọc');
      more.replaceChildren(h('div', { class: 'row' }, h('b', { class: 'grow cutoff' }, `${r.method} ${r.status ?? ''}`), ib('copy', 'Sao chép dạng cURL', () => { copied(`curl '${r.url.replace(/'/g, '%27')}'${r.method !== 'GET' ? ` -X ${r.method}` : ''}${Object.entries(r.req ?? {}).map(([k, v]) => ` \\\n  -H '${`${k}: ${v}`.replace(/'/g, `'\\''`)}'`).join('')}`, 'Đã sao chép lệnh cURL'); }), ib('x', 'Đóng', () => { open = null; more.replaceChildren(); draw(); })),
        h('p', { class: 'url' }, r.url), r.fail ? h('p', { style: 'color:var(--red)' }, r.cut ? 'Bộ lọc quảng cáo của Shifter đã chặn.' : r.fail) : null, heads('Phản hồi', r.res), heads('Yêu cầu', r.req), h('h3', {}, 'Nội dung'), body);
      const b = r.cut ? null : await cdp('Network.getResponseBody', { requestId: r.id }).catch(() => null);
      body.textContent = !b ? 'Không có nội dung' : b.base64Encoded ? `Dữ liệu nhị phân, ${size(b.body.length * .75)}` : pretty(b.body).slice(0, 60000) || 'Trống';
    };
    s.replaceChildren(h('div', { class: 'row wrap tools' }, h('div', { style: 'flex:1 1 180px' }, q), h('div', { class: 'seg' }, KIND.map(([k, n]) => h('button', { 'aria-pressed': k === kind, onclick: b => { kind = k; pressed(b); draw(); } }, n))), sum, ib('x', 'Xoá danh sách', () => { d.net.clear(); draw(); })), h('div', { class: 'split2' }, rows, more));
    q.oninput = draw;
    draw();
    root.onnet = () => { raf ||= requestAnimationFrame(draw); };
    const r = root;
    return () => { cancelAnimationFrame(raf); r.onnet = null; };
  },

  log(s) {
    const d = data(pick), out = h('div', { class: 'lines' }), input = h('input', { placeholder: 'Chạy JavaScript trong trang', 'aria-label': 'Lệnh JavaScript', spellcheck: false, autocomplete: 'off' });
    const past = d.past ??= [];
    let at = past.length;
    const line = l => h('div', { class: `ln ${l.kind}` }, h('span', { class: 'm' }, l.text), l.from ? h('small', {}, l.from) : null);
    const draw = () => { out.replaceChildren(...(d.log.length ? d.log.map(line) : [empty('term', 'Chưa có gì', 'Thông báo và lỗi của trang sẽ hiện ở đây.')])); out.scrollTop = out.scrollHeight; };
    input.onkeydown = async v => {
      if (v.key === 'ArrowUp' && at > 0) { input.value = past[--at]; v.preventDefault(); } else if (v.key === 'ArrowDown') { at = Math.min(past.length, at + 1); input.value = past[at] ?? ''; }
      const x = input.value.trim();
      if (v.key !== 'Enter' || v.isComposing || !x) return;
      past.push(x); at = past.length; input.value = '';
      add(d, { kind: 'in', text: x }); draw();
      const r = await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, replMode: true, userGesture: true, generatePreview: true }).catch(e => ({ exceptionDetails: { text: String(e) } }));
      add(d, r.exceptionDetails ? { kind: 'error', text: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text } : { kind: 'out', text: show(r.result) }); draw();
    };
    s.replaceChildren(h('div', { class: 'con' }, out, h('div', { class: 'row prompt' }, icon('chev'), input, ib('x', 'Xoá console', () => { d.log.length = 0; draw(); }))));
    draw();
    root.onlog = draw;
    const r = root;
    return () => { r.onlog = null; };
  },

  store(s) {
    const p = pages().find(([, p]) => p.id === pick)[1];
    const draw = async () => {
      const [c, ls, use] = await Promise.all([cdp('Network.getCookies', { urls: [p.url] }), run('(()=>{const f=s=>{try{return Object.entries(s).map(([k,v])=>[k,String(v).slice(0,400),String(v).length])}catch{return[]}};return{l:f(localStorage),s:f(sessionStorage)}})()'), cdp('Storage.getUsageAndQuota', { origin: new URL(p.url).origin }).catch(() => null)]).catch(() => [{ cookies: [] }, { l: [], s: [] }]);
      const table = (name, rows, none) => h('div', { class: 'card w12' }, h('h3', {}, name, h('span', { class: 'soft num' }, String(rows.length))), rows.length ? rows : h('p', { class: 'soft' }, none));
      const item = (k, v, sub, del) => h('div', { class: 'li' }, h('span', { class: 'kv' }, h('b', { title: k }, k), h('span', { title: v }, v)), h('small', { class: 'soft num' }, sub), ib('x', `Xoá ${k}`, async () => { await del(); draw(); }));
      s.replaceChildren(h('div', { class: 'bento' }, h('div', { class: 'card w12' }, h('div', { class: 'row wrap' }, h('div', { class: 'grow' }, h('h3', {}, 'Dung lượng'), h('p', { class: 'soft num' }, use ? `${use.usage ? size(use.usage) : '0 KB'}${use.usageBreakdown?.filter(x => x.usage).length ? `: ${use.usageBreakdown.filter(x => x.usage).map(x => `${x.storageType} ${size(x.usage)}`).join(', ')}` : ''}` : 'Không đọc được')), h('button', { class: 'btn warn', onclick: v => menu([{ text: `Xoá mọi dữ liệu của ${hostOf(p.url)} và đăng xuất`, icon: 'x', warn: true, run: async () => { await wipeSite(p); toast('Đã xoá dữ liệu trang'); act('reload', p); setTimeout(draw, 1200); } }], v.currentTarget) }, 'Xoá hết'))),
        table('Cookie', (c?.cookies ?? []).map(x => item(x.name, x.httpOnly ? 'Ẩn với JavaScript' : x.value, [x.domain, x.session ? 'hết phiên' : new Date(x.expires * 1000).toLocaleDateString('vi-VN')].join(', '), () => cdp('Network.deleteCookies', { name: x.name, domain: x.domain, path: x.path }))), 'Trang này không có cookie.'),
        table('Local storage', (ls?.l ?? []).map(([k, v, n]) => item(k, v, size(n), () => run(`localStorage.removeItem(${JSON.stringify(k)})`))), 'Trống.'), table('Session storage', (ls?.s ?? []).map(([k, v, n]) => item(k, v, size(n), () => run(`sessionStorage.removeItem(${JSON.stringify(k)})`))), 'Trống.')));
    };
    s.replaceChildren(h('div', { class: 'empty' }, 'Đang đọc'));
    draw();
  },

  proc(s, all) {
    const draw = () => { const y = s.scrollTop; s.replaceChildren(h('div', { class: 'card' }, h('h3', {}, 'Mọi tiến trình của Shifter'), all().length ? [...all()].sort((a, b) => b.mem - a.mem).map(p => procRow(p)) : h('p', { class: 'soft' }, 'Đang đọc'))); s.scrollTop = y; };
    draw();
    root.addEventListener('procs', draw);
    const r = root;
    return () => r.removeEventListener('procs', draw);
  },
};

const NAMES = { host: 'Shifter (Rust)', browser: 'Nhân Chromium', gpu: 'Đồ hoạ', utility: 'Dịch vụ mạng và âm thanh', helper: 'Hỗ trợ', page: 'Trang' };
function procRow(p, id) {
  const hosts = [...new Set(p.frames.filter(f => !id || f.pane === id).map(f => hostOf(f.url) || f.url).filter(Boolean))], ui = p.frames.some(f => f.pane === 'ship');
  return h('div', { class: 'proc' }, h('span', { class: 'm' }, h('b', {}, ui ? 'Giao diện Shifter' : p.kind === 'page' && hosts.length ? hosts.slice(0, 3).join(', ') + (hosts.length > 3 ? ` và ${hosts.length - 3} nữa` : '') : p.kind === 'page' ? 'Trang dự phòng' : NAMES[p.kind]), h('small', { class: 'num' }, `PID ${p.pid}${p.frames.length > 1 ? `, ${p.frames.length} khung` : ''}`)),
    h('span', { class: 'num' }, `${p.cpu.toFixed(1)}%`), h('span', { class: 'num' }, size(p.mem)),
    p.kind === 'page' && !ui ? ib('x', 'Dừng tiến trình này', async () => { if (!await ask('endproc', { pid: p.pid })) toast('Không dừng được tiến trình này'); }) : h('span', { class: 'ib' }));
}

const show = r => r.type === 'string' ? JSON.stringify(r.value) : r.type === 'undefined' ? 'undefined' : r.preview ? `${r.preview.subtype === 'array' ? '' : `${r.description} `}${r.preview.subtype === 'array' ? '[' : '{'}${r.preview.properties.map(p => r.preview.subtype === 'array' ? p.value : `${p.name}: ${p.value}`).join(', ')}${r.preview.overflow ? ', …' : ''}${r.preview.subtype === 'array' ? ']' : '}'}` : r.description ?? String(r.value);
const pretty = t => { try { return JSON.stringify(JSON.parse(t), null, 2); } catch { return t; } };
const add = (d, l) => { d.log.push(l); if (d.log.length > 400) d.log.shift(); };
const at = f => f?.url ? `${f.url.split(/[/?]/).filter(Boolean).pop()?.slice(0, 40)}:${(f.lineNumber ?? 0) + 1}` : '';

/** Protocol events of the page being watched. */
export function devEvent({ id, m, p }) {
  const d = data(id), here = root && id === pick;
  if (m.startsWith('Network.')) {
    const r = d.net.get(p.requestId);
    if (m === 'Network.requestWillBeSent') {
      d.net.set(p.requestId, { id: p.requestId, url: p.request.url, method: p.request.method, type: p.type ?? 'Other', at: p.timestamp, req: p.request.headers });
      if (d.net.size > 1500) d.net.delete(d.net.keys().next().value);
    } else if (!r) return;
    else if (m === 'Network.responseReceived') Object.assign(r, { status: p.response.status, res: p.response.headers, type: p.type ?? r.type, cache: p.response.fromDiskCache || p.response.fromServiceWorker, cut: p.response.status === 403 && p.response.statusText === 'Blocked' });
    else if (m === 'Network.loadingFinished') Object.assign(r, { end: p.timestamp, size: p.encodedDataLength });
    else Object.assign(r, { end: p.timestamp, fail: p.errorText });
    if (here) root.onnet?.();
    return;
  }
  if (m === 'Runtime.consoleAPICalled') add(d, { kind: p.type === 'error' || p.type === 'warning' ? p.type : 'log', text: p.args.map(a => a.type === 'string' ? a.value : show(a)).join(' '), from: at(p.stackTrace?.callFrames?.[0]) });
  else if (m === 'Runtime.exceptionThrown') add(d, { kind: 'error', text: p.exceptionDetails.exception?.description ?? p.exceptionDetails.text, from: at(p.exceptionDetails) });
  else add(d, { kind: p.entry.level === 'error' || p.entry.level === 'warning' ? p.entry.level : 'log', text: p.entry.text, from: at(p.entry) });
  if (here) root.onlog?.();
}
