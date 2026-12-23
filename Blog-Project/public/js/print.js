// Draws a picture as a two-ink dithered print on <canvas id="print">, with a thin coloured rim where ink meets paper.
// Same press as the portfolio's `still` branch. A print is { src, ink, paper, edge, focus: [x, y], grey, living }:
//   focus  the point kept in view when the screen crops the picture (0 to 1)
//   zoom   1 fills the space, more comes closer
//   grey   how much of the tone survives as grain (0 = hard black and white, 1 = all of it)
//   low, high  the tones that become black and white, for pictures that come in flat or dark
//   living the picture's green channel is a map of water: it moves, and prints in the edge colour
const FRAG = `#version 300 es
precision highp float;
uniform sampler2D pic0, pic1;
uniform vec4 fit0, fit1;                 // screen px -> picture: scale xy, offset zw
uniform vec2 tone0, tone1;               // tones that become black and white
uniform vec4 how0, how1;                 // grain, 1 on dark paper, 1 when living, left edge of the picture (px)
uniform vec3 ink0, paper0, edge0, ink1, paper1, edge1;
uniform float t, cell, turn, frame;
uniform vec2 size;                       // css px
uniform vec3 trail[14];                  // pointer: x, y, strength left
out vec4 o;
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
vec3 print(sampler2D pic, vec4 fit, vec2 tone, vec4 how, vec3 ink, vec3 paper, vec3 edge, vec2 px, float grain) {
  vec2 pic_ = vec2(textureSize(pic, 0)), uv = px * fit.xy + fit.zw, at = uv;
  float sea = 0.;
  if (how.z > .5) {
    sea = smoothstep(.2, .9, texture(pic, uv).g);
    vec2 p = uv * pic_;                  // long swells roll through, small ones ride on them
    float a = p.x * .011 + p.y * .017, n = noise(p / 150. + vec2(t * .10, -t * .07)) * 5.;
    at += vec2(sin(a - t * .9 + n), cos(a * .8 - t * .7 + n)) * vec2(9., 7.) * sea / pic_;
  }
  float L = texture(pic, at).r, soft = textureLod(pic, at, 2.1 + max(0., log2(fit.x * pic_.x * cell))).r;
  L = clamp((L - tone.x) / (tone.y - tone.x), 0., 1.); soft = clamp((soft - tone.x) / (tone.y - tone.x), 0., 1.);
  // the print thins out into the page: always at the foot, and at the left when it stands to one side
  float ragged = (noise(px / 46.) - .5) * .3;
  float out_ = smoothstep(.66, .98, px.y / size.y + ragged * .5);
  if (how.w > 0.) out_ = max(out_, 1. - smoothstep(0., .34, (px.x - how.w) / (size.x - how.w) + ragged * .6));
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.))) || grain < out_ * 1.05) return paper;
  bool light = L > .5 + (grain - .5) * how.x;
  if (how.y > .5) return light ? (soft < .5 ? edge : ink) : paper;
  if (light) return paper;
  return sea > .5 || soft > .42 ? edge : ink;
}
const float B[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
void main() {
  vec2 g = floor(vec2(gl_FragCoord.x, size.y / cell - gl_FragCoord.y)), px = (g + .5) * cell;
  float grain = (B[int(mod(g.y, 4.)) * 4 + int(mod(g.x, 4.))] + .5) / 16., shook = 0.;
  for (int i = 0; i < 14; i++) if (trail[i].z > 0.) { float r = 1. - distance(px, trail[i].xy) / 72.; if (r > 0.) shook = max(shook, r * r * trail[i].z); }
  if (shook > 0. && hash(g * .37 + frame) < shook * 1.1) px += (vec2(hash(g * .71 + frame), hash(g * .53 - frame)) - .5) * shook * vec2(76., 50.);
  vec3 c = print(pic0, fit0, tone0, how0, ink0, paper0, edge0, px, grain);
  if (turn > 0.) {                       // the next print bleeds in like ink through paper
    float n = noise(px / 170.) * .55 + noise(px / 34. + 9.) * .2 + grain * .07 + px.x / size.x * .16;
    if (n < turn * 1.05) c = print(pic1, fit1, tone1, how1, ink1, paper1, edge1, px, grain);
  }
  o = vec4(c, 1.);
}`;

const cv = document.getElementById('print');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TURN = 1, trail = [];
const gl = cv?.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: true });
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const isDark = p => { const [r, g, b] = rgb(p.paper); return r * .3 + g * .6 + b * .1 < .5; };
let U, view, now = null, next = null, turnAt = 0, wanted = null, raf = 0, seen = true, frames = 0;
const placed = [];                       // called with the picture's place on screen after every resize
export const onPlace = f => { placed.push(f); if (now) f(now, place(now)); };

const cache = new Map();
function load(p) {
  if (!cache.has(p.src)) cache.set(p.src, (async () => {
    // not img.decode(): it now and then rejects a perfectly good picture
    const img = new Image();
    await new Promise((done, fail) => { img.onload = done; img.onerror = () => fail(new Error('No picture at ' + p.src)); img.src = p.src; });
    const x = gl.createTexture();
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, x);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return { tex: x, w: img.naturalWidth, h: img.naturalHeight };
  })());
  return cache.get(p.src).then(d => Object.assign(p, d), e => { cache.delete(p.src); throw e; });
}

// on a wide screen upright pictures stand to the right; on an essay (data-aside) every picture does, so the title has clean paper
function place(p) {
  const aside = view.card || (('aside' in cv.dataset || p.w / p.h < 1.6) && view.w / view.h > 1.35), left = aside ? view.w * .42 : 0, W = view.w - left;
  const s = Math.max(W / p.w, view.h / p.h) * (p.zoom || 1), w = p.w * s, h = p.h * s, [fx, fy] = p.focus || [.5, .5];
  return { left, W, H: view.h, w, h, x: left + Math.min(0, Math.max(W - w, W * .5 - fx * w)), y: Math.min(0, Math.max(view.h - h, view.h * .5 - fy * h)) };
}

function setup() {
  const r = cv.getBoundingClientRect(), dpr = devicePixelRatio || 1, cell = Math.max(1, Math.round(1.25 * dpr)) / dpr;
  cv.width = Math.round(r.width / cell); cv.height = Math.round(r.height / cell);
  view = { w: cv.width * cell, h: cv.height * cell, cell };
  gl.viewport(0, 0, cv.width, cv.height);
  if (now) placed.forEach(f => f(now, place(now)));
}

function use(i, p) {
  const c = place(p);
  gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, p.tex); gl.uniform1i(U('pic' + i), i);
  gl.uniform4f(U('fit' + i), 1 / c.w, 1 / c.h, -c.x / c.w, -c.y / c.h);
  gl.uniform2f(U('tone' + i), p.low ?? 0, p.high ?? 1);
  gl.uniform4f(U('how' + i), p.grey ?? .5, isDark(p) ? 1 : 0, p.living ? 1 : 0, c.left);
  for (const k of ['ink', 'paper', 'edge']) gl.uniform3fv(U(k + i), rgb(p[k]));
}

function draw(ms) {
  raf = 0;
  if (!now) return;
  const t = ms / 1000;
  let turn = 0;
  if (next) { turn = Math.min(1, (t - turnAt) / TURN); if (turn >= 1) { now = next; next = null; turn = 0; } turn = turn * turn * (3 - 2 * turn); }
  use(0, now); use(1, next || now);
  while (trail.length && t - trail[0].t > .8) trail.shift();
  const q = new Float32Array(42); trail.forEach((p, i) => q.set([p.x, p.y, 1 - (t - p.t) / .8], i * 3));
  gl.uniform3fv(U('trail[0]'), q);
  gl.uniform2f(U('size'), view.w, view.h); gl.uniform1f(U('cell'), view.cell);
  gl.uniform1f(U('t'), still ? 0 : t % 3600); gl.uniform1f(U('turn'), turn); gl.uniform1f(U('frame'), frames++ % 97 * 1.37);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  cv.classList.add('drawn');
  // a still print costs nothing: frames run only while something moves
  if (next || trail.length || (now.living && seen && !still)) kick();
}
function kick() { if (now && !raf) raf = requestAnimationFrame(draw); }

export async function show(p) {
  if (!gl) return;
  wanted = p;
  try { await load(p); } catch (e) { console.warn(e); return; }          // a picture that fails to load leaves the last one up
  if (wanted !== p || (next || now) === p) return;
  if (next) now = next;
  if (!now || still) { now = p; next = null; placed.forEach(f => f(now, place(now))); }
  else { next = p; turnAt = performance.now() / 1000; }
  kick();
}
export const redraw = () => { if (now) { placed.forEach(f => f(now, place(now))); kick(); } };
export const clear = () => { wanted = now = next = null; cv.classList.remove('drawn'); };

// the picture a shared link shows: the title on the left, the print on the right, 1200 x 630
export async function card(p, title) {
  if (!gl) return null;
  await load(p); await document.fonts.load('80px Marcellus');
  const keep = [now, next]; now = p; next = null; trail.length = 0;
  view = { w: 1200, h: 630, cell: 2, card: true }; cv.width = 600; cv.height = 315; gl.viewport(0, 0, 600, 315);
  draw(performance.now());
  const out = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 }), c = out.getContext('2d');
  c.imageSmoothingEnabled = false; c.drawImage(cv, 0, 0, 1200, 630);
  [now, next] = keep; setup(); kick();
  c.fillStyle = p.ink; c.textBaseline = 'top';
  let size = 84, lines;
  for (; size > 34; size -= 4) {                       // the largest size at which the title fits its column
    c.font = `${size}px Marcellus`; lines = [''];
    for (const w of title.split(/\s+/)) { const t = (lines.at(-1) + ' ' + w).trim(); if (c.measureText(t).width > 520 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t; }
    if (lines.length * size * 1.08 < 440 && lines.every(l => c.measureText(l).width <= 520)) break;
  }
  lines.forEach((l, i) => c.fillText(l, 64, 72 + i * size * 1.08));
  c.font = '30px Marcellus'; c.fillText('Blog by Adi', 64, 536);
  return new Promise(done => out.toBlob(done, 'image/png'));
}
export const preload = p => gl && load(p).catch(() => {});

if (gl) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, '#version 300 es\nvoid main(){gl_Position=vec4(vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.,0,1);}'], [gl.FRAGMENT_SHADER, FRAG]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  const at = {}; U = k => at[k] ??= gl.getUniformLocation(prog, k);
  setup();
  new ResizeObserver(() => { setup(); kick(); }).observe(cv);
  // a still print is drawn once, so draw it again whenever the page may have missed that one frame
  for (const e of ['visibilitychange', 'pageshow']) addEventListener(e, kick, true);
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) kick(); }).observe(cv);
  if (!still) addEventListener('pointermove', e => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (y < 0 || y > r.height) return;
    trail.push({ x, y, t: performance.now() / 1000 }); if (trail.length > 14) trail.shift();
    kick();
  });
}
