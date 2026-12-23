// The start page's sky: a sea of white clouds at full sharpness that drifts past. A cloud picture is far too dear to draw for
// every frame, so one is drawn strip by strip over most of a second, together with how far away each point is. In between,
// every point of the last two pictures is moved to where the wind has taken it by now, which costs next to nothing.
import { info, lite, set } from './app.js';
const WIND = `const vec3 V=vec3(.085,0.,.034);
/** Where the point under pixel x was \`dt\` seconds ago. e: nearness, 0 for the open sky, which stands still. */
vec2 was(vec2 x,float e,float dt,vec2 R){
  if(e<.02) return x;
  vec2 u=(x-.5*R)/R.y; vec3 p=normalize(vec3(u.x,u.y+.30,1.25))*(1.9/e)+V*dt;
  return (p.xy*1.25/p.z-vec2(0.,.30))*R.y+.5*R; }
// Taken from around the pixel: nearness is as grainy as the sampling, and neighbours must not fly apart.
float close(sampler2D D,vec2 x,vec2 R){ vec2 d=vec2(1.5,.5); return .25*(texture(D,(x+d)/R).r+texture(D,(x-d)/R).r+texture(D,(x+vec2(-d.y,d.x))/R).r+texture(D,(x+vec2(d.y,-d.x))/R).r); }
vec2 back(sampler2D D,vec2 x,float dt,vec2 R){ vec2 y=was(x,close(D,x,R),dt,R); return was(x,close(D,y,R),dt,R); }`;
const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T,K,N,J,B; uniform vec3 Z,H,L,S,G; uniform sampler2D P,D; layout(location=0) out vec4 o; layout(location=1) out vec4 near;
${WIND}
float h(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat3 TURN=mat3(0.,1.302,1.736,-1.302,1.389,-1.042,-1.736,-1.042,.781); // turned and 2.17 times finer, so no octave shows the grid of the last
// Billows: rounded tops with sharp creases, the look of cumulus.
float puff(vec3 p,int k){ float a=.55,s=0.; for(int i=0;i<k;i++){ s+=a*abs(2.*n(p)-1.); p=TURN*p+vec3(3.1,1.7,5.3); a*=.54; } return s; }
/** How deep inside the cloud a point lies; below zero is open air. */
float deep(vec3 p,int k){
  vec3 q=p+T*V;
  float a=n(vec3(q.xz*.27,1.)), top=3.0*a*a+.7*n(vec3(q.xz*.75,7.))-.95+.09*p.x*p.x/(1.+.16*p.z*p.z);
  return (top-p.y)*1.25+(puff(q*1.15-vec3(0.,T*.016,0.),k)-.46)*2.7;
}
void main(){
  vec2 u=(gl_FragCoord.xy-.5*R)/R.y;
  vec3 ro=vec3(0.,1.35,0.), rd=normalize(vec3(u.x,u.y+.30,1.25));
  vec3 sun=normalize(vec3(-.6,.62,.1));
  float up=clamp(rd.y*1.55+.02,0.,1.);
  vec3 sky=mix(H,Z,1.05*pow(up*up/(up+.07),.72));
  sky=mix(sky,G,.55*pow(max(dot(rd,normalize(vec3(-.75,.32,.8))),0.),9.));
  if(N>0.){ vec2 q=u*R.y/3.; vec2 c0=floor(q); float s0=h(vec3(c0,3.)); vec2 at=vec2(h(vec3(c0,5.)),h(vec3(c0,8.)));
    sky+=N*step(.9965,s0)*up*(.55+.45*sin(T*1.7+s0*900.))*smoothstep(.75,.1,length(fract(q)-.2-.6*at)); }
  vec4 c=vec4(0.); float far0=0.;
  float t=1.9,j=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*J,vec2(.06711056,.00583715))));
  for(int i=0;i<96&&c.a<.985&&t<24.;i++){
    float w=max(.045,(.026+.036*(1.-min(1.,c.a*3.)))*t);
    vec3 p=ro+rd*(t+w*j);
    if(p.y>4.6&&rd.y>0.) break;
    float d=clamp(deep(p,6)*3.,0.,1.)*smoothstep(1.9,3.4,t);
    if(d>.02){
      float far=max(0.,deep(p+sun*.10,6))*2.+max(0.,deep(p+sun*.42,4))*.8;
      float lit=clamp(exp(-far*1.15)*1.05+p.y*.07,0.,1.);
      vec3 col=mix(S,L,lit);
      col=mix(col,H,1.-exp(-.0022*t*t));
      float a=clamp(d*.85,0.,1.);
      far0+=t*a*(1.-c.a);
      c+=vec4(col*a,a)*(1.-c.a);
    }
    t+=w;
  }
  float e=c.a>.12?1.9*c.a/far0:0.;
  vec2 y=back(D,gl_FragCoord.xy,B,R)/R;
  // Open sky has no grain, so what a cloud leaves behind there may go sooner.
  o=vec4(mix(texture(P,y).rgb,sky*(1.-c.a)+c.rgb,c.a<.01?max(K,.35):K),1.);
  near=vec4(mix(texture(D,y).r,e,max(K,.35)));
}`;
// The finer picture is rounded to the screen's 256 steps with a little noise, or slow colour changes would show as bands.
const SHOW = `#version 300 es
precision highp float; uniform sampler2D P,D,Q,E; uniform vec2 R; uniform float A,B,X,C; out vec4 o;
${WIND}
float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
// The sea of clouds breathes: slow swells of a few points pass through it, the open sky above stays where it is.
vec2 swell(vec2 p){ vec2 u=p/R.y; float k=smoothstep(.78,.30,u.y);
  return p+k*R.y*vec2(.0030*sin(C*.31+u.y*6.+u.x*1.3),.0062*sin(C*.44+u.x*2.6)+.0028*sin(C*.73-u.x*5.7+u.y*3.)); }
void main(){ vec2 p=swell(gl_FragCoord.xy); o=vec4(mix(texture(P,back(D,p,A,R)/R).rgb,texture(Q,back(E,p,B,R)/R).rgb,X)+(h(p)+h(p+71.7)-1.)/255.,1.); }`;

// zenith, horizon, lit cloud, shaded cloud, sun glow, stars
const MOODS = {
  dawn: [[.36, .50, .86], [1, .86, .80], [1, .97, .94], [.62, .58, .82], [1, .80, .62], 0],
  day: [[.16, .44, .90], [.82, .91, 1], [1, 1, 1], [.40, .57, .87], [1, .99, .96], 0],
  dusk: [[.22, .24, .60], [1, .70, .56], [1, .86, .76], [.42, .34, .62], [1, .62, .38], .35],
  night: [[.03, .06, .19], [.17, .27, .52], [.62, .72, .95], [.09, .14, .34], [.44, .56, .90], 1],
};
export const moodNow = (d = new Date()) => { const t = d.getHours() + d.getMinutes() / 60; return t < 5 || t >= 19.5 ? 'night' : t < 7.5 ? 'dawn' : t < 17 ? 'day' : 'dusk'; };

// One sky for the whole session: the clouds behind the first run are still there on the home page after it.
let t0 = 40 + Math.random() * 1600;

/** `rest`: one picture that never moves. */
export function sky(canvas, mood = 'day', rest = false) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'low-power', preserveDrawingBuffer: true });
  if (!gl) return Object.assign(() => {}, { turn() {} });
  const make = frag => {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0,1);}'], [gl.FRAGMENT_SHADER, frag]]) {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
      gl.attachShader(p, x);
    }
    gl.linkProgram(p);
    return p;
  };
  const p = make(FRAG), show = make(SHOW);
  gl.useProgram(p);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const at = (p, l) => Object.fromEntries([...l].map(n => [n, gl.getUniformLocation(p, n)])), u = at(p, 'RTKJBPD'), v = at(show, 'RABXCPDQE');
  gl.uniform1i(u.D, 1);
  gl.useProgram(show); gl.uniform1i(v.D, 1); gl.uniform1i(v.Q, 2); gl.uniform1i(v.E, 3); gl.useProgram(p);
  const mix = (a, b, x) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], x)) : a + (b - a) * x;
  const paint = (m, to = m, x = 0) => { const v = mix(MOODS[m] ?? MOODS.day, MOODS[to] ?? MOODS.day, x); ['Z', 'H', 'L', 'S', 'G'].forEach((k, i) => gl.uniform3fv(gl.getUniformLocation(p, k), v[i])); gl.uniform1f(gl.getUniformLocation(p, 'N'), v[5]); };
  paint(mood);
  // Three pictures: the two on show, and the one being drawn. Each takes over part of the one before it, moved to where it
  // belongs, which averages the sampling grain away.
  let pics = [], strip = 0, nth = 0, W = 0, H = 0, whole = false, ready = false;
  const alloc = (w, h) => {
    pics.forEach(b => { gl.deleteTexture(b.tex); gl.deleteTexture(b.near); gl.deleteFramebuffer(b.fb); });
    const layer = (f, k) => {
      const tex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h);
      for (const m of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, m, gl.LINEAR);
      for (const m of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, m, gl.CLAMP_TO_EDGE);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, k, gl.TEXTURE_2D, tex, 0);
      return tex;
    };
    pics = [0, 1, 2].map(() => {
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      const b = { fb, t: clock, tex: layer(gl.RGB10_A2, gl.COLOR_ATTACHMENT0), near: layer(gl.R8, gl.COLOR_ATTACHMENT1) };
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
      return b;
    });
    nth = strip = 0; whole = ready = false; [W, H] = [w, h];
    gl.viewport(0, 0, w, h);
  };
  const bind = (n, b) => { gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, b.tex); gl.activeTexture(gl.TEXTURE1 + n); gl.bindTexture(gl.TEXTURE_2D, b.near); };
  // A still sky is painted a few times, until the grain is averaged away, then costs nothing.
  const still = rest || lite() || matchMedia('(prefers-reduced-motion: reduce)').matches || set.motion === 'off', fine = lite() ? .75 : 1, STRIPS = 48;
  // STEP: seconds of wind from one picture to the next. FIRST: pictures of one moment before the wind sets in.
  const STEP = .9, FIRST = 6;
  // The wind drops when nobody has touched Shifter for a while or another window is in front.
  let clock = t0, pace = 0, awake = Date.now(), id = 0, last = 0, mean = 16, heavy = false;
  const seen = () => !still && Date.now() - awake < 300000 && info.front !== false;
  const touch = () => { awake = Date.now(); if (!still) id ||= requestAnimationFrame(draw); };
  addEventListener('pointermove', touch, { passive: true });
  /** Draws the next strip of the third picture. True when that picture is whole. */
  const paintStrip = () => {
    const [, b, c] = pics, moving = !still && nth >= FIRST;
    gl.useProgram(p);
    // All strips of one picture share one moment, or the clouds would tear where strips meet.
    if (!strip) { c.t = moving ? b.t + STEP : clock; gl.uniform2f(u.R, W, H); gl.uniform1f(u.T, c.t); gl.uniform1f(u.B, c.t - b.t); gl.uniform1f(u.K, Math.max(moving ? .2 : 0, 1 / (nth + 1))); gl.uniform1f(u.J, nth++ % 32); }
    bind(0, b);
    gl.bindFramebuffer(gl.FRAMEBUFFER, c.fb);
    const y0 = Math.floor(H * strip / STRIPS), y1 = Math.floor(H * (strip + 1) / STRIPS);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, W, y1 - y0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    return !(strip = (strip + 1) % STRIPS);
  };
  const next = () => { pics.push(pics.shift()); };
  const fit = () => { const k = Math.min(devicePixelRatio, 1.5) * fine; return [Math.max(320, Math.round(canvas.clientWidth * k)), Math.max(180, Math.round(canvas.clientHeight * k))]; };
  const draw = now => {
    id = 0;
    if (!canvas.clientWidth) { last = 0; return; } // put aside until the home page is back
    const on = seen();
    if (document.hidden || ready && !on && pace < .01) { last = 0; return; }
    id = requestAnimationFrame(draw);
    // Every frame of a usual screen. A machine that cannot keep up gets an even thirty, which looks calmer than an uneven forty.
    if (ready && now - last < (heavy || lite() ? 30 : 11)) return;
    if (ready && last && now - last < 200 && !heavy) { mean += (now - last - mean) * .02; heavy = mean > 27; }
    const dt = last ? Math.min(.1, (now - last) / 1000) : 0;
    last = now;
    const [w, h] = fit();
    if (W !== w || H !== h) alloc(w, h);
    // First the grain is averaged away, then one picture is drawn ahead, and then the wind sets in.
    if (!ready) {
      for (let i = 0; i < STRIPS / 8; i++) if (paintStrip()) { next(); put(); if (nth > 1) canvas.classList.add('lit'); break; }
      if (strip) return;
      if (nth > FIRST) ready = true; else if (still && nth === FIRST) { cancelAnimationFrame(id); id = 0; }
      return;
    }
    pace += ((on ? 1 : 0) - pace) * Math.min(1, dt * 1.6);
    clock += dt * pace;
    // Strips keep step with the clock, so every frame has the same small share and the picture is whole before its time.
    const due = Math.min(STRIPS, Math.ceil((clock - pics[0].t) / STEP * STRIPS * 1.12));
    for (let i = 0; i < 6 && !whole && strip < due; i++) whole = paintStrip();
    if (whole && clock >= pics[1].t) { whole = false; next(); }
    put();
  };
  const put = () => {
    const [a, b] = pics;
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.useProgram(show);
    bind(0, a); bind(2, b);
    gl.uniform2f(v.R, W, H); gl.uniform1f(v.C, clock); gl.uniform1f(v.A, clock - a.t); gl.uniform1f(v.B, clock - b.t); gl.uniform1f(v.X, b.t > a.t ? Math.min(1, Math.max(0, (clock - a.t) / (b.t - a.t))) : 1);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const eye = new ResizeObserver(() => {
    if (!canvas.clientWidth) return;
    const [w, h] = fit();
    if (still) { if (nth >= FIRST && w === W && h === H) return; nth = Math.min(nth, 1); }
    awake = Date.now(); id ||= requestAnimationFrame(draw);
  });
  eye.observe(canvas);
  const stop = () => { t0 = clock; eye.disconnect(); removeEventListener('pointermove', touch); cancelAnimationFrame(id); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  /** Moves the light between two moods. */
  stop.turn = (a, b, x) => { gl.useProgram(p); paint(a, b, x); if (still) nth = 1; id ||= requestAnimationFrame(draw); };
  return stop;
}
