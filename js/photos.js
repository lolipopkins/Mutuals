// Optional profile photos. Off unless the person turns them on under More.
//
// Instagram's export has no photos and there is no official way to load them for
// a personal account, so this asks unavatar.io, a third-party avatar service, for
// the public photo of one username at a time. No Instagram login is involved.
// The free tier allows 25 lookups a day, so photos fill in gradually and are kept
// on the device once loaded.
import { store } from './store.js';

const HOST = 'https://unavatar.io/instagram/';
const DAILY = 25;                 // unavatar's free anonymous limit per day
const RETRY_MS = 3 * 86400000;    // wait before retrying a username that had no photo
const STALE_MS = 20 * 3600000;    // photos that could not be saved locally are only good for a day
const MAX_SAVED = 1500;
const GAP_MS = 600;

let photos = {};                  // username -> [src, savedAt]
let meta = { day: '', used: 0, mode: 'blob', fails: {}, blocked: '' };
let enabled = false, busy = false, queue = [], onPhoto = () => {}, onState = () => {}, saveTimer = 0;

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function roll() { if (meta.day !== today()) { meta.day = today(); meta.used = 0; meta.blocked = ''; } }
function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { store.set('photos', photos); store.set('photoMeta', meta); }, 400);
}

async function shrink(blob) {
  const S = 96;
  let src, w, h, url = null;
  if (typeof createImageBitmap === 'function') { src = await createImageBitmap(blob); w = src.width; h = src.height; }
  else {
    url = URL.createObjectURL(blob);
    src = await new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = no; im.src = url; });
    w = src.naturalWidth; h = src.naturalHeight;
  }
  const side = Math.min(w, h);
  const c = document.createElement('canvas'); c.width = c.height = S;
  c.getContext('2d').drawImage(src, (w - side) / 2, (h - side) / 2, side, side, 0, 0, S, S);
  if (url) URL.revokeObjectURL(url);
  return c.toDataURL('image/jpeg', 0.82);
}

async function load(u) {
  const url = `${HOST}${encodeURIComponent(u)}?fallback=false`;
  if (meta.mode === 'blob') {
    try {
      const res = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' });
      if (res.status === 429) { meta.blocked = meta.day; return null; }
      if (!res.ok) return null;
      const blob = await res.blob();
      return /^image\//.test(blob.type) ? await shrink(blob) : null;
    } catch {
      // The service doesn't allow reading the image, or we're offline: show it without saving it.
      if (!navigator.onLine) return undefined;
      meta.mode = 'img';
    }
  }
  return await new Promise(done => {
    const im = new Image();
    im.referrerPolicy = 'no-referrer';
    im.onload = () => done(im.naturalWidth > 1 ? url : null);
    im.onerror = () => done(null);
    im.src = url;
  });
}

async function pump() {
  if (busy || !enabled) return;
  roll();
  if (!queue.length) return;
  if (meta.used >= DAILY || meta.blocked === meta.day) { queue = []; onState(); return; }
  busy = true;
  const u = queue.shift();
  meta.used++;
  const src = await load(u);
  if (src) { photos[u] = [src, Date.now()]; delete meta.fails[u]; if (enabled) onPhoto(u, src); }
  else if (src === null && meta.blocked !== meta.day) meta.fails[u] = Date.now();
  else meta.used = Math.max(0, meta.used - 1);
  const keys = Object.keys(photos);
  if (keys.length > MAX_SAVED) keys.sort((a, b) => photos[a][1] - photos[b][1]).slice(0, keys.length - MAX_SAVED).forEach(k => delete photos[k]);
  saveSoon();
  busy = false;
  onState();
  setTimeout(pump, GAP_MS);
}

export const Photos = {
  LIMIT: DAILY,
  async init(on, cb, stateCb) {
    photos = await store.get('photos', {}) || {};
    meta = { ...meta, ...(await store.get('photoMeta', {}) || {}) };
    if (!meta.fails) meta.fails = {};
    enabled = on; onPhoto = cb; onState = stateCb || onState; roll();
  },
  setEnabled(on) { enabled = on; if (!on) queue = []; },
  // The image to show for a username right now, or null.
  get(u) {
    if (!enabled) return null;
    const p = photos[u];
    if (!p) return null;
    if (!p[0].startsWith('data:') && Date.now() - p[1] > STALE_MS) return null;
    return p[0];
  },
  // Ask for photos, in order. `first` puts them ahead of anything already waiting.
  want(users, first = false) {
    if (!enabled) return;
    roll();
    const now = Date.now();
    const add = users.filter(u => !Photos.get(u) && !queue.includes(u) && !(meta.fails[u] && now - meta.fails[u] < RETRY_MS));
    queue = first ? add.concat(queue) : queue.concat(add);
    if (queue.length > 60) queue.length = 60;
    pump();
  },
  status() {
    roll();
    return { used: meta.used, limit: DAILY, saved: Object.keys(photos).length, limited: meta.blocked === meta.day || meta.used >= DAILY, keeps: meta.mode === 'blob' };
  },
  // Forget everything in memory without writing (used by Erase all data).
  reset() { photos = {}; queue = []; enabled = false; meta = { day: '', used: 0, mode: 'blob', fails: {}, blocked: '' }; clearTimeout(saveTimer); },
  async clear() {
    photos = {}; queue = [];
    meta = { day: today(), used: meta.used, mode: 'blob', fails: {}, blocked: meta.blocked };
    clearTimeout(saveTimer);
    await store.set('photos', photos); await store.set('photoMeta', meta);
  },
};
