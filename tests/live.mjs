// node tests/live.mjs [exe] : drives a real Shifter with throw-away data on a hidden desktop and checks that every part still works.
// Takes about a minute. Run it before and after each step of a rewrite: the list below is what must not change.
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import assert from 'node:assert/strict'; import { spawn, execFileSync } from 'node:child_process';
const root = path.resolve(import.meta.dirname, '..'), exe = path.resolve(process.argv[2] ?? path.join(root, 'target/release/shifter.exe'));
const name = `song-${process.pid}`, dir = path.join(root, 'target', 'live'), home = path.join(dir, name), desk = path.join(dir, 'desk.exe'), port = 9400 + process.pid % 500, rest = ms => new Promise(r => setTimeout(r, ms));
fs.mkdirSync(home, { recursive: true });
fs.writeFileSync(path.join(home, 'lang'), 'vi'); // the checks below read Vietnamese; tests/english.mjs looks at the other language
const csc = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', src = path.join(root, 'tests', 'desk.cs');
if (!fs.existsSync(desk) || fs.statSync(desk).mtimeMs < fs.statSync(src).mtimeMs) execFileSync(csc, ['-nologo', `-out:${desk}`, src]);

// An AI server that answers in broken pieces, the way real ones do.
const say = r => { r.setHeader('content-type', 'text/event-stream'); for (const d of [{ content: '<th' }, { content: 'ink>nghĩ</think>' }, { content: '\n\nXin ' }, { content: 'chào' }, { tool_calls: [{ index: 0, id: 'x', function: { name: 'list_tabs', arguments: '{"a"' } }] }, { tool_calls: [{ index: 0, function: { arguments: ':1}' } }] }]) r.write(`data: ${JSON.stringify({ choices: [{ delta: d }] })}\n\n`); r.end('data: [DONE]\n\n'); };
// A page with a song of its own: half a minute of one soft tone, made on the spot.
const SONG = `<!doctype html><title>Nhạc thử</title><audio loop></audio><script>
const n=8000*30,b=new DataView(new ArrayBuffer(44+n)),w=(o,s)=>[...s].forEach((c,i)=>b.setUint8(o+i,c.charCodeAt()));w(0,'RIFF');b.setUint32(4,36+n,true);w(8,'WAVEfmt ');b.setUint32(16,16,true);b.setUint16(20,1,true);b.setUint16(22,1,true);b.setUint32(24,8000,true);b.setUint32(28,8000,true);b.setUint16(32,1,true);b.setUint16(34,8,true);w(36,'data');b.setUint32(40,n,true);
for(let i=0;i<n;i++)b.setUint8(44+i,128+6*Math.sin(i/8000*220*6.283));
const m=document.querySelector('audio');m.src=URL.createObjectURL(new Blob([b],{type:'audio/wav'}));m.play();navigator.mediaSession.metadata=new MediaMetadata({title:'Khúc thử',artist:'Shifter'})</script>`;
// Files to take down: /tep/lau… never ends, /tep/mu… does not say how long it is. The engine by itself never ends an .exe.
const file = async (q, r) => { const mu = q.url.includes('mu'), lau = q.url.includes('lau'); r.setHeader('content-type', 'application/octet-stream'); if (!mu) r.setHeader('content-length', lau ? 9e6 : 3e5); for (let i = 0; i < 3; i++) { r.write(Buffer.alloc(1e5, 7)); await rest(120); } if (!lau) r.end(); };
const site = http.createServer((q, r) => { if (q.url.startsWith('/tep/')) return file(q, r); if (q.url.startsWith('/di?')) { r.writeHead(302, { location: q.url.slice(4) }); return r.end(); } if (q.url === '/v1/chat/completions') return say(r); r.setHeader('content-type', 'text/html;charset=utf-8'); if (q.url === '/nhac') return r.end(SONG); r.setHeader('set-cookie', 'a=1'); const n = q.url.slice(1) || 'goc'; r.end(`<!doctype html><title>Trang ${n}</title><style>body{background:#fff4e6}</style><article><h1>Trang ${n}</h1>${'<p>Khu chợ ven sông mở từ bốn giờ sáng, khi ghe thuyền chở rau và cá cập bến.</p>'.repeat(12)}</article><a href="/hai">hai</a>`); });
await new Promise(r => site.listen(0, '127.0.0.1', r));
const web = `http://127.0.0.1:${site.address().port}`;

// Two dangerous sites, in the form src/danger.rs keeps them: a sorted list of hashes. One of them is opened anyway along the way.
const hash = n => { let h = 0xcbf29ce484222325n; for (const b of Buffer.from(n)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n); return h; };
fs.writeFileSync(path.join(home, 'danger.bin'), Buffer.from(BigUint64Array.from(['lua-dao.localhost', 'xau.localhost'].map(hash)).sort().buffer));

const faults = [], conns = new Map();
async function talk(part) {
  for (let i = 0; i < 80; i++) {
    const t = await fetch(`http://127.0.0.1:${port}/json`).then(r => r.json()).then(l => l.find(t => t.url.includes(part)), () => null);
    if (t) {
      if (conns.has(t.id)) return conns.get(t.id);
      const ws = new WebSocket(t.webSocketDebuggerUrl), w = new Map(); let id = 0;
      ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) w.get(m.id)?.(m.result ?? m); else if (m.method === 'Runtime.exceptionThrown' && part === 'ship.local') faults.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); };
      await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
      const call = (method, params = {}) => new Promise((ok, no) => { const t = setTimeout(() => no(Error(`${method} gave no answer`)), 20000); w.set(++id, v => { clearTimeout(t); ok(v); }); ws.send(JSON.stringify({ id, method, params })); });
      conns.set(t.id, call); await call('Runtime.enable'); return call;
    }
    await rest(100);
  }
  throw Error(`no page ${part}`);
}
const run = async (code, part = 'ship.local') => {
  const r = await (await talk(part))('Runtime.evaluate', { expression: part === 'ship.local' ? `(async()=>{const A=await import('https://ship.local/app.js'),{$,S,ask,post,cur}=A,$$=s=>[...document.querySelectorAll(s)],rest=ms=>new Promise(r=>setTimeout(r,ms));${code}})()` : code, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.exception?.value ?? r.exceptionDetails.text);
  return r.result.value;
};
const until = async (code, part, what = code) => { for (let i = 0; i < 60; i++) { if (await run(code, part).catch(() => 0)) return; await rest(100); } throw Error(`never: ${what}`); };
let app, keeper;
const start = async () => {
  conns.clear(); const t0 = Date.now();
  keeper = spawn(desk, ['start', name, exe], { env: { ...process.env, SHIP_HOME: home, SHIP_SOURCES: path.join(home, 'none'), SHIP_VIVALDI: path.join(home, 'none'), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` } });
  app = +await new Promise((ok, no) => { keeper.stdout.once('data', d => ok(String(d))); keeper.stderr.once('data', d => no(Error(String(d)))); });
  await until(`return !!$('#side .tab,.hi')`); return Date.now() - t0;
};
const gone = async () => { for (let i = 0; i < 100; i++) { if (keeper.exitCode !== null) return; await rest(100); } throw Error('did not close'); };
const send = (m, w, l = 0) => execFileSync(desk, ['send', name, `ShipWindow-${name}`, String(m), String(w), String(l)]);

let bad = 0;
const check = async (what, f) => { const n = faults.length, t = Date.now(); try { await f(); await rest(30); assert.equal(faults.length, n, faults.slice(n).join('\n')); console.log(`  đạt  ${what} (${Date.now() - t} ms)`); } catch (e) { bad++; console.log(`  HỎNG ${what}\n       ${String(e.message ?? e).split('\n').slice(0, 6).join('\n       ')}`); } };
const same = async (code, want, part) => assert.deepEqual(await run(code, part), want);

const first = await start();
try {
  await check('mở lần đầu gặp phần chào, bỏ qua thì vào trang chủ', async () => { await until(`return !!$('.hi footer .btn')`); await run(`$('.hi footer .btn').click()`); await until(`return !!$('.start .find')&&!$('.hi')`); });
  await check('mở trang, có tiêu đề và địa chỉ', async () => { await run(`A.openTab('${web}/mot')`); await until(`return cur().panes[0].title==='Trang mot'`); });
  await check('Inspect chọn DOM, đọc CSS và thống kê kết nối', async () => {
    const packs = await run(`return A.set.packs ?? null`);
    try {
      await run(`if (!A.has('dev')) A.set.packs = [...A.set.packs, 'dev']; await (await import('https://ship.local/dev.js')).inspectAt(cur().panes[0].id, 12, 30)`);
      await until(`return !!$('.v-dom .devfacts')`);
      await run(`$('.v-dom input').value='article > h1'; $('.v-dom form').requestSubmit()`);
      await until(`return $('.v-dom nav button:last-child')?.textContent==='h1' && $('.v-dom').textContent.includes('font')`);
      await run(`$$('.dt header [role=tab]')[2].click()`);
      await until(`return $('.v-security .devfacts')?.textContent.includes('HttpOnly')`);
      await run(`$('.dt header [role=tab]').click()`);
    } finally { await run(`if(cur().panes.some(p=>p.url==='ship:dev')) A.devBeside(); A.set.packs = ${JSON.stringify(packs)} ?? undefined`); }
  });
  await check('trang lỗi kết nối của Shifter', async () => {
    const listener = http.createServer();
    await new Promise(ok => listener.listen(0, '127.0.0.1', ok));
    const unused = listener.address().port;
    await new Promise(ok => listener.close(ok));
    await run(`A.openTab('http://127.0.0.1:${unused}/')`);
    try {
      await until(`return (await ask('cdp',{id:cur().panes[0].id,m:'Runtime.evaluate',p:{expression:"document.querySelector('#shifter-error-host')?.shadowRoot.textContent.includes('ERR_CONNECTION_REFUSED')"}})).result.value`, undefined, 'ERR_CONNECTION_REFUSED');
    } finally { await run(`A.closeTab(cur())`); }
  });
  await check('lọc tab ở chế độ nhẹ, không tạo ảnh xem trước', async () => {
    await same(`
      const { overview } = await import('https://ship.local/quick.js'), before = A.set.perf;
      try {
        A.set.perf = 'lite';
        overview();
        const input = $('.sheet-all input'), buttons = $$('.tabfilters button');
        input.value = 'Trang mot';
        input.dispatchEvent(new Event('input'));
        buttons[1].click();
        const silent = $$('.tcard').length;
        buttons[0].click();
        return [silent, $$('.tcard').length, $$('.tcard .pics').length, document.activeElement === input];
      } finally { A.set.perf = before; A.closeLayer(); }
    `, [0, 1, 0, true]);
  });
  await check('đóng tab và mở lại', async () => { await run(`A.openTab('${web}/hai')`); await until(`return cur().panes[0].title==='Trang hai'`); const n = await run(`return S.tabs.length`); await run(`A.closeTab(cur())`); await same(`return S.tabs.length`, n - 1); await run(`A.reopen()`); await until(`return cur().panes[0].url.endsWith('/hai')`); });
  await check('hai trang cạnh nhau', async () => { await run(`A.openTab('${web}/ba',{beside:true})`); await until(`return cur().panes.length===2&&cur().panes[1].title==='Trang ba'`); await run(`A.closePane(cur(),cur().panes[1])`); await same(`return cur().panes.length`, 1); });
  await check('hai lần chuyển trang sát nhau', async () => { await run(`post('nav',{id:cur().panes[0].id,url:'${web}/bon'});post('nav',{id:cur().panes[0].id,url:'${web}/nam'})`); await until(`return cur().panes[0].title==='Trang nam'`); });
  await check('tìm trong trang', async () => { await run(`post('find',{id:cur().panes[0].id,a:'start',q:'ghe'})`); await rest(300); await run(`post('find',{id:cur().panes[0].id,a:'stop'})`); });
  await check('đọc chữ của trang', async () => assert.match(await run(`return ask('text',{id:cur().panes[0].id})`), /Khu chợ ven sông/));
  await check('chế độ đọc', async () => { const flip = `(await import('https://ship.local/read.js')).read();return 1`; await run(flip); await until(`document.documentElement.style.overflow==='hidden'`, '/nam'); await run(flip); await until(`document.documentElement.style.overflow!=='hidden'`, '/nam'); });
  await check('chụp trang và mở khung cắt', async () => { await run(`await (await import('https://ship.local/crop.js')).capture()`); await until(`return !!$('.cropper canvas')`); await run(`A.closeLayer();$('.cropper')?.remove()`); });
  await check('trang đầy màn hình bị đóng thì giao diện trở lại', async () => {
    const h = await run(`return innerHeight`); await run(`document.documentElement.requestFullscreen()`, '/nam'); await until(`return innerHeight>${h}`, undefined, 'full screen');
    await run(`A.closePane(cur(),cur().panes[0])`); await until(`return innerHeight===${h}`, undefined, 'back to the old size');
  });
  await check('trang đầy màn hình mà tab khác lên trước thì giao diện trở lại', async () => {
    await run(`A.openTab('${web}/day')`); await until(`return cur().panes[0].title==='Trang day'`); const h = await run(`return innerHeight`);
    await run(`document.documentElement.requestFullscreen()`, '/day'); await until(`return innerHeight>${h}`, undefined, 'full screen');
    await run(`A.openTab('${web}/khac')`); await until(`return innerHeight===${h}`, undefined, 'back to the old size'); await until(`!document.fullscreenElement`, '/day', 'the page left full screen');
  });
  await check('thu nhỏ rồi mở lại, giao diện không co', async () => {
    const at = await run(`return [innerWidth,innerHeight]`);
    for (let i = 0; i < 5; i++) { send(0x112, 0xf020); await rest(150); await same(`return [innerWidth,innerHeight]`, at); send(0x112, 0xf120); await rest(150); await same(`return [innerWidth,innerHeight]`, at); }
  });
  await check('nút của trang nằm cạnh dấu hiệu Shifter, thanh bên hẹp thì về thanh trên', async () => {
    const where = `return [!!$('#side .pagekeys [aria-label^="Tải lại"]'),!!$('#bar .left [aria-label^="Tải lại"]')]`;
    await until(`return !$('#side .pagekeys [aria-label^="Tải lại"]')?.disabled`); await same(`return $('#side .pagekeys').checkVisibility({opacityProperty:true})`, true); await same(where, [true, false]);
    await run(`A.toggleRail()`); await same(where, [false, true]); await run(`A.toggleRail()`); await same(where, [true, false]);
    const url = await run(`return cur().panes[0].url`); await run(`$('#side .pagekeys [aria-label^="Lưu dấu trang"]').click()`); await until(`return A.store.marks.some(m=>m.url==='${web}/khac')&&!!$('#side .pagekeys .ib.on')`, undefined, url);
    await run(`$('#side .pagekeys .ib.on').click()`); await until(`return !$('#side .pagekeys .ib.on')`);
  });
  await check('tab trả RAM rồi mở lại: đúng chỗ, còn đường lùi', async () => {
    await run(`A.openTab('${web}/ngu1')`); await until(`return cur().panes[0].title==='Trang ngu1'`); const id = await run(`return cur().panes[0].id`);
    await run(`post('nav',{id:'${id}',url:'${web}/ngu2'})`); await until(`return cur().panes[0].title==='Trang ngu2'`);
    await run(`document.body.style.height='9000px';scrollTo(0,0);window.old=1`, '/ngu2');
    await run(`A.openTab('${web}/khac2')`); await until(`return cur().panes[0].title==='Trang khac2'`);
    await run(`A.sleepAll()`); await until(`return !A.live.has('${id}')`, undefined, 'the page gave its memory back');
    assert(!(await run(`return (await ask('report'))??''`)).includes('page process ended'), 'not a failure');
    await run(`A.activate(S.tabs.find(t=>t.panes[0].id==='${id}'))`); await until(`return A.live.get('${id}')?.load===false&&A.live.get('${id}').back`, undefined, 'loaded again, with a way back');
    assert.equal(await run(`window.old??0`, '/ngu2'), 0); await run(`A.act('back')`); await until(`return cur().panes[0].title==='Trang ngu1'`);
    await run(`for(const t of S.tabs.filter(t=>/ngu|khac2/.test(t.panes[0].url)))A.closeTab(t)`);
  });
  await check('tắt màu của trang web thì khung giữ màu riêng', async () => {
    const tone = `return $('#tone').firstChild?.style.stopColor??''`; await until(`return !!($('#tone').firstChild?.style.stopColor)`);
    await run(`A.set.hue=false;A.skin();A.layout(false)`); await same(tone, ''); await until(`return $('#hull .sheet').getAttribute('d')!==''`);
    await run(`A.set.hue=true;A.skin();A.layout(false)`); await until(`return !!($('#tone').firstChild?.style.stopColor)`);
    await run(`for(const t of S.tabs.filter(t=>/\\/(day|khac)$/.test(t.panes[0].url)))A.closeTab(t)`);
  });
  await check('bảng web bên cạnh', async () => { await run(`A.openTab('${web}/sau')`); await until(`return cur().panes[0].title==='Trang sau'`); await run(`const D=await import('https://ship.local/dock.js');D.toggleDock()`); await until(`return !!$('#dock .site')`); await run(`(await import('https://ship.local/dock.js')).closeDock()`); await until(`return !$('#dock')`); });
  await check('gợi ý ở thanh địa chỉ', async () => { await run(`A.set.suggest=false;A.omni('')`); await until(`return !!$('.omni input')`); await run(`const i=$('.omni input');i.value='trang hai';i.dispatchEvent(new Event('input'))`); await until(`return $$('.omni .sug').some(x=>x.textContent.includes('/hai')||x.textContent.includes('Trang hai'))`); await run(`A.closeLayer()`); });
  await check('phép tính ở thanh địa chỉ', async () => { await run(`A.omni('')`); await until(`return !!$('.omni input')`); await run(`const i=$('.omni input');i.value='12*(3+4)';i.dispatchEvent(new Event('input'))`); await until(`return $('.omni ul').textContent.includes('84')`); await run(`A.closeLayer()`); });
  await check('dấu trang', async () => { await run(`A.toggleMark()`); await same(`return A.allMarks().length`, 1); await rest(400); await same(`return (await ask('seek',{q:A.allMarks()[0].title.toUpperCase()})).marks.length`, 1); await run(`A.closeLayer();A.toggleMark()`); });
  // A real mouse, from the middle of one place to another, a step at a time.
  const pull = async (from, to) => {
    const call = await talk('ship.local'), at = async x => Array.isArray(x) ? x : run(`const r=${x}.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]`), [a, b] = [await at(from), await at(to)];
    const say = (type, x, y, buttons = 1) => call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 });
    await say('mouseMoved', ...a, 0); await say('mousePressed', ...a);
    for (let i = 1; i <= 8; i++) { await say('mouseMoved', a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8); await rest(20); }
    await say('mouseReleased', ...b, 0); await rest(200);
  };
  const tab = n => `$$('#tabs .tab')[${n}]`, order = `return S.tabs.map(t=>t.panes.map(p=>p.id).join('+'))`;
  await check('kéo tab để đổi thứ tự', async () => {
    await run(`A.openTab('ship:history')`); await rest(400);
    const was = await run(order), last = was.length - 1; const [px, py] = await run(`const r=${tab(last - 1)}.getBoundingClientRect();return [r.x+r.width/2,r.y+4]`); await pull(tab(last), [px, py]);
    await same(order, [...was.slice(0, last - 1), was[last], was[last - 1]]);
  });
  await check('kéo tab lên rồi xuống trong một lần, thả sạch, Esc thì về chỗ cũ', async () => {
    const call = await talk('ship.local'), say = (type, x, y, buttons = 1) => call('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons, clickCount: 1 }), list = `return $$('#tabs .tab').map(e=>Math.round(e.getBoundingClientRect().top))`;
    while (await run(`return $$('#tabs .tab').length`) < 4) { await run(`A.openTab('${web}/keo'+Math.random(),{back:true})`); await rest(300); }
    await rest(400);
    const was = await run(order), y = await run(list), x = 110, go = async (a, b) => { for (let i = 1; i <= 12; i++) { await say('mouseMoved', x, a + (b - a) * i / 12); await rest(16); } }, n = y.length - 1, mid = i => y[i] + 18;
    const one = await run(`return $$('#tabs .tab')[${n}].getAttribute('aria-label')`), at = `return $$('#tabs .tab').findIndex(e=>e.classList.contains('drag'))`;
    await say('mouseMoved', x, mid(n), 0); await say('mousePressed', x, mid(n)); await go(mid(n), mid(0) - 4); assert.equal(await run(at), 0, 'did not follow up');
    await go(mid(0) - 4, mid(2) + 4); assert.equal(await run(at), 2, 'lost on the way down');
    await rest(200); const card = await run(`const r=$('.ghost').getBoundingClientRect();return Math.abs(r.top+18-${mid(2) + 4})`); assert(card < 8, `the card is ${card} px away`);
    await say('mouseReleased', x, mid(2) + 4, 0); await rest(400);
    assert.equal(await run(`return $$('#tabs .tab')[2].getAttribute('aria-label')`), one); await same(`return [$$('.ghost').length,$$('.tab.drag').length]`, [0, 0]);
    const now = await run(order); await say('mousePressed', x, mid(2)); await go(mid(2), mid(0)); await run(`dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))`); await rest(400);
    await same(order, now); await say('mouseReleased', x, mid(0), 0); await rest(100); await same(order, now); await same(`return $$('.ghost').length`, 0);
  });
  await check('kéo tab đang mở vào trang, trang chủ bên cạnh đủ ô tìm và tiện ích', async () => {
    await run(`A.openTab('${web}/chia')`); await until(`return cur().panes[0].title==='Trang chia'`); await rest(300);
    const n = await run(`return S.tabs.length`), wide = await run(`return innerWidth`);
    await pull(`$('#tabs .tab.on')`, [wide - 200, 400]); await same(`return [S.tabs.length,cur().panes.map(p=>p.url),$$('.tab.drag,.ghost,.drop').length]`, [n, ['ship:start', `${web}/chia`], 0]);
    await rest(400); assert(await run(`return $('.pg.start .hold').offsetHeight`) > 200, 'the home page is flat');
    await run(`A.closeTab(cur())`);
  });
  await check('quảng cáo không mở được trang khác, liên kết và nút thật vẫn mở', async () => {
    await run(`A.openTab('${web}/qc')`); await until(`return cur().panes[0].title==='Trang qc'`); const call = await talk('/qc'), n = await run(`return S.tabs.length`), far = web.replace('127.0.0.1', 'quang-cao.localhost');
    const click = async (x, y) => { for (const [type, buttons] of [['mouseMoved', 0], ['mousePressed', 1], ['mouseReleased', 0]]) await call('Input.dispatchMouseEvent', { type, x, y, button: buttons || type === 'mouseReleased' ? 'left' : 'none', buttons, clickCount: 1 }); await rest(500); }, tabs = () => run(`return S.tabs.length`);
    const trap = style => run(`document.body.insertAdjacentHTML('beforeend','<a id=trap target=_blank href="${far}/ad" style="position:fixed;inset:0;z-index:99999;${style}"></a>');1`, '/qc');
    await run(`document.body.innerHTML='<button id=b style="position:fixed;left:20px;top:20px;width:90px;height:40px">Nút</button><a id=l target=_blank href="${far}/that" style="position:fixed;left:20px;top:90px">Liên kết thật</a><p style="margin-top:200px">Chữ</p>';window.hits=0;b.onclick=()=>hits++;1`, '/qc');
    await trap('background:#000;opacity:.01'); await rest(700); assert.notEqual(await run(`return A.live.get(cur().panes[0].id).edge[5]`), 0, 'an unseen layer paints the frame black');
    await click(50, 40); assert.deepEqual([await run(`[hits,!!document.querySelector('#trap')]`, '/qc'), await tabs()], [[1, false], n], 'the unseen link');
    await run(`document.addEventListener('click',window.pop=()=>{window.open('${far}/ad2')});1`, '/qc'); await click(400, 400); await click(50, 40); assert.equal(await tabs(), n, 'a window at every click');
    await run(`document.removeEventListener('click',pop);1`, '/qc'); await click(50, 98); assert.equal(await tabs(), n + 1, 'a real link'); await run(`A.closeTab(cur());A.activate(S.tabs.find(t=>t.panes[0].url.endsWith('/qc')))`); await rest(300);
    await run(`A.openTab('${web}/nut')`); await until(`return cur().panes[0].title==='Trang nut'`); await run(`document.body.innerHTML='<button style="position:fixed;left:20px;top:20px;width:90px;height:40px">Nút</button>';document.querySelector('button').onclick=()=>window.open('${far}/mo');1`, '/nut');
    const m = await run(`return S.tabs.length`), nut = await talk('/nut'); for (const [type, buttons] of [['mousePressed', 1], ['mouseReleased', 0]]) await nut('Input.dispatchMouseEvent', { type, x: 50, y: 40, button: 'left', buttons, clickCount: 1 });
    await rest(500); assert.equal(await tabs(), m + 1, 'a button on an honest page'); await run(`for(const t of S.tabs.filter(t=>/\\/(qc|nut|mo)$/.test(t.panes[0].url)))A.closeTab(t)`);
  });
  await check('kéo tab vào trang để chia đôi, kéo vạch giữa để đổi cỡ', async () => {
    await run(`A.activate(S.tabs[0])`); await rest(400);
    const n = await run(`return S.tabs.length`), last = await run(`return $$('#tabs .tab').length-1`), wide = await run(`return innerWidth`);
    await pull(tab(last), [wide - 200, 400]); await same(`return [S.tabs.length,cur().panes.length]`, [n - 1, 2]);
    await rest(400); await pull(`$('.split')`, [wide - 300, 400]); assert(await run(`return cur().x`) > .55, 'the divider did not move');
    await run(`A.closePane(cur(),cur().panes[1])`);
  });
  await check('khối nhạc: rê chuột mở bảng, tua, dừng, rời chuột thì đóng', async () => {
    await run(`A.openTab('${web}/nhac')`); await until(`return cur().panes[0].title==='Nhạc thử'`);
    await until(`return A.live.get(cur().panes[0].id).audio`); await run(`window.song=cur().panes[0].id;A.openTab('${web}/mot')`);
    await same(`
      const { overview } = await import('https://ship.local/quick.js');
      try {
        overview();
        const sound = $$('.tabfilters button')[1];
        sound.click();
        return [sound.querySelector('.num').textContent, $$('.tcard').map(c => c.dataset.id).includes(S.tabs.find(t => t.panes.some(p => p.id === window.song)).id)];
      } finally { A.closeLayer(); }
    `, ['1', true]);
    await until(`return !!$('#isle .eq')`); await run(`$('#isle').dispatchEvent(new PointerEvent('pointerenter'))`);
    await until(`return $('.nowcard .who b')?.textContent==='Khúc thử'`); await rest(600);
    // The host, not the page below, must get the mouse over the card.
    const [x, y] = await run(`const r=$('.nowcard .keys').getBoundingClientRect(),d=devicePixelRatio;window.onCard=0;document.addEventListener('pointerover',e=>{if(e.target.closest?.('.nowcard'))window.onCard++;});return [Math.round((r.x+r.width/2)*d),Math.round((r.y+r.height/2)*d)]`);
    send(0x200, 0, y << 16 | x); await until(`return window.onCard>0`, undefined, 'the mouse on the card');
    await run(`const s=$('.nowcard .seekline');s.value=20;s.dispatchEvent(new Event('input'));s.dispatchEvent(new Event('change'))`);
    await until(`return (await ask('cdp',{id:window.song,m:'Runtime.evaluate',p:{expression:'document.querySelector("audio").currentTime>=20'}})).result.value`);
    await run(`$('.nowcard .big').click()`); await until(`return $('.nowcard .big').getAttribute('aria-label')==='Phát tiếp'`);
    await run(`$('#pages').dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`); await until(`return !$('.nowcard')`);
    await run(`A.closeTab(S.tabs.find(t=>t.panes[0].id===window.song))`); await until(`return !$('#isle .art')`);
  });
  await check('kéo mép thanh bên', async () => { const w = await run(`return S.side`); await rest(300); await pull(`$('#sizer')`, [w + 64, 400]); assert(await run(`return S.side`) > w + 40); await run(`S.side=${w};A.render()`); });
  for (const p of ['start', 'exts', 'lab', 'history', 'marks', 'downloads', 'dev', 'settings']) await check(`trang ${p}`, async () => { await run(`A.openPage('${p}')`); await until(`return cur().panes.some(p=>p.url==='ship:${p}')&&$$('.pg').some(e=>e.childElementCount&&e.offsetParent!==null||e.childElementCount)`); await rest(150); });
  await check('thư viện: một tab, đầu trang đứng yên khi đổi phần', async () => {
    await run(`A.openPage('marks');$('.band').tag=1`); const n = await run(`return S.tabs.length`);
    for (const k of ['history', 'downloads', 'exts', 'marks']) { await run(`$('.libnav [data-k=${k}]').click()`); await same(`return [cur().panes[0].url,$('.band').tag,S.tabs.length,$('.libnav [aria-current]').dataset.k]`, [`ship:${k}`, 1, n, k]); }
  });
  await check('icon động khi rê chuột, chạy hết rồi mới nghỉ', async () => {
    const over = e => `(${e}).dispatchEvent(new PointerEvent('pointerover',{bubbles:true,pointerType:'mouse'}))`, on = `return $('#probe svg').classList.contains('hop')`;
    await run(`const b=A.ib('reload','x',()=>{});b.id='probe';document.body.append(b)`); await run(over(`$('#probe')`)); await same(on, true); await run(over('document.body')); await same(on, true); await rest(900); await same(on, false); await run(`$('#probe').remove()`);
  });
  await check('từng mục cài đặt', async () => { await run(`A.openPage('settings')`); await until(`return !!$('.prefs nav button')`); const n = await run(`return $$('.prefs nav button').length`); assert(n >= 10); for (let i = 0; i < n; i++) { await run(`$$('.prefs nav button')[${i}].click()`); await same(`return $('.prefs .body .in').textContent.length>20`, true); } });
  await check('tìm trong cài đặt', async () => { for (const [q, some] of [['mat khau', true], ['a', true], ['ram', true], ['zzzz', false]]) { await run(`const i=$('.prefs input');i.value='${q}';i.dispatchEvent(new Event('input'))`); await same(`return !$('.prefs .empty')`, some); } });
  await check('phần chào đi hết các bước rồi vào trang chủ', async () => {
    await run(`A.openPage('hello')`); await until(`return document.querySelector('.hi')?.dataset.step==='hi'`);
    for (const s of ['tint', 'uses', 'play', 'data', 'done']) { await run(`$('.hi footer .go').click()`); assert.equal(await run(`return $('.hi').dataset.step`), s); }
    const n = await run(`return A.S.ws.length`); await run(`$('.hi footer .go').click()`); await until(`return !$('.hi')&&!document.documentElement.classList.contains('intro')`); assert.equal(await run(`return A.S.ws.length`), n);
  });
  await check('AI trả lời từng mẩu, ghép đúng chữ, suy nghĩ và công cụ', async () => same(`const {stream}=await import('https://ship.local/lab.js');return stream([{role:'user',content:'chào'}],{model:{id:'m',base:'${web}/v1',srv:''}})`, { text: 'Xin chào', think: 'nghĩ', back: false, calls: [{ id: 'x', name: 'list_tabs', args: '{"a":1}' }] }));
  await check('luật rủi ro khi AI bấm', async () => same(`const c=(name,more)=>ask('care',{act:'click',f:{name,host:'a.vn',tag:'button',type:'button',href:'',...more}}).then(r=>r[0]);return [await c('Xem thêm'),await c('Xoá'),await c('Thanh toán'),await c('Tiếp',{href:'https://b.vn/',away:true})]`, ['', 'ask', 'never', 'ask']));
  await check('workflow tới giờ thì tự chạy một lần', async () => {
    await run(`A.set.packs=['lab'];A.save('settings');const f={id:'f1',name:'Hẹn',on:true,last:Date.now()-3600000,nodes:[{id:'s',type:'start',p:{when:'every',min:30}},{id:'n',type:'note',p:{title:'Tự chạy'}}],links:[{from:'s',to:'n'}]};A.store.flows.push(f);A.save('flows')`); await rest(400);
    assert(await run(`return ask('next',{flow:A.store.flows[0]})`) >= Date.now() - 2000);
    for (let i = 0; i < 100 && !await run(`return A.store.notes.some(n=>n.title==='Tự chạy')`); i++) await rest(200);
    await same(`return A.store.notes.filter(n=>n.title==='Tự chạy').length`, 1); await rest(400); assert(await run(`return ask('next',{flow:A.store.flows[0]})`) > Date.now() + 1700000);
    await run(`A.store.flows.pop();A.save('flows');delete A.set.packs;A.save('settings')`);
  });
  await check('mọi câu hỏi tới Rust đều có trả lời', async () => { for (const c of ['prefs', 'perms', 'exts', 'procs', 'stats', 'gpu', 'dls', 'hist', 'disk', 'people', 'windows', 'running', 'report', 'pics']) assert(await run(`return Promise.race([ask('${c}').then(()=>true),rest(9000).then(()=>false)])`), c); });
  await check('câu hỏi hỏng thì báo lỗi, không treo', async () => { for (const [c, o] of [['cdp', `{id:'khong',m:'Page.enable'}`], ['extadd', `{id:'x',dir:'Z:/khong'}`], ['http', `{url:'khong phai dia chi'}`], ['write', `{path:'x',text:''}`]]) assert.equal(await run(`return Promise.race([ask('${c}',${o}).then(()=>'ok',()=>'loi'),rest(9000).then(()=>'treo')])`), 'loi', c); });
  await check('mặc định không chạy lệnh cục bộ', async () => {
    await same(`return ask('run',{id:'t1',cmd:'echo hello',cwd:''}).then(()=>false,e=>String(e).includes('đang tắt'))`, true);
    await same(`return ask('running')`, []);
  });
  await check('Windows xác nhận từng lệnh, từ chối rồi cho phép và dừng', async () => {
    // This helper only searches the disposable desktop created above.
    const answer = async choice => {
      const result = run(`return ask('run',{id:'t1',cmd:'ping -n 30 127.0.0.1',cwd:''}).then(()=>true,()=>false)`);
      for (let i = 0; i < 40; i++) {
        await rest(100);
        try {
          execFileSync(desk, ['send', name, '#32770', '273', String(choice)], { timeout: 3000, stdio: 'ignore' });
          return result;
        } catch {}
      }
      throw Error('No confirmation dialog');
    };
    await run(`A.set.localCommands=true; A.save('settings')`); await rest(500);
    try {
      assert.equal(await answer(7), false);
      await same(`return ask('running')`, []);
      assert.equal(await answer(6), true);
      await same(`return ask('running')`, ['t1']);
    } finally {
      await run(`post('kill',{id:'t1'}); A.set.localCommands=false; A.save('settings')`);
    }
    await until(`return (await ask('running')).length===0`);
  });
  await check('trang lừa đảo bị chặn, vẫn mở được khi muốn', async () => { await run(`A.openTab('http://www.lua-dao.localhost:${site.address().port}/x')`); await until(`return !!$('.danger')`); await run(`$('.danger .btn:not(.go)').click()`); await until(`return cur().panes[0].title==='Trang x'`); await run(`A.closeTab(cur())`); });
  await check('gỡ mã theo dõi khỏi liên kết', async () => { await run(`A.openTab('${web}/sach?utm_source=x&id=7&fbclid=z')`); await until(`return cur().panes[0].url.endsWith('/sach?id=7')`); assert.equal(await run(`navigator.globalPrivacyControl`, '/sach'), true); });
  await check('nhập từ Firefox: dấu trang, lịch sử, cookie', async () => {
    const { DatabaseSync } = await import('node:sqlite'), at = path.join(home, 'none/Roaming/Mozilla/Firefox/Profiles/a'); fs.mkdirSync(at, { recursive: true });
    const p = new DatabaseSync(path.join(at, 'places.sqlite')); p.exec(`CREATE TABLE moz_places(id INTEGER,url TEXT,title TEXT,visit_count INTEGER,last_visit_date INTEGER,hidden INTEGER);CREATE TABLE moz_bookmarks(id INTEGER,type INTEGER,fk INTEGER,parent INTEGER,position INTEGER,title TEXT,guid TEXT);INSERT INTO moz_places VALUES(1,'https://cu.vn/','Cũ',3,1790000000000000,0);INSERT INTO moz_bookmarks VALUES(1,2,NULL,0,0,'','root________'),(2,2,NULL,1,0,'','toolbar_____'),(3,1,1,2,0,'Cũ','x')`); p.close();
    const c = new DatabaseSync(path.join(at, 'cookies.sqlite')); c.exec(`CREATE TABLE moz_cookies(name TEXT,value TEXT,host TEXT,path TEXT,expiry INTEGER,isSecure INTEGER,isHttpOnly INTEGER,sameSite INTEGER,originAttributes TEXT);INSERT INTO moz_cookies VALUES('tu_firefox','co','127.0.0.1','/',4000000000,0,0,1,'')`); c.close();
    const r = await run(`return ask('import',{from:'firefox'})`); assert.deepEqual([r.cookies, r.marks[0].kids[0].url, r.errors], [1, 'https://cu.vn/', []]);
    await run(`A.openTab('${web}/bay')`); await until(`return cur().panes[0].title==='Trang bay'`); assert.match(await run(`document.cookie`, '/bay'), /tu_firefox=co/);
  });
  await check('ẩn danh không để lại lịch sử', async () => { await run(`(await import('https://ship.local/extra.js')).goPrivate('${web}/kin')`); await until(`return cur()?.panes[0].title==='Trang kin'||A.S.tabs.some(t=>t.panes[0].url.endsWith('/kin'))`); await rest(500); assert(!JSON.stringify(await run(`return ask('hist',{q:'kin'})`)).includes('/kin')); await run(`(await import('https://ship.local/extra.js')).leavePrivate()`); });
  await check('tải nhiều file một lúc, cả .exe và file không rõ dung lượng', async () => {
    const to = path.join(home, 'tai'), from = path.join(home, 'none/Default'), kept = ['cai.exe', 'goi.zip', 'mu.exe']; fs.mkdirSync(to); fs.mkdirSync(from, { recursive: true });
    // An import brings its downloads folder along: these files must not land in the user's own.
    fs.writeFileSync(path.join(from, 'Preferences'), JSON.stringify({ download: { default_directory: to } })); await run(`await ask('import',{from:'vivaldi'})`); assert.equal(await run(`return (await ask('prefs')).folder`), to);
    for (const u of ['lau.bin', ...kept]) { await run(`A.openTab('${web}/tep/${u}')`); await rest(150); }
    await until(`return !!$('#bar .dlb')`); await run(`$('#bar .dlb').click()`);
    await until(`return $$('.downs .dl.done').length===3&&$$('.downs .dl.on').length===1`, undefined, 'three files done, one on its way');
    assert.deepEqual(fs.readdirSync(to).sort(), ['cai.exe', 'goi.zip', 'lau.bin.part', 'mu.exe']); for (const f of kept) assert.equal(fs.statSync(path.join(to, f)).size, 3e5);
    assert.match(fs.readFileSync(path.join(to, 'cai.exe:Zone.Identifier'), 'utf8'), /ZoneId=3/); // Windows still warns before it runs
    await run(`$('.downs .dl.on .ib').click()`); await until(`return !!$('.downs .dl.held')`); await run(`$('.downs .dl.held .ib:last-child').click()`); await until(`return !$('.downs .dl.held,.downs .dl.on')`);
    for (let i = 0; i < 30 && fs.readdirSync(to).length > 3; i++) await rest(100);
    assert.deepEqual(fs.readdirSync(to).sort(), kept); await run(`A.closeLayer()`);
    await same(`return S.tabs.filter(t=>t.panes[0].url.includes('/tep/')).length`, 0); // a tab that held only a file does not stay behind
  });
  await check('không tải file từ trang lừa đảo', async () => {
    // By a frame and by a link, each straight and by way of an address that looks harmless.
    const at = n => `http://xau.localhost:${site.address().port}/tep/doc-${n}.bin`, frame = u => `document.body.append(Object.assign(document.createElement('iframe'),{src:'${u}'}));1`, link = u => `document.body.appendChild(Object.assign(document.createElement('a'),{href:'${u}',download:''})).click();1`;
    const ways = { khung: frame(at('khung')), khungvong: frame('/di?' + at('khungvong')), bam: link(at('bam')), bamvong: link('/di?' + at('bamvong')) };
    for (const [n, code] of Object.entries(ways)) { await run(`A.openTab('${web}/${n}')`); await until(`return cur().panes[0].title==='Trang ${n}'`); await run(code, '/' + n); await rest(900); }
    assert.deepEqual(fs.readdirSync(path.join(home, 'tai')).filter(x => x.startsWith('doc')), []);
  });
  await check('trang sập thì được ghi lại, không kèm địa chỉ', async () => {
    await run(`A.openTab('${web}/sap')`); await until(`return cur().panes[0].title==='Trang sap'`); talk('/sap').then(c => c('Page.crash')).catch(() => {});
    await until(`return /page: page process ended/.test(await ask('report'))`); assert(!(await run(`return ask('report')`)).includes('/sap')); await run(`A.closeTab(cur())`);
  });
  await check('tab đang mở là một phần của trang', async () => { await run(`A.openTab('${web}/lien')`); await until(`return cur().panes[0].title==='Trang lien'&&$('#hull .sheet').getAttribute('d')===''`); await run(`A.openPage('start')`); await until(`return $('#hull .sheet').getAttribute('d')!==''`); });
  await check('mọi lệnh đều có việc để làm', async () => same(`return A.COMMANDS().filter(c=>!c.text||typeof c.run!=='function'||!A.icon(c.icon)).map(c=>c.text)`, []));
  await check('tắt chuyển động thì khung vẫn trong, chấm trạng thái vẫn tròn', async () => {
    await run(`A.set.motion='off';A.redraw();document.body.append(A.h('div',{class:'li',id:'cham'},A.h('span',{class:'dot run'}),A.h('span',{class:'m'},'x')))`);
    const [bg, w, z] = await run(`const c=$('#cham .dot'),l=getComputedStyle(document.documentElement).backgroundColor;return [l,c.offsetWidth,c.offsetHeight]`);
    await run(`$('#cham').remove();A.set.motion='full';A.redraw()`); assert.deepEqual([bg, w, z], ['rgba(0, 0, 0, 0)', 8, 8]);
  });
  await check('sáng, tối, OLED', async () => { for (const t of ['light', 'dark', 'oled']) { await run(`A.set.theme='${t}';A.redraw()`); await same(`const c=document.documentElement.classList;return c.contains('dark')+'|'+c.contains('oled')`, { light: 'false|false', dark: 'true|false', oled: 'true|true' }[t]); } });

  await check('đổi sang tiếng Anh thì không còn chữ Việt nào, đổi về thì nguyên như cũ', async () => {
    const speak = async (vi, word) => { await run(`(await import('https://ship.local/settings.js')).speakIn('${vi}')`); await rest(700); await until(`return document.documentElement.lang==='${vi}'&&$('#side .tab')&&A.PAGES.settings[0]==='${word}'`); };
    await run(`A.store.notes.length=0;A.store.chats.length=0;A.save('notes');A.save('chats');for(const t of [...S.tabs])if(t!==cur())A.closeTab(t);A.set.combos={'Mở lại tab vừa đóng':'ctrl+alt+z'};A.save('settings')`); await rest(400);
    await speak('en', 'Settings');
    await same(`return [A.set.combos['Reopen closed tab'],S.ws[0].name]`, ['ctrl+alt+z', 'Main']);
    const left = await run(`const M={};for(const f of ['settings','lab','flow','study','home','keys','extra','lab','chat','many'])M[f]=await import('https://ship.local/'+f+'.js');
      const vi=/[àảãáạăằẳẵắặầẩẫấậèẻẽẹềểễếệìỉĩíịòỏõóọồổỗốộờởỡớợùủũúụừửữứựỳỷỹýỵđ]/i,out=new Set(),look=w=>{for(const e of document.querySelectorAll('body *')){for(const n of e.childNodes)if(n.nodeType===3)see(w,n.data);for(const a of ['title','aria-label','placeholder','alt'])see(w,e.getAttribute(a)??'');}},see=(w,t)=>{if(vi.test(t)&&!['Tiếng Việt','Nhạc thử','Cũ'].includes(t.trim()))out.add(w+': '+t.trim().slice(0,90));};
      const step=async(w,f)=>{try{await f();}catch(e){out.add(w+' '+(e?.message??e));}await rest(160);look(w);A.closeLayer();};
      for(const k of ['look','home','start','search','keys','shield','perms','ai','move','people','about'])await step('settings '+k,()=>M.settings.openSettings(k));
      for(const k of ['home','chat','flows','models','jobs','board'])await step('lab '+k,()=>M.lab.openLab(k));
      for(const k of ['start','history','marks','downloads','exts','dev','hello'])await step(k,()=>A.openPage(k));
      await step('menu',()=>$('#side [aria-label="Shifter menu"]').click());await step('downs',()=>$('#bar .dlb').click());await step('exam',M.study.examPanel);await step('home panel',M.home.homePanel);await step('keys',M.keys.keySheet);await step('job',()=>M.lab.editJob());await step('note',()=>M.lab.editNote());
      await step('commands',()=>{for(const c of A.COMMANDS())see('command',c.text);});return [...out]`);
    assert.deepEqual(left, []);
    await speak('vi', 'Cài đặt'); await same(`return S.ws[0].name`, 'Chính'); await run(`delete A.set.combos;A.save('settings')`);
  });

  await run(`A.openTab('${web}/giu');A.store.notes.unshift({id:'n1',title:'Giữ',text:'lại'});A.save('notes');A.save()`); await rest(900);
  const ram = await run(`return (await ask('stats')).ship/1048576`);
  await check('đóng sạch, mở lại còn tab và ghi chú', async () => { await run(`post('win',{a:'close'})`); await gone(); assert(!fs.existsSync(path.join(home, 'dang-chay'))); const again = await start(); await same(`return [A.info.died,S.tabs.some(t=>t.panes[0].url.endsWith('/giu')),A.store.notes[0]?.title]`, [0, true, 'Giữ']); console.log(`       khởi động ${first} ms lần đầu, ${again} ms lần sau; RAM ${Math.round(ram)} MB với ${await run('return S.tabs.length')} tab`); });
  await check('Windows tắt máy không bị coi là sập', async () => { send(0x16, 1); execFileSync('taskkill', ['/T', '/F', '/PID', String(app)], { stdio: 'ignore' }); await gone(); await start(); await same(`return A.info.died`, 0); });
  await check('bị ngắt đột ngột thì biết và mở lại tab', async () => { execFileSync('taskkill', ['/T', '/F', '/PID', String(app)], { stdio: 'ignore' }); await gone(); await start(); await same(`return [A.info.died,S.tabs.some(t=>t.panes[0].url.endsWith('/giu'))]`, [1, true]); });
} finally {
  if (keeper.exitCode === null) { try { execFileSync('taskkill', ['/T', '/F', '/PID', String(app)], { stdio: 'ignore' }); } catch {} }
  site.close(); await rest(800); fs.rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}
console.log(bad ? `\n${bad} mục hỏng` : '\nMọi mục đều đạt'); process.exit(bad ? 1 : 0);
