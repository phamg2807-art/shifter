// One sky for the whole page: the clouds of Shifter's own home page. The window climbs out of them as you scroll, and the
// theme you pick is worn by the window, the sky and the page together.
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const root = document.documentElement, vi = root.lang === 'vi', calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), part = (p, a, b) => ease(clamp((p - a) / (b - a)));

// ---- the sky. Zenith, horizon, lit cloud, shaded cloud, glow, stars.
const SKIES = {
  day: [[0.13,0.41,0.87],[0.72,0.87,1],[1,1,1],[0.43,0.59,0.87],[1,0.99,0.95],0],
  peach: [[0.961,0.663,0.561],[1,0.914,0.839],[1,0.976,0.957],[0.839,0.569,0.478],[0.976,0.89,0.82],0],
  lagoon: [[0.059,0.561,0.659],[0.788,0.953,0.918],[0.929,1,0.984],[0.357,0.702,0.788],[0.784,0.949,0.914],0],
  lavender: [[0.49,0.42,0.816],[0.965,0.863,0.933],[1,0.973,0.992],[0.639,0.608,0.855],[0.976,0.875,0.945],0],
  pine: [[0.047,0.169,0.165],[0.306,0.549,0.471],[0.933,1,0.973],[0.294,0.416,0.412],[0.718,0.973,0.882],0.35],
  plum: [[0.106,0.063,0.208],[0.553,0.29,0.525],[0.69,0.62,0.678],[0.188,0.149,0.302],[0.749,0.541,0.722],1],
  ink: [[0.025,0.05,0.16],[0.15,0.24,0.47],[0.5,0.6,0.86],[0.085,0.13,0.31],[0.36,0.48,0.82],1],
};
const VERT = '#version 300 es\nvoid main(){vec2 p=vec2(gl_VertexID%2*4-1,gl_VertexID/2*4-1);gl_Position=vec4(p,0,1);}';
const HEAD = `#version 300 es
precision highp float; uniform sampler2D A,B,C; uniform vec2 R; uniform float T,N,Y; uniform vec3 Z,H,L,S,G; out vec4 o;
float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 bank(sampler2D P,vec2 u,float w,float y,float t,float v,float s,float f){
  vec2 q=vec2(u.x/w+s+T*v,(u.y-y)/t); if(q.y>1.) return vec4(0.);
  float up=clamp(q.y,0.,1.); vec2 k=q*6.2832, g=vec2(sin(k.y*2.+k.x*3.)+.6*sin(k.x*7.-k.y*3.),cos(k.x*4.+k.y*1.5)+.7*sin(k.x*9.+k.y*2.)+.9)*vec2(.0034,.0085)*up;
  float a=fract(T*.045+s),b=fract(a+.5); vec2 e=vec2(dFdx(u.x)/w,dFdy(u.y)/t); q.y=max(q.y,.002);
  vec4 m=mix(textureGrad(P,q-g*(a-.5),vec2(e.x,0.),vec2(0.,e.y)),textureGrad(P,q-g*(b-.5),vec2(e.x,0.),vec2(0.,e.y)),abs(1.-2.*a));
  if(m.a<.004) return vec4(0.);
  vec2 l=m.rg/m.a; float sun=smoothstep(.20,.66,l.x), sky=smoothstep(.15,1.,l.y);
  vec3 col=mix(S*mix(.80,1.08,sky),L,sun*mix(.72,1.,sky)); col+=G*(1.-m.a)*sun*.22;
  return vec4(mix(col,mix(H,Z,.10),f*(1.-.45*up)),1.)*m.a;
}
`;
const BACK = HEAD + `void main(){
  vec2 p=gl_FragCoord.xy, u=p/R.y; u.x-=.5*R.x/R.y; float up=clamp((u.y-.16-Y*.3)/.84,0.,1.);
  vec3 c=mix(H,Z,pow(up,.66)); vec2 d=(u-vec2(-.72,.40+Y*.3))*vec2(.8,1.5); c+=(G-c)*.34*exp(-dot(d,d)*3.);
  if(N>0.){ vec2 q=p/3.,i=floor(q); float s=h(i); c+=N*step(.9968,s)*up*(.55+.45*sin(T*1.7+s*900.))*smoothstep(.75,.1,length(fract(q)-.2-.6*vec2(h(i+7.),h(i+19.)))); }
  vec4 b=bank(A,u,2.3,.17+Y*.35,.40,.0011,.13,.62); c=c*(1.-b.a)+b.rgb;
  b=bank(B,u,2.5,.02+Y*.62,.80,.0021,.58,.34); c=c*(1.-b.a)+b.rgb;
  b=bank(C,u,2.9,-.12+Y,.80,.0036,.31,.10); c=c*(1.-b.a)+b.rgb;
  c=mix(c,mix(H,L,.35),.30*smoothstep(.20,-.02,u.y-Y*.6));
  o=vec4(c+(h(p)+h(p+71.7)-1.)/255.,1.);
}`;
// The bank in front of the window: only cloud, everything else stays clear.
const FRONT = HEAD + 'void main(){ vec2 u=gl_FragCoord.xy/R.y; u.x-=.5*R.x/R.y; o=bank(C,u,3.3,Y,.74,.0052,.77,.02); }';
const PACK = `#version 300 es
precision highp float; uniform sampler2D P; uniform vec2 R; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/R; u.y=1.-u.y; float y=clamp(u.y,.5/R.y,1.-.5/R.y)/3.,a=smoothstep(.02,.98,texture(P,vec2(u.x,y+2./3.)).r); o=vec4(texture(P,vec2(u.x,y)).r*a,texture(P,vec2(u.x,y+1./3.)).r*a,0.,a); }`;

const plates = {}, plate = n => plates[n] ??= (async () => { const i = new Image(); i.src = `/sky/${n}.webp`; await i.decode(); return i; })();
/** Paints one canvas. Gives a function that draws a frame. */
async function painter(canvas, frag, names, clear) {
  const gl = canvas.getContext('webgl2', { alpha: clear, antialias: false, depth: false });
  if (!gl) throw Error('no webgl2');
  const make = f => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); return p; };
  gl.bindVertexArray(gl.createVertexArray());
  const show = make(frag), pack = make(PACK), at = (p, n) => gl.getUniformLocation(p, n), u = Object.fromEntries([...'RTNYZHLSGABC'].map(n => [n, at(show, n)]));
  const imgs = await Promise.all(names.map(plate));
  imgs.forEach((img, i) => {
    const from = gl.createTexture(), tex = gl.createTexture(), fb = gl.createFramebuffer(), w = img.width / 2, t = img.height / 6;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, from); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
    for (const m of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, m, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGBA8, w, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.useProgram(pack); gl.uniform1i(at(pack, 'P'), 7); gl.uniform2f(at(pack, 'R'), w, t); gl.viewport(0, 0, w, t); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(from);
  });
  gl.useProgram(show);
  const units = names.length === 1 ? { C: 0 } : { A: 0, B: 1, C: 2 };
  for (const n in units) gl.uniform1i(u[n], units[n]);
  canvas.addEventListener('webglcontextlost', () => canvas.remove());
  return (t, y, sky, scale) => {
    const w = Math.round(canvas.clientWidth * scale), k = Math.round(canvas.clientHeight * scale);
    if (!w || !k) return;
    if (canvas.width !== w || canvas.height !== k) { canvas.width = w; canvas.height = k; }
    gl.viewport(0, 0, w, k); gl.uniform2f(u.R, w, k); gl.uniform1f(u.T, t); gl.uniform1f(u.Y, y); gl.uniform1f(u.N, sky[5]);
    ['Z', 'H', 'L', 'S', 'G'].forEach((n, i) => gl.uniform3fv(u[n], sky[i]));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

// ---- themes
const names = Object.keys(SKIES), pic = $('.win .pic'), picks = $$('.picks button');
let worn = 'day', chosen = false, from = SKIES.day, to = SKIES.day, turn = 1;
const skyNow = () => turn >= 1 ? to : to.map((v, i) => Array.isArray(v) ? v.map((x, k) => mix(from[i][k], x, ease(turn))) : mix(from[i], v, ease(turn)));
const src = n => $(`.picks [data-look="${n}"]`).dataset.src;
async function wear(n, at) {
  if (n === worn) return;
  from = skyNow(); to = SKIES[n]; turn = calm.matches ? 1 : 0; worn = n; root.dataset.theme = n; stale = true;
  picks.forEach(b => b.setAttribute('aria-pressed', b.dataset.look === n));
  const img = new Image(1600, 960); img.src = src(n) + (innerWidth * devicePixelRatio < 1000 ? '-s.webp' : '.webp'); img.alt = '';
  await img.decode().catch(() => {});
  if (worn !== n) return;
  const r = pic.getBoundingClientRect(), x = at ? clamp((at.x - r.x) / r.width) * 100 : 50, y = at ? 100 : 40;
  pic.append(img);
  // The new look opens over the old one like a drop of paint.
  const a = calm.matches ? null : img.animate([{ clipPath: `circle(0% at ${x}% ${y}%)` }, { clipPath: `circle(130% at ${x}% ${y}%)` }], { duration: 1100, easing: 'cubic-bezier(.4,0,.2,1)' });
  const tidy = () => { while (pic.children.length > 1 && pic.lastChild !== pic.firstChild && pic.children[0] !== img) pic.children[0].remove(); };
  a ? a.onfinish = tidy : tidy();
}
picks.forEach(b => { b.onclick = v => { chosen = true; wear(b.dataset.look, v.clientX ? v : null); }; b.onpointerenter = () => { new Image().src = src(b.dataset.look) + '.webp'; }; });

// ---- the scroll
const scene = $('.scene'), hero = $('.hero'), win = $('.win'), show = $('.show'), paper = $('.paper'), back = $('#sky'), front = $('#front');
const STEPS = ['day', 'peach', 'lagoon', 'plum', 'day'];
let paintBack, paintFront, stale = true, last = 0, clock = 90, scale = Math.min(devicePixelRatio, 1.5), slow = 16, y = scrollY, seen = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now;
  const still = calm.matches, H = innerHeight;
  const go = still ? scrollY : mix(scrollY, y, Math.exp(-dt * 11)); y = Math.abs(go - scrollY) < .3 ? scrollY : go;
  if (turn < 1) turn = Math.min(1, turn + dt / 1.1);
  const long = scene.offsetHeight - H, p = clamp((y - scene.offsetTop) / long);
  let foot = -.2; // how high the clouds stand; words need clear sky behind them
  if (!still) {
    const rise = part(p, 0, .36), out = part(p, 0, .2), w = win.offsetHeight, rest = (H - w) / 2 - H * .035;
    hero.style.opacity = 1 - out; hero.style.transform = `translateY(${-out * 70}px)`; hero.inert = out > .8;
    win.style.transform = `translateY(${mix(Math.max(H * .7, hero.offsetTop + hero.offsetHeight + 28), rest, rise)}px) scale(${mix(.86, 1, rise)})`;
    const o = part(p, .32, .42); show.style.opacity = o; show.style.transform = `translateY(${(1 - o) * 30}px)`; show.inert = o < .5;
    if (!chosen && p > .3) wear(STEPS[Math.min(4, Math.floor(clamp((p - .46) / .5) * 5))]);
    foot = -.2 - .16 * part(p, .9, 1);
    if (paintFront && p < .5) { front.style.visibility = 'visible'; paintFront(clock, mix(-.24, -.9, rise), skyNow(), scale); } else front.style.visibility = 'hidden';
  }
  const r = paper.getBoundingClientRect(), covered = r.top <= 0 && r.bottom >= H;
  if (r.bottom < H) foot = -.24; else if (scrollY > scene.offsetTop + scene.offsetHeight - H) foot = -.3;
  if (!still) clock += dt;
  if (paintBack && !covered && (!still || stale || turn < 1)) { paintBack(clock, foot, skyNow(), scale); stale = false; }
  // A slow graphics card gets fewer pixels, never fewer frames.
  if (!still && !covered) { slow = mix(dt * 1000, slow, .95); if (++seen > 60 && slow > 24 && scale > .6) { scale *= .8; seen = 0; slow = 16; } }
  root.classList.toggle('on-paper', r.top < 50 && r.bottom > 50);
  root.classList.toggle('past', scrollY > (still ? 8 : scene.offsetTop + long + 8));
}
addEventListener('resize', () => { stale = true; });
if (!calm.matches) root.classList.add('live');
painter(back, BACK, ['far', 'mid', 'near'], false).then(f => { paintBack = f; stale = true; back.classList.add('lit'); }, e => console.warn(e));
painter(front, FRONT, ['near'], true).then(f => { paintFront = f; }, e => console.warn(e));
requestAnimationFrame(frame);

// ---- a small home page to arrange
const lanes = $$('.lane');
$$('.wg').forEach(el => el.addEventListener('pointerdown', v => {
  if (v.button || v.target.closest('input,label,p[contenteditable]') || v.pointerType !== 'mouse' && !v.target.closest('h3')) return;
  v.preventDefault(); document.activeElement?.blur();
  const x0 = v.pageX, y0 = v.pageY, r = el.getBoundingClientRect(), slot = Object.assign(document.createElement('div'), { className: 'slot' });
  let on = false;
  const spots = () => new Map($$('.wg').map(x => [x, x.getBoundingClientRect()]));
  const glide = was => { if (!calm.matches) for (const [x, a] of was) { if (x === el) continue; const b = x.getBoundingClientRect(), dx = a.x - b.x, dy = a.y - b.y; if (Math.abs(dx) + Math.abs(dy) > 1) x.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.85,.2,1)' }); } };
  const move = m => {
    if (!on) { if (Math.hypot(m.pageX - x0, m.pageY - y0) < 5) return; on = true; slot.style.height = `${r.height}px`; el.after(slot); el.classList.add('held'); el.style.width = `${r.width}px`; el.style.left = `${r.x}px`; el.style.top = `${r.y}px`; document.body.append(el); }
    el.style.translate = `${m.clientX - v.clientX}px ${m.clientY - v.clientY}px`;
    const lane = lanes.find(l => { const b = l.getBoundingClientRect(); return m.clientX > b.x - 14 && m.clientX < b.right + 14 && (innerWidth > 760 || m.clientY > b.y && m.clientY < b.bottom); });
    if (!lane) return;
    const mid = m.clientY - v.clientY + r.y + r.height / 2, next = [...lane.children].find(c => { const b = c.getBoundingClientRect(); return c !== slot && mid < b.y + b.height / 2; }) ?? null;
    if (slot.parentNode === lane && slot.nextSibling === next) return;
    const was = spots(); lane.insertBefore(slot, next); glide(was);
  };
  const end = () => {
    removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
    if (!on) return;
    const a = el.getBoundingClientRect(); el.classList.remove('held'); el.removeAttribute('style'); slot.replaceWith(el); const b = el.getBoundingClientRect();
    if (!calm.matches) el.animate([{ transform: `translate(${a.x - b.x}px,${a.y - b.y}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.85,.2,1)' });
  };
  addEventListener('pointermove', move); addEventListener('pointerup', end); addEventListener('pointercancel', end);
}));
const lang = vi ? 'vi-VN' : 'en-GB', today = new Date();
const tick = () => { const d = new Date(); $('.time').textContent = d.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' }); $('.date').textContent = d.toLocaleDateString(lang, { weekday: 'long', day: 'numeric', month: 'long' }); };
tick(); setInterval(tick, 5000);
$('.month').textContent = today.toLocaleDateString(lang, { month: 'long', year: 'numeric' });
const lead = (new Date(today.getFullYear(), today.getMonth(), 1).getDay() + 6) % 7, days = new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate();
$('.cal').append(...Array.from({ length: lead + days }, (_, i) => { const s = document.createElement('span'); s.textContent = i < lead ? '' : i - lead + 1; if (i - lead + 1 === today.getDate()) s.className = 'now'; return s; }));
$('.left').textContent = Math.ceil((new Date(today.getFullYear() + 1, 0, 1) - today) / 864e5);

// ---- tab and page, one colour
$$('.one [role=tab]').forEach((b, i, all) => { b.onclick = () => { all.forEach(x => x.setAttribute('aria-selected', x === b)); $('.one').dataset.page = i; $('.one').style.setProperty('--i', i); $('.one h3').textContent = b.textContent.trim(); }; });
