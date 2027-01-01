// The start page's sky. The clouds were painted once, slowly and finely, by tools/clouds.html; here they only drift past each
// other, billow a little and take the colours of the hour. That is four picture look-ups for a point, which any machine can do.
import { info, lite, set } from './app.js';
const VERT = '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0,1);}';
// A plate comes as three grey pictures under each other. Here they become one: sunlight, skylight, solidity.
const PACK = `#version 300 es
precision highp float; uniform sampler2D P; uniform vec2 R; out vec4 o;
void main(){ vec2 u=gl_FragCoord.xy/R; u.y=1.-u.y; float y=clamp(u.y,.5/R.y,1.-.5/R.y)/3.,a=texture(P,vec2(u.x,y+2./3.)).r; a=smoothstep(.02,.98,a); o=vec4(texture(P,vec2(u.x,y)).r*a,texture(P,vec2(u.x,y+1./3.)).r*a,0.,a); }`;
const SHOW = `#version 300 es
precision highp float; uniform sampler2D A,B,C; uniform vec2 R; uniform float T,N; uniform vec3 Z,H,L,S,G; out vec4 o;
float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
/** One bank of clouds. w: its width, y: its foot, t: its height, all in heights of the screen; v: speed; f: how far off. */
vec3 bank(vec3 c,sampler2D P,vec2 u,float w,float y,float t,float v,float s,float f){
  vec2 q=vec2(u.x/w+s+T*v,(u.y-y)/t); if(q.y>1.) return c;
  float up=clamp(q.y,0.,1.);
  // The billows turn over slowly: the picture flows a short way along a swirl, and before it is torn a fresh one has taken over.
  vec2 k=q*6.2832, g=vec2(sin(k.y*2.+k.x*3.)+.6*sin(k.x*7.-k.y*3.),cos(k.x*4.+k.y*1.5)+.7*sin(k.x*9.+k.y*2.)+.9)*vec2(.0034,.0085)*up;
  float a=fract(T*.045+s),b=fract(a+.5); vec2 e=vec2(dFdx(u.x)/w,dFdy(u.y)/t);
  q.y=max(q.y,.002);
  vec4 m=mix(textureGrad(P,q-g*(a-.5),vec2(e.x,0.),vec2(0.,e.y)),textureGrad(P,q-g*(b-.5),vec2(e.x,0.),vec2(0.,e.y)),abs(1.-2.*a));
  if(m.a<.004) return c;
  vec2 l=m.rg/m.a; float sun=smoothstep(.20,.66,l.x), sky=smoothstep(.15,1.,l.y);
  vec3 col=mix(S*mix(.80,1.08,sky),L,sun*mix(.72,1.,sky));
  col+=G*(1.-m.a)*sun*.22;                       // light through the thin edges
  col=mix(col,mix(H,Z,.10),f*(1.-.45*up)); // air in between
  return mix(c,col,m.a);
}
void main(){
  vec2 p=gl_FragCoord.xy, u=p/R.y; u.x-=.5*R.x/R.y; float up=clamp((u.y-.16)/.84,0.,1.);
  vec3 c=mix(H,Z,pow(up,.66)); vec2 d=(u-vec2(-.72,.40))*vec2(.8,1.5); c+=(G-c)*.34*exp(-dot(d,d)*3.);
  if(N>0.){ vec2 q=p/3.,i=floor(q); float s=h(i); c+=N*step(.9968,s)*up*(.55+.45*sin(T*1.7+s*900.))*smoothstep(.75,.1,length(fract(q)-.2-.6*vec2(h(i+7.),h(i+19.)))); }
  c=bank(c,A,u,2.3,.17,.40,.0011,.13,.62);
  c=bank(c,B,u,2.5,.02,.80,.0021,.58,.34);
  c=bank(c,C,u,2.9,-.12,.80,.0036,.31,.10);
  c=mix(c,mix(H,L,.35),.30*smoothstep(.20,-.02,u.y));
  o=vec4(c+(h(p)+h(p+71.7)-1.)/255.,1.);
}`;

// zenith, horizon, lit cloud, shaded cloud, sun glow, stars
export const MOODS = {
  dawn: [[.35, .50, .85], [1, .85, .78], [1, .965, .93], [.63, .60, .82], [1, .80, .62], 0],
  day: [[.13, .41, .87], [.72, .87, 1], [1, 1, 1], [.43, .59, .87], [1, .99, .95], 0],
  dusk: [[.20, .22, .56], [1, .68, .53], [1, .85, .74], [.44, .35, .61], [1, .62, .38], .35],
  night: [[.025, .05, .16], [.15, .24, .47], [.50, .60, .86], [.085, .13, .31], [.36, .48, .82], 1],
};
export const moodNow = (d = new Date()) => { const t = d.getHours() + d.getMinutes() / 60; return t < 5 || t >= 19.5 ? 'night' : t < 7.5 ? 'dawn' : t < 17 ? 'day' : 'dusk'; };

// One sky for the whole session: the clouds behind the first run are still there on the home page after it.
let t0 = 40 + Math.random() * 1600;
const PLATES = ['far', 'mid', 'near'], got = {};
const plate = n => got[n] ??= (async () => { const i = new Image(); i.src = `sky/${n}`; await i.decode(); return i; })().catch(e => { delete got[n]; throw e; });

/** `rest`: one picture that never moves. */
export function sky(canvas, mood = 'day', rest = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
  if (!gl) return Object.assign(() => {}, { turn() {} });
  const make = frag => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
    }
    gl.linkProgram(p);
    return p;
  };
  const pack = make(PACK), show = make(SHOW), at = (p, n) => gl.getUniformLocation(p, n), weak = lite();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.useProgram(show);
  const u = Object.fromEntries([...'RTNZHLSGABC'].map(n => [n, at(show, n)]));
  ['A', 'B', 'C'].forEach((n, i) => gl.uniform1i(u[n], i));
  const mix = (a, b, x) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], x)) : a + (b - a) * x;
  const paint = (m, to = m, x = 0) => { const v = mix(MOODS[m] ?? MOODS.day, MOODS[to] ?? MOODS.day, x); gl.useProgram(show); ['Z', 'H', 'L', 'S', 'G'].forEach((k, i) => gl.uniform3fv(u[k], v[i])); gl.uniform1f(u.N, v[5]); };
  paint(mood);

  const load = (img, unit) => {
    const from = gl.createTexture(), tex = gl.createTexture(), fb = gl.createFramebuffer(), k = weak ? 2 : 1, w = img.width / k, ht = img.height / 3 / k;
    gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, from);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
    for (const m of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, m, gl.LINEAR);
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 4, gl.RGBA8, w, ht);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.useProgram(pack); gl.uniform1i(at(pack, 'P'), 7); gl.uniform2f(at(pack, 'R'), w, ht);
    gl.viewport(0, 0, w, ht); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(from);
  };
  const still = rest || matchMedia('(prefers-reduced-motion: reduce)').matches || set.motion === 'off';
  // The wind drops when nobody has touched Shifter for a while or another window is in front.
  let ready = false, gone = false, dirty = true, clock = t0, at0 = t0, pace = still ? 0 : 1, awake = Date.now(), id = 0, last = 0, mean = 16, slow = weak, stuck = still, part = 0, calm = 0;
  Promise.all(PLATES.map(plate)).then(l => { if (gone) return; l.forEach(load); ready = true; wake(); }, () => {});
  const seen = () => !stuck && Date.now() - awake < 300000 && info.front !== false;
  const wake = () => { id ||= requestAnimationFrame(draw); };
  const touch = () => { awake = Date.now(); if (!stuck) wake(); };
  addEventListener('pointermove', touch, { passive: true });
  const fit = () => { const k = Math.min(devicePixelRatio, 1.5) * (weak ? .6 : 1); return [Math.max(320, Math.round(canvas.clientWidth * k)), Math.max(180, Math.round(canvas.clientHeight * k))]; };
  function draw(now) {
    id = 0;
    if (!ready || !canvas.clientWidth) { last = 0; return; } // put aside until the home page is back
    const on = seen();
    if (document.hidden || !dirty && !on && pace < .01) { last = 0; return; }
    wake();
    // Every frame of a usual screen. A machine that cannot keep up gets an even thirty, and one that cannot do that either a still sky.
    if (!dirty && (now < calm || now - last < (slow ? 15 : 5))) return;
    if (last && now - last < 400) { mean += (now - last - mean) * .02; if (mean > 27 && !slow) slow = true; if (mean > 90) stuck = true; }
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    pace += ((on ? 1 : 0) - pace) * Math.min(1, dt * 1.6);
    clock += dt * pace;
    // The clouds move less than a point between two whole pictures, so a picture may arrive in three bands: no frame ever carries all of it.
    const [w, h] = fit();
    // A frame can run before ResizeObserver. Resizing clears every band.
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w; canvas.height = h;
      dirty = true;
    }
    if (dirty || !part) at0 = clock;
    gl.useProgram(show); gl.viewport(0, 0, w, h);
    gl.uniform2f(u.R, w, h); gl.uniform1f(u.T, at0);
    if (!dirty) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, Math.floor(h * part / 3), w, Math.ceil(h / 3) + 1); }
    gl.drawArrays(gl.TRIANGLES, 0, 3); gl.disable(gl.SCISSOR_TEST);
    part = dirty ? 0 : (part + 1) % 3; dirty = false;
    canvas.classList.add('lit');
  }
  const eye = new ResizeObserver(() => { if (canvas.clientWidth) { const [w, h] = fit(); dirty ||= canvas.width !== w || canvas.height !== h; calm = performance.now() + 650; awake = Date.now(); wake(); } });
  eye.observe(canvas);
  const resume = () => { if (!document.hidden) { dirty = true; last = 0; wake(); } };
  document.addEventListener('visibilitychange', resume);
  const stop = () => { gone = true; t0 = clock; eye.disconnect(); document.removeEventListener('visibilitychange', resume); removeEventListener('pointermove', touch); cancelAnimationFrame(id); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  /** Moves the light between two moods. */
  stop.turn = (a, b, x) => { paint(a, b, x); dirty = true; wake(); };
  return stop;
}
