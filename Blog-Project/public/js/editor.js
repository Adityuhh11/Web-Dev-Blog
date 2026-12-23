// The editor is the essay page itself: what you type and the print you pick look as they will when published.
import { show, redraw, clear, card, isDark } from '/js/print.js';

const $ = s => document.querySelector(s), form = $('#editor'), note = $('#note'), el = form.elements;
const quill = new Quill('#content', {
  theme: 'snow', placeholder: 'Start writing.',
  modules: { toolbar: [[{ header: [1, 2, 3, false] }], ['bold', 'italic', 'underline', 'strike', 'blockquote'], [{ list: 'ordered' }, { list: 'bullet' }], [{ align: [] }], ['link'], ['clean']] },
});

const grow = t => { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; };

// ---------- the print ----------
const SETS = [ // ink, paper, rim
  ['Cobalt', '#0d0c12', '#f6f1e4', '#1f3fd0'], ['Ember', '#f3e9d8', '#100c0b', '#e2512c'], ['Magenta', '#1a0f1e', '#f4eef0', '#b82c71'],
  ['Clay', '#16100a', '#efe6d2', '#a84505'], ['Violet', '#efecf4', '#0a0911', '#8b74ee'], ['Pine', '#e6f0ea', '#07110f', '#2fa58a'],
];
let print = el.print?.value ? JSON.parse(el.print.value) : null, blob = null, touched = false, dirty = false;

const lum = h => [1, 3, 5].reduce((s, i, k) => { const v = parseInt(h.slice(i, i + 2), 16) / 255; return s + [.2126, .7152, .0722][k] * (v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); }, 0);
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05); };

function wear() {
  document.body.classList.toggle('plain', !print);
  form.querySelectorAll('textarea').forEach(grow);
  $('#controls').hidden = !print;
  for (const k of ['ink', 'paper', 'edge']) print ? document.body.style.setProperty('--' + k, print[k]) : document.body.style.removeProperty('--' + k);
  document.body.style.colorScheme = print && isDark(print) ? 'dark' : 'light';
  if (!print) return clear();
  const text = contrast(print.ink, print.paper), rim = contrast(print.edge, print.paper);
  $('#contrast').textContent = text < 7 ? 'The text will be hard to read. Move ink and paper further apart.' : rim < 4.5 ? 'Links use the rim colour, and it is faint on this paper.' : '';
  show(print).then(redraw);
}
// Light and Contrast are the middle and the narrowness of the tones between black and white
function fill() {
  if (!print) return;
  for (const i of form.querySelectorAll('[data-print]')) i.value = print[i.dataset.print] ?? '';
  const low = print.low ?? 0, high = print.high ?? 1;
  $('#light').value = 1 - (low + high) / 2; $('#strength').value = 1 - (high - low);
  [$('#fx').value, $('#fy').value] = print.focus;
}
function tones() {
  const mid = 1 - $('#light').value, half = Math.max(.05, 1 - $('#strength').value) / 2;
  print.low = Math.min(.9, Math.max(0, mid - half)); print.high = Math.max(print.low + .05, Math.min(1, mid + half));
}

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
  for (const [name, ink, paper, edge] of SETS) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: name });
    b.style.cssText = `color:${ink};background:${paper};border-color:${edge}`;
    b.onclick = () => { Object.assign(print, { ink, paper, edge }); touched = dirty = true; fill(); wear(); };
    $('.sets').append(b);
  }
  $('#file').onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    note.textContent = 'Printing.';
    try {
      const made = await prepare(file), [, ink, paper, edge] = SETS[0];
      blob = made;
      print = { ink, paper, edge, grey: .5, credit: '', ...print, card: undefined, low: 0, high: 1, focus: [.5, .5], src: URL.createObjectURL(made), tex: undefined };
      touched = dirty = true; note.textContent = ''; fill(); wear();
    } catch { note.textContent = 'This browser cannot open that picture. Try a JPG or PNG.'; }
    e.target.value = '';
  };
  $('#controls').addEventListener('input', e => {
    if (e.target.dataset.print) print[e.target.dataset.print] = e.target.type === 'range' ? +e.target.value : e.target.value;
    else if (e.target.id === 'fx' || e.target.id === 'fy') print.focus = [+$('#fx').value, +$('#fy').value];
    else tones();
    touched = true; wear();
  });
  $('#remove').onclick = () => { print = blob = null; touched = dirty = true; wear(); };
  fill(); wear();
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
