// Runs in every page before its own scripts: applies hiding rules for ads.
(() => {
  const add = css => {
    const s = new CSSStyleSheet();
    s.replaceSync(css);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
  };
  Object.defineProperty(window, '__shipCss', { value: add });
  if (window !== top || !location.protocol.startsWith('http')) return;
  const post = chrome.webview.postMessage.bind(chrome.webview);
  // The store's own button only works in Chrome. A press is handed to Shifter, which asks the user itself.
  if (location.hostname === 'chromewebstore.google.com') addEventListener('click', e => {
    const b = e.isTrusted && e.target.closest?.('button');
    if (!b || !/^\/detail\//.test(location.pathname) || !/chrome/i.test(b.innerText)) return;
    e.preventDefault(); e.stopImmediatePropagation(); post({ shipStore: true });
  }, true);
  // Words typed here and still in their field keep this page in memory while it is hidden. Only yes or no is told.
  const typed = new Set(), search = e => e.type === 'search' || /^(searchbox|combobox)$/.test(e.role) || e.form?.role === 'search' || /^(q|search_query)$/.test(e.name);
  addEventListener('input', e => { if (e.isTrusted) typed.add(e.composedPath()[0]); }, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) post({ shipTyped: document.activeElement?.tagName === 'IFRAME' || [...typed].some(e => e.isConnected && !search(e) && (e.isContentEditable ? e.textContent : /^(checkbox|radio)$/.test(e.type) ? 'x' : e.value ?? '').trim()) });
  });
  // Alt and a click on a link: Shifter shows it floating over this page.
  addEventListener('click', e => {
    if (!e.isTrusted || e.button || !e.altKey || e.ctrlKey || e.shiftKey) return;
    const a = e.composedPath().find(n => n.tagName === 'A' && /^https?:/.test(n.href));
    if (a) { e.preventDefault(); e.stopImmediatePropagation(); post({ shipPeek: a.href }); }
  }, true);
  const seen = new Set();
  let timer = 0;
  // The open tab wears the colour the page has beside it: twelve samples down the left edge, sent only when they change.
  const dot = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const parsed = new Map();
  const rgba = c => {
    if (parsed.has(c)) return parsed.get(c);
    dot.canvas.width = 1; dot.fillStyle = c; dot.fillRect(0, 0, 1, 1);
    const v = [...dot.getImageData(0, 0, 1, 1).data];
    if (parsed.size > 200) parsed.clear();
    parsed.set(c, v);
    return v;
  };
  /** How much of a piece shows through its own opacity and that of all it stands in. */
  const seenAt = e => { let o = 1; for (; e && o > .02; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; };
  const colourAt = (y, x = 3) => {
    let r = 0, g = 0, b = 0, left = 1;
    const root = document.documentElement, bare = getComputedStyle(root), hit = document.elementsFromPoint(x, y);
    // A page without a colour of its own on <html> is filled with that of <body>, also where <body> does not reach.
    const all = hit.filter(e => e !== document.body && seenAt(e) > .02);
    if (bare.backgroundImage === 'none' && !rgba(bare.backgroundColor)[3]) all.push(document.body); else if (hit.includes(document.body)) all.splice(-1, 0, document.body);
    for (const e of all) {
      const s = getComputedStyle(e);
      if (/^(IMG|VIDEO|CANVAS|IFRAME)$/.test(e.tagName) || s.backgroundImage !== 'none') return -1; // a picture: Shifter looks at it instead
      const [x, z, w, a] = rgba(s.backgroundColor), k = left * seenAt(e) * a / 255;
      r += x * k; g += z * k; b += w * k; left -= k;
      if (left < .02) break;
    }
    if (left >= .02) { const under = /dark/.test(getComputedStyle(document.documentElement).colorScheme) && matchMedia('(prefers-color-scheme:dark)').matches ? 18 : 255; r += under * left; g += under * left; b += under * left; }
    return Math.round(r) << 16 | Math.round(g) << 8 | Math.round(b);
  };
  // What the page is painted on: the engine shows it for the moment between this page and the next. A page without one
  // counts on white, but light words say that a dark ground is still to come.
  let ground = null;
  const tellGround = () => {
    if (!document.body) return;
    const s = [document.documentElement, document.body].map(e => getComputedStyle(e)), c = s.map(x => rgba(x.backgroundColor)).find(x => x[3] === 255), [r, g, b] = rgba(s[1].color);
    const v = c ? c[0] << 16 | c[1] << 8 | c[2] : r + g + b > 480 ? null : -1;
    if (v !== null && v !== ground) post({ shipGround: ground = v });
  };
  document.addEventListener('DOMContentLoaded', tellGround);
  let told = '', edgeT = 0, moved = false, foot = [], footAt = 0;
  const edge = () => {
    edgeT = 0;
    if (document.hidden || !document.body || Date.now() - lit < 2500) return;
    const v = Array.from({ length: 12 }, (_, i) => colourAt(innerHeight * (i + .5) / 12)), f = moved || told === '' || Date.now() - footAt > 900 ? Array.from({ length: 8 }, (_, i) => colourAt(innerHeight - 2, innerWidth * (i + .5) / 8)) : foot, k = v.join() + '|' + f.join();
    footAt = Date.now(); foot = f;
    // Pictures there look different after a scroll although the numbers are the same: Shifter has to look again.
    if (k !== told || moved && (v.includes(-1) || f.includes(-1))) { told = k; post({ shipEdge: v, shipFoot: f }); dress(); tellGround(); }
    moved = false;
  };
  // The YouTube light paints the edge itself, so it tells the colours. Another script could too: they are only colours.
  let lit = 0;
  document.addEventListener('ship-edge', e => {
    if (!Array.isArray(e.detail)) return;
    lit = Date.now();
    const v = e.detail.slice(0, 12).map(Number), k = v.join();
    if (k !== told) { told = k; post({ shipEdge: v }); }
  });
  const edgeSoon = (ms = 140) => { edgeT ||= setTimeout(edge, ms); };
  addEventListener('scroll', () => { moved = true; edgeSoon(); }, { capture: true, passive: true });
  addEventListener('resize', () => { moved = true; edgeSoon(); });
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => { parsed.clear(); edgeSoon(60); setTimeout(edge, 700); });
  addEventListener('load', () => { tellGround(); setTimeout(tellGround, 1500); edge(); setTimeout(edge, 500); setTimeout(edge, 1600); });
  document.addEventListener('visibilitychange', () => { told = ''; edgeSoon(60); });

  // ---- Pages that open others at every click. Some lay an unseen link over everything: it is taken away before it can be
  // pressed, and the press goes to what the user sees. For the rest Shifter is told what was pressed, and refuses windows
  // that do not belong to it (`unasked` in page.rs).
  const siteOf = n => /^[\d.]+$|:/.test(n) ? n : n.split('.').slice(/\.(com?|org|net|gov|edu|ac)\.\w\w$/.test(n) ? -3 : -2).join('.');
  const wide = (e, k) => { const r = e.getBoundingClientRect(); return Math.min(r.right, innerWidth) - Math.max(r.left, 0) >= innerWidth * k && Math.min(r.bottom, innerHeight) - Math.max(r.top, 0) >= innerHeight * k; };
  const unseen = e => {
    if (seenAt(e) < .05) return true;
    const s = getComputedStyle(e);
    return s.backgroundImage === 'none' && rgba(s.backgroundColor)[3] < 13 && !e.innerText?.trim() && !e.querySelector('img,svg,video,canvas,iframe,button,input') && ['::before', '::after'].every(p => /^(none|normal|"")$/.test(getComputedStyle(e, p).content));
  };
  const trap = e => {
    const a = e?.closest?.('a[href]') ?? (e?.tagName === 'IFRAME' ? e : null), to = a?.href || a?.src;
    if (!/^https?:/.test(to ?? '') || siteOf(new URL(to).hostname) === siteOf(location.hostname) || !wide(e, .8)) return null;
    // A frame may hold something to see that is out of reach here; only one that is itself see-through is taken away.
    return (a === e && a.tagName === 'IFRAME' ? seenAt(e) < .05 : unseen(e) && unseen(a)) ? a : null;
  };
  const sweep = (x, y) => { let n = 0; for (let a; n < 6 && (a = trap(document.elementFromPoint(x, y))); n++) a.remove(); if (n) post({ shipTrap: true }); return n; };
  let swept = false, quiet = true;
  const press = (path, more) => {
    const a = path.find(n => n.tagName === 'A' && /^https?:/.test(n.href)), to = a && a.href.split('#')[0] !== location.href.split('#')[0] ? a.href : '';
    const hand = !!a || path.some(n => n.matches?.('button,input,select,summary,label,[role=button],[role=link],[role=menuitem],[role=tab],[role=option]')) || path[0]?.nodeType === 1 && getComputedStyle(path[0]).cursor === 'pointer' && !wide(path[0], .5);
    quiet = false; post({ shipPress: { to, hand, ...more } });
  };
  addEventListener('pointerover', e => { if (e.isTrusted) sweep(e.clientX, e.clientY); }, true);
  addEventListener('pointerdown', e => {
    if (!e.isTrusted) return;
    swept = !!sweep(e.clientX, e.clientY);
    const at = swept ? document.elementFromPoint(e.clientX, e.clientY) : null, path = [];
    if (at) for (let n = at; n; n = n.parentElement) path.push(n);
    press(at ? path : e.composedPath(), { menu: e.button === 2 });
  }, true);
  addEventListener('click', e => {
    if (!e.isTrusted || !swept) return;
    swept = false;
    const at = document.elementFromPoint(e.clientX, e.clientY);
    if (at && !e.composedPath().includes(at)) { e.preventDefault(); e.stopImmediatePropagation(); at.click(); }
  }, true);
  addEventListener('keydown', e => {
    if (!e.isTrusted) return;
    if (/^(Enter| )$/.test(e.key)) press(e.composedPath()); else if (!quiet) { quiet = true; post({ shipPress: null }); }
  }, true);

  // ---- Shifter's scrollbar for the page itself: a thin bar in the site's colour that floats over the page and
  // takes no room. The compositor moves it, so it stays in step however busy the page is.
  let bar, thumb, tell, rest = 0, held = null, hue = null;
  let root = document.documentElement;
  const scroller = () => document.scrollingElement ?? root;
  const own = () => { const a = getComputedStyle(root).overflowY, b = document.body ? getComputedStyle(document.body).overflowY : ''; return !/hidden|clip/.test(a + b) && scroller() === root && scroller().scrollHeight > innerHeight + 2 && innerHeight > 160; };
  const wakeBar = () => { bar.dataset.on = ''; clearTimeout(rest); rest = setTimeout(() => { if (!held && !bar.matches(':hover')) delete bar.dataset.on; }, 1100); };
  const fitBar = () => {
    if (!bar) return;
    const on = own();
    bar.hidden = !on;
    if (!on) return;
    const track = innerHeight - 8, z = Math.max(44, track * innerHeight / scroller().scrollHeight);
    thumb.style.height = `${z}px`; thumb.style.setProperty('--go', `${track - z}px`);
  };
  const dress = () => {
    if (!bar) return;
    const n = Number(told.split(',')[6]), c = n >= 0 ? [n >> 16, n >> 8 & 255, n & 255] : [255, 255, 255], dark = c[0] * .3 + c[1] * .59 + c[2] * .11 < 130;
    // The site's colour, lifted or lowered until it can be seen on this page.
    let k = hue ?? (dark ? [190, 196, 208] : [96, 104, 120]);
    if (Math.max(...k) - Math.min(...k) < 26) k = dark ? [190, 196, 208] : [96, 104, 120];
    const light = k[0] * .3 + k[1] * .59 + k[2] * .11, to = dark ? 255 : 0, m = dark ? Math.max(0, (135 - light) / 200) : Math.max(0, (light - 135) / 200);
    k = k.map(v => Math.round(v + (to - v) * m));
    bar.style.setProperty('--c', k.join(' ')); bar.style.setProperty('--h', k.map(v => Math.round(v + (255 - v) * .35)).join(' '));
  };
  const makeBar = () => {
    if (bar || !document.body) return;
    root ??= document.documentElement; // it may not have been there yet when this script began
    bar = document.createElement('ship-scroll');
    const s = bar.attachShadow({ mode: 'closed' }), look = new CSSStyleSheet();
    look.replaceSync(`:host{all:initial;position:fixed!important;right:0;top:4px;bottom:4px;width:14px;z-index:2147483646;opacity:0;transition:opacity .35s;touch-action:none;contain:layout style}
:host([hidden]){display:none!important}:host([data-on]),:host(:hover){opacity:1}@media print{:host{display:none!important}}
i{position:absolute;right:3px;top:0;width:4px;border-radius:4px;background:linear-gradient(180deg,rgb(var(--h)),rgb(var(--c)));box-shadow:0 0 0 1px rgb(0 0 0/.14);transition:width .22s cubic-bezier(.2,.85,.2,1),box-shadow .22s;animation:go linear both;animation-timeline:scroll(root block)}
:host(:hover) i,:host([data-held]) i{width:8px}
@keyframes go{to{transform:translateY(var(--go))}}
b{position:absolute;right:22px;top:50%;transform:translateY(-50%);padding:4px 9px;border-radius:10px;font:500 12px "Segoe UI Variable Text","Segoe UI",sans-serif;font-variant-numeric:tabular-nums;color:#fff;background:rgb(20 21 26/.9);opacity:0;transition:opacity .15s;pointer-events:none}
:host([data-held]) b{opacity:1}`);
    s.adoptedStyleSheets = [look];
    thumb = document.createElement('i'); tell = document.createElement('b'); thumb.append(tell); s.append(thumb);
    const share = () => { tell.textContent = `${Math.round(100 * scrollY / Math.max(1, scroller().scrollHeight - innerHeight))}%`; };
    bar.addEventListener('pointerdown', e => {
      if (e.button) return;
      e.preventDefault(); e.stopPropagation();
      const r = thumb.getBoundingClientRect(), on = e.clientY >= r.top && e.clientY <= r.bottom;
      held = { off: on ? e.clientY - r.top : r.height / 2 };
      bar.setPointerCapture(e.pointerId); bar.dataset.held = ''; pull(e);
    });
    const pull = e => { if (!held) return; const t = innerHeight - 8, z = thumb.offsetHeight; scrollTo({ top: Math.min(1, Math.max(0, (e.clientY - 4 - held.off) / Math.max(1, t - z))) * (scroller().scrollHeight - innerHeight), behavior: 'instant' }); share(); };
    bar.addEventListener('pointermove', pull);
    for (const k of ['pointerup', 'pointercancel']) bar.addEventListener(k, () => { held = null; delete bar.dataset.held; wakeBar(); });
    for (const k of ['click', 'mousedown', 'mouseup']) bar.addEventListener(k, e => e.stopPropagation());
    root.append(bar);
    add('@media screen{html{scrollbar-width:none!important}}');
    const size = new ResizeObserver(fitBar); size.observe(root); size.observe(document.body);
    fitBar(); dress(); wakeBar();
  };
  addEventListener('scroll', e => { if (e.target !== document) return; makeBar(); if (bar) { if (!bar.isConnected) root.append(bar); wakeBar(); } }, { capture: true, passive: true });
  addEventListener('resize', fitBar);
  addEventListener('load', makeBar);
  Object.defineProperty(window, '__shipBar', { value: (...c) => { if (c.length === 3 && c.every(Number.isFinite)) { hue = c; makeBar(); dress(); } } });
  // Only what the page added since the last look is read, and only when the page has nothing better to do.
  let fresh = [];
  const scan = () => {
    timer = 0;
    edgeSoon();
    const shipClasses = [], shipIds = [], all = !fresh || fresh.length > 400, from = all ? [document] : fresh.filter(e => e.isConnected);
    fresh = [];
    for (const top of from) for (const e of [...(top === document ? [] : [top]), ...top.querySelectorAll('[class],[id]')]) {
      if (e.id && !seen.has('#' + e.id)) { seen.add('#' + e.id); shipIds.push(e.id); }
      for (const c of e.classList) if (!seen.has(c)) { seen.add(c); shipClasses.push(c); }
    }
    if (shipClasses.length || shipIds.length) post({ shipClasses, shipIds });
  };
  addEventListener('DOMContentLoaded', () => {
    fresh = null; scan();
    new MutationObserver(l => {
      if (fresh && fresh.length <= 400) for (const m of l) for (const e of m.addedNodes) if (e.nodeType === 1) fresh.push(e);
      if (fresh?.length) timer ||= setTimeout(() => requestIdleCallback(scan, { timeout: 1500 }), 700);
    }).observe(document.documentElement, { childList: true, subtree: true });
    const looks = new MutationObserver(() => { edgeSoon(60); setTimeout(edge, 450); });
    for (const e of [document.documentElement, document.body]) looks.observe(e, { attributes: true });
  });
})();
