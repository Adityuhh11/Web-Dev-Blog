// The editor is the essay page itself: what you type and the print you pick look as they will when published.
import { show, redraw, clear, card, isDark, onPlace } from '/js/print.js';
import { mix, hue } from '/js/colour.js';

const $ = s => document.querySelector(s), form = $('#editor'), note = $('#note'), el = form.elements;
const quill = new Quill('#content', {
  theme: 'snow', placeholder: 'Start writing.',
  modules: { toolbar: [[{ header: [1, 2, 3, false] }], ['bold', 'italic', 'underline', 'strike', 'blockquote'], [{ list: 'ordered' }, { list: 'bullet' }], [{ align: [] }], ['link'], ['clean']] },
});

const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };

// ---------- the print ----------
const LOOKS = [ // ink, paper, rim
  ['Cobalt', '#0d0c12', '#f6f1e4', '#1f3fd0'], ['Clay', '#16100a', '#efe6d2', '#a84505'], ['Magenta', '#1a0f1e', '#f4eef0', '#b82c71'],
  ['Crimson', '#1b0d10', '#f3e6dc', '#a3222f'], ['Moss', '#10140c', '#eef0e0', '#4a6b12'], ['Ember', '#f3e9d8', '#100c0b', '#e2512c'],
  ['Violet', '#efecf4', '#0a0911', '#8b74ee'], ['Pine', '#e6f0ea', '#07110f', '#2fa58a'], ['Deep sea', '#dcecf5', '#050d18', '#3d8fd6'], ['Brass', '#f4ecd8', '#0f0d08', '#c9962b'],
].map(([name, ink, paper, edge]) => ({ name, ink, paper, edge }));
const PLAIN = { grey: .5, low: 0, high: 1, focus: [.5, .5], zoom: 1 };
let print = el.print?.value ? JSON.parse(el.print.value) : null, blob = null, touched = false, dirty = false;
const tray = $('#tray');

function wear() {
  document.body.classList.toggle('plain', !print);
  form.querySelectorAll('textarea').forEach(grow);
  $('#edit-print').textContent = print ? 'Edit the print' : 'Add a print';
  for (const k of ['ink', 'paper', 'edge']) print ? document.body.style.setProperty('--' + k, print[k]) : document.body.style.removeProperty('--' + k);
  document.body.style.colorScheme = print && isDark(print) ? 'dark' : 'light';
  if (!print) return clear();
  for (const b of tray.querySelectorAll('.looks button')) b.setAttribute('aria-pressed', ['ink', 'paper', 'edge'].every(k => b.look[k] === print[k]));
  for (const b of tray.querySelectorAll('[data-dark]')) b.setAttribute('aria-pressed', !!b.dataset.dark === isDark(print));
  show(print).then(redraw); samples();
}
// Brightness and Contrast are the middle and the narrowness of the tones between black and white
function fill() {
  if (!print) return;
  const low = print.low ?? 0, high = print.high ?? 1;
  $('#light').value = 1 - (low + high) / 2; $('#strength').value = 1 - (high - low);
  $('#grey').value = print.grey ?? .5; $('#zoom').value = print.zoom ?? 1; $('#credit').value = print.credit || '';
  $('#rim').value = hue(print.edge); $('#tint').value = hue(print.paper);
}
function tones() {
  const mid = 1 - $('#light').value, half = Math.max(.05, 1 - $('#strength').value) / 2;
  print.low = Math.min(.9, Math.max(0, mid - half)); print.high = Math.max(print.low + .05, Math.min(1, mid + half));
}
const change = to => { Object.assign(print, to); touched = dirty = true; wear(); };

// each colour set is shown on the writer's own picture: a tiny print, dithered here
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5], TW = 78, TH = 52;
let small = null, waiting = 0;
const samples = () => { waiting ||= requestAnimationFrame(async () => {
  waiting = 0;
  if (tray.hidden || !print) return;
  if (small?.src !== print.src) { const src = print.src, img = new Image(); img.src = src; await new Promise(r => { img.onload = img.onerror = r; }); if (print?.src !== src) return; small = { src, img }; }
  const c = Object.assign(document.createElement('canvas'), { width: TW, height: TH }).getContext('2d', { willReadFrequently: true }), { img } = small;
  if (!img.naturalWidth) return;
  const s = Math.max(TW / img.naturalWidth, TH / img.naturalHeight) * (print.zoom || 1), w = img.naturalWidth * s, h = img.naturalHeight * s;
  const at = (box, len, f) => Math.min(0, Math.max(box - len, box / 2 - f * len));
  c.imageSmoothingQuality = 'high'; c.drawImage(img, at(TW, w, print.focus[0]), at(TH, h, print.focus[1]), w, h);
  const tone = c.getImageData(0, 0, TW, TH).data, low = print.low ?? 0, high = print.high ?? 1;
  for (const b of tray.querySelectorAll('.looks button')) {
    const k = b.firstChild.getContext('2d'), out = k.createImageData(TW, TH), dark = isDark(b.look);
    const [ink, paper, edge] = ['ink', 'paper', 'edge'].map(n => [1, 3, 5].map(i => parseInt(b.look[n].slice(i, i + 2), 16)));
    for (let i = 0; i < TW * TH; i++) {
      const L = (tone[i * 4] / 255 - low) / (high - low) + ((BAYER[((i / TW | 0) % 4) * 4 + i % TW % 4] + .5) / 16 - .5) * .35;
      out.data.set([...(L > .62 ? (dark ? ink : paper) : L > .38 ? edge : dark ? paper : ink), 255], i * 4);
    }
    k.putImageData(out, 0, 0);
  }
}); };

// grey, at most 1400 px, darkest and lightest tones stretched to black and white
async function prepare(file) {
  const bmp = await createImageBitmap(file), k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
  const cv = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), c = cv.getContext('2d');
  c.fillStyle = '#fff'; c.fillRect(0, 0, cv.width, cv.height); c.drawImage(bmp, 0, 0, cv.width, cv.height);
  const d = c.getImageData(0, 0, cv.width, cv.height), b = d.data, count = new Uint32Array(256);
  for (let i = 0; i < b.length; i += 4) count[b[i] = Math.round(b[i] * .299 + b[i + 1] * .587 + b[i + 2] * .114)]++;
  const cut = b.length / 4 * .02; let lo = 0, hi = 255;
  for (let s = 0; (s += count[lo]) < cut && lo < 254;) lo++;
  for (let s = 0; (s += count[hi]) < cut && hi > lo + 1;) hi--;
  for (let i = 0; i < b.length; i += 4) b[i] = b[i + 1] = b[i + 2] = (b[i] - lo) / (hi - lo) * 255;
  c.putImageData(d, 0, 0);
  const encode = type => new Promise(r => cv.toBlob(r, type, .8));
  const webp = await encode('image/webp');
  return webp.type === 'image/webp' ? webp : encode('image/jpeg');     // Safari cannot write webp
}

if (el.print) {
  const cv = $('#print'), file = $('#file');
  const open = on => {
    tray.hidden = !on; document.body.classList.toggle('printing', on); cv.tabIndex = on ? 0 : -1;
    if (on) { fill(); wear(); scrollTo({ top: 0, behavior: 'instant' }); ($('.looks [aria-pressed=true]') || $('.looks button')).focus({ preventScroll: true }); } else $('#edit-print').focus({ preventScroll: true });
  };
  for (const look of LOOKS) {
    const b = Object.assign(document.createElement('button'), { type: 'button', title: look.name, look });
    b.setAttribute('aria-label', look.name);
    b.append(Object.assign(document.createElement('canvas'), { width: TW, height: TH }));
    b.onclick = () => { const { name, ...set } = look; change(set); fill(); };
    $('.looks').append(b);
  }
  $('#edit-print').onclick = () => (print ? open(true) : file.click());
  $('#done').onclick = () => open(false);
  $('#reset').onclick = () => { change(structuredClone(PLAIN)); fill(); };
  $('#remove').onclick = () => { print = blob = null; touched = dirty = true; open(false); wear(); };
  tray.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.matches('input:not([type=file])')) e.preventDefault(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !tray.hidden) open(false); });

  file.onchange = async () => {
    const f = file.files[0]; if (!f) return;
    note.textContent = 'Printing.';
    try {
      const made = await prepare(f), { ink, paper, edge } = print || LOOKS[0];
      if (print?.src.startsWith('blob:')) URL.revokeObjectURL(print.src);
      blob = made;
      print = { ...structuredClone(PLAIN), ink, paper, edge, credit: '', src: URL.createObjectURL(made) };
      touched = dirty = true; note.textContent = ''; open(true);
    } catch { note.textContent = 'This browser cannot open that picture. Try a JPG or PNG.'; }
    file.value = '';
  };

  for (const id of ['light', 'strength']) $('#' + id).oninput = () => { tones(); change(); };
  for (const id of ['grey', 'zoom']) $('#' + id).oninput = e => change({ [id]: +e.target.value });
  $('#credit').oninput = e => { print.credit = e.target.value; dirty = true; };
  const mixed = dark => change(mix(dark, +$('#rim').value, +$('#tint').value));
  for (const id of ['rim', 'tint']) $('#' + id).oninput = () => mixed(isDark(print));
  for (const b of tray.querySelectorAll('[data-dark]')) b.onclick = () => mixed(!!b.dataset.dark);

  // the picture is moved by hand, while the tray is open
  let spot = null, drag = null;
  onPlace((_, c) => { spot = c; });
  const move = (dx, dy) => {
    if (!spot) return;
    const to = (f, d, len, box) => { const edge = Math.min(.5, box / 2 / len); return Math.min(1 - edge, Math.max(edge, Math.min(1 - edge, Math.max(edge, f)) - d / len)); };
    change({ focus: [to(print.focus[0], dx, spot.w, spot.W), to(print.focus[1], dy, spot.h, spot.H)] });
  };
  cv.addEventListener('pointerdown', e => { if (!tray.hidden && e.button === 0) { drag = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); } });
  cv.addEventListener('pointermove', e => { if (drag) { e.stopPropagation(); move(e.clientX - drag[0], e.clientY - drag[1]); drag = [e.clientX, e.clientY]; } });
  for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { drag = null; });
  cv.addEventListener('keydown', e => {
    const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
    if (d && !tray.hidden) { e.preventDefault(); move(...d); }
  });
  wear();
}

// ---------- saving ----------
for (const t of form.querySelectorAll('textarea')) {
  t.addEventListener('input', () => grow(t)); document.fonts.ready.then(() => grow(t)); addEventListener('resize', () => grow(t));
}
el.title.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); (el.description || quill).focus(); } });
form.addEventListener('input', () => { dirty = true; });
quill.on('text-change', (_, __, source) => { if (source === 'user') dirty = true; });
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

async function upload(data) {
  const res = await fetch('/pictures', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': data.type, 'x-csrf-token': el._csrf.value }, body: data });
  if (res.redirected) throw new Error('You have been logged out. Log in again in another tab, then save here.');
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || 'The picture could not be saved. Nothing is lost, try again.');
  return out.src;
}

const firstTitle = el.title.value;
form.addEventListener('submit', async e => {
  e.preventDefault();
  const status = e.submitter?.value || 'draft', buttons = form.querySelectorAll('.top button');
  const title = el.title.value = el.title.value.replace(/\s+/g, ' ').trim();
  el.content.value = quill.getText().trim() ? quill.root.innerHTML : '';
  if (status === 'published') {
    const missing = [['a title', title], ['a description', !el.description || el.description.value.trim()], ['some words', el.content.value]].filter(([, v]) => !v).map(([n]) => n);
    if (missing.length) { note.textContent = `It still needs ${missing.join(' and ')}.`; return; }
  }
  buttons.forEach(b => { b.disabled = true; }); note.textContent = 'Saving.';
  try {
    if (el.print) {
      if (print) {
        if (blob) { const src = await upload(blob); print = { ...print, src }; blob = null; }
        if (touched || title !== firstTitle || !print.card) { const picture = await card(print, title || 'Untitled'); if (picture) print.card = await upload(picture); touched = false; }
        const { tex, w, h, ...clean } = print;
        el.print.value = JSON.stringify(clean);
      } else el.print.value = '';
      el.status.value = status;
    }
    dirty = false; form.submit();
  } catch (err) { note.textContent = err.message; buttons.forEach(b => { b.disabled = false; }); }
});
