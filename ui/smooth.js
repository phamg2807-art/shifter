// More frames for a video than it has: the graphics card finds how each part of the picture moved between two frames and
// draws the moments in between, as many as the screen can show. Nothing leaves the card, and no picture is read back.
// `shipFrames` is the part that works on any two pictures, `shipSmooth` ties it to a playing video.
const shipFrames = surface => {
  const g = surface.getContext('webgl2', { alpha: false, antialias: false, depth: false, desynchronized: true, powerPreference: 'high-performance' });
  if (!g || !g.getExtension('EXT_color_buffer_float') && !g.getExtension('EXT_color_buffer_half_float')) return null;
  const VERT = `#version 300 es
out vec2 p;void main(){p=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(p*2.-1.,0,1);}`;
  const HEAD = '#version 300 es\nprecision highp float;precision highp sampler2D;in vec2 p;out vec4 o;';
  const build = src => {
    const P = g.createProgram(), at = {};
    for (const [k, x] of [[g.VERTEX_SHADER, VERT], [g.FRAGMENT_SHADER, HEAD + src]]) { const s = g.createShader(k); g.shaderSource(s, x); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); g.attachShader(P, s); }
    g.linkProgram(P);
    return { P, u: n => at[n] ??= g.getUniformLocation(P, n) };
  };
  // Brightness only, small: enough to see movement.
  const small = build('uniform sampler2D a;void main(){vec2 d=.25*fwidth(p);vec3 c=texture(a,p+d).rgb+texture(a,p-d).rgb+texture(a,p+vec2(d.x,-d.y)).rgb+texture(a,p+vec2(-d.x,d.y)).rgb;o=vec4(dot(c*.25,vec3(.299,.587,.114)));}');
  // For a point halfway in time: the movement v for which the old picture at p-v/2 looks like the new one at p+v/2.
  // From coarse to fine, each step starts from what its neighbours and the last pair of frames found.
  const flow = build(`uniform sampler2D a,b,c,q;uniform float l;uniform vec2 px,cx;uniform bool first;
float cost(vec2 v){float s=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 d=p+vec2(x,y)*px*1.25;s+=abs(textureLod(a,d-v*.5,l).r-textureLod(b,d+v*.5,l).r);}return s/9.;}
void main(){vec2 m=first?vec2(0):texture(c,p).xy,v=vec2(0);float e=cost(v)-.002;
#define TRY(w) {vec2 k=w;float n=cost(k)+.0012*length((k-m)/px);if(n<e){e=n;v=k;}}
TRY(texture(q,p).xy)if(!first){TRY(m)TRY(texture(c,p+vec2(cx.x,0)).xy)TRY(texture(c,p-vec2(cx.x,0)).xy)TRY(texture(c,p+vec2(0,cx.y)).xy)TRY(texture(c,p-vec2(0,cx.y)).xy)}
for(float r=2.;r>.4;r*=.5){vec2 z=v;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)if(x!=0||y!=0)TRY(z+vec2(x,y)*px*r)}
o=vec4(v,cost(v),1);}`);
  // A vector that agrees least with its surroundings is a mistake: the one closest to all others takes its place.
  const calm = build(`uniform sampler2D c;uniform vec2 px;void main(){vec3 s[9];int n=0;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s[n++]=texture(c,p+vec2(x,y)*px).xyz;
float e=1e9;vec3 k=s[4];for(int i=0;i<9;i++){float d=0.;for(int j=0;j<9;j++)d+=length(s[i].xy-s[j].xy);if(d<e){e=d;k=s[i];}}o=vec4(k,1);}`);
  const show = build(`uniform sampler2D a,b,c;uniform float t;void main(){vec2 d=vec2(p.x,1.-p.y);vec3 f=texture(c,d).xyz;
if(textureLod(c,vec2(.5),12.).z>.085){o=texture(b,d);return;}
vec4 A=texture(a,d-f.xy*t),B=texture(b,d+f.xy*(1.-t));float w=smoothstep(.10,.32,length(A.rgb-B.rgb));o=vec4(mix(mix(A,B,t),t<.5?A:B,w).rgb,1);}`);
  const tex = (n = 1) => Array.from({ length: n }, () => { const x = g.createTexture(); g.bindTexture(g.TEXTURE_2D, x); for (const [k, v] of [[g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR]]) g.texParameteri(g.TEXTURE_2D, k, v); return x; });
  g.bindVertexArray(g.createVertexArray());
  const fb = g.createFramebuffer(), LEVELS = 6;
  let pic = tex(2), lum = tex(2), steps = [], last, done, W = 0, H = 0, w = 0, z = 0, have = 0;
  const size = l => [Math.max(2, w >> l), Math.max(2, z >> l)];
  const use = (s, target, tw, th, ...maps) => {
    g.useProgram(s.P);
    maps.forEach(([n, x], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, x); g.uniform1i(s.u(n), i); });
    if (target) { g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, target, 0); } else g.bindFramebuffer(g.FRAMEBUFFER, null);
    g.viewport(0, 0, tw, th);
  };
  const run = () => g.drawArrays(g.TRIANGLES, 0, 3);
  const lay = (iw, ih) => {
    W = iw; H = ih; w = 480; z = Math.max(16, Math.round(480 * ih / iw)); have = 0;
    [...steps, last, done].forEach(x => x && g.deleteTexture(x)); lum.forEach(x => g.deleteTexture(x));
    lum = tex(2); for (const x of lum) { g.bindTexture(g.TEXTURE_2D, x); g.texStorage2D(g.TEXTURE_2D, 7, g.R8, w, z); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); }
    const store = (x, l, m = 1) => { g.bindTexture(g.TEXTURE_2D, x); g.texStorage2D(g.TEXTURE_2D, m, g.RGBA16F, ...size(l)); if (m > 1) g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_NEAREST); return x; };
    steps = Array.from({ length: LEVELS }, (_, l) => l ? store(tex()[0], l) : null);
    [last, done] = tex(2).map(x => store(x, 1, Math.floor(Math.log2(Math.max(...size(1)))) + 1));
  };
  return {
    g,
    /** Takes the next picture and works out how it moved from the one before. */
    push(src, iw, ih) {
      if (iw !== W || ih !== H) lay(iw, ih);
      pic.reverse(); lum.reverse();
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, pic[1]);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA8, g.RGBA, g.UNSIGNED_BYTE, src);
      use(small, lum[1], w, z, ['a', pic[1]]); run();
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, lum[1]); g.generateMipmap(g.TEXTURE_2D);
      if (++have < 2) return;
      [last, done] = [done, last];
      for (let l = LEVELS - 1; l >= 1; l--) {
        const [tw, th] = size(l), top = l === LEVELS - 1, [cw, ch] = size(Math.min(LEVELS - 1, l + 1));
        use(flow, steps[l], tw, th, ['a', lum[0]], ['b', lum[1]], ['q', last], ['c', top ? last : steps[l + 1]]);
        g.uniform1f(flow.u('l'), l); g.uniform2f(flow.u('px'), 1 / tw, 1 / th); g.uniform2f(flow.u('cx'), 1 / cw, 1 / ch); g.uniform1i(flow.u('first'), top); run();
      }
      const [tw, th] = size(1);
      use(calm, done, tw, th, ['c', steps[1]]); g.uniform2f(calm.u('px'), 1 / tw, 1 / th); run();
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, done); g.generateMipmap(g.TEXTURE_2D);
    },
    /** Draws the moment t between the last two pictures: 0 is the older one, 1 the newer. */
    draw(t, cw, ch) {
      if (have < 2) return false;
      if (surface.width !== cw || surface.height !== ch) { surface.width = cw; surface.height = ch; }
      use(show, null, cw, ch, ['a', pic[0]], ['b', pic[1]], ['c', done]); g.uniform1f(show.u('t'), t); run();
      return true;
    },
    forget() { have = 0; },
    end() { g.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
};

/** Lays the smooth picture over a video. `cap` is the most frames per second, 0 for as many as the screen shows. */
const shipSmooth = (v, cap, tell) => {
  const c = document.createElement('canvas');
  c.className = 'ship-smooth';
  let f;
  try { f = shipFrames(c.transferControlToOffscreen()); } catch { f = null; }
  if (!f || !v.requestVideoFrameCallback) { tell(tr("This graphics card can't add frames")); return null; }
  let on = true, ask = 0, raf = 0, came = 0, gap = 0, media = -1, drawn = 0, screen = 0, before = 0, slow = 0, made = 0, since = 0;
  v.after(c);
  const place = () => { for (const k of ['left', 'top', 'width', 'height']) c.style[k] = v.style[k] || ''; };
  const eye = new MutationObserver(place); eye.observe(v, { attributes: true, attributeFilter: ['style'] }); place();
  const stop = why => { if (!on) return; on = false; v.cancelVideoFrameCallback(ask); cancelAnimationFrame(raf); eye.disconnect(); f.end(); c.remove(); if (why) tell(why); };
  const target = () => { const s = 1000 / (screen || 16.7); return cap ? Math.min(cap, s) : s; };
  const paint = now => {
    raf = 0;
    if (!on || v.paused || document.hidden) { c.hidden = v.paused; before = 0; return; }
    raf = requestAnimationFrame(paint);
    if (before && now - before < 60) screen += (now - before - screen) * (screen ? .05 : 1);
    before = now;
    // Nothing to add when the video already has about as many frames as would be shown, or stands still.
    const fits = gap > 4 && gap < 120 && 1000 / gap < target() * .8;
    if (!fits || now - came > gap * 2.5) { c.hidden = true; since = 0; return; }
    // `drawn` keeps the even beat of the chosen rate, so 120 on a 144 Hz screen really is 120 on average.
    if (now < drawn - screen * .5) return;
    drawn = Math.max(drawn, now - 40) + 1000 / target();
    const k = Math.min(1, devicePixelRatio * c.clientWidth / v.videoWidth || 1);
    if (f.g.isContextLost()) return stop(tr('The graphics card restarted, smoothing is off'));
    if (f.draw(Math.max(0, Math.min(1, (now - came) / gap)), Math.max(2, Math.round(v.videoWidth * k)), Math.max(2, Math.round(v.videoHeight * k)))) c.hidden = false;
    // A machine that cannot keep up gets its plain video back.
    made++; since ||= now;
    if (now - since > 2000) { slow = made / (now - since) * 1000 < target() * .55 ? slow + 1 : 0; api.fps = Math.round(made / (now - since) * 1000); made = 0; since = now; if (slow > 2) stop(tr("This computer couldn't keep up, smoothing is off")); }
  };
  const frame = (now, m) => {
    if (!on) return;
    ask = v.requestVideoFrameCallback(frame);
    raf ||= requestAnimationFrame(paint);
    const d = (m.mediaTime - media) * 1000 / v.playbackRate;
    if (!d) return;
    // After a jump in time the two pictures have nothing to do with each other.
    if (d < 0 || d > 250) { f.forget(); gap = 0; } else gap = gap ? gap + (d - gap) * .2 : d;
    media = m.mediaTime; came = now;
    if (gap && 1000 / gap > target() * .8 && screen) return;
    try { f.push(v, m.width, m.height); } catch { stop(tr("This video doesn't allow its picture to be processed")); }
  };
  ask = v.requestVideoFrameCallback(frame);
  const api = { stop, v, cap, fps: 0, busy: () => !c.hidden, set limit(n) { cap = api.cap = n; }, source: () => gap ? Math.round(1000 / gap) : 0 };
  return api;
};
