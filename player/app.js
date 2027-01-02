const $ = id => document.getElementById(id);
const all = (sel, root = document) => [...root.querySelectorAll(sel)];
const BARS = 56;

const audio = new Audio();
let tracks = [], cur = 0, loaded = null;
let playing = false, shuffle = false, repeat = true;

const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids);
  return n;
}

/* ---------- drawing ---------- */

for (const bars of all('.bars')) bars.append(...Array.from({ length: BARS }, () => el('i')));
let waveTimer;
function drawWave(peaks) {
  const set = f => all('.bars').forEach(b => [...b.children].forEach((bar, i) => bar.style.setProperty('--h', f(i))));
  clearTimeout(waveTimer);
  set(() => .18);
  waveTimer = setTimeout(set, 300, i => peaks[i]);
}

function buildLists() {
  document.body.classList.toggle('empty', !tracks.length);
  all('.cover').forEach(n => n.remove());
  $('stage').append(...tracks.map((t, i) => {
    const b = el('button', { className: 'cover far', onclick: () => i === cur ? toggle() : select(i) }, el('img', { src: t.img, alt: '', draggable: false }));
    b.setAttribute('aria-label', t.title);
    return b;
  }));
  $('rows').replaceChildren(...tracks.map((t, i) => el('li', {},
    el('button', { className: 'row', onclick: () => { select(i); listing(false); } },
      el('img', { src: t.img, alt: '' }), el('div', {}, el('b', { textContent: t.title }), el('span', { textContent: t.artist })),
      el('span', { className: 'eq' }, el('i'), el('i'), el('i')), el('time', { textContent: clock(t.dur) })))));
  $('shelf').replaceChildren(...tracks.map((t, i) => {
    const li = el('li', {}, el('button', { className: 'pick', onclick: () => { if (i !== cur || !playing) select(i); $('player').showModal(); } },
      el('img', { src: t.img, alt: '' }), el('b', { textContent: t.title }), el('span', { textContent: t.artist })));
    const del = el('button', { className: 'del', onclick: () => remove(t) });
    del.setAttribute('aria-label', `Remove ${t.title}`);
    del.innerHTML = '<svg class="ic"><use href="#i-close"/></svg>';
    li.append(del);
    return li;
  }));
  place();
}

// Where a cover sits, in cover widths from the centre. Measured from the reel, paused and playing.
function spot(d) {
  const side = Math.sign(d), n = Math.abs(d);
  if (!d) return playing ? -.177 : 0;
  if (n === 1) return playing ? (d < 0 ? -.724 : .872) : side * .637;
  return side * (1.05 + (n - 2) * .2) + (playing ? (d < 0 ? -.06 : .24) : 0);
}
function place() {
  all('.cover').forEach((c, i) => {
    const d = i - cur, n = Math.abs(d);
    c.classList.toggle('far', n > 4);
    c.tabIndex = n < 2 ? 0 : -1;
    c.style.cssText = `--x:${spot(d)};--r:${-20 * Math.sign(d)}deg;--s:${[1, .78, .62][n] ?? .5};z-index:${100 - 2 * n};opacity:${n > 2 ? 0 : 1}`;
  });
  all('.row').forEach((r, i) => r.setAttribute('aria-current', i === cur));
}

function setPlaying(on) {
  playing = on;
  document.body.classList.toggle('playing', on);
  all('[data-act=toggle]').forEach(b => b.setAttribute('aria-label', on ? 'Pause' : 'Play'));
  place();
  wake();
}

// The played part eases towards the real position, so a seek glides instead of jumping.
let shown = 0, frame = 0, last = 0;
function wake() { if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }
function tick(now) {
  const t = tracks[cur], time = loaded === t ? audio.currentTime : 0, target = t ? Math.min(1, time / t.dur) : 0;
  shown += (target - shown) * (1 - Math.exp(-(now - last) / 160));
  last = now;
  $('wave').style.setProperty('--p', shown);
  $('ring').style.setProperty('--p', shown);
  $('now').textContent = clock(time);
  $('seek').value = target;
  frame = playing || Math.abs(target - shown) > .0005 ? requestAnimationFrame(tick) : 0;
}

/* ---------- playing ---------- */

let recordTimer;
function show(t) {
  all('[data-title]').forEach(n => n.textContent = t.title);
  all('[data-artist]').forEach(n => n.textContent = t.artist);
  $('dur').textContent = clock(t.dur);
  $('player').style.setProperty('--tint', t.tint);
  document.querySelector('.disc img').src = t.img;
  // The old record fades where it is, the covers glide, then the new one slides out.
  $('record').classList.add('gone');
  clearTimeout(recordTimer);
  recordTimer = setTimeout(() => {
    document.querySelector('.label img').src = t.img;
    $('record').classList.remove('gone');
  }, 570);
  place();
  drawWave(t.peaks);
  wake();
}

function select(i, play = true) {
  if (!tracks[i]) return;
  const t = tracks[cur = i];
  show(t);
  t.url ??= URL.createObjectURL(t.file);
  audio.src = t.url;
  loaded = t;
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, artwork: [{ src: new URL(t.img, location).href }] });
  if (play) start();
}
function start() {
  audio.play().catch(e => {
    if (e.name === 'AbortError') return;
    setPlaying(false);
    say(`Could not play ${tracks[cur].title}.`);
  });
}
function toggle() {
  if (loaded !== tracks[cur]) select(cur);
  else if (audio.paused) start();
  else audio.pause();
}
function step(d) {
  let n = cur + d;
  if (shuffle && tracks.length > 1) do n = Math.floor(Math.random() * tracks.length); while (n === cur);
  if (!tracks[n] && !repeat) return false;
  select((n + tracks.length) % tracks.length);
  return true;
}

audio.onplay = () => setPlaying(true);
audio.onpause = () => audio.ended || setPlaying(false);
audio.onended = () => step(1) || setPlaying(false);
audio.onseeked = wake;

/* ---------- controls ---------- */

function listing(on) {
  $('player').classList.toggle('listing', on);
  $('playlist').inert = !on;
  $('stage').inert = on;
  document.querySelector('[data-act=list]').setAttribute('aria-pressed', on);
  if (!on) return;
  const rows = all('.row'), first = Math.max(0, Math.min(cur, rows.length - 4));
  rows.forEach((r, i) => r.style.setProperty('--i', Math.max(0, Math.min(i - first, 5))));
  $('rows').scrollTop = cur * 53;
}
function setVolume(v) {
  audio.volume = v / 100; // iPhones ignore this and only follow the hardware buttons
  audio.muted = v === 0;
  paintVolume();
}
function paintVolume() {
  const v = audio.muted ? 0 : audio.volume, b = document.querySelector('[data-act=mute]');
  $('volume').value = v * 100;
  $('level').style.setProperty('--v', v);
  document.querySelector('#level output').textContent = `${Math.round(v * 100)}%`;
  b.setAttribute('aria-pressed', v === 0);
  b.style.cssText = `--w1:${+(v > 0)};--w2:${+(v > .5)};--m:${+(v === 0)}`;
}

const flip = (b, on) => b.setAttribute('aria-pressed', on);
const actions = {
  toggle, prev: () => step(-1), next: () => step(1),
  list: () => listing(!$('player').classList.contains('listing')),
  shuffle: b => flip(b, shuffle = !shuffle),
  repeat: b => flip(b, repeat = !repeat),
  mute: () => { if (audio.volume === 0) setVolume(100); else { audio.muted = !audio.muted; paintVolume(); } },
};
all('[data-act]').forEach(b => b.onclick = () => actions[b.dataset.act](b));
$('open').onclick = () => $('player').showModal();
$('close').onclick = () => $('player').close();
$('player').onclose = () => listing(false);
$('volume').oninput = e => setVolume(+e.target.value);
$('seek').oninput = e => {
  const v = +e.target.value;
  if (loaded !== tracks[cur]) select(cur, false);
  audio.currentTime = v * tracks[cur].dur;
  wake();
};

let downX = null, swiped = false;
$('stage').onpointerdown = e => { downX = e.clientX; swiped = false; };
addEventListener('pointerup', e => {
  if (downX === null) return;
  const dx = e.clientX - downX;
  downX = null;
  if (Math.abs(dx) > 40) { swiped = true; step(dx < 0 ? 1 : -1); }
});
addEventListener('pointercancel', () => downX = null);
$('stage').addEventListener('click', e => { if (swiped) { e.stopPropagation(); swiped = false; } }, true);

// As in the reel: only the spinning record while the page moves, the full pill at rest.
let idle;
addEventListener('scroll', () => {
  $('mini').classList.add('min');
  clearTimeout(idle);
  idle = setTimeout(() => $('mini').classList.remove('min'), 600);
}, { passive: true });

if ('mediaSession' in navigator) {
  const on = (name, fn) => navigator.mediaSession.setActionHandler(name, fn);
  on('play', toggle); on('pause', toggle); on('previoustrack', actions.prev); on('nexttrack', actions.next);
}

/* ---------- your own music, kept on this device ---------- */

const say = text => $('status').textContent = text;
const db = new Promise((ok, no) => {
  const r = indexedDB.open('records', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('tracks', { keyPath: 'id', autoIncrement: true });
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
});
async function store(mode, fn) {
  const tx = (await db).transaction('tracks', mode), rq = fn(tx.objectStore('tracks'));
  return new Promise((ok, no) => { tx.oncomplete = () => ok(rq.result); tx.onerror = tx.onabort = () => no(tx.error); });
}

// Length and bar heights. Decoding at 8 kHz keeps a long song small in memory.
async function analyse(file) {
  const pcm = await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await file.arrayBuffer());
  const d = pcm.getChannelData(0), n = d.length / BARS;
  const rms = Array.from({ length: BARS }, (_, i) => {
    let sum = 0;
    for (let k = Math.floor(i * n); k < Math.floor((i + 1) * n); k++) sum += d[k] * d[k];
    return Math.sqrt(sum / n);
  });
  const top = Math.max(...rms) || 1;
  return { dur: pcm.duration, peaks: rms.map(v => Math.max(.08, v / top)) };
}

// The card takes the cover's own colour: a saturation-weighted average, mostly white.
async function tintOf(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const g = el('canvas', { width: 16, height: 16 }).getContext('2d');
  g.drawImage(img, 0, 0, 16, 16);
  const px = g.getImageData(0, 0, 16, 16).data, sum = [0, 0, 0];
  let weight = 0;
  for (let i = 0; i < px.length; i += 4) {
    const c = [px[i], px[i + 1], px[i + 2]], w = 8 + Math.max(...c) - Math.min(...c);
    c.forEach((v, k) => sum[k] += v * w);
    weight += w;
  }
  return `rgb(${sum.map(v => Math.round(255 * .84 + v / weight * .16))})`;
}

function plainCover(title) {
  const letter = title.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? '';
  const hue = [...title].reduce((h, c) => (h * 31 + c.codePointAt(0)) % 360, 7);
  return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640"><rect width="640" height="640" fill="hsl(${hue} 55% 38%)"/><text x="320" y="440" font-family="sans-serif" font-size="340" text-anchor="middle" fill="#fff">${letter}</text></svg>`);
}
const ready = t => ({ ...t, img: t.cover ? URL.createObjectURL(t.cover) : plainCover(t.title) });

function setTracks(list) {
  const now = tracks[cur];
  tracks = list;
  cur = Math.max(0, tracks.indexOf(now));
  buildLists();
  if (tracks[cur] && tracks[cur] !== now) show(tracks[cur]);
}

$('files').onchange = e => {
  add([...e.target.files]);
  e.target.value = '';
};
ondragover = e => e.preventDefault();
ondrop = e => {
  e.preventDefault();
  add([...e.dataTransfer.files].filter(f => /\.(mp3|m4a|aac|flac|ogg|opus|wav)$/i.test(f.name)));
};
async function add(files) {
  const failed = [];
  navigator.storage?.persist?.(); // ask the browser not to clear the songs when space runs low
  for (const [i, file] of files.entries()) {
    say(`Adding ${i + 1} of ${files.length}…`);
    try {
      const tags = await readTags(file).catch(() => ({}));
      const [, artist, title] = file.name.replace(/\.[^.]+$/, '').match(/^(?:(.+?) - )?(.+)$/);
      const t = { title: tags.title || title, artist: tags.artist || artist || 'Unknown artist', cover: tags.cover, file, ...await analyse(file) };
      try { t.tint = await tintOf(ready(t).img); } catch { delete t.cover; t.tint = await tintOf(ready(t).img); } // broken artwork
      t.id = await store('readwrite', s => s.add(t));
      setTracks([...tracks, ready(t)]);
    } catch (err) {
      failed.push(err?.name === 'QuotaExceededError' ? `${file.name} (no space left)` : file.name);
    }
  }
  say(failed.length ? `Could not add ${failed.join(', ')}.` : '');
}

async function remove(t) {
  if (!confirm(`Remove “${t.title}” from this player? The original file is not deleted.`)) return;
  await store('readwrite', s => s.delete(t.id));
  const wasCurrent = tracks[cur] === t;
  if (wasCurrent) audio.pause();
  setTracks(tracks.filter(x => x !== t));
  if (wasCurrent) select(cur, false);
}

/* ---------- start ---------- */

buildLists();
paintVolume();
store('readonly', s => s.getAll()).then(saved => saved.length && setTracks(saved.map(ready)), () => say('This browser will not keep added songs.'));
if (location.protocol.startsWith('http')) navigator.serviceWorker?.register('sw.js');
