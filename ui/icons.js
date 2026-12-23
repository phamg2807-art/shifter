// The icons and Shifter's mark. All are constants from this file, never page data.
// An icon is a list of parts: a path, or a whole element when it starts with "<". Parts get the classes a, b, c… in
// order, and motion.css moves them while the pointer is on the button that holds the icon.

const ICON = {
  back: ['M14.5 5.5 8 12l6.5 6.5', 'M8.5 12H18'],
  blur: ['M5 5h4v4H5z', 'M15 5h4v4h-4z', 'M10 10h4v4h-4z', 'M5 15h4v4H5z', 'M15 15h4v4h-4z'],
  bolt: ['M13 3.5 6 13.5h5l-1 7 7-10h-5z'],
  book: ['M7 4.5h10a1 1 0 0 1 1 1v14l-6-3.8-6 3.8v-14a1 1 0 0 1 1-1z'],
  brush: ['M18.5 4.5 10 13l2 2 7.5-8.5a1.4 1.4 0 0 0-1-2z', 'M9 14c-2.5 0-3 2-3 3.5 0 1-1 1.5-1.5 1.5 4 1.5 7-.5 7-3z'],
  cap: ['m3 9.5 9-4 9 4-9 4z', 'M7 11.5v4c1.5 1.5 3.2 2 5 2s3.5-.5 5-2v-4', 'M21 9.5v5'],
  cards: ['<rect x="4" y="8" width="12.5" height="11" rx="2.5"/>', 'M8 5h9.5A2.5 2.5 0 0 1 20 7.5V15'],
  cart: ['M4 5.5h2L8 15h9l2-7H7', '<circle cx="9.5" cy="18.5" r="1"/>', '<circle cx="16" cy="18.5" r="1"/>'],
  chat: ['M5 7.5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 7.5v6a2.5 2.5 0 0 1-2.5 2.5H11l-4 3.5V16a2 2 0 0 1-2-2z', 'M8.7 10.5v.01', 'M12 10.5v.01', 'M15.3 10.5v.01'],
  check: ['m6 12.5 4 4 8-9'],
  chev: ['m9.5 6.5 5.5 5.5-5.5 5.5'],
  chip: ['<rect x="7" y="7" width="10" height="10" rx="2.5"/>', 'M10 4v3M14 4v3M10 17v3M14 17v3M4 10h3M4 14h3M17 10h3M17 14h3', 'M12 11v2'],
  clock: ['<circle cx="12" cy="12" r="7.8"/>', 'M12 7.8V12', 'm12 12 3 2'],
  cloud: ['M7.6 16.5a3.6 3.6 0 0 1-.3-7.2 5 5 0 0 1 9.6 1.1 3.1 3.1 0 0 1-.2 6.1z'],
  code: ['m9 8-4.5 4L9 16', 'm15 8 4.5 4-4.5 4', 'm13 7-2 10'],
  copy: ['<rect x="8.5" y="8.5" width="11" height="11" rx="3"/>', 'M15.5 5.5a2 2 0 0 0-2-1h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 1 2'],
  crop: ['M7.5 3.5v11a2 2 0 0 0 2 2h11', 'M3.5 7.5h11a2 2 0 0 1 2 2v11'],
  cut: ['<g><circle cx="7" cy="17" r="2.5"/><path d="M8.5 15 16 4.5"/></g>', '<g><circle cx="17" cy="17" r="2.5"/><path d="M15.5 15 8 4.5"/></g>'],
  db: ['<ellipse cx="12" cy="6.8" rx="6.5" ry="2.5"/>', 'M5.5 12c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5', 'M5.5 6.8v10.4c0 1.4 2.9 2.5 6.5 2.5s6.5-1.1 6.5-2.5V6.8'],
  dn: ['m6.5 9.5 5.5 5.5 5.5-5.5'],
  down: ['M12 4.5v10M7.5 10.5 12 15l4.5-4.5', 'M5 16.5v.8a2.2 2.2 0 0 0 2.2 2.2h9.6a2.2 2.2 0 0 0 2.2-2.2v-.8'],
  edit: ['M5 19h3.5L18.5 9 15 5.5 5 15.5z', 'M13 19h6'],
  flip: ['M12 4v16', 'M9 7.5 4 17h5z', 'M15 7.5 20 17h-5z'],
  fog: ['M7.6 13.5a3.6 3.6 0 0 1-.3-7.2 5 5 0 0 1 9.6 1.1 3.1 3.1 0 0 1-.2 6.1z', 'M6 17h9', 'M10 20h8'],
  folder: ['M4 17.5v-10a2 2 0 0 1 2-2h3.5l2 2.5H18a2 2 0 0 1 2 2v1', 'M4 16.5V10h16v6.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z'],
  full: ['M5 9.5V5h4.5', 'M14.5 5H19v4.5', 'M19 14.5V19h-4.5', 'M9.5 19H5v-4.5'],
  fwd: ['M9.5 5.5 16 12l-6.5 6.5', 'M15.5 12H6'],
  gear: ['M4.5 8h8M17.5 8h2', '<circle cx="15" cy="8" r="2.3"/>', 'M4.5 16h2M11.5 16h8', '<circle cx="9" cy="16" r="2.3"/>'],
  globe: ['<circle cx="12" cy="12" r="7.8"/>', 'M4.5 12h15', 'M12 4.2c4.5 4.5 4.5 11 0 15.6M12 4.2c-4.5 4.5-4.5 11 0 15.6'],
  grid: ['<rect x="4" y="4.5" width="7" height="6.5" rx="2"/>', '<rect x="13.5" y="4.5" width="6.5" height="6.5" rx="2"/>', '<rect x="4" y="13.5" width="7" height="6" rx="2"/>', '<rect x="13.5" y="13.5" width="6.5" height="6" rx="2"/>'],
  home: ['M5 11.5 12 5.5l7 6V18a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18z', 'M12 19v-3.5'],
  info: ['<circle cx="12" cy="12" r="7.8"/>', 'M12 11v5', 'M12 8v.1'],
  key: ['<circle cx="8.5" cy="14.5" r="3.5"/>', 'm11 12 7.5-7.5M15.5 7.5l2.5 2.5'],
  lab: ['M9.5 4h5M10.5 4v5.5L5.8 17a2 2 0 0 0 1.7 3h9a2 2 0 0 0 1.7-3l-4.7-7.5V4', 'M8 14.5h8', 'M10.7 17.3v.01', 'M13.3 17.3v.01'],
  lang: ['M4 6.5h9M8.5 4.5v2M11 6.5c-.8 4-3.3 6.8-6.5 8M6 9.5c1 2.2 3 3.9 5.3 4.8', 'M12.5 19.5l3.7-9 3.8 9M13.8 16.5h5'],
  link: ['M10.5 13.5a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1', 'M13.5 10.5a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1'],
  lock: ['<rect x="6" y="10.5" width="12" height="9" rx="2.8"/>', 'M8.8 10.5V8a3.2 3.2 0 0 1 6.4 0v2.5'],
  mask: ['M3.5 12.5h17M6.5 12.5l1.3-5.3a1.5 1.5 0 0 1 2-1l.9.4a3.3 3.3 0 0 0 2.6 0l.9-.4a1.5 1.5 0 0 1 2 1l1.3 5.3', '<circle cx="7.8" cy="16.5" r="2.3"/>', '<circle cx="16.2" cy="16.5" r="2.3"/>', 'M10.1 16.3c1-.7 2.8-.7 3.8 0'],
  max: ['<rect x="6" y="6" width="12" height="12" rx="3"/>'],
  min: ['M6 12h12'],
  moon: ['M19 14.2A7.5 7.5 0 1 1 9.8 5a6 6 0 0 0 9.2 9.2z', 'M17.5 4.5v3M16 6h3'],
  mute: ['M5 10v4h3l4 3.5v-11L8 10z', 'm16 10 4 4M20 10l-4 4'],
  net: ['M8 18.5v-13M4.5 9 8 5.5 11.5 9', 'M16 5.5v13M12.5 15l3.5 3.5 3.5-3.5'],
  next: ['M7 6.5v11l8-5.5z', 'M17.5 6.5v11'],
  prev: ['M17 6.5v11L9 12z', 'M6.5 6.5v11'],
  open: ['<rect x="6" y="10.5" width="12" height="9" rx="2.8"/>', 'M8.8 10.5V8a3.2 3.2 0 0 1 6-1.5'],
  out: ['M17 14.5V18a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5 18V9a1.5 1.5 0 0 1 1.5-1.5H10', 'M13 5h6v6M19 5l-8 8'],
  paste: ['<rect x="5.5" y="5.5" width="13" height="14.5" rx="3"/>', 'M8.7 5.5V5.2a1.7 1.7 0 0 1 1.7-1.7h3.2a1.7 1.7 0 0 1 1.7 1.7v.6a1.7 1.7 0 0 1-1.7 1.7h-3.2a1.7 1.7 0 0 1-1.7-1.7z', 'M9 12h6M9 15.5h4'],
  pause: ['M9 6.5v11', 'M15 6.5v11'],
  pin: ['M9 4h6l-.7 6 3.2 3.5h-11L9.7 10z', 'M12 13.5V20'],
  place: ['M12 20.5S5.5 15 5.5 10a6.5 6.5 0 0 1 13 0c0 5-6.5 10.5-6.5 10.5z', '<circle cx="12" cy="10" r="2.4"/>'],
  play: ['M8 5.5v13l10.5-6.5z'],
  plus: ['M12 5.5v13M5.5 12h13'],
  print: ['M7.5 9V4.5h9V9M7.5 16H6a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2h-1.5', 'M7.5 13.5h9v6h-9z'],
  pulse: ['M3.5 12h4L10 5.5l4 13 2.5-6.5h4'],
  puzzle: ['M9.5 6a2 2 0 1 1 4 0v1.5H17a1 1 0 0 1 1 1V12h-1a2 2 0 1 0 0 4h1v2.5a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V8.5a1 1 0 0 1 1-1h2.5z'],
  rain: ['M7.6 13.5a3.6 3.6 0 0 1-.3-7.2 5 5 0 0 1 9.6 1.1 3.1 3.1 0 0 1-.2 6.1z', 'm8.5 16.5-1 3', 'm12.5 16.5-1 3', 'm16.5 16.5-1 3'],
  reload: ['M19 12a7 7 0 1 1-2.2-5.1M19 4v4h-4'],
  reopen: ['M5 12a7 7 0 1 0 2.2-5.1M5 4v4h4'],
  restore: ['<rect x="5" y="8.5" width="10.5" height="10.5" rx="2.5"/>', 'M9 5h7.5A2.5 2.5 0 0 1 19 7.5V15'],
  search: ['<circle cx="11" cy="11" r="6"/>', 'm15.5 15.5 4 4'],
  send: ['M12 19V5.5M6.5 11 12 5.5l5.5 5.5'],
  shield: ['M12 3.5 5 6v5.5c0 4.3 2.8 7.4 7 9 4.2-1.6 7-4.7 7-9V6z', 'm8.8 12 2.3 2.3 4.2-4.6'],
  side: ['<rect x="3.5" y="4.5" width="17" height="15" rx="4"/>', 'M9.5 4.5v15', 'm16 9.5-2.5 2.5 2.5 2.5'],
  sound: ['M5 10v4h3l4 3.5v-11L8 10z', 'M15.5 9.5a3.5 3.5 0 0 1 0 5', 'M18 7a7 7 0 0 1 0 10'],
  snow: ['M7.6 13.5a3.6 3.6 0 0 1-.3-7.2 5 5 0 0 1 9.6 1.1 3.1 3.1 0 0 1-.2 6.1z', 'M8 17.5v.01', 'M12 19.5v.01', 'M16 17.5v.01'],
  split: ['<rect x="3.5" y="5" width="17" height="14" rx="3.5"/>', 'M12 5v14'],
  square: ['<rect x="7" y="7" width="10" height="10" rx="2.5"/>'],
  star: ['m12 4 2.4 5 5.4.7-4 3.8 1 5.4L12 16.3 7.2 18.9l1-5.4-4-3.8L9.6 9z'],
  stop: ['m7 7 10 10M17 7 7 17'],
  sun: ['<circle cx="12" cy="12" r="3.7"/>', 'M12 4v1.5M12 18.5V20M4 12h1.5M18.5 12H20M6.3 6.3l1.1 1.1M16.6 16.6l1.1 1.1M17.7 6.3l-1.1 1.1M7.4 16.6l-1.1 1.1'],
  term: ['<rect x="3.5" y="5" width="17" height="14" rx="3.5"/>', 'm7.5 9.5 3 2.5-3 2.5', 'M12.5 15h4'],
  up: ['m6.5 14.5 5.5-5.5 5.5 5.5'],
  user: ['<circle cx="12" cy="8.5" r="3.5"/>', 'M5 19.5c.8-3.7 3.6-5.5 7-5.5s6.2 1.8 7 5.5'],
  x: ['m7 7 10 10', 'M17 7 7 17'],
};
const made = {};
const build = (html, box, cls) => { const t = document.createElement('template'); t.innerHTML = `<svg class="${cls}" viewBox="${box}" aria-hidden="true">${html}</svg>`; return t.content.firstChild; };
/** A copy of one icon. Each is read once and copied afterwards. */
export const icon = n => (made[n] ??= build(ICON[n].map((p, i) => (p[0] === '<' ? p : `<path d="${p}"/>`).replace(/^<\w+/, `$& class="${'abcde'[i]}" pathLength="1"`)).join(''), '0 0 24 24', `i i-${n}`)).cloneNode(true);

/** Shifter's mark: Sipium's S drawn as two sails that turn into each other. It wears the workspace colour. */
export const mark = () => build('<rect width="100" height="100" rx="27" fill="var(--blue)"/><g fill="none" stroke="var(--on)" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"><path pathLength="1" d="M78 25H40C25 25 20 40 30 50L45 65"/><path pathLength="1" d="M22 75H60C75 75 80 60 70 50L55 35"/></g>', '0 0 100 100', 'logo');

// ---------------------------------------------------------------- motion
const HIT = 'button,[role=tab],[role=option],summary,label,a', own = e => [...e.querySelectorAll('svg.i,svg.logo')].filter(s => s.closest(HIT) === e);
let at = null;
/** Plays an icon once from its rest, whoever asks. */
export const play = s => { if (!s) return; s.classList.remove('hop'); s.getBoundingClientRect(); s.classList.add('hop'); if (!at?.contains(s)) rest(s); };
/** A movement that has begun is always finished, so an icon never jumps when the pointer leaves. */
const rest = s => Promise.allSettled(s.getAnimations({ subtree: true }).filter(a => a instanceof CSSAnimation).map(a => a.finished)).then(() => { if (!at?.contains(s) || s.closest(HIT) !== at) s.classList.remove('hop'); });
function turn(e) {
  if (e === at) return;
  const old = at; at = e;
  if (old) own(old).forEach(rest);
  if (e && !e.disabled) own(e).forEach(s => s.classList.add('hop'));
}
addEventListener('pointerover', e => { if (e.pointerType !== 'touch') turn(e.target.closest?.(HIT) ?? null); }, { passive: true });
document.documentElement.addEventListener('pointerleave', () => turn(null));
addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) turn(e.target.closest(HIT)); });
