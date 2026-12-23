// Pictures: take one from a page, cut it, hide parts of it, and hand it to a site that asks for an upload.
import { tr, LOCALE } from './words.js';
import { addNote, attachPic } from './lab.js';
import { h, ask, post, S, cur, curPane, isWeb, title, icon, ib, float, closeLayer, toast, live, exam, size, pressed, findPane, has } from './app.js';
import { PRIV } from './extra.js';

const stamp = () => { const d = new Date(), z = n => String(n).padStart(2, '0'); return `Shifter ${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}.${z(d.getMinutes())}.${z(d.getSeconds())}`; };
const load = async src => { const i = new Image(); i.src = src; await i.decode(); return i; };
const loadBlob = async b => { const u = URL.createObjectURL(b); try { return await load(u); } finally { URL.revokeObjectURL(u); } };
const b64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.slice(f.result.indexOf(',') + 1)); f.readAsDataURL(blob); });
const keep = async blob => ask('keep', { name: `${stamp()}.${blob.type === 'image/jpeg' ? 'jpg' : 'png'}`, data: await b64(blob), priv: S.cur === PRIV });

/** A picture of what a page shows now, or of the whole page from top to bottom. */
async function shoot(p, whole, box) {
  const o = { format: 'png' };
  if (box) o.clip = { x: box[0], y: box[1], width: box[2], height: box[3], scale: 1 };
  if (whole) {
    const { cssContentSize: c } = await ask('cdp', { id: p.id, m: 'Page.getLayoutMetrics' });
    // The engine refuses pictures taller than its largest texture.
    Object.assign(o, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: c.width, height: Math.min(c.height, 16000 / devicePixelRatio), scale: 1 } });
  }
  return `data:image/png;base64,${(await ask('cdp', { id: p.id, m: 'Page.captureScreenshot', p: o })).data}`;
}
export async function capture(p = curPane(), use) {
  if (!isWeb(p.url) || !live.has(p.id)) return toast(tr('Open a web page first, then capture'));
  if (capture.busy) return;
  capture.busy = true;
  try { editor(await load(await shoot(p)), { use, page: p }); } catch { toast(tr("Couldn't capture this page")); } finally { capture.busy = false; }
}
/** What the tools of the live classroom ask for: the board to cut and keep, the board for the AI, or a note. */
export async function lesson(m) {
  const p = findPane(m.id)[1];
  if (!p) return;
  if (m.what === 'note') { addNote({ title: `${m.text.slice(0, 60)} (${new Date().toLocaleString(LOCALE, { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' })})`, text: `${m.text}\n\n${title(p)}\n${p.url}` }); return toast(tr('Saved to notes')); }
  if (m.box.length !== 4 || m.box[2] < 40 || m.box[3] < 40 || lesson.busy) return;
  lesson.busy = true;
  try {
    const pic = await shoot(p, false, m.box);
    if (m.what === 'shot') return editor(await load(pic), { page: p });
    if (!has('lab')) return toast(tr('Add AI Lab under Extensions to ask about the board'));
    attachPic(pic, title(p), tr('Explain what is on this board step by step, so that I can understand it.'));
  } catch { toast(tr("Couldn't capture this page")); } finally { lesson.busy = false; }
}
/** Opens the cutter on a picture of a page, read from what the page already loaded. */
export async function cropUrl(p, src) {
  try {
    if (src.startsWith('data:')) return editor(await load(src));
    const { frameTree } = await ask('cdp', { id: p.id, m: 'Page.getFrameTree' }), { content, base64Encoded } = await ask('cdp', { id: p.id, m: 'Page.getResourceContent', p: { frameId: frameTree.frame.id, url: src } });
    editor(await loadBlob(new Blob([base64Encoded ? Uint8Array.from(atob(content), c => c.charCodeAt(0)) : content], { type: /\.svg(\?|$)/.test(src) || !base64Encoded ? 'image/svg+xml' : '' })));
  } catch { toast(tr('This site protects the image. Capture the page and crop it instead')); capture(p); }
}

const RATIOS = [[0, tr('Free')], [1, '1:1'], [4 / 3, '4:3'], [16 / 9, '16:9'], [3 / 4, '3:4'], [9 / 16, '9:16']];
/** The cutter. With `use`, the finished picture goes to whoever asked; without, it is copied or saved. */
export function editor(img, { use, page, jpeg } = {}) {
  let src = h('canvas', { width: img.naturalWidth, height: img.naturalHeight }), r, ratio = 0, hide = false, k = 1;
  if (!src.width) return toast(tr('This image is empty'));
  src.getContext('2d').drawImage(img, 0, 0);
  const undo = [];
  const stage = h('div', { class: 'cropstage' }), box = h('div', { class: 'cropbox', tabIndex: 0, role: 'group', 'aria-label': tr('Crop area, move it with the arrow keys') }, ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(d => h('i', { class: `g ${d}`, 'data-d': d }))), frame = h('div', { class: 'cropframe' }), say = h('span', { class: 'num soft' });
  const all = () => { const W = src.width, H = src.height; if (!ratio) return { x: 0, y: 0, w: W, h: H }; const w = Math.min(W, H * ratio), z = w / ratio; return { x: (W - w) / 2, y: (H - z) / 2, w, h: z }; };
  const place = () => { box.style.cssText = `left:${r.x * k}px;top:${r.y * k}px;width:${r.w * k}px;height:${r.h * k}px`; say.textContent = `${Math.round(r.w)} × ${Math.round(r.h)}`; };
  const fit = () => { const w = stage.clientWidth - 48, z = stage.clientHeight - 48; if (w <= 0) return; k = Math.min(w / src.width, z / src.height, 1.6); src.style.width = `${src.width * k}px`; src.style.height = `${src.height * k}px`; frame.style.width = src.style.width; frame.style.height = src.style.height; place(); };
  const swap = c => { src.replaceWith(c); src = c; r = all(); fit(); };
  const turn = () => { const c = h('canvas', { width: src.height, height: src.width }), g = c.getContext('2d'); g.translate(c.width, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); swap(c); };
  const flip = () => { const c = h('canvas', { width: src.width, height: src.height }), g = c.getContext('2d'); g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(src, 0, 0); swap(c); };
  /** Covers a part with coarse squares made from its own colours: the small copy keeps nothing readable. */
  const cover = a => {
    const g = src.getContext('2d'), x = Math.max(0, a.x), y = Math.max(0, a.y), w = Math.min(src.width, a.x + a.w) - x, z = Math.min(src.height, a.y + a.h) - y;
    if (w < 4 || z < 4) return;
    const old = h('canvas', { width: w, height: z }); old.getContext('2d').drawImage(src, x, y, w, z, 0, 0, w, z); undo.push([old, x, y, src]);
    const n = Math.max(1, Math.round(w / 22)), m = Math.max(1, Math.round(z / 22)), t = h('canvas', { width: n, height: m }), tg = t.getContext('2d');
    tg.imageSmoothingQuality = 'high'; tg.drawImage(src, x, y, w, z, 0, 0, n, m);
    g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, n, m, x, y, w, z);
  };
  frame.onpointerdown = e => {
    if (e.button) return;
    const o = frame.getBoundingClientRect(), at = v => [Math.min(src.width, Math.max(0, (v.clientX - o.x) / k)), Math.min(src.height, Math.max(0, (v.clientY - o.y) / k))], [x0, y0] = at(e), a = { ...r }, d = e.target.dataset?.d;
    const inside = !d && !hide && (e.target === box) && (r.w < src.width - 1 || r.h < src.height - 1);
    frame.setPointerCapture(e.pointerId);
    const mark = hide ? frame.appendChild(h('div', { class: 'cropmark' })) : null;
    let n = null;
    frame.onpointermove = v => {
      const [x, y] = at(v), dx = x - x0, dy = y - y0;
      if (inside) { r.x = Math.min(src.width - a.w, Math.max(0, a.x + dx)); r.y = Math.min(src.height - a.h, Math.max(0, a.y + dy)); return place(); }
      let L = a.x, T = a.y, R = a.x + a.w, B = a.y + a.h;
      if (d) { if (d.includes('w')) L = Math.min(x, R - 8); if (d.includes('e')) R = Math.max(x, L + 8); if (d[0] === 'n') T = Math.min(y, B - 8); if (d[0] === 's') B = Math.max(y, T + 8); } else { if (Math.hypot(dx, dy) * k < 5) return; L = Math.min(x, x0); R = Math.max(x, x0); T = Math.min(y, y0); B = Math.max(y, y0); }
      n = { x: L, y: T, w: R - L, h: B - T };
      if (ratio && !hide) {
        if (d === 'n' || d === 's') n.w = n.h * ratio; else n.h = n.w / ratio;
        const f = Math.min(1, (src.width) / n.w, src.height / n.h); n.w *= f; n.h *= f;
        if (d?.includes('w') || !d && x < x0) n.x = R - n.w; if (d?.[0] === 'n' || !d && y < y0) n.y = B - n.h;
        n.x = Math.max(0, Math.min(n.x, src.width - n.w)); n.y = Math.max(0, Math.min(n.y, src.height - n.h));
      }
      if (mark) mark.style.cssText = `left:${n.x * k}px;top:${n.y * k}px;width:${n.w * k}px;height:${n.h * k}px`; else { r = n; place(); }
    };
    frame.onpointerup = frame.onpointercancel = () => { frame.onpointermove = null; mark?.remove(); if (hide && n) cover(n); };
  };
  const cut = type => { const c = h('canvas', { width: Math.max(1, Math.round(r.w)), height: Math.max(1, Math.round(r.h)) }), g = c.getContext('2d'); if (type === 'image/jpeg') { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); } g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); return new Promise(ok => c.toBlob(ok, type, .93)); };
  const finish = async () => { const b = await cut(jpeg ? 'image/jpeg' : 'image/png'); closeLayer(); try { await use(await keep(b)); } catch (x) { toast(String(x)); } };
  const copyIt = async () => { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': cut('image/png') })]); closeLayer(); toast(tr('Image copied, ready to paste anywhere')); } catch { toast(tr("Couldn't copy the image")); } };
  const saveIt = async () => { try { const f = await keep(await cut('image/png')); closeLayer(); toast(tr('Image saved. When a site asks for an upload, it will be first in the list.'), tr('Open folder'), () => post('file', { path: f, show: true })); } catch (x) { toast(String(x)); } };
  const ratios = h('div', { class: 'seg', role: 'group', 'aria-label': tr('Aspect ratio') }, RATIOS.map(([v, t]) => h('button', { 'aria-pressed': v === ratio, onclick: b => { ratio = v; pressed(b); r = all(); place(); } }, t)));
  const veil = ib('blur', tr('Hide an area'), () => { hide = !hide; veil.classList.toggle('on', hide); veil.setAttribute('aria-pressed', hide); frame.classList.toggle('hiding', hide); });
  const back = ib('back', tr('Undo last hidden area'), () => { const u = undo.pop(); if (u && u[3] === src) src.getContext('2d').drawImage(u[0], u[1], u[2]); });
  const e = h('div', { class: 'cropper', role: 'dialog', 'aria-label': tr('Crop image') }, stage, h('div', { class: 'cropbar' }, ratios, ib('reload', tr('Rotate right'), turn), ib('flip', tr('Flip horizontally'), flip), veil, back, say, h('span', { class: 'grow' }),
    page ? h('button', { class: 'btn', onclick: async b => { const e = b.currentTarget; e.disabled = true; try { const i = await load(await shoot(page, true)), c = h('canvas', { width: i.naturalWidth, height: i.naturalHeight }); c.getContext('2d').drawImage(i, 0, 0); swap(c); } catch { toast(tr('This page is too long to capture whole')); } e.disabled = false; } }, tr('Whole page')) : null,
    h('button', { class: 'btn', onclick: closeLayer }, tr('Cancel')), use ? h('button', { class: 'btn go', onclick: finish }, icon('check'), tr('Use this image')) : [h('button', { class: 'btn', onclick: saveIt }, tr('Save')), h('button', { class: 'btn go', onclick: copyIt }, icon('copy'), tr('Copy#it'))]));
  frame.append(src, box); stage.append(frame);
  e.addEventListener('keydown', v => {
    if (v.key === 'Enter' && !v.target.closest('button')) { v.preventDefault(); return use ? finish() : copyIt(); }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[v.key];
    if (d) { v.preventDefault(); const n = v.shiftKey ? 10 : 1; r.x = Math.min(src.width - r.w, Math.max(0, r.x + d[0] * n)); r.y = Math.min(src.height - r.h, Math.max(0, r.y + d[1] * n)); place(); }
  });
  float(e, null, { focus: false });
  r = all(); fit(); box.focus({ preventScroll: true });
  const eye = new ResizeObserver(() => e.isConnected ? fit() : eye.disconnect()); eye.observe(stage);
}

// ---------------------------------------------------------------- when a site asks for a file
const TYPES = { 'image/*': '*.png;*.jpg;*.jpeg;*.webp;*.gif;*.avif;*.bmp;*.heic;*.svg', 'video/*': '*.mp4;*.webm;*.mov;*.mkv;*.avi', 'audio/*': '*.mp3;*.wav;*.m4a;*.flac;*.ogg;*.opus', 'image/png': '*.png', 'image/jpeg': '*.jpg;*.jpeg', 'image/webp': '*.webp', 'image/gif': '*.gif', 'image/avif': '*.avif', 'image/svg+xml': '*.svg', 'application/pdf': '*.pdf', 'text/plain': '*.txt', 'text/csv': '*.csv', 'application/zip': '*.zip', 'application/json': '*.json' };
/** The file types a page accepts, as Windows' own dialog wants them. Empty when one of them is unknown. */
export function filter(accept) {
  const l = accept.split(',').map(x => x.trim().toLowerCase()).filter(Boolean).map(x => /^\.[\w.+-]+$/.test(x) ? `*${x}` : TYPES[x]);
  return l.length && l.every(Boolean) ? [...new Set(l.join(';').split(';'))].join(';') : '';
}
export async function choose({ id, p }) {
  const node = p.backendNodeId, many = p.mode === 'selectMultiple';
  if (!node) { await ask('cdp', { id, m: 'Page.setInterceptFileChooserDialog', p: { enabled: false } }).catch(() => {}); return toast(tr('This page uses its own file picker. Click once more to open it.')); }
  const d = await ask('cdp', { id, m: 'DOM.describeNode', p: { backendNodeId: node } }).catch(() => null), a = d?.node.attributes ?? [], at = k => { for (let i = 0; i < a.length; i += 2) if (a[i] === k) return a[i + 1]; return null; };
  const accept = at('accept') ?? '', dir = at('webkitdirectory') != null, exts = filter(accept);
  const give = async l => { if (!l.length) return; try { await ask('cdp', { id, m: 'DOM.setFileInputFiles', p: { files: many ? l : l.slice(0, 1), backendNodeId: node } }); } catch { toast(tr('The page changed, click its upload button again')); } };
  const own = async () => give(await ask('files', { multi: many, dir, exts }));
  if (dir || exam.on || accept && !/image|\*\/\*|\.(png|jpe?g|webp|gif|avif|bmp)/i.test(accept)) return own();
  const list = await ask('pics'), on = new Set(), jpeg = !!accept && !/image\/(\*|png)|\.png|\*\/\*/i.test(accept);
  const open = f => { closeLayer(); f(); }, cutFile = async i => { try { editor(await load(`pic/${i}?${Date.now()}`), { use: f => give([f]), jpeg }); } catch { toast(tr("Couldn't open this image")); } };
  const ok = h('button', { class: 'btn go', disabled: true, onclick: () => open(() => give([...on].map(i => list[i].path))) }, tr('Upload'));
  const act = (i, t, s, f, c = '') => h('button', { class: `btn ${c}`, title: s, onclick: () => open(f) }, icon(i), t);
  const paste = async () => {
    try {
      for (const x of await navigator.clipboard.read()) { const t = x.types.find(t => t.startsWith('image/')); if (t) return editor(await loadBlob(await x.getType(t)), { use: f => give([f]), jpeg }); }
      toast(tr('There is no image on the clipboard'));
    } catch { toast(tr("Couldn't read the clipboard")); }
  };
  const page = cur().panes.find(x => x.id !== id && isWeb(x.url)) ?? curPane();
  const e = h('div', { class: 'glass picker', role: 'dialog', 'aria-label': tr('Choose images to upload') }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, many ? tr('Choose images to upload') : tr('Choose an image to upload')), ib('x', tr('Close (Esc)'), closeLayer)),
    h('div', { class: 'pickacts' }, act('folder', tr('Choose from this computer'), tr('Open the Windows dialog'), own, 'go'), act('crop', tr('Crop from an open page'), title(page), () => capture(page, f => give([f]))), act('paste', tr('Paste image'), tr('Copied image'), paste)),
    list.length ? h('div', { class: 'pickgrid' }, list.map((f, i) => { const t = h('div', { class: 'pickcell' }, h('button', { class: 'm', title: `${f.path.split('\\').pop()}, ${size(f.size)}`, 'aria-pressed': false, onclick: b => { if (!many) { closeLayer(); return give([f.path]); } on.has(i) ? on.delete(i) : on.add(i); b.currentTarget.setAttribute('aria-pressed', on.has(i)); ok.disabled = !on.size; ok.textContent = on.size ? tr('Upload {0} {0|image|images}', on.size) : tr('Upload'); } }, h('img', { src: `pic/${i}?${f.at}`, alt: f.path.split('\\').pop(), loading: 'lazy', decoding: 'async', draggable: false })), ib('crop', tr('Crop before uploading'), () => open(() => cutFile(i)))); return t; })) : h('p', { class: 'soft' }, tr('Pictures you take with Ctrl+Shift+S and newly downloaded images will be here.')),
    many && list.length ? h('div', { class: 'row', style: 'justify-content:flex-end' }, ok) : null);
  float(e, null, { focus: false });
}
