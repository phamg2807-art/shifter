// Colours made from one the user picked. Counted in OKLCH, where the same lightness looks equally light in every hue.
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
export const isHex = t => /^#[0-9a-f]{6}$/i.test(t ?? '');
export const rgbOf = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
/** Lightness 0 to 1, colourfulness 0 to about .3, hue 0 to 360. */
export function lchOf(hex) {
  const [r, g, b] = rgbOf(hex).map(v => lin(v / 255)), [l, m, s] = [.4122214708 * r + .5363325363 * g + .0514459929 * b, .2119034982 * r + .6806995451 * g + .1073969566 * b, .0883024619 * r + .2817188376 * g + .6299787005 * b].map(Math.cbrt);
  const a = 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, c = .0259040371 * l + .7827717662 * m - .808675766 * s;
  return [.2104542553 * l + .793617785 * m - .0040720468 * s, Math.hypot(a, c), (Math.atan2(c, a) * 180 / Math.PI + 360) % 360];
}
function raw([L, C, H]) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
}
/** The nearest colour a screen can show: the hue and lightness stay, the colourfulness gives way. */
export function hexOf([L, C, H]) {
  let v = raw([L, C, H]);
  for (let i = 0; i < 40 && v.some(x => x < -.0005 || x > 1.0005); i++) v = raw([L, C *= .92, H]);
  return `#${v.map(x => Math.round(Math.min(1, Math.max(0, gam(Math.max(0, x)))) * 255).toString(16).padStart(2, '0')).join('')}`;
}
const within = (v, a, b) => Math.max(a, Math.min(b, v));
/** Everything a look needs, in the order of TINTS: name, accent, three frame stops, accents for dark and OLED, the second colour. */
export function tintFrom(seed, frame = seed, name = '') {
  const [l, c, h] = lchOf(seed), [, fc, fh] = lchOf(isHex(frame) ? frame : seed), k = Math.min(1, fc / .16), day = hexOf([within(l, .36, .53), c, h]);
  return [name, day, [[214, ...rgbOf(hexOf([.988, .008 * k, fh]))], [198, ...rgbOf(hexOf([.95, .028 * k, fh]))], [208, ...rgbOf(hexOf([.90, .055 * k, fh]))]], hexOf([within(l, .73, .84), Math.min(c, .15), h]), hexOf([within(l, .7, .82), Math.min(c, .17), h]), [hexOf([.53, c * .95, h + 28]), hexOf([.8, Math.min(c, .14), h + 28])]];
}
const f = hex => rgbOf(hex).map(v => v / 255);
/** A sky between two colours, as sky.js wants it: zenith, horizon, lit cloud, shaded cloud, glow, stars. */
export function skyFrom([top, low]) {
  const [tl, tc, th] = lchOf(top), [ll, lc, lh] = lchOf(low), night = tl < .3 && ll < .55;
  return [f(top), f(low), f(hexOf([night ? .72 : .985, Math.min(lc, .03), lh])), f(hexOf([night ? .3 : within((tl + ll) / 2, .5, .72), Math.min(tc, .09), th])), f(hexOf([night ? .7 : .93, Math.min(lc, .09), lh])), night ? 1 : tl < .42 ? .35 : 0];
}
/** Whether white letters would be lost on it. */
export const pale = hex => lchOf(hex)[0] > .76;
