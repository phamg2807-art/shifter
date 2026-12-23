// The start page's sky: a slow sea of white clouds at full sharpness. A picture is drawn strip by strip, so it stays cheap, and rests when unseen.
import { info, lite } from './app.js';
const FRAG = `#version 300 es
precision highp float;
uniform vec2 R; uniform float T,K,N,J; uniform vec3 Z,H,L,S,G; uniform sampler2D P; out vec4 o;
float h(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float n(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
const mat3 TURN=mat3(0.,1.302,1.736,-1.302,1.389,-1.042,-1.736,-1.042,.781); // turned and 2.17 times finer, so no octave shows the grid of the last
// Billows: rounded tops with sharp creases, the look of cumulus.
float puff(vec3 p,int k){ float a=.55,s=0.; for(int i=0;i<k;i++){ s+=a*abs(2.*n(p)-1.); p=TURN*p+vec3(3.1,1.7,5.3); a*=.54; } return s; }
/** How deep inside the cloud a point lies; below zero is open air. */
float deep(vec3 p,int k){
  vec3 q=p+vec3(T*.012,0.,T*.005);
  float a=n(vec3(q.xz*.27,1.)), top=3.0*a*a+.7*n(vec3(q.xz*.75,7.))-.95+.09*p.x*p.x/(1.+.16*p.z*p.z);
  return (top-p.y)*1.25+(puff(q*1.15,k)-.46)*2.7;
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
  vec4 c=vec4(0.);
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
      c+=vec4(col*a,a)*(1.-c.a);
    }
    t+=w;
  }
  o=vec4(mix(texelFetch(P,ivec2(gl_FragCoord.xy),0).rgb,sky*(1.-c.a)+c.rgb,K),1.);
}`;
// The finer picture is rounded to the screen's 256 steps with a little noise, or slow colour changes would show as bands.
const SHOW = `#version 300 es
precision highp float; uniform sampler2D P; out vec4 o;
float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ vec2 p=gl_FragCoord.xy; o=vec4(texelFetch(P,ivec2(p),0).rgb+(h(p)+h(p+71.7)-1.)/255.,1.); }`;

// zenith, horizon, lit cloud, shaded cloud, sun glow, stars
const MOODS = {
  dawn: [[.36, .50, .86], [1, .86, .80], [1, .97, .94], [.62, .58, .82], [1, .80, .62], 0],
  day: [[.16, .44, .90], [.82, .91, 1], [1, 1, 1], [.40, .57, .87], [1, .99, .96], 0],
  dusk: [[.22, .24, .60], [1, .70, .56], [1, .86, .76], [.42, .34, .62], [1, .62, .38], .35],
  night: [[.03, .06, .19], [.17, .27, .52], [.62, .72, .95], [.09, .14, .34], [.44, .56, .90], 1],
};
export const moodNow = (d = new Date()) => { const t = d.getHours() + d.getMinutes() / 60; return t < 5 || t >= 19.5 ? 'night' : t < 7.5 ? 'dawn' : t < 17 ? 'day' : 'dusk'; };

// One sky for the whole session: the clouds behind the first run are still there on the home page after it.
const t0 = 40 + Math.random() * 1600;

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
  const [uR, uT, uK, uJ] = [...'RTKJ'].map(n => gl.getUniformLocation(p, n));
  const mix = (a, b, x) => Array.isArray(a) ? a.map((v, i) => mix(v, b[i], x)) : a + (b - a) * x;
  const paint = (m, to = m, x = 0) => { const v = mix(MOODS[m] ?? MOODS.day, MOODS[to] ?? MOODS.day, x); ['Z', 'H', 'L', 'S', 'G'].forEach((k, i) => gl.uniform3fv(gl.getUniformLocation(p, k), v[i])); gl.uniform1f(gl.getUniformLocation(p, 'N'), v[5]); };
  paint(mood);
  // Each picture is blended into the last one, which averages the sampling grain away.
  let bufs = [], turn = 0, strip = 0, nth = 0;
  const alloc = (w, h) => {
    bufs.forEach(b => { gl.deleteTexture(b.tex); gl.deleteFramebuffer(b.fb); });
    bufs = [0, 1].map(() => {
      const tex = gl.createTexture(), fb = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGB10_A2, w, h);
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { tex, fb };
    });
    nth = strip = 0;
  };
  // A still sky is painted a few times, until the grain is averaged away, then costs nothing.
  const still = rest || lite() || matchMedia('(prefers-reduced-motion: reduce)').matches, fine = lite() ? .75 : 1, STRIPS = lite() ? 8 : 4;
  // Clouds also rest when nobody has touched Shifter for a while: they drift too slowly to be missed.
  const ROUNDS = 8 * STRIPS;
  let left = ROUNDS, awake = Date.now();
  const touch = () => { awake = Date.now(); if (!id && !still) id = requestAnimationFrame(draw); };
  addEventListener('pointermove', touch, { passive: true });
  let id = 0, last = -1e9;
  const draw = now => {
    id = (still || Date.now() - awake > 25000) && left <= 0 && !strip ? 0 : requestAnimationFrame(draw);
    if (now - last < (left > 0 ? 24 : 82) || document.hidden || info.front === false && left <= 0 && !strip) return;
    last = now; left--;
    const k = Math.min(devicePixelRatio, 1.5) * fine, w = Math.max(320, Math.round(canvas.clientWidth * k)), h = Math.max(180, Math.round(canvas.clientHeight * k));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); alloc(w, h); }
    gl.useProgram(p);
    // All strips of one picture share one moment, or the clouds would tear where strips meet.
    if (!strip) { turn ^= 1; gl.uniform2f(uR, w, h); gl.uniform1f(uT, t0 + (still ? 0 : now / 1000)); gl.uniform1f(uK, Math.max(still ? 0 : .3, 1 / (nth + 1))); gl.uniform1f(uJ, nth++ % 32); }
    gl.bindTexture(gl.TEXTURE_2D, bufs[turn ^ 1].tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, bufs[turn].fb);
    const y0 = Math.floor(h * strip / STRIPS), y1 = Math.floor(h * (strip + 1) / STRIPS);
    gl.enable(gl.SCISSOR_TEST); gl.scissor(0, y0, w, y1 - y0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.SCISSOR_TEST);
    strip = (strip + 1) % STRIPS;
    if (strip) return;
    gl.useProgram(show);
    gl.bindTexture(gl.TEXTURE_2D, bufs[turn].tex);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const eye = new ResizeObserver(() => { left = ROUNDS; id ||= requestAnimationFrame(draw); });
  eye.observe(canvas);
  const stop = () => { eye.disconnect(); removeEventListener('pointermove', touch); cancelAnimationFrame(id); gl.getExtension('WEBGL_lose_context')?.loseContext(); };
  /** Moves the light between two moods. */
  stop.turn = (a, b, x) => { gl.useProgram(p); paint(a, b, x); nth = 1; left = ROUNDS; id ||= requestAnimationFrame(draw); };
  return stop;
}
