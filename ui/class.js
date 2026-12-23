// The live classroom of Hocmai: a quieter board, a chat that steps aside, and what is on the board kept for later.
// It never answers a question, never touches a quiz and hides itself while one is open.
(() => {
  if (location.hostname !== 'lophoc.hocmai.vn' || window.top !== window) return;
  const KEY = 'ship-class', cfg = Object.assign({ chat: true, width: 0, night: false, calm: true }, (() => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } })());
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* a full or closed store only forgets */ } };
  const D = {
    chat: 'M5 5.500h14a1.500 1.500 0 0 1 1.500 1.500v8.500A1.500 1.500 0 0 1 19 17h-7l-4.500 3.500V17H5a1.500 1.500 0 0 1-1.500-1.500V7A1.500 1.500 0 0 1 5 5.500z', zoom: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.500 15.500 20 20M10.500 7.800v5.400M7.800 10.500h5.400',
    night: 'M19.500 14A8 8 0 0 1 10 4.500a8 8 0 1 0 9.500 9.500z', shot: 'M4 8V5.500A1.500 1.500 0 0 1 5.500 4H8M16 4h2.500A1.500 1.500 0 0 1 20 5.500V8M20 16v2.500a1.500 1.500 0 0 1-1.500 1.500H16M8 20H5.500A1.500 1.500 0 0 1 4 18.500V16M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    ask: 'M12 4l1.700 4.800L18.500 10.500l-4.800 1.700L12 17l-1.700-4.800L5.500 10.500l4.800-1.700zM18.500 16v4M16.500 18h4', note: 'M6 4h8.500L19 8.500V20H6zM9 11.500h7M9 15h5', back: 'M5 12a7 7 0 1 0 2.300-5.200M5 4.500V8h3.500', pip: 'M4 5.500h16v13H4zM12.500 12h5v4h-5z', calm: 'M3.500 12s3-5.500 8.500-5.500 8.500 5.500 8.500 5.500-3 5.500-8.500 5.500S3.500 12 3.500 12zM12 9.700a2.300 2.300 0 1 0 0 4.600 2.300 2.300 0 0 0 0-4.600z',
  };
  const $ = q => document.querySelector(q), svg = d => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); return s; };
  const el = (n, o, ...k) => { const e = Object.assign(document.createElement(n), o); e.append(...k); return e; };
  let media, player, column, host, bar, unread, grip, pane, field, saying, z = 1, px = 0, py = 0, rest = 0, seen = 0, looks = 0;

  const css = `
.ship-side{transition:width .32s cubic-bezier(.2,.8,.2,1),margin .32s cubic-bezier(.2,.8,.2,1),opacity .2s!important}
@media (min-width:1024px){.ship-side.ship-wide{width:var(--ship-w)!important}.ship-side.ship-off{width:0!important;margin-left:calc(var(--ship-gap,0px)*-1)!important;border-width:0!important}}
@media (max-width:1023.9px){.ship-side.ship-off{display:none!important}}
.ship-off{opacity:0!important;visibility:hidden!important;pointer-events:none!important}
.ship-board{overflow:hidden!important}.ship-calm .ship-hud{opacity:0!important;pointer-events:none!important}.ship-hud{transition:opacity .3s!important}
@media (prefers-reduced-motion:reduce){.ship-side,.ship-hud{transition:none!important}}`;
  const look = `
:host{all:initial}*{box-sizing:border-box}
.b{position:fixed;display:flex;gap:2px;padding:4px;border-radius:17px;background:rgba(255,255,255,.9);backdrop-filter:blur(18px);box-shadow:0 0 0 1px rgba(20,40,70,.08),0 8px 26px rgba(20,40,70,.18);transition:opacity .22s,translate .3s cubic-bezier(.2,.8,.2,1);font:500 12.5px/1.35 "Segoe UI",system-ui,sans-serif;color:#22304a}
.b.away{opacity:0;translate:0 -8px;pointer-events:none}.b.away:focus-within{opacity:1;translate:none;pointer-events:auto}
button{all:unset;box-sizing:border-box;position:relative;display:grid;place-items:center;min-width:34px;height:34px;border-radius:13px;cursor:pointer;transition:background .15s,scale .15s}button:hover{background:rgba(30,70,130,.09)}button:active{scale:.93}button:focus-visible{box-shadow:0 0 0 2px #2f74d0}button[aria-pressed=true]{color:#1f66c7;background:rgba(47,116,208,.13)}
svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.n{position:absolute;right:1px;top:1px;min-width:15px;height:15px;padding:0 4px;border-radius:8px;background:#2f74d0;color:#fff;font-size:10px;line-height:15px;text-align:center}.n:empty{display:none}
.tip{position:absolute;right:0;top:calc(100% + 7px);width:max-content;max-width:260px;padding:5px 10px;border-radius:10px;background:#22304a;color:#fff;opacity:0;transition:opacity .15s;pointer-events:none}.tip.on{opacity:1}
.pan{position:fixed;cursor:grab;touch-action:none}.pan:active{cursor:grabbing}.pan[hidden]{display:none}
.g{position:fixed;width:12px;cursor:col-resize;touch-action:none}.g::after{content:"";position:absolute;left:4px;top:50%;height:44px;width:4px;translate:0 -50%;border-radius:2px;background:rgba(60,90,130,.35);opacity:0;transition:opacity .15s}.g:hover::after,.g:focus-visible::after,.g.on::after{opacity:1}.g:focus{outline:0}.g[hidden]{display:none}
form{position:fixed;display:flex;gap:6px;padding:6px;border-radius:17px;background:rgba(255,255,255,.96);box-shadow:0 0 0 1px rgba(20,40,70,.08),0 10px 30px rgba(20,40,70,.2);font:13.5px "Segoe UI",system-ui,sans-serif;color:#22304a}form[hidden]{display:none}
input{all:unset;width:250px;height:34px;padding:0 12px;border-radius:12px;background:rgba(30,70,130,.07);color:inherit}form button{padding:0 14px;background:#2f74d0;color:#fff;font-weight:600}form button:hover{background:#2866b9}
@media (prefers-color-scheme:dark){.b,form{background:rgba(32,38,50,.92);color:#e6ecf6;box-shadow:0 0 0 1px rgba(255,255,255,.08),0 8px 26px rgba(0,0,0,.4)}button:hover{background:rgba(255,255,255,.1)}button[aria-pressed=true]{color:#8dbcff;background:rgba(120,170,255,.18)}input{background:rgba(255,255,255,.08)}.tip{background:#e6ecf6;color:#1b2230}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}`;

  /** Side by side, or the chat below the board as in a narrow window. */
  const beside = () => innerWidth >= 1024, box = () => player.getBoundingClientRect(), video = () => media?.tagName === 'VIDEO' ? media : null;
  const quiz = () => [...document.querySelectorAll('[role=dialog],[aria-modal=true]')].some(d => d.getClientRects().length);
  const count = () => +(/(\d+)\s+tin\s/.exec(column?.textContent ?? '')?.[1] ?? 0);
  let hush = 0;
  const say = t => { saying.textContent = t; saying.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => saying.classList.remove('on'), 1700); };
  const B = {};
  const add = (k, name, key, run) => { const t = key ? `${name} (${key})` : name; B[k] = el('button', { onclick: run, onpointerenter: () => say(t), onpointerleave: () => saying.classList.remove('on') }, svg(D[k])); B[k].setAttribute('aria-label', t); bar.append(B[k]); };

  function apply() {
    if (!column || !player) return;
    column.classList.add('ship-side'); column.classList.toggle('ship-off', !cfg.chat); column.classList.toggle('ship-wide', !!cfg.width && cfg.chat);
    column.style.setProperty('--ship-w', `${cfg.width}px`);
    column.style.setProperty('--ship-gap', getComputedStyle(column.parentElement).columnGap.replace('normal', '0px'));
    if (!cfg.chat) seen ||= count(); else seen = 0;
    media.style.filter = cfg.night ? 'invert(.92) hue-rotate(180deg)' : '';
    media.style.transform = z > 1 ? `translate(${px}px,${py}px) scale(${z})` : ''; media.style.transformOrigin = '0 0';
    for (const [k, on] of [['chat', cfg.chat], ['night', cfg.night], ['calm', cfg.calm], ['zoom', z > 1]]) B[k].setAttribute('aria-pressed', on);
    for (const k of ['pip', 'back']) B[k].style.display = video() && (k === 'pip' || (video().seekable.length && video().seekable.end(0) - video().seekable.start(0) > 15)) ? '' : 'none';
    place();
  }
  function place() {
    if (!player?.isConnected) return;
    const r = box(), busy = quiz(), gone = busy || r.width < 200;
    host.style.display = gone ? 'none' : '';
    if (gone) return;
    bar.style.top = `${Math.max(8, r.top + 10)}px`; bar.style.right = `${Math.max(8, innerWidth - r.right + 10)}px`;
    field.style.top = `${Math.max(8, r.top + 60)}px`; field.style.right = bar.style.right;
    pane.hidden = z === 1; Object.assign(pane.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
    const c = column.getBoundingClientRect();
    grip.hidden = !cfg.chat || !beside() || r.width >= innerWidth - 4; Object.assign(grip.style, { left: `${c.left - 12}px`, top: `${c.top}px`, height: `${c.height}px` });
  }
  const settle = () => { const t = performance.now(), f = () => { place(); if (performance.now() - t < 420) requestAnimationFrame(f); }; f(); };
  const chat = () => { cfg.chat = !cfg.chat; seen = 0; unread.textContent = ''; keep(); apply(); settle(); };
  /** The board grows around a point and never leaves its frame. */
  function zoom(to, x, y) {
    const r = box(), cx = x === undefined ? r.width / 2 : x - r.left, cy = y === undefined ? r.height / 2 : y - r.top, n = Math.min(4, Math.max(1, to));
    px = cx - (cx - px) * n / z; py = cy - (cy - py) * n / z; z = n < 1.02 ? 1 : n;
    hold(r); apply();
  }
  const hold = r => { px = Math.min(0, Math.max(r.width * (1 - z), px)); py = Math.min(0, Math.max(r.height * (1 - z), py)); };
  /** Shifter itself takes the picture: a page may not read a video of another site. The tools step out of it first. */
  function tell(what, text) {
    const r = box(), all = document.documentElement;
    host.style.visibility = 'hidden'; all.classList.add('ship-calm');
    setTimeout(() => {
      chrome.webview.postMessage({ shipClass: what, text, box: [r.left + scrollX, r.top + scrollY, r.width, r.height].map(Math.round) });
      setTimeout(() => { host.style.visibility = ''; wake(); }, what === 'note' ? 0 : 700);
    }, 330);
  }
  function wake() {
    bar.classList.remove('away'); document.documentElement.classList.remove('ship-calm'); clearTimeout(rest);
    rest = setTimeout(() => { if (!field.hidden || bar.matches(':hover')) return wake(); bar.classList.add('away'); document.documentElement.classList.toggle('ship-calm', cfg.calm); }, 2600);
  }
  const jot = on => { field.hidden = !on; if (on) { place(); field.firstChild.value = ''; field.firstChild.focus(); } };

  function make() {
    document.head.append(el('style', { textContent: css }));
    host = el('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:10001';
    const root = host.attachShadow({ mode: 'closed' });
    bar = el('div', { className: 'b away' }); bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', tr('Classroom tools'));
    saying = el('span', { className: 'tip' }); unread = el('span', { className: 'n' });
    add('chat', tr('Show or hide the chat'), 'Alt+C', chat); B.chat.append(unread);
    add('zoom', tr('Zoom the board, drag to move'), 'Alt+Z', () => zoom(z === 1 ? 1.5 : z < 2 ? 2 : 1));
    add('night', tr('Dark board'), 'Alt+N', () => { cfg.night = !cfg.night; keep(); apply(); });
    add('calm', tr('Hide the labels on the board while the mouse rests'), '', () => { cfg.calm = !cfg.calm; keep(); apply(); });
    add('shot', tr('Take a picture of the board'), 'Alt+S', () => tell('shot'));
    add('ask', tr('Ask AI to explain the board'), 'Alt+A', () => tell('ask'));
    add('note', tr('Write a note with the time'), 'Alt+G', () => jot(field.hidden));
    add('back', tr('Back 10 seconds'), '', () => { const v = video(); if (v) v.currentTime = Math.max(v.seekable.start(0), v.currentTime - 10); });
    add('pip', tr('Picture in picture'), '', () => { document.pictureInPictureElement ? document.exitPictureInPicture() : video()?.requestPictureInPicture().catch(() => {}); });
    bar.append(saying);
    field = el('form', { hidden: true, onsubmit: e => { e.preventDefault(); const t = field.firstChild.value.trim(); jot(false); if (t) { tell('note', t.slice(0, 2000)); } } }, el('input', { placeholder: tr('What should you remember?'), onkeydown: e => { e.stopPropagation(); if (e.key === 'Escape') jot(false); } }), el('button', { textContent: tr('Save') }));
    field.firstChild.setAttribute('aria-label', tr('What should you remember?'));
    pane = el('div', { className: 'pan', hidden: true, onpointerdown: e => { pane.setPointerCapture(e.pointerId); const [x, y, a, b] = [e.clientX, e.clientY, px, py]; pane.onpointermove = m => { px = a + m.clientX - x; py = b + m.clientY - y; hold(box()); media.style.transform = `translate(${px}px,${py}px) scale(${z})`; }; pane.onlostpointercapture = () => { pane.onpointermove = null; }; }, ondblclick: () => zoom(1) });
    grip = el('div', { className: 'g', tabIndex: 0, onpointerdown: e => {
      grip.setPointerCapture(e.pointerId); grip.classList.add('on'); const x = e.clientX, w = column.getBoundingClientRect().width; column.style.transition = 'none';
      grip.onpointermove = m => { cfg.width = wide(w + x - m.clientX); apply(); }; grip.onlostpointercapture = () => { grip.onpointermove = null; grip.classList.remove('on'); column.style.transition = ''; keep(); };
    }, ondblclick: () => { cfg.width = 0; keep(); apply(); settle(); }, onkeydown: e => { const d = { ArrowLeft: 20, ArrowRight: -20 }[e.key]; if (d) { e.preventDefault(); cfg.width = wide(column.getBoundingClientRect().width + d); keep(); apply(); settle(); } } });
    grip.setAttribute('role', 'separator'); grip.setAttribute('aria-orientation', 'vertical'); grip.setAttribute('aria-label', tr('Drag to resize the chat'));
    root.append(el('style', { textContent: look }), pane, grip, bar, field);
    document.body.append(host);
    addEventListener('pointermove', e => { if (!player?.isConnected) return; const r = box(); if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) wake(); }, { passive: true });
    addEventListener('wheel', e => { if (!e.ctrlKey || !player?.isConnected || quiz()) return; const r = box(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return; e.preventDefault(); e.stopPropagation(); zoom(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15), e.clientX, e.clientY); }, { capture: true, passive: false });
    addEventListener('keydown', e => { if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || !e.isTrusted || !player?.isConnected || quiz()) return; const k = { KeyC: 'chat', KeyZ: 'zoom', KeyN: 'night', KeyS: 'shot', KeyA: 'ask', KeyG: 'note' }[e.code]; if (k) { e.preventDefault(); e.stopPropagation(); if (k !== 'shot' && k !== 'ask') wake(); B[k].click(); } }, true);
    addEventListener('resize', () => { if (z > 1) hold(box()); apply(); });
    addEventListener('scroll', place, { capture: true, passive: true });
  }
  const wide = w => Math.round(Math.min(Math.max(260, w), 720, innerWidth * .55));

  // The site builds the room itself, some time after the page opened, and may build it again.
  setInterval(() => {
    const m = /\/room\//.test(location.pathname) ? $('[data-lesson-media]') : null;
    if (!m) { if (host) host.style.display = 'none'; return; }
    if (m !== media || !column?.isConnected) {
      const side = [...document.querySelectorAll('div.shrink-0')].find(d => d.className.includes('lg:w-[380px]')) ?? $('[aria-label="N\u1ed9i dung tin nh\u1eafn"]')?.closest('.shrink-0');
      if (!side) return;
      if (!host) make();
      media = m; column = side; player = m.closest('[class*="__viewport"]') ?? m.parentElement; player.classList.add('ship-board'); z = 1; px = py = 0;
      apply(); wake();
    }
    for (const e of player.parentElement.querySelectorAll('[data-video-audio-controls],.tracking-widest.z-10')) e.classList.add('ship-hud');
    if (++looks % 2) { place(); if (!cfg.chat) { const n = count(); if (n < seen) seen = n; unread.textContent = n > seen ? Math.min(99, n - seen) : ''; } }
  }, 900);
})();
