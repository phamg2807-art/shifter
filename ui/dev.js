// Dev Tools: what every open website is doing right now, read from its process and over the DevTools protocol.
import { tr, LOCALE } from './words.js';
import { PRIV } from './extra.js';
import { h, empty, ask, post, S, live, cur, title, hostOf, isWeb, fav, icon, ib, size, toast, activate, act, doze, render, wipeSite, menu, spark, pressed, copied } from './app.js';

const TABS = [['sum', tr('Overview'), 'pulse'], ['dom', tr('Elements'), 'code'], ['security', tr('Security'), 'shield'], ['net', tr('Network'), 'net'], ['log', 'Console', 'term'], ['store', tr('Storage'), 'db'], ['proc', tr('Processes'), 'chip']];
let tab = 'sum', pick = null, root = null;
const seen = new Map(); // pane id -> { net: Map, log: [], hist: {}, t0 }
const data = id => seen.get(id) ?? seen.set(id, { net: new Map(), log: [], hist: { cpu: [], mem: [], heap: [], fps: [] } }).get(id);
const cdp = (m, p = {}, id = pick) => ask('cdp', { id, m, p });
/** Runs an expression in the page and returns its plain value. */
const run = async (expression, more = {}) => (await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true, ...more })).result?.value;
const pages = () => S.tabs.filter(t => (t.ws === PRIV) === (S.cur === PRIV)).flatMap(t => t.panes.filter(p => isWeb(p.url)).map(p => [t, p]));
const ms = v => v == null || !isFinite(v) ? '–' : v >= 1000 ? `${(v / 1000).toFixed(2)} s` : `${Math.round(v)} ms`;
const num = v => v == null ? '–' : Math.round(v).toLocaleString(LOCALE);

export function devPage(e) {
  root = e;
  const beside = cur().panes.find(p => isWeb(p.url));
  if (beside) pick = target?.id ?? beside.id;
  if (!pages().some(([, p]) => p.id === pick)) pick = pages().find(([, p]) => live.has(p.id))?.[1].id ?? null;
  const list = h('div', { class: 'sites' }), total = h('p', { class: 'soft num' }), head = h('header'), body = h('section');
  e.append(h('div', { class: 'dt' }, h('aside', {}, h('h1', {}, 'Dev Tools'), total, list), h('div', { class: 'main' }, head, body)));
  let procs = [], stop = null, watched = null, page, dead = false;

  const ofPane = id => procs.filter(p => p.frames.some(f => f.pane === id));
  // A page that slept comes back as a new one, which has to be asked for its events again.
  const watch = id => { const now = live.get(id); if (watched === id && page === now) return; page = now; if (watched) post('watch', { id: watched, on: false }); watched = id; if (id && live.has(id)) post('watch', { id, on: true }); };
  const drawList = () => {
    const all = pages();
    total.textContent = tr('{0} {0|page|pages} open, {1} {1|process|processes}, {2}', all.filter(([, p]) => live.has(p.id)).length, procs.length, size(procs.reduce((a, p) => a + p.mem, 0)));
    list.replaceChildren(...all.map(([t, p]) => {
      const mine = ofPane(p.id), on = live.has(p.id) && !live.get(p.id).asleep;
      return h('button', { class: 'site', 'aria-pressed': p.id === pick, title: p.url, onclick: () => choose(p.id), ondblclick: () => activate(t) }, fav(p.url), h('span', { class: 'm' }, h('b', {}, title(p)), h('small', { class: 'num' }, mine.length ? `${mine.reduce((a, x) => a + x.cpu, 0).toFixed(1)}% CPU, ${size(mine.reduce((a, x) => a + x.mem, 0))}` : on ? tr('Connecting') : tr('Asleep'))), h('span', { class: `dot${on ? ' run' : ''}` }));
    }), );
  };
  const drawHead = () => {
    const p = pages().find(([, p]) => p.id === pick)?.[1];
    head.replaceChildren(h('div', { class: 'row who' }, p ? fav(p.url) : icon('globe'), h('div', { class: 'grow cutoff' }, h('b', {}, p ? title(p) : tr('No page selected')), p ? h('small', {}, p.url) : null),
      p ? [ib('reload', tr('Reload, ignoring the cache'), () => act('hard', p)), ib('moon', tr('Put to sleep to free RAM'), () => { if (cur().panes.includes(p)) return toast(tr('This page is on screen')); doze([p]); }), ib('code', tr("Open Chromium's own DevTools"), () => act('dev', p))] : null),
      h('div', { class: 'seg', role: 'tablist' }, TABS.map(([k, n, i]) => h('button', { role: 'tab', 'aria-pressed': k === tab, title: n, onclick: () => { tab = k; drawAll(); } }, icon(i), h('span', {}, n)))));
  };
  const drawAll = () => {
    stop?.(); stop = null;
    drawList(); drawHead();
    body.className = `v-${tab}`;
    if (tab === 'proc') { stop = VIEW.proc(body, () => procs); return; }
    if (!pick) return body.replaceChildren(empty('pulse', tr('No page selected#yet'), tr('Open a web page, then pick it from the list on the left to see its own network, console and memory.')));
    if (!live.has(pick)) return body.replaceChildren(empty('moon', tr('This page is asleep'), tr('A sleeping tab has no process to look at.'), h('button', { class: 'btn', onclick: () => activate(pages().find(([, p]) => p.id === pick)[0]) }, tr('Open page'))));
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

// Read only the selected branch, in a world isolated from the site's scripts.
let target;
async function inspectWorld(id, fn, arg) {
  const { frameTree } = await cdp('Page.getFrameTree', {}, id);
  const { executionContextId } = await cdp('Page.createIsolatedWorld', { frameId: frameTree.frame.id, worldName: 'shifter-inspect' }, id);
  const r = await cdp('Runtime.evaluate', { contextId: executionContextId, expression: '(' + fn + ')(' + JSON.stringify(arg) + ')', returnByValue: true }, id);
  if (r.exceptionDetails) throw Error('DOM');
  return r.result.value;
}
function branch({ path, selector, point }) {
  let el = document.documentElement;
  if (point) el = document.elementFromPoint(...point);
  else if (selector) el = document.querySelector(selector);
  else for (const i of path) el = el?.children[i];
  if (!el) return null;
  const label = n => (n.localName + (n.id ? '#' + n.id : '') + [...n.classList].slice(0, 3).map(x => '.' + x).join('')).slice(0, 160);
  const trail = [], route = [];
  for (let n = el; n; n = n.parentElement) {
    trail.unshift(label(n));
    if (n.parentElement) route.unshift(Array.prototype.indexOf.call(n.parentElement.children, n));
  }
  if (point) return route;
  const r = el.getBoundingClientRect(), css = getComputedStyle(el);
  const styles = ['display','position','box-sizing','margin','padding','border','color','background-color','font','opacity','overflow','z-index'].map(k => [k, css.getPropertyValue(k)]);
  if (route.length) el.animate([{ outline: '3px solid #498aff' }, { outline: '3px solid transparent' }], 1100);
  return { trail, route, children: Array.from(el.children).slice(0, 150).map(label), count: el.childElementCount,
    box: Math.round(r.width) + ' × ' + Math.round(r.height) + ' px', styles,
    attrs: Array.from(el.attributes).filter(a => /^(id|class|role|type|lang|dir|aria-label|tabindex|alt)$/.test(a.name)).map(a => [a.name, a.value.slice(0, 300)]) };
}
export async function inspectAt(id, x, y) {
  const page = cur();
  const path = await inspectWorld(id, branch, { point: [x, y] }).catch(() => null);
  if (!path || cur() !== page) return toast(tr('Reload'));
  pick = id; tab = 'dom'; target = { id, path };
  if (root?.isConnected && page.panes.some(p => p.url === 'ship:dev')) root.redraw();
  else (await import('./tabs.js')).devBeside();
}
const facts = rows => h('dl', { class: 'devfacts' }, rows.map(([k, v]) => [h('dt', {}, k), h('dd', {}, String(v ?? '—'))]));
function elements(body) {
  const id = pick, input = h('input', { placeholder: 'CSS · #id, .class, main > h1', 'aria-label': 'CSS selector' }), out = h('div');
  let seq = 0;
  async function draw(arg) {
    const token = ++seq;
    const b = await inspectWorld(id, branch, arg).catch(() => null);
    if (token !== seq) return;
    if (!b) return out.replaceChildren(tr('No match. Check the selector or refresh.'));
    const link = (name, path) => h('button', { class: 'nodepick', onclick: () => draw({ path }) }, name);
    out.replaceChildren(h('nav', {}, b.trail.map((n, i) => link(n, b.route.slice(0, i)))),
      facts([['Box', b.box], ...b.attrs]), h('h3', {}, tr('Children') + ' · ' + b.count),
      b.children.map((n, i) => link('↳ ' + n, [...b.route, i])),
      b.count > 150 ? h('small', {}, tr('First 150 shown')) : '',
      h('h3', {}, 'Computed CSS'), facts(b.styles));
  }
  body.replaceChildren(h('form', { class: 'row', onsubmit: e => { e.preventDefault(); draw({ selector: input.value.trim(), path: [] }); } }, input, h('button', { class: 'btn' }, tr('Search'))), out);
  draw({ path: target?.id === id ? target.path : [] });
  target = null;
  return () => { seq++; };
}
function securityPanel(body) {
  const id = pick, out = h('div');
  let dead = false;
  async function draw() {
    const { frameTree } = await cdp('Page.getFrameTree', {}, id);
    const f = frameTree.frame;
    const rows = [...data(id).net.values()];
    const doc = rows.reverse().find(r => r.type === 'Document' && r.frame === f.id && r.loader === f.loaderId && r.url.split('#')[0] === f.url.split('#')[0]);
    const tls = doc?.tls, headers = new Map(Object.entries(doc?.res ?? {}).map(([k,v]) => [k.toLowerCase(), v]));
    const cookies = (await cdp('Network.getCookies', { urls: [f.url] }, id)).cookies;
    if (dead) return;
    const count = fn => rows.filter(fn).length;
    out.replaceChildren(h('h3', {}, f.securityOrigin), facts([
      ['Secure context', f.secureContextType], ['Cross-origin isolation', f.crossOriginIsolatedContextType],
      ['HTTP', doc?.protocol], ['TLS', tls?.protocol], ['Cipher', tls?.cipher], ['Issuer', tls?.issuer],
      ['Subject', tls?.subjectName], ['Expiry', tls?.validTo ? new Date(tls.validTo * 1000).toLocaleString(LOCALE) : null],
      ['Cookies', cookies.length], ['Secure / HttpOnly', cookies.filter(c => c.secure).length + ' / ' + cookies.filter(c => c.httpOnly).length]
    ]), h('h3', {}, tr('Observed requests') + ' · ' + rows.length),
    facts([['4xx / 5xx', count(r => r.status >= 400 && r.status < 500) + ' / ' + count(r => r.status >= 500)],
      ['Failed', count(r => r.fail)], ['Cache / SW', count(r => r.cache)], ['Transfer', size(rows.reduce((s,r) => s + (r.size || 0), 0))]]),
    h('h3', {}, 'Response headers'), doc?.res ? facts(['Content-Security-Policy','Strict-Transport-Security','X-Content-Type-Options','X-Frame-Options','Referrer-Policy','Permissions-Policy','Cross-Origin-Opener-Policy','Cross-Origin-Embedder-Policy','Cross-Origin-Resource-Policy'].map(k => [k, headers.get(k.toLowerCase()) ?? tr('Not observed')])) :
      tr('Reload the website while Dev Tools is open, then refresh this panel.'));
  }
  const refresh = () => draw().catch(() => { if (!dead) out.textContent = tr('Page unavailable'); });
  body.replaceChildren(h('button', { class: 'btn', onclick: refresh }, tr('Refresh snapshot')), out);
  refresh();
  return () => { dead = true; };
}
const VIEW = {
  dom: elements, security: securityPanel,
  sum(s, mine) {
    const names = { cpu: tr('Page CPU'), mem: tr('Page RAM'), heap: tr('JavaScript memory'), fps: tr('Frames per second') }, box = Object.fromEntries(Object.keys(names).map(k => [k, h('div', { class: 'meter' })]));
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
      const parts = [['DNS', v.dns, 'a'], [tr('Connect'), v.tcp, 'b'], [tr('Wait for server'), v.wait, 'c'], [tr('Receive data'), v.get, 'd']], sum = parts.reduce((a, x) => a + Math.max(0, x[1] || 0), 0) || 1;
      load.replaceChildren(h('h3', {}, tr('Page load')), h('div', { class: 'parts' }, parts.map(([n, x, c]) => h('i', { class: c, title: `${n}: ${ms(x)}`, style: `flex:${Math.max(.01, x / sum)}` }))),
        rows([...parts.map(([n, x]) => [n, ms(x)]), [tr('First contentful paint'), ms(v.fcp)], [tr('Largest contentful paint'), ms(v.lcp)], [tr('DOM ready'), ms(v.dom)], [tr('Fully loaded'), v.all ? ms(v.all) : tr('Not finished')], [tr('Layout shift'), v.cls == null ? '–' : v.cls.toFixed(3)]]));
      const p = pages().find(([, p]) => p.id === id)?.[1];
      about.replaceChildren(h('h3', {}, tr('Page details')), rows([[tr('Server'), hostOf(p?.url ?? '')], [tr('Protocol'), { h2: 'HTTP/2', h3: 'HTTP/3', 'http/1.1': 'HTTP/1.1' }[v.proto] ?? (v.proto || '–')], [tr('Technology found'), v.has.join(', ') || tr('Unknown')], [tr('Downloaded'), tr('{0} in {1} requests', size(v.bytes), num(v.count))], [tr('Scripts, stylesheets, images'), `${v.scripts}, ${v.css}, ${v.imgs}`], [tr('Viewport'), tr('{0} at {1}x', v.view, v.dpr)], [tr('Language, encoding'), `${v.lang || tr('not declared')}, ${v.set}`], ['Service worker', v.reg ? tr('{0} registered', v.reg) : tr('None')], [tr('Opens'), ms(v.up)]]));
    };
    const quick = async () => {
      if (document.hidden) return;
      const [m, fps] = await Promise.all([cdp('Performance.getMetrics', {}, id), run('new Promise(r=>{let n=0;const t=performance.now(),f=()=>{n++;performance.now()-t<500?requestAnimationFrame(f):r(Math.round(n*1000/(performance.now()-t)))};document.hidden?r(null):requestAnimationFrame(f);setTimeout(()=>r(n?n*2:null),900)})')]).catch(() => [null]);
      if (dead || !m) return;
      const v = Object.fromEntries(m.metrics.map(x => [x.name, x.value])), was = last; last = v;
      push(d.hist.heap, v.JSHeapUsedSize); if (fps != null) push(d.hist.fps, fps);
      const now = { cpu: [`${(d.hist.cpu.at(-1) ?? 0).toFixed(1)}%`, tr('of the whole CPU')], mem: [size(d.hist.mem.at(-1) ?? 0), tr('{0} {0|process|processes}', mine().length)], heap: [size(v.JSHeapUsedSize), tr('of {0}', size(v.JSHeapTotalSize))], fps: [fps ?? '–', fps == null ? tr('the page is hidden') : tr('measured over half a second')] };
      for (const k in now) box[k].replaceChildren(h('small', {}, names[k]), h('div', { class: 'v num' }, String(now[k][0])), h('small', { class: 'num' }, now[k][1]), spark(d.hist[k]));
      const span = was ? v.Timestamp - was.Timestamp : 0, part = k => span ? `${Math.max(0, 100 * (v[k] - was[k]) / span).toFixed(1)}%` : '–';
      run_.replaceChildren(h('h3', {}, 'Runtime'), rows([[tr('Main thread busy'), part('TaskDuration')], [tr('Running JavaScript'), part('ScriptDuration')], [tr('Layout'), part('LayoutDuration')], [tr('Style'), part('RecalcStyleDuration')], [tr('DOM elements'), num(v.Nodes)], [tr('Event listeners'), num(v.JSEventListeners)], [tr('Documents and frames'), `${num(v.Documents)}, ${num(v.Frames)}`], [tr('Layout passes'), num(v.LayoutCount)], [tr('Style passes'), num(v.RecalcStyleCount)]]));
    };
    const drawFrames = () => frames.replaceChildren(h('h3', {}, tr('Processes running this page')), ...(mine().length ? mine().map(p => procRow(p, id)) : [h('p', { class: 'soft' }, tr('Reading'))]));
    quick(); slow(); drawFrames();
    const a = setInterval(quick, 1500), b = setInterval(slow, 6000);
    root.addEventListener('procs', drawFrames);
    const r = root;
    return () => { dead = true; clearInterval(a); clearInterval(b); r.removeEventListener('procs', drawFrames); };
  },

  net(s) {
    const d = data(pick), q = h('input', { class: 'field', placeholder: tr('Filter by address'), 'aria-label': tr('Filter requests') }), rows = h('div', { class: 'rows' }), sum = h('span', { class: 'soft num' }), more = h('div', { class: 'detail' });
    let kind = '', open = null, raf = 0;
    const KIND = [['', tr('All')], ['Document', tr('Page')], ['Script', 'JS'], ['Stylesheet', 'CSS'], ['XHR Fetch', 'API'], ['Image Media', tr('Images')], ['bad', tr('Errors')]];
    const bad = r => r.fail && !r.cut || r.status >= 400 && !r.cut;
    const draw = () => {
      raf = 0;
      const all = [...d.net.values()], list = all.filter(r => (!q.value || r.url.toLowerCase().includes(q.value.toLowerCase())) && (!kind || (kind === 'bad' ? bad(r) : kind.split(' ').includes(r.type)))), t0 = all[0]?.at ?? 0, t1 = Math.max(t0 + .5, ...all.map(r => r.end ?? r.at));
      sum.textContent = tr('{0} {0|request|requests}, {1}, {2} blocked by Shifter', list.length, size(list.reduce((a, r) => a + (r.size ?? 0), 0)), all.filter(r => r.cut).length);
      const end = rows.scrollHeight - rows.scrollTop - rows.clientHeight < 40;
      rows.replaceChildren(...(list.length ? list.slice(-600).map(r => { let name = r.url; try { const u = new URL(r.url); name = u.pathname.split('/').filter(Boolean).pop() || u.host; } catch {} return h('button', { class: `req${bad(r) ? ' bad' : r.cut ? ' cut' : ''}`, 'aria-pressed': r === open, title: r.url, onclick: () => { open = r; draw(); detail(r); } },
        h('span', { class: 'st num' }, r.cut ? tr('blocked') : r.fail ? tr('error') : r.status ?? '…'), h('span', { class: 'm' }, name, h('small', {}, hostOf(r.url))), h('span', { class: 'ty' }, r.type), h('span', { class: 'sz num' }, r.cache ? tr('cache') : r.size ? size(r.size) : ''), h('span', { class: 'du num' }, r.end ? ms((r.end - r.at) * 1000) : ''),
        h('span', { class: 'wf' }, h('i', { style: `left:${100 * (r.at - t0) / (t1 - t0)}%;width:${Math.max(.6, 100 * ((r.end ?? t1) - r.at) / (t1 - t0))}%` }))); }) : [h('div', { class: 'empty' }, d.net.size ? tr('No requests match') : tr('Shifter records from the moment you open this section.'), h('button', { class: 'btn', onclick: () => { d.net.clear(); act('hard', pages().find(([, p]) => p.id === pick)[1]); } }, tr('Reload the page to record from the start')))]));
      if (end) rows.scrollTop = rows.scrollHeight;
    };
    const detail = async r => {
      const heads = (t, o) => o && Object.keys(o).length ? h('details', { class: 'fold', open: t === tr('Response') }, h('summary', {}, icon('chev'), t), h('dl', {}, Object.entries(o).map(([k, v]) => [h('dt', {}, k), h('dd', { title: v }, v)]))) : null, body = h('div', { class: 'log' }, tr('Reading'));
      more.replaceChildren(h('div', { class: 'row' }, h('b', { class: 'grow cutoff' }, `${r.method} ${r.status ?? ''}`), ib('copy', tr('Copy as cURL'), () => { copied(`curl '${r.url.replace(/'/g, '%27')}'${r.method !== 'GET' ? ` -X ${r.method}` : ''}${Object.entries(r.req ?? {}).map(([k, v]) => ` \\\n  -H '${`${k}: ${v}`.replace(/'/g, `'\\''`)}'`).join('')}`, tr('cURL command copied')); }), ib('x', tr('Close'), () => { open = null; more.replaceChildren(); draw(); })),
        h('p', { class: 'url' }, r.url), r.fail ? h('p', { style: 'color:var(--red)' }, r.cut ? tr("Blocked by Shifter's ad filter.") : r.fail) : null, heads(tr('Response'), r.res), heads(tr('Request'), r.req), h('h3', {}, tr('Content')), body);
      const b = r.cut ? null : await cdp('Network.getResponseBody', { requestId: r.id }).catch(() => null);
      body.textContent = !b ? tr('No content') : b.base64Encoded ? tr('Binary data, {0}', size(b.body.length * .75)) : pretty(b.body).slice(0, 60000) || tr('Empty');
    };
    s.replaceChildren(h('div', { class: 'row wrap tools' }, h('div', { style: 'flex:1 1 180px' }, q), h('div', { class: 'seg' }, KIND.map(([k, n]) => h('button', { 'aria-pressed': k === kind, onclick: b => { kind = k; pressed(b); draw(); } }, n))), sum, ib('x', tr('Clear list'), () => { d.net.clear(); draw(); })), h('div', { class: 'split2' }, rows, more));
    q.oninput = draw;
    draw();
    root.onnet = () => { raf ||= requestAnimationFrame(draw); };
    const r = root;
    return () => { cancelAnimationFrame(raf); r.onnet = null; };
  },

  log(s) {
    const d = data(pick), out = h('div', { class: 'lines' }), input = h('input', { placeholder: tr('Run JavaScript in the page'), 'aria-label': tr('JavaScript command'), spellcheck: false, autocomplete: 'off' });
    const past = d.past ??= [];
    let at = past.length;
    const line = l => h('div', { class: `ln ${l.kind}` }, h('span', { class: 'm' }, l.text), l.from ? h('small', {}, l.from) : null);
    const draw = () => { out.replaceChildren(...(d.log.length ? d.log.map(line) : [empty('term', tr('Nothing yet'), tr('Messages and errors from the page will appear here.'))])); out.scrollTop = out.scrollHeight; };
    input.onkeydown = async v => {
      if (v.key === 'ArrowUp' && at > 0) { input.value = past[--at]; v.preventDefault(); } else if (v.key === 'ArrowDown') { at = Math.min(past.length, at + 1); input.value = past[at] ?? ''; }
      const x = input.value.trim();
      if (v.key !== 'Enter' || v.isComposing || !x) return;
      past.push(x); at = past.length; input.value = '';
      add(d, { kind: 'in', text: x }); draw();
      const r = await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, replMode: true, userGesture: true, generatePreview: true }).catch(e => ({ exceptionDetails: { text: String(e) } }));
      add(d, r.exceptionDetails ? { kind: 'error', text: r.exceptionDetails.exception?.description ?? r.exceptionDetails.text } : { kind: 'out', text: show(r.result) }); draw();
    };
    s.replaceChildren(h('div', { class: 'con' }, out, h('div', { class: 'row prompt' }, icon('chev'), input, ib('x', tr('Clear console'), () => { d.log.length = 0; draw(); }))));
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
      const item = (k, v, sub, del) => h('div', { class: 'li' }, h('span', { class: 'kv' }, h('b', { title: k }, k), h('span', { title: v }, v)), h('small', { class: 'soft num' }, sub), ib('x', tr('Delete {0}', k), async () => { await del(); draw(); }));
      s.replaceChildren(h('div', { class: 'bento' }, h('div', { class: 'card w12' }, h('div', { class: 'row wrap' }, h('div', { class: 'grow' }, h('h3', {}, tr('Storage used')), h('p', { class: 'soft num' }, use ? `${use.usage ? size(use.usage) : '0 KB'}${use.usageBreakdown?.filter(x => x.usage).length ? `: ${use.usageBreakdown.filter(x => x.usage).map(x => `${x.storageType} ${size(x.usage)}`).join(', ')}` : ''}` : tr("Couldn't read"))), h('button', { class: 'btn warn', onclick: v => menu([{ text: tr('Delete all data for {0} and sign out', hostOf(p.url)), icon: 'x', warn: true, run: async () => { await wipeSite(p); toast(tr('Site data deleted')); act('reload', p); setTimeout(draw, 1200); } }], v.currentTarget) }, tr('Delete all')))),
        table('Cookie', (c?.cookies ?? []).map(x => item(x.name, x.httpOnly ? tr('Hidden from JavaScript') : x.value, [x.domain, x.session ? tr('ends with session') : new Date(x.expires * 1000).toLocaleDateString(LOCALE)].join(', '), () => cdp('Network.deleteCookies', { name: x.name, domain: x.domain, path: x.path }))), tr('This site has no cookies.')),
        table('Local storage', (ls?.l ?? []).map(([k, v, n]) => item(k, v, size(n), () => run(`localStorage.removeItem(${JSON.stringify(k)})`))), tr('Empty.')), table('Session storage', (ls?.s ?? []).map(([k, v, n]) => item(k, v, size(n), () => run(`sessionStorage.removeItem(${JSON.stringify(k)})`))), tr('Empty.'))));
    };
    s.replaceChildren(h('div', { class: 'empty' }, tr('Reading')));
    draw();
  },

  proc(s, all) {
    const draw = () => { const y = s.scrollTop; s.replaceChildren(h('div', { class: 'card' }, h('h3', {}, tr("All of Shifter's processes")), all().length ? [...all()].sort((a, b) => b.mem - a.mem).map(p => procRow(p)) : h('p', { class: 'soft' }, tr('Reading')))); s.scrollTop = y; };
    draw();
    root.addEventListener('procs', draw);
    const r = root;
    return () => r.removeEventListener('procs', draw);
  },
};

const NAMES = { host: 'Shifter (Rust)', browser: tr('Chromium engine'), gpu: tr('Graphics'), utility: tr('Network and audio services'), helper: tr('Helper'), page: tr('Page') };
function procRow(p, id) {
  const hosts = [...new Set(p.frames.filter(f => !id || f.pane === id).map(f => hostOf(f.url) || f.url).filter(Boolean))], ui = p.frames.some(f => f.pane === 'ship');
  return h('div', { class: 'proc' }, h('span', { class: 'm' }, h('b', {}, ui ? tr('Shifter interface') : p.kind === 'page' && hosts.length ? hosts.slice(0, 3).join(', ') + (hosts.length > 3 ? tr(' and {0} more', hosts.length - 3) : '') : p.kind === 'page' ? tr('Spare page') : NAMES[p.kind]), h('small', { class: 'num' }, `PID ${p.pid}${p.frames.length > 1 ? `, ${p.frames.length} khung` : ''}`)),
    h('span', { class: 'num' }, `${p.cpu.toFixed(1)}%`), h('span', { class: 'num' }, size(p.mem)),
    p.kind === 'page' && !ui ? ib('x', tr('End this process'), async () => { if (!await ask('endproc', { pid: p.pid })) toast(tr("Couldn't end this process")); }) : h('span', { class: 'ib' }));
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
      d.net.set(p.requestId, { id: p.requestId, loader: p.loaderId, url: p.request.url, method: p.request.method, type: p.type ?? 'Other', at: p.timestamp, req: p.request.headers });
      if (d.net.size > 1500) d.net.delete(d.net.keys().next().value);
    } else if (!r) return;
    else if (m === 'Network.responseReceived') Object.assign(r, { frame: p.frameId, tls: p.response.securityDetails, protocol: p.response.protocol, status: p.response.status, res: p.response.headers, type: p.type ?? r.type, cache: p.response.fromDiskCache || p.response.fromServiceWorker, cut: p.response.status === 403 && p.response.statusText === 'Blocked' });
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
