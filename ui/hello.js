// First run: a small Shifter hangs in the sky as a window frame. Every choice shapes it, and at the end it grows into the real one.
import { tr, LOCALE } from './words.js';
import { h, set, save, info, S, cur, icon, mark, wear, render, post, TINTS, MODES, go, closeTab, uid, accent, dark, size, lite, shape, pressed, pace } from './app.js';
import { langs } from './settings.js';
import { sky } from './sky.js';
import { moveView, restart } from './move.js';

const LOOKS = [['light', tr('Light'), .12], ['dark', tr('Dark'), .5], ['oled', 'OLED', .88]];
const SPACES = { web: [tr('Main'), 'home', 'sea'], lab: [tr('AI Lab'), 'lab', 'iris'], study: [tr('Study'), 'cap', 'leaf'], cinema: [tr('Cinema'), 'play', 'coral'] };
const TABS = [['home', tr('Home#tab'), 'home'], ['music', tr('Music'), 'play'], ['map', tr('Maps'), 'globe'], ['note', tr('Notes'), 'edit']];
let step = 0;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const later = {}; // what has to be brought over with a restart, once the user is done here

/** The small Shifter. Its page area is a real hole, so the sky behind is what its home page shows. */
function model(root, picks, tick) {
  let open = ['home'], found = '', view = picks.has('web') ? 'web' : [...picks][0], thin = false, moved = false;
  const TOP = 42, ROW = 38, FIRST = 64;
  const frame = h('div', { class: 'mframe' }), fill = h('div', { class: 'mfill' }), name = h('b'), tabs = h('div', { class: 'mtabs' }), spaces = h('div', { class: 'mspaces' }), page = h('div', { class: 'mpage' });
  const field = h('input', { placeholder: tr('Search or enter an address'), 'aria-label': tr('Address bar to try'), spellcheck: false, autocomplete: 'off' });
  const el = h('div', { class: 'mini' }, frame, fill, h('div', { class: 'mhead' }, mark(), name), tabs, spaces, h('label', { class: 'mbar' }, icon('search'), field), page);
  /** The page with a tongue around the open tab, as the real window draws it. The same steps every time, so one outline can glide into another. */
  const shape = () => {
    const W = el.clientWidth, H = el.clientHeight, x = thin ? 54 : 158, r = 14, f = 10, e = 8, y = FIRST + ROW * Math.max(0, TABS.filter(t => t[0] === open[0] || !open.includes(t[0])).findIndex(t => t[0] === open[0]));
    const line = `M${x + r} ${TOP}H${W - e - r}a${r} ${r} 0 0 1 ${r} ${r}V${H - e - r}a${r} ${r} 0 0 1 ${-r} ${r}H${x + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + 34 + f}a${f} ${f} 0 0 0 ${-f} ${-f}H${e + r}a${r} ${r} 0 0 1 ${-r} ${-r}V${y + r}a${r} ${r} 0 0 1 ${r} ${-r}H${x - f}a${f} ${f} 0 0 0 ${f} ${-f}V${TOP + r}a${r} ${r} 0 0 1 ${r} ${-r}z`;
    frame.style.clipPath = `path(evenodd,"M0 0H${W}V${H}H0z${line}")`; fill.style.clipPath = `path("${line}")`;
    el.style.setProperty('--x', `${x}px`);
  };
  const many = (n, c) => Array.from({ length: n }, (_, i) => h('i', { class: c, style: `--n:${i}` }));
  const HOME = {
    web: () => [h('b', { class: 'num' }, new Date().toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })), h('span', { class: 'mfind' }, icon('search'), tr('Search or enter an address')), h('div', { class: 'mtiles' }, many(5))],
    lab: () => [h('div', { class: 'cell tall' }, h('b', {}, tr('Ask AI')), many(4, 'ln'), h('i', { class: 'askx' })), h('div', { class: 'cell' }, h('b', {}, tr('Notes')), many(3, 'ln')), h('div', { class: 'cell' }, h('b', {}, 'Workflow'), h('div', { class: 'chain' }, many(3)))],
    study: () => [h('div', { class: 'cell tall core' }, h('div', { class: 'mdial' }, h('b', { class: 'num' }, '25:00'))), h('div', { class: 'cell' }, h('b', {}, tr('Exam dates')), h('b', { class: 'num bigx' }, '42')), h('div', { class: 'cell' }, h('b', {}, tr('Flashcards')), h('div', { class: 'cardsx' }, many(3)))],
    cinema: () => [h('div', { class: 'film' }, icon('play')), many(4, 'thumb')],
  };
  const paper = k => h('div', { class: `paper p-${k}${k === 'home' ? ` m-${view}` : ''}` }, k === 'home' ? HOME[view]() : k === 'music' ? [h('i', { class: 'disc' }), h('div', { class: 'waves' }, many(18)), found ? h('span', {}, `YouTube: ${found}`) : null] : many(k === 'map' ? 5 : 6));
  const paint = () => {
    const w = SPACES[view], own = S.ws.find(x => x.mode === view), twin = TABS.find(t => t[0] === open[1]);
    el.dataset.page = open.length > 1 ? 'pair' : open[0] === 'home' ? view : open[0];
    page.replaceChildren(...open.map(paper));
    name.textContent = own?.name ?? w[0];
    tabs.replaceChildren(...TABS.filter(t => t[0] === open[0] || !open.includes(t[0])).map(([k, n, i]) => { const on = k === open[0], b = h('button', { class: 'ttab', title: n, 'aria-pressed': on, onclick: () => { if (moved) return; open = [k]; paint(); } }, icon(i), on && twin ? icon(twin[2]) : null, h('span', {}, n)); b.onpointerdown = d => drag(d, k, b); return b; }));
    const had = new Set([...spaces.children].map(b => b.dataset.k));
    spaces.replaceChildren(...Object.keys(MODES).filter(k => picks.has(k)).map(k => h('button', { 'data-k': k, class: had.size && !had.has(k) ? 'born' : '', title: MODES[k][0], 'aria-label': MODES[k][0], 'aria-pressed': k === view, onclick: () => show(k) }, icon(SPACES[k][1]))));
    shape();
  };
  /** Shows the home page of one kind of workspace. */
  const show = k => { view = picks.has(k) ? k : [...picks][0]; open = ['home']; paint(); };
  const drag = (d, k, b) => {
    moved = false; let ghost;
    b.setPointerCapture(d.pointerId);
    b.onpointermove = m => {
      if (!ghost) { if (Math.hypot(m.clientX - d.clientX, m.clientY - d.clientY) < 6) return; moved = true; ghost = b.cloneNode(true); ghost.classList.add('tghost'); ghost.style.width = `${b.offsetWidth}px`; root.append(ghost); b.style.opacity = .35; }
      ghost.style.left = `${m.clientX - 20}px`; ghost.style.top = `${m.clientY - 16}px`;
      const r = page.getBoundingClientRect(), hit = m.clientX > r.x && m.clientX < r.right && m.clientY > r.y && m.clientY < r.bottom && !open.includes(k);
      page.dataset.drop = hit ? m.clientX < r.x + r.width / 2 ? 'l' : 'r' : '';
    };
    b.onpointerup = b.onpointercancel = u => {
      b.onpointermove = null; ghost?.remove(); b.style.opacity = '';
      const at = u.type === 'pointerup' && page.dataset.drop; page.dataset.drop = '';
      if (at) { open = at === 'l' ? [k, open[0]] : [open[0], k]; paint(); tick('split'); }
    };
  };
  field.oninput = () => { const m = /^yt\s+(\S.*)/i.exec(field.value); if (m) { found = m[1]; open = ['music']; paint(); if (m[1].length > 2) tick('find'); } };
  const fold = () => { thin = !thin; el.classList.toggle('thin', thin); shape(); tick('fold'); };
  const eye = new ResizeObserver(shape); eye.observe(el);
  paint();
  return { el, paint, show, fold, field, stop: () => eye.disconnect(), reset: () => { open = ['home']; field.value = ''; if (thin) fold(); paint(); } };
}

export function helloPage(e, p) {
  const fresh = !set.hello, picks = new Set(S.ws.map(w => w.mode)), canvas = h('canvas');
  let v = LOOKS.find(l => l[0] === (set.theme === 'auto' ? dark() ? 'dark' : 'light' : set.theme))?.[2] ?? .12;
  const root = h('div', { class: 'hi' }, canvas), stopSky = sky(canvas, 'day'), done = new Set();
  let tasks = () => {};
  const mini = model(root, picks, k => { if (STEPS[step][0] !== 'play' || done.has(k)) return; done.add(k); tasks(); });
  const light = () => { v < .5 ? stopSky.turn('day', 'dusk', v < .2 ? 0 : (v - .2) / .3) : stopSky.turn('dusk', 'night', Math.min(1, (v - .5) / .28)); root.style.setProperty('--night', Math.max(0, (v - .72) / .28)); };

  // ---------------------------------------------------------------- the sun
  const sunStep = () => {
    const bite = shape('circle', { cy: 28, r: 30, fill: '#000' }), body = shape('svg', { viewBox: '0 0 76 76', 'aria-hidden': 'true' }, shape('mask', { id: 'bite' }, shape('rect', { width: 76, height: 76, fill: '#fff' }), bite), shape('circle', { cx: 38, cy: 38, r: 32, mask: 'url(#bite)' }));
    const sun = h('div', { class: 'sun', role: 'slider', tabIndex: 0, 'aria-label': tr('Light or dark'), 'aria-valuemin': 0, 'aria-valuemax': 2 }, body);
    const path = shape('svg', { class: 'arc', viewBox: '0 0 600 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, shape('path', { d: 'M0 100C150 -30 450 -30 600 100' }));
    const stops = h('div', { class: 'stops', role: 'group' }, LOOKS.map(([, n, x]) => h('button', { onclick: () => slide(x) }, n)));
    const day = h('div', { class: 'sunway' }, path, sun);
    let turn = 0; // the newest movement of the sun; an older one stops
    /** Puts the sun where `v` says. `pick`: the hour under it becomes the theme. */
    const put = (pick = true) => {
      const t = v, u = 1 - t, x = 450 * u * u * t + 1350 * u * t * t + 600 * t ** 3, y = 100 * (u ** 3 + t ** 3) - 90 * u * t, k = Math.min(1, Math.max(0, (v - .3) / .25));
      sun.style.left = `${x / 6}%`; sun.style.top = `${y}%`;
      bite.setAttribute('cx', 100 - 48 * k); body.style.fill = `color-mix(in srgb,#eef2ff ${k * 100}%,#ffd23f)`;
      const n = v < .33 ? 0 : v < .7 ? 1 : 2;
      [...stops.children].forEach((b, i) => b.setAttribute('aria-pressed', i === n)); sun.setAttribute('aria-valuenow', n); sun.setAttribute('aria-valuetext', LOOKS[n][1]);
      light();
      if (pick && set.theme !== LOOKS[n][0]) { set.theme = LOOKS[n][0]; save('settings'); render(); dye(); }
    };
    const slide = (to, pick) => {
      const from = v, t0 = performance.now(), ms = pace(700), own = ++turn;
      const f = now => {
        if (own !== turn) return;
        const x = ms && day.isConnected ? Math.min(1, Math.max(0, (now - t0) / ms)) : 1; // leaving the step early still lands on the choice
        v = from + (to - from) * (1 - (1 - x) ** 3); put(pick);
        if (x < 1) requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    };
    sun.onpointerdown = d => {
      const at = m => { const r = day.getBoundingClientRect(); return (m.clientX - r.x) / r.width; }, off = v - at(d); // held where it was caught
      turn++; sun.setPointerCapture(d.pointerId); sun.classList.add('held');
      sun.onpointermove = m => { v = Math.min(.98, Math.max(.02, at(m) + off)); put(); };
      sun.onpointerup = sun.onpointercancel = () => { sun.onpointermove = null; sun.classList.remove('held'); };
    };
    sun.onkeydown = k => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[k.key]; if (!d) return; k.preventDefault(); const n = LOOKS.findIndex(l => l[0] === set.theme); slide(LOOKS[Math.min(2, Math.max(0, (n < 0 ? 0 : n) + d))][2]); };
    const w = S.ws.find(x => x.id === S.cur), dots = h('div', { class: 'dots big' });
    const dye = () => dots.replaceChildren(...Object.entries(TINTS).map(([k, t]) => h('button', { title: t[0], 'aria-label': tr('{0} colour', t[0]), style: `--c:${accent(k)}`, 'aria-pressed': w.tint === k, onclick: () => { w.tint = k; set.oneTint = ''; save(); save('settings'); render(); dye(); mini.paint(); } })));
    dye(); put(false);
    return [day, h('h1', {}, tr('Drag the sun to the hour you like')), h('p', {}, tr('Light by day, dark by evening, pure black at night for OLED screens.')), h('div', { class: 'under' }, stops, h('button', { class: 'btn', onclick: () => { set.theme = 'auto'; save('settings'); render(); dye(); slide(dark() ? .5 : .12, false); } }, tr('Follow Windows'))), h('p', {}, tr('Your colour')), dots];
  };

  // ---------------------------------------------------------------- what it is for
  const useStep = () => [h('h1', {}, tr('What will you use Shifter for?')), h('p', {}, tr('Each one becomes its own space at the bottom of the sidebar.')),
    h('div', { class: 'uses', role: 'group' }, Object.entries(MODES).map(([k, [n, i, s]]) => h('button', { class: 'use', 'aria-pressed': picks.has(k), onclick: b => { if (!picks.has(k)) picks.add(k); else if (picks.size > 1) picks.delete(k); b.currentTarget.setAttribute('aria-pressed', picks.has(k)); mini.show(k); } }, icon(i), h('span', {}, h('b', {}, n), h('small', {}, s)), h('span', { class: 'yes' }, icon('check')))))];

  // ---------------------------------------------------------------- playing with it
  const playStep = () => {
    const TASKS = [['split', tr('Drag the Music tab onto the page'), tr('Two pages sit side by side, up to four')], ['find', tr('Type yt lofi in the bar above'), tr('yt searches YouTube, gh searches GitHub')], ['fold', tr('Press Ctrl+B'), tr('The sidebar folds away, press again to bring it back')]], list = h('ul', { class: 'tasks2' });
    tasks = () => { const next = TASKS.find(t => !done.has(t[0]))?.[0]; list.replaceChildren(...TASKS.map(([k, t, s]) => h('li', { class: `${done.has(k) ? 'ok' : ''}${k === next ? ' cur' : ''}` }, h('span', { class: 'yes' }, icon('check')), h('div', {}, h('b', {}, t), h('small', {}, s))))); };
    tasks();
    return [h('h1', {}, tr('Play with it')), h('p', {}, tr('This window really works: click it, drag it.')), list];
  };

  // ---------------------------------------------------------------- the way through
  const STEPS = [
    ['hi', () => [h('div', { class: 'crest' }, mark()), h('h1', { class: 'huge' }, tr('Hello, this is Shifter')), h('p', {}, tr('Build your own browser in a minute.')), h('div', { class: 'under' }, langs('stops'))]],
    ['tint', sunStep], ['uses', useStep], ['play', playStep],
    ['data', () => [h('h1', {}, tr('Bring your things along')), h('p', {}, tr('Everything stays on this computer.')), h('div', { class: 'sheet2' }, moveView(later))]],
    ['done', () => {
      const [cores, ram] = info.weak ?? [], say = h('small'), tell = () => { say.textContent = `${cores ? tr('This computer has {0} threads and {1} of RAM. ', cores, size(ram)) : ''}${lite() ? tr('Shifter runs light: fewer effects, and background tabs sleep early.') : tr('Shifter runs with every effect.')}`; };
      tell();
      const pick = h('div', { class: 'seg', role: 'group' }, [['', tr('Automatic')], ['lite', tr('Light#perf')], ['full', tr('Full')]].map(([k, n]) => h('button', { 'aria-pressed': (set.perf ?? '') === k, onclick: b => { set.perf = k; save('settings'); pressed(b); wear(); tell(); } }, n)));
      return [h('h1', {}, tr('Your window is ready')), later.from || later.csv ? h('p', {}, tr('Cookies and passwords come over as you enter. Shifter restarts once by itself.')) : null, h('div', { class: 'sheet2' }, h('div', { class: 'opt' }, h('div', {}, tr('Performance'), say), pick)), h('p', {}, tr('Lab, bookmarks, history, downloads and settings are behind the Shifter icon in the top left corner.'))];
    }],
  ];
  /** Makes one workspace per chosen use. Existing workspaces and their tabs are never removed. */
  function finish() {
    const have = new Set(S.ws.map(w => w.mode)), look = SPACES;
    if (fresh && S.ws.length === 1 && !picks.has(S.ws[0].mode)) { const k = [...picks][0], w = S.ws[0]; w.mode = k; [w.name, w.icon] = look[k]; have.add(k); }
    for (const k of picks) if (!have.has(k)) S.ws.push({ id: uid(), mode: k, name: look[k][0], icon: look[k][1], tint: look[k][2] });
    if (fresh) set.packs = ['youtube', ...[...picks].filter(k => k !== 'web')];
    set.hello = 2; step = 0; save('settings'); save();
  }
  const leave = () => {
    finish();
    const m = mini.el, r = m.getBoundingClientRect(), quick = set.motion === 'off' || calm.matches, seen = r.width > 0 && root.dataset.step !== 'hi';
    root.classList.add('gone');
    // The light moves on to what the home page has, so the sky does not jump there.
    const from = v, to = dark() ? .8 : .12, t0 = performance.now(), dusk = now => { const x = Math.min(1, (now - t0) / 600); v = from + (to - from) * x; light(); if (x < 1 && root.isConnected) requestAnimationFrame(dusk); };
    if (!quick && set.theme !== 'oled') requestAnimationFrame(dusk);
    // The small window grows until its edges are the edges of the real one.
    if (seen && !quick) {
      mini.show(S.ws.find(w => w.id === S.cur).mode);
      m.animate({ transform: ['none', `translate(${innerWidth / 2 - r.x - r.width / 2}px,${innerHeight / 2 - r.y - r.height / 2}px) scale(${innerWidth / r.width},${innerHeight / r.height})`] }, { duration: 760, easing: 'cubic-bezier(.7,0,.2,1)', fill: 'forwards' });
    }
    setTimeout(() => { S.tabs.filter(t => t.ws === S.cur).length > 1 ? closeTab(cur()) : go(p, 'ship:start'); if (later.from || later.csv) restart(later); else render(); }, quick ? 0 : seen ? 740 : 320);
  };
  const stage = h('div', { class: 'histage' }), bar = h('i'), feet = h('footer', {});
  const draw = () => {
    step = Math.min(step, STEPS.length - 1);
    if (root.dataset.step === 'play') mini.reset();
    root.dataset.step = STEPS[step][0]; mini.el.inert = !step;
    const last = step === STEPS.length - 1;
    stage.replaceChildren(h('div', { class: 'in' }, STEPS[step][1]()));
    bar.style.width = `${100 * (step + 1) / STEPS.length}%`;
    feet.replaceChildren(...[step ? h('button', { class: 'btn', onclick: () => { step--; draw(); } }, tr('Back')) : h('button', { class: 'btn', onclick: leave }, tr('Skip')), h('button', { class: 'btn go next', onclick: () => { if (last) leave(); else { step++; draw(); } } }, last ? tr('Enter Shifter') : step ? tr('Continue') : tr('Start'))]);
    feet.lastChild.focus({ preventScroll: true });
  };
  const wc = (n, t, a) => h('button', { class: `wc${a === 'close' ? ' close' : ''}`, title: t, 'aria-label': t, onclick: () => post('win', { a }) }, icon(n));
  root.append(h('header', {}, h('span', { class: 'barx', role: 'progressbar', 'aria-label': tr('Progress') }, bar), h('span', { class: 'wcs' }, wc('min', tr('Minimise'), 'min'), wc('max', tr('Maximise'), 'max'), wc('x', tr('Close Shifter'), 'close'))), stage, mini.el, feet);
  e.append(root);
  // Ctrl+B comes from the host while a page has focus, and from the interface otherwise.
  const host = m => m.detail === 'ctrl+b' && mini.fold(), own = k => { if (k.ctrlKey && k.key.toLowerCase() === 'b') k.preventDefault(); };
  document.addEventListener('playkey', host); addEventListener('keydown', own);
  e.stop = () => { document.removeEventListener('playkey', host); removeEventListener('keydown', own); mini.stop(); setTimeout(stopSky, 300); };
  light(); draw();
}
