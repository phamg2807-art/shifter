// One painting, one camera. The scroll moves the camera down through the clouds; brush strokes carry every change of picture.
const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = t => t * t * (3 - 2 * t);
let raf = 0;
const flat = () => { document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'flat.css' })); cancelAnimationFrame(raf); };

const VERT = `#version 300 es
void main(){vec2 p=vec2(gl_VertexID%2*4-1,gl_VertexID/2*4-1);gl_Position=vec4(p,0,1);}`;
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D sky,mid,near,order,shotA,shotB;
uniform vec2 R;uniform float D,T,flow;
uniform vec3 skyAt,midAt,nearAt;   // left, top, width in CSS pixels
uniform vec4 win;                  // left, top, width, height
uniform float turn,born,cover,haze;uniform vec3 veil;
const vec3 GROUND=vec3(.31,.526,.933),PAPER=vec3(1.);
// The wind: long slow curves that the paint is carried along.
vec2 wind(vec2 u){return vec2(.8+.35*sin(u.y*9.+u.x*3.),.34*sin(u.x*7.-u.y*4.)+.16*cos(u.x*13.+1.));}
// Two copies of the picture slide with the wind and take turns, so strokes flow for ever and never stretch.
vec4 paint(sampler2D t,vec2 u,float k){
  float a=fract(T*.055),b=fract(a+.5);vec2 w=wind(u)*k*flow;
  return mix(texture(t,u-w*(a-.5)),texture(t,u-w*(b-.5)),abs(1.-2.*a));
}
vec2 at(vec2 p,vec3 l,float r){vec2 u=vec2(p.x-l.x,p.y-l.y)/vec2(l.z,l.z/r);u.x=1.-u.x;return u;}
float box(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float brushed(vec2 u,float t){float n=texture(order,u).r;return smoothstep(n,n+.022,t*1.03);}
void main(){
  vec2 p=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y)/D,V=R/D;
  vec3 c=vec3(0.);float left=1.;
  vec2 screen=(p-.5*V)/max(V.x/1.6,V.y)/vec2(1.6,1.)+.5;
  float white=cover>0.?brushed(vec2(1.-screen.x,screen.y),cover):0.;
  if(white<1.){
    vec2 u=at(p,nearAt,2.3);
    if(u.y>0.){vec4 n=paint(near,u,.012);c+=n.rgb;left*=1.-n.a;}
    if(left>.004){
      vec2 h=win.zw*.5;float d=box(p-win.xy-h,h,win.z*.009);
      float a=win.z>0.?clamp(.5-d*D,0.,1.):0.;
      if(a>0.){vec2 w=(p-win.xy)/win.zw;vec3 s=texture(shotA,w).rgb;if(turn>0.)s=mix(s,texture(shotB,w).rgb,brushed(w,turn));c+=s*a*left;left*=1.-a;}
      if(win.z>0.){float e=box(p-win.xy-h-vec2(0.,win.z*.022),h,win.z*.03),g=.34*exp(-max(e,0.)/(win.z*.03));
      c+=vec3(.08,.2,.52)*g*left;left*=1.-g;}
    }
    if(left>.004){
      vec2 v=at(p,midAt,2.1);vec4 m=v.y>0.?paint(mid,v,.009):vec4(0.);
      vec3 s=paint(sky,at(p,skyAt,1.28),.011).rgb;
      c+=mix(m.rgb+s*(1.-m.a),PAPER,haze)*left;
    }
    float f=max(veil.x*(1.-smoothstep(.2,.56,p.x/V.x)),max(veil.y*smoothstep(.6,.76,p.x/V.x),veil.z*smoothstep(.5,.68,p.y/V.y)));
    c=mix(c,PAPER,f);
  }
  if(born<1.)c=mix(GROUND,c,brushed(screen,born));
  c=mix(c,PAPER,white);
  o=vec4(c,1.);
}`;

const small = innerWidth * devicePixelRatio < 1500, cut = small ? '-nho' : '';
const canvas = $('#film'), gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
if (!gl) flat(); else start().catch(e => { console.warn(e); flat(); });

async function start() {
  const make = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog); gl.bindVertexArray(gl.createVertexArray());
  const U = new Proxy({}, { get: (o, k) => o[k] ??= gl.getUniformLocation(prog, k) });
  canvas.addEventListener('webglcontextlost', flat);
  gl.clearColor(.31, .526, .933, 1); gl.clear(gl.COLOR_BUFFER_BIT); // the bare ground, while the pictures are on their way

  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  const load = async (name, wrap = gl.CLAMP_TO_EDGE) => {
    const img = new Image(); img.src = `/img/${name}.webp`; await img.decode();
    const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const hang = (unit, name, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(U[name], unit); };
  const M = gl.MIRRORED_REPEAT;
  const first = await Promise.all([load('troi' + cut, M), load('may-giua' + cut, M), load('may-gan' + cut, M), load('net-co')]);
  ['sky', 'mid', 'near', 'order'].forEach((n, i) => hang(i, n, first[i]));
  gl.uniform1i(U.shotA, 4); gl.uniform1i(U.shotB, 5);
  let shots = null;

  // ---- the score: where everything is at each point of the scroll
  let W, H, tall, keys, scale = Math.min(devicePixelRatio, 1.75);
  const beats = $$('.beat'), white = $('.paper'), last = $('.last'), says = $$('.say'), open = $('.open');
  const top = e => e.getBoundingClientRect().top + scrollY;
  function measure() {
    W = document.documentElement.clientWidth; H = canvas.clientHeight; tall = W < 760;
    const b = beats.map(top), stay = beats[0].offsetHeight - H, w0 = Math.min(W * .74, H * 1.2) * (tall ? 1.24 : 1);
    // a window given by its left edge, its width, and which height of the picture sits at which height of the screen
    const w = (l, wide, from, to) => [l * W, to * H - from * wide * W * .6, wide * W];
    const rest = y => [(W - w0) / 2, y * H - w0 * .3, w0];
    const views = tall
      ? [w(.05, 2.5, .08, .2), w(-.36, 2.75, .78, .36), w(-.42, 1.75, .1, .16)]
      : [w(.455, 1.2, .08, .26), w(.43, 1.42, .77, .5), w(-.235, .9, .3, .36)];
    const veil = i => tall ? [0, 0, .94] : i === 2 ? [0, .8, 0] : [.8, 0, 0];
    // where to hang the sky so that its clouds begin at this height of the screen
    const skyH = Math.max(W * 1.07, H * 1.27 * 1.28) / 1.28, line = v => (.42 * skyH - v * H) / (skyH - H);
    const none = [0, 0, 0], deep = { sky: 1, haze: .2 };
    keys = [
      { at: 0, sky: line(.77), mid: .7, near: .96, haze: 0, win: rest(1.9), veil: none, turn: 0, cover: 0 },
      { at: H * .45, sky: mix(line(.77), .8, .4), mid: .5, near: .84, haze: 0, win: rest(1.5), veil: none, turn: 0, cover: 0 },
      { at: H * 1.45, sky: .8, mid: .2, near: .52, haze: .06, win: rest(.53), veil: none, turn: 0, cover: 0 },
      { at: H * 1.95, sky: .86, mid: .15, near: .5, haze: .08, win: rest(.5), veil: none, turn: 0, cover: 0 },
      ...b.flatMap((y, i) => [
        { at: y, ...deep, mid: .06 - i * .05, near: .66 - i * .03, win: views[i], veil: veil(i), turn: i, cover: 0 },
        { at: y + stay * .82, ...deep, mid: .03 - i * .05, near: .64 - i * .03, win: views[i].map((v, k) => k === 1 ? v - H * .02 : v), veil: veil(i), turn: i, cover: 0 }]),
      { at: top(white) - H * .12, ...deep, mid: -.2, near: .1, win: [views[2][0], views[2][1] - H * .5, views[2][2]], veil: veil(2), turn: 2, cover: 1 },
      { at: top(last) - H, sky: line(.62), mid: .8, near: 1, haze: 0, win: rest(3), veil: none, turn: 2, cover: 1 },
      { at: top(last) - H * .48, sky: line(.7), mid: .78, near: 1, haze: 0, win: rest(3), veil: none, turn: 2, cover: 0 },
      { at: Math.max(top(last), document.documentElement.scrollHeight - H), sky: line(.8), mid: .72, near: .94, haze: 0, win: rest(3), veil: none, turn: 2, cover: 0 },
    ];
    return size();
  }
  const size = () => { const w = Math.round(W * scale), h = Math.round(H * scale); if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); return true; } };
  function pose(y) {
    let i = 0; while (i < keys.length - 2 && keys[i + 1].at <= y) i++;
    const a = keys[i], b = keys[i + 1], raw = clamp((y - a.at) / Math.max(1, b.at - a.at)), t = ease(raw), m = k => mix(a[k], b[k], t);
    const wide = a.win[2] * (b.win[2] / a.win[2]) ** t; // zooming feels even when the size grows by the same share each step
    const s = Math.abs(b.win[2] - a.win[2]) > 1 ? (wide - a.win[2]) / (b.win[2] - a.win[2]) : t;
    return { sky: m('sky'), mid: m('mid'), near: m('near'), haze: m('haze'), turn: m('turn'), cover: mix(a.cover, b.cover, raw), veil: a.veil.map((v, k) => mix(v, b.veil[k], t)), win: [mix(a.win[0], b.win[0], s), mix(a.win[1], b.win[1], s), wide] };
  }

  let y = scrollY, born = scrollY > innerHeight || calm.matches ? 1 : 0, was = 0, mx = 0, my = 0, px = 0, py = 0, slow = 0, seen = 0, ink = null, sheet = null, still = '';
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mx = e.clientX / W - .5; my = e.clientY / H - .5; } }, { passive: true });
  // A canvas that gets another size is empty until something is drawn on it, so that happens before the screen shows it.
  const again = () => { if (measure()) draw(performance.now(), calm.matches ? 0 : 1); };
  new ResizeObserver(again).observe(document.body);
  addEventListener('resize', again);
  document.fonts.ready.then(again);
  measure();

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(.1, (now - was) / 1000 || .016); was = now;
    const calmly = calm.matches;
    y = calmly ? scrollY : mix(scrollY, y, Math.exp(-dt * 8));
    if (Math.abs(y - scrollY) < .2) y = scrollY;
    if (born < 1) born = calmly ? 1 : Math.min(1, born + dt / 2.6);
    px = mix(mx, px, Math.exp(-dt * 3)); py = mix(my, py, Math.exp(-dt * 3));
    if (calmly) { const sig = `${y}|${W}|${H}|${!!shots}`; if (sig === still) return; still = sig; }
    if (!calmly && born === 1) pace(dt);
    draw(now, calmly ? 0 : 1);
  }
  function draw(now, move) {
    const p = pose(y), drift = k => [-px * k * W * move, -py * k * H * move];
    const skyW = Math.max(W * 1.07, H * 1.27 * 1.28), skyH = skyW / 1.28, wide = Math.max(W * 1.14, H * 1.75);
    const layer = (n, top, w, k) => { const [a, b] = drift(k); gl.uniform3f(U[n], (W - w) / 2 + a, top + b, w); };
    layer('skyAt', -p.sky * (skyH - H), skyW, 0);
    layer('midAt', p.mid * H, wide, .012); layer('nearAt', p.near * H, wide * 1.12, .034);
    const [a, b] = drift(.02), n = clamp(Math.floor(p.turn), 0, 1);
    gl.uniform4f(U.win, p.win[0] + a, p.win[1] + b, shots ? p.win[2] : 0, shots ? p.win[2] * .6 : 0);
    if (shots) { hang(4, 'shotA', shots[n]); hang(5, 'shotB', shots[n + 1]); }
    gl.uniform1f(U.turn, clamp(p.turn - n)); gl.uniform1f(U.haze, p.haze); gl.uniform3f(U.veil, ...p.veil);
    gl.uniform1f(U.born, ease(born)); gl.uniform1f(U.cover, p.cover);
    gl.uniform2f(U.R, canvas.width, canvas.height); gl.uniform1f(U.D, canvas.width / W); gl.uniform1f(U.T, now / 1000 % 3600); gl.uniform1f(U.flow, move);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // words come and go with the camera
    open.style.opacity = clamp(1.25 - y / (H * .55));
    says.forEach((s, i) => { const k = keys[4 + i * 2].at, end = keys[5 + i * 2].at, o = clamp((y - k + H * .3) / (H * .28)) * clamp((end + H * .2 - y) / (H * .18)); s.style.opacity = o; s.style.transform = move ? `translateY(${(1 - o) * (y < k ? 34 : -34)}px)` : 'none'; });
    const dark = y > H * 1.9 && y < keys.at(-3).at + H * .3;
    const solid = y > keys.at(-4).at && y < keys.at(-3).at;
    if (solid !== sheet) document.documentElement.classList.toggle('sheet', sheet = solid);
    if (dark !== ink) document.documentElement.classList.toggle('ink', ink = dark);
  }
  /** A slow graphics card gets fewer pixels, never fewer frames. */
  function pace(dt) {
    slow = mix(dt, slow || dt, .94);
    if (++seen < 50) return;
    seen = 0;
    if (slow > 1 / 44 && scale > .7) { scale = Math.max(.7, scale * .8); size(); slow = 0; }
  }
  raf = requestAnimationFrame(frame);
  shots = await Promise.all((document.documentElement.lang === 'vi' ? ['nha', 'nhac', 'thu-vien'] : ['home', 'music', 'library']).map(n => load(n + cut)));
  still = ''; document.documentElement.dataset.ready = '';
}
