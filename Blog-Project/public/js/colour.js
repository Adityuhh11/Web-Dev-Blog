// Colours for a print, worked out so the words can always be read. OKLCH in, #rrggbb out.
const lin = v => (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4), gam = v => (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const rgb = h => [1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16) / 255));
const light = h => { const [r, g, b] = rgb(h); return .2126 * r + .7152 * g + .0722 * b; };
export const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

export function hex(L, C, H) {
  const t = H * Math.PI / 180;
  for (; ; C *= .94) {                                   // less colour until the screen can show it
    const a = C * Math.cos(t), b = C * Math.sin(t);
    const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
    const c = [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
    if (C < .002 || c.every(v => v > -.0005 && v < 1.0005)) return '#' + c.map(v => Math.round(gam(Math.min(1, Math.max(0, v))) * 255).toString(16).padStart(2, '0')).join('');
  }
}
export function hue(h) {
  const [r, g, b] = rgb(h), l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b);
  return (Math.atan2(.0259040371 * l + .7827717662 * m - .808675766 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s) * 180 / Math.PI + 360) % 360;
}
// a whole set from three choices: dark or light, the hue of the rim, the tint of the paper
export function mix(dark, rim, tint) {
  const paper = dark ? hex(.15, .018, tint) : hex(.955, .02, tint), ink = dark ? hex(.94, .015, tint) : hex(.17, .02, tint);
  let L = dark ? .66 : .55, edge;
  do { edge = hex(L, .2, rim); L += dark ? .01 : -.01; } while (contrast(edge, paper) < 4.6 && L > 0 && L < 1);
  return { ink, paper, edge };
}
