import { store } from './store.js';
import { listZip, readEntry } from './zip.js';
import { parseExport, isWanted, threadKey, plainKey } from './parse.js';
import { guessType } from './guess.js';
import { Photos } from './photos.js';
import { Known } from './known.js';
import { TOPICS, REQUEST_STEPS, DOWNLOAD_STEPS, INSTALL_STEPS, EXPORT_URL, REMEMBER, FIND_TEXT, STEPS_TEXT } from './guide.js';

/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => Number(n).toLocaleString();
const plural = (n, one, many) => `${fmt(n)} ${n === 1 ? one : many}`;
const DAY = 86400000;
const ua = navigator.userAgent || '';
const isIOS = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isMobile = isIOS || /android/i.test(ua);
const isStandalone = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

const dFull = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
const dMon = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short' });
const dateMs = ms => dFull.format(new Date(ms));
const dateSec = s => (s ? dFull.format(new Date(s * 1000)) : '');
const monthSec = s => (s ? dMon.format(new Date(s * 1000)) : '');
function ago(ms) {
  const d = Math.floor((Date.now() - ms) / DAY);
  if (d <= 0) return 'today';
  if (d === 1) return 'yesterday';
  if (d < 60) return `${d} days ago`;
  return `${Math.round(d / 30)} months ago`;
}

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;
const I = {
  home: svg('<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>'),
  people: svg('<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5"/><path d="M17.5 8.5h3.5M17.5 12.5h3.5"/>'),
  review: svg('<rect x="5" y="7.5" width="14" height="12.5" rx="3"/><path d="M8 4h8"/>'),
  activity: svg('<path d="M3 17l5-6 4 3 4-7 5 6"/>'),
  more: svg('<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>'),
  chev: svg('<path d="M9 6l6 6-6 6"/>', 'class="chev"'),
  fwd: svg('<path d="M5 12h14M13 6l6 6-6 6"/>'),
  back: svg('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  search: svg('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  undo: svg('<path d="M8 8H4V4"/><path d="M4 8c2-3 5-4.5 8-4.5a8.5 8.5 0 110 17A8.5 8.5 0 014.5 15"/>'),
  out: svg('<path d="M14 5h5v5"/><path d="M19 5l-8 8"/><path d="M11 5H7a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4"/>'),
  keep: svg('<path d="M7 4h10v16l-5-3.5L7 20z"/>'),
  skip: svg('<path d="M5 6l7 6-7 6zM13 6l7 6-7 6z"/>'),
  sort: svg('<path d="M7 5v14M7 19l-3-3M7 19l3-3M17 19V5M17 5l-3 3M17 5l3 3"/>'),
  info: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5"/><circle cx="12" cy="7.8" r=".6" fill="currentColor"/>'),
  lock: svg('<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.5V8a4 4 0 018 0v2.5"/>'),
};

/* ---------- state ---------- */
const S = {
  tab: 'home', snap: null, P: new Map(), L: null, pending: [],
  tags: {}, marks: {}, queue: { skipped: [], order: 'oldest' },
  settings: { theme: 'auto', open: 'app', photos: 'off', known: 'off' }, guide: { installed: false, requested: false, downloaded: false, reviewTip: false, swipeTip: false, listTip: false, open: null },
  history: [], changes: [],
  rec: { scope: 'notback', quiet: '12', age: '1', skip: [], auto: 'ask' }, reviewMode: 'all',
  pv: { seg: 'notback', q: '', sort: 'newest', filter: 'review', custom: null, type: null },
  undo: [], awaiting: null, confirmU: null, pendingImport: null, vennSeen: false,
};
const KEYS = ['snap', 'tags', 'marks', 'queue', 'settings', 'guide', 'history', 'changes', 'rec'];
const save = (...keys) => Promise.all(keys.map(k => store.set(k, S[k])));

async function load() {
  for (const k of KEYS) {
    const v = await store.get(k);
    if (v !== undefined && v !== null) S[k] = (Array.isArray(v) || typeof v !== 'object' || k === 'snap') ? v : { ...S[k], ...v };
  }
  build();
}

function build() {
  const P = new Map();
  const snap = S.snap;
  S.P = P; S.L = null; S.pending = [];
  if (!snap) return;
  const act = snap.act || {}, close = new Set(snap.close || []);
  for (const [u, t] of snap.following) P.set(u, { u, out: true, in: false, to: t, ti: 0, x: act[u] || null });
  for (const [u, t] of snap.followers) {
    const p = P.get(u);
    if (p) { p.in = true; p.ti = t; } else P.set(u, { u, out: false, in: true, to: 0, ti: t });
  }
  const all = [...P.values()];
  for (const p of all) if (close.has(p.u)) p.cf = true;
  S.L = {
    following: all.filter(p => p.out), followers: all.filter(p => p.in),
    mutual: all.filter(p => p.out && p.in), notback: all.filter(p => p.out && !p.in),
    fans: all.filter(p => p.in && !p.out),
  };
  S.pending = (snap.pending || []).filter(([u]) => !P.has(u)).map(([u, t]) => ({ u, out: false, in: false, to: t, ti: 0, pending: true }));
}

const person = u => S.P.get(u) || S.pending.find(p => p.u === u) || { u, out: false, in: false, to: 0, ti: 0, gone: true };
const isKept = u => !!(S.tags[u] && S.tags[u].keep);
const markOf = u => (S.marks[u] ? S.marks[u].type : null);
const relOf = p => (p.out && p.in ? 'both' : p.out ? 'out' : p.in ? 'in' : 'none');
const REL_TEXT = { both: 'You follow each other', out: 'Doesn\'t follow you back', in: 'You don\'t follow back', none: 'Not in your current lists' };
const TYPE_NAME = { business: 'Business', creator: 'Creator', fan: 'Fan page' };
const TYPE_LOOKS = { business: 'a business or brand', creator: 'a creator or artist', fan: 'a fan or theme page' };
// A guess from the username only. Cached on the person so big lists stay fast.
const typeOf = p => { if (p.g === undefined) p.g = guessType(p.u); return p.g; };
const typeKey = p => { if (Known.get(p.u)) return 'known'; const g = typeOf(p); return g ? g.type : 'none'; };
// How many times you liked, commented on, reacted to a story of, or saved a post from this account.
const interCount = p => (p.x ? p.x[0] + p.x[1] + p.x[2] + p.x[3] + (p.x[5] || 0) + (p.x[6] || 0) : 0);
const interParts = p => [[0, 'like', 'likes'], [1, 'comment', 'comments'], [2, 'story reaction', 'story reactions'], [3, 'save', 'saves'], [5, 'message', 'messages'], [6, 'profile search', 'profile searches']]
  .filter(([i]) => p.x && p.x[i]).map(([i, one, many]) => plural(p.x[i], one, many)).join(', ');
function interLine(p) {
  if (!hasAct() || !p.out) return '';
  const n = interCount(p);
  return n ? `<p class="card-inter">You interacted with this account ${n === 1 ? 'once' : fmt(n) + ' times'}<small>${esc(interParts(p))}${p.x[4] ? `, latest ${esc(monthSec(p.x[4]))}` : ''}</small></p>`
    : `<p class="card-inter">You've never interacted with this account<small>Nothing from you toward them in your export</small></p>`;
}
const closeLine = p => (p.cf ? `<p class="card-known">On your Close Friends or Favorites list<small>From your export</small></p>` : '');
function knownLine(p) {
  const k = Known.get(p.u);
  return k ? `<p class="card-known">${esc(k[0] || 'Listed on Wikidata')}<small>${esc(k[1] ? k[1] + '. ' : '')}From Wikidata</small></p>` : '';
}
let knownTimer = 0;
function knownFound() {
  clearTimeout(knownTimer);
  knownTimer = setTimeout(() => {
    if (sw || sd) return;
    if (S.tab === 'people') refreshList(); else if (S.tab === 'review') render();
  }, 350);
}
function knownStatus() {
  const k = Known.status();
  if (k.failed) return 'Wikidata couldn\'t be reached just now. Mutuals will try again the next time you open it.';
  return `${fmt(k.checked)} accounts checked, ${fmt(k.found)} listed on Wikidata.${k.waiting ? ' Still checking.' : ''}`;
}
function refreshKnownStatus() { const st = $('#known-status'); if (st) st.textContent = knownStatus(); }
// Ask about the accounts in the review queue first, then everyone else you follow.
function wantKnown() {
  if (S.settings.known !== 'on' || !S.L) return;
  Known.want(queueList().map(p => p.u).concat(S.L.following.map(p => p.u)));
}
const toReview = () => (S.L ? S.L.notback.filter(p => !isKept(p.u) && !markOf(p.u)) : []);

/* ---------- recommended unfollows ---------- */
// p.x = [likes, comments, story reactions, saves, time of the latest one], from your own export.
const hasAct = () => !!(S.snap && S.snap.actKinds && S.snap.actKinds.length);
function recList() {
  if (!S.L) return [];
  const r = S.rec, at = S.snap.at / 1000, month = 30 * 86400, act = hasAct();
  const ageCut = r.age === 'any' ? Infinity : at - (+r.age) * month;
  const quietCut = r.quiet === 'never' || r.quiet === 'off' ? 0 : at - (+r.quiet) * month;
  const list = (r.scope === 'all' ? S.L.following : S.L.notback).filter(p => {
    if (isKept(p.u) || markOf(p.u) || p.cf) return false;
    if (r.skip.length && r.skip.includes(typeKey(p))) return false;
    if (p.to && p.to > ageCut) return false;
    if (act && r.quiet !== 'off' && p.x && (r.quiet === 'never' || p.x[4] >= quietCut)) return false;
    return true;
  });
  // Least contact first, then the longest-standing follows.
  list.sort((a, b) => (a.x ? a.x[4] : 0) - (b.x ? b.x[4] : 0) || (a.to || 0) - (b.to || 0) || (a.u < b.u ? -1 : 1));
  return list;
}
function whyList(p) {
  const why = [p.in ? 'Follows you back' : 'Doesn\'t follow you back'];
  if (hasAct()) why.push(p.x ? `You last interacted ${monthSec(p.x[4]) || 'at an unknown date'}` : 'No interactions from you');
  if (p.to) why.push(`You followed ${monthSec(p.to)}`);
  return why;
}
function recSummary() {
  const r = S.rec, parts = [r.scope === 'all' ? 'Everyone you follow' : 'Not following you back'];
  if (hasAct() && r.quiet !== 'off') parts.push(r.quiet === 'never' ? 'no interactions ever' : `no interactions in ${r.quiet === '12' ? 'a year' : r.quiet + ' months'}`);
  if (r.age !== 'any') parts.push(`followed over ${r.age === '1' ? 'a month' : r.age === '12' ? 'a year' : r.age + ' months'} ago`);
  if (r.skip.length) parts.push(`leaving out ${r.skip.map(k => (k === 'known' ? 'well-known accounts' : TYPE_NAME[k].toLowerCase() + ' guesses')).join(', ')}`);
  return parts.join(', ');
}
function activeQueue() {
  if (S.reviewMode !== 'rec') return queueList();
  const list = recList();
  const sk = new Map(S.queue.skipped.map((u, i) => [u, i]));
  return list.filter(p => !sk.has(p.u)).concat(list.filter(p => sk.has(p.u)).sort((a, b) => sk.get(a.u) - sk.get(b.u)));
}
function recPrefs() {
  const r = S.rec, act = hasAct(), n = recList().length, t = S.snap.actTotals || {};
  const opt = (name, val, label) => `<button class="chip${r[name] === val ? ' on' : ''}" data-act="rec-set" data-name="${name}" data-value="${val}" aria-pressed="${r[name] === val}">${label}</button>`;
  const kinds = S.snap.actKinds || [];
  const found = [['likes', 'like', 'likes'], ['comments', 'comment', 'comments'], ['stories', 'story reaction', 'story reactions'], ['saved', 'save', 'saves'], ['messages', 'message', 'messages'], ['searches', 'profile search', 'profile searches']]
    .filter(([k]) => t[k]).map(([k, one, many]) => plural(t[k], one, many)).join(', ');
  return `<div class="result recprefs">
    <h2>Who should Mutuals recommend?</h2>
    <p>Pick what makes an account worth unfollowing. This only builds the list. You still unfollow in Instagram, one account at a time.</p>
    <h3>Look at</h3>
    <div class="optrow">${opt('scope', 'notback', 'Accounts that don\'t follow me back')}${opt('scope', 'all', 'Everyone I follow')}</div>
    <h3>My interactions with them</h3>
    ${act ? `<div class="optrow">${opt('quiet', 'never', 'None, ever')}${opt('quiet', '12', 'None in a year')}${opt('quiet', '6', 'None in 6 months')}${opt('quiet', '3', 'None in 3 months')}${opt('quiet', 'off', 'Don\'t check')}</div>
      <p class="fine">Your export of ${esc(dateMs(S.snap.actAt || S.snap.at))} has ${found || 'no activity'} with accounts you follow. ${kinds.includes('messages') ? 'A chat only counts when its name matches the username, so some chats are missed.' : 'It has no messages, so someone you only message can still be recommended.'} Story views and profile visits aren't in any export.</p>`
    : `<div class="note inset"><p><b>Your export has no likes or comments in it.</b> Without them Mutuals can't tell who you interact with, so it goes by follow dates only.</p>
      <button class="btn" data-act="topic" data-id="recs">Add them to your next export</button></div>`}
    <h3>I followed them</h3>
    <div class="optrow">${opt('age', 'any', 'Any time')}${opt('age', '1', 'Over a month ago')}${opt('age', '6', 'Over 6 months ago')}${opt('age', '12', 'Over a year ago')}</div>
    <h3>Leave out</h3>
    <div class="optrow">${(S.settings.known === 'on' ? ['known'] : []).concat(['creator', 'business', 'fan']).map(k => `<button class="chip${r.skip.includes(k) ? ' on' : ''}" data-act="rec-skip" data-type="${k}" aria-pressed="${r.skip.includes(k)}">${k === 'known' ? 'Well-known accounts' : TYPE_NAME[k] + '? guesses'}</button>`).join('')}</div>
    <p class="fine">Accounts you've kept, and anyone on your Close Friends or Favorites lists, are always left out.</p>
    <h3>When I come back from Instagram</h3>
    <div class="optrow">${opt('auto', 'ask', 'Ask what I did')}${opt('auto', 'yes', 'Assume I unfollowed')}</div>
    <button class="btn btn-primary" data-act="rec-apply">${n ? `Show ${plural(n, 'account', 'accounts')}` : 'No accounts match'}</button>
  </div>`;
}
function openRec() {
  S.tab = 'review'; S.reviewMode = 'rec'; S.confirmU = null;
  render(true);
  openSheet(recPrefs(), { tall: true });
}

function queueList() {
  const list = toReview();
  const dir = S.queue.order === 'newest' ? -1 : 1;
  const plain = S.queue.order === 'plain';
  list.sort((a, b) => (plain ? (typeOf(a) ? 1 : 0) - (typeOf(b) ? 1 : 0) : 0)
    || ((a.to || Infinity * dir) - (b.to || Infinity * dir)) * dir || (a.u < b.u ? -1 : 1));
  const sk = new Map(S.queue.skipped.map((u, i) => [u, i]));
  const head = list.filter(p => !sk.has(p.u));
  const tail = list.filter(p => sk.has(p.u)).sort((a, b) => sk.get(a.u) - sk.get(b.u));
  return head.concat(tail);
}

let suppressClick = false;

/* ---------- feedback ---------- */
let hapticEl = null;
function haptic() {
  try {
    if (navigator.vibrate) { navigator.vibrate(8); return; }
    if (!isIOS) return;
    if (!hapticEl) {
      hapticEl = document.createElement('label');
      hapticEl.className = 'visually-hidden';
      hapticEl.setAttribute('aria-hidden', 'true');
      const i = document.createElement('input');
      i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
      hapticEl.appendChild(i);
      document.body.appendChild(hapticEl);
    }
    hapticEl.click();
  } catch {}
}

let toastTimer = 0;
function toast(msg, { action, onAction, ms = 3200 } = {}) {
  const root = $('#toast-root');
  clearTimeout(toastTimer);
  root.innerHTML = `<div class="toast"><span>${esc(msg)}</span>${action ? `<button data-act="toast-action">${esc(action)}</button>` : ''}</div>`;
  toast.onAction = onAction || null;
  requestAnimationFrame(() => root.firstElementChild && root.firstElementChild.classList.add('in'));
  toastTimer = setTimeout(() => { root.innerHTML = ''; }, action ? Math.max(ms, 6000) : ms);
}

/* ---------- sheets ---------- */
let sheetCloseTimer = 0;
function openSheet(html, { tall = false, locked = false } = {}) {
  const root = $('#sheet-root');
  clearTimeout(sheetCloseTimer);
  $('#toast-root').innerHTML = '';
  root.innerHTML = `<div class="backdrop" ${locked ? '' : 'data-act="sheet-close"'}></div>
    <section class="sheet${tall ? ' tall' : ''}" role="dialog" aria-modal="true">
      ${locked ? '' : '<button class="grab" data-act="sheet-close" aria-label="Close"></button>'}
      <div class="sheet-body">${html}</div>
    </section>`;
  root.dataset.locked = locked ? '1' : '';
  requestAnimationFrame(() => requestAnimationFrame(() => root.classList.add('open')));
}
function closeSheet() {
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  root.classList.remove('open');
  sheetCloseTimer = setTimeout(() => { root.innerHTML = ''; }, reduceMotion ? 0 : 280);
}

let sd = null;
$('#sheet-root').addEventListener('pointerdown', e => {
  const sheet = e.target.closest('.sheet');
  if (!sheet || $('#sheet-root').dataset.locked) return;
  const body = $('.sheet-body', sheet);
  if (!e.target.closest('.grab') && body.scrollTop > 0) return;
  if (e.target.closest('a,button:not(.grab),input')) return;
  sd = { sheet, y: e.clientY, dy: 0, id: e.pointerId, on: false, grab: !!e.target.closest('.grab') };
});
$('#sheet-root').addEventListener('pointermove', e => {
  if (!sd || e.pointerId !== sd.id) return;
  const dy = e.clientY - sd.y;
  if (!sd.on) { if (dy > 10) { sd.on = true; sd.sheet.style.transition = 'none'; } else { if (dy < -10) sd = null; return; } }
  sd.dy = Math.max(0, dy);
  sd.sheet.style.transform = `translateY(${sd.dy}px)`;
});
const endSheetDrag = e => {
  if (!sd || (e && e.pointerId !== sd.id)) return;
  const d = sd; sd = null;
  if (!d.on) return;
  d.sheet.style.transition = ''; d.sheet.style.transform = '';
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
  if (d.dy > 90) closeSheet();
};
$('#sheet-root').addEventListener('pointerup', endSheetDrag);
$('#sheet-root').addEventListener('pointercancel', endSheetDrag);

/* ---------- opening Instagram ---------- */
const webUrl = u => `https://www.instagram.com/${encodeURIComponent(u)}/`;
const usesApp = () => isMobile && S.settings.open === 'app';
const profileHref = u => (usesApp() ? `instagram://user?username=${encodeURIComponent(u)}` : webUrl(u));
const openAttrs = u => `href="${profileHref(u)}" ${usesApp() ? '' : 'target="_blank" rel="noopener noreferrer"'} data-act="open" data-u="${esc(u)}"`;
let openTimer = 0;

function beginOpen(u) {
  S.awaiting = { u, left: false };
  clearTimeout(openTimer);
  if (!usesApp()) return;
  openTimer = setTimeout(() => {
    if (S.awaiting && S.awaiting.u === u && !S.awaiting.left && document.visibilityState === 'visible' && document.hasFocus()) {
      toast('Instagram didn\'t open.', {
        action: 'Open on the web',
        onAction: () => { S.awaiting = { u, left: false }; window.open(webUrl(u), '_blank', 'noopener'); },
      });
    }
  }, 2600);
}
function openProgrammatic(u) {
  beginOpen(u);
  if (usesApp()) location.href = profileHref(u);
  else window.open(webUrl(u), '_blank', 'noopener');
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { if (S.awaiting) S.awaiting.left = true; if (S.exportAway) S.exportAway = 'left'; return; }
  if (S.exportAway === 'left') { S.exportAway = null; exportSheet(true); return; }
  if (S.awaiting && S.awaiting.left) {
    const { u } = S.awaiting;
    S.awaiting = null;
    askOutcome(u);
  }
});

function askOutcome(u) {
  const p = person(u);
  const rel = relOf(p);
  if (markOf(u) || p.gone || p.pending) return;
  if (rel === 'out' && !isKept(u)) {
    if (S.tab === 'review') {
      const q = activeQueue();
      if (q[0] && q[0].u === u) {
        if (S.reviewMode === 'rec' && S.rec.auto === 'yes') {
          setMark(u, 'unfollowed'); haptic(); render();
          toast(`Marked @${u} as unfollowed`, { action: 'Undo', onAction: () => { undo(); render(); } });
          return;
        }
        S.confirmU = u; render(); return;
      }
    }
    openSheet(`<div class="ask">
      ${avatar(p, 'lg')}
      <h2>Did you unfollow @${esc(u)}?</h2>
      <p class="fine">Mutuals can't see what you did in Instagram, so it asks.</p>
      <button class="btn btn-primary" data-act="mark" data-u="${esc(u)}" data-type="unfollowed">Yes, I unfollowed</button>
      <button class="btn" data-act="sheet-close">No, still following</button>
      <button class="btn btn-quiet" data-act="keep" data-u="${esc(u)}">Keep following on purpose</button>
    </div>`);
  } else if (rel === 'in') {
    openSheet(`<div class="ask">
      ${avatar(p, 'lg')}
      <h2>Did you follow @${esc(u)} back?</h2>
      <p class="fine">Mutuals can't see what you did in Instagram, so it asks.</p>
      <button class="btn btn-primary" data-act="mark" data-u="${esc(u)}" data-type="followed">Yes, I followed back</button>
      <button class="btn" data-act="sheet-close">No</button>
    </div>`);
  }
}

/* ---------- leaving for Instagram's export page ---------- */
function exportSheet(back) {
  const open = `<a class="btn${back ? '' : ' btn-primary'}" href="${EXPORT_URL}" target="_blank" rel="noopener" data-act="export-open">${back ? 'Open Instagram again' : 'Open Instagram'}</a>`;
  const done = `<button class="btn${back ? ' btn-primary' : ''}" data-act="guide-done" data-step="requested">${back ? 'Yes, I\'ve requested it' : 'I\'ve already requested it'}</button>`;
  openSheet(`<div class="result">
    <h2>${back ? 'Did you start the export?' : 'Three settings to remember'}</h2>
    <p>${back ? 'Check that you picked these three. If not, go back and create a new export.' : 'Instagram will cover this screen. These are the only choices that matter:'}</p>
    <ol class="remember">${REMEMBER.map(([where, pick, extra]) => `<li><span>${esc(where)}</span><b>${esc(pick)}</b>${extra ? `<small>${esc(extra)}</small>` : ''}</li>`).join('')}</ol>
    <p class="fine">${back ? 'Instagram emails you when the file is ready, usually within a few minutes.' : 'To reach them, tap <b>Create export</b>, then <b>Export to device</b>. You can switch back to Mutuals at any time and this list will still be here.'}</p>
    ${back ? done + open : open + done}
    <button class="btn btn-quiet" data-act="copy-steps">Copy all the steps</button>
  </div>`);
}

/* ---------- actions on accounts ---------- */
function pushUndo(entry) { S.undo.push(entry); if (S.undo.length > 50) S.undo.shift(); }
function setKeep(u, on, label) {
  pushUndo({ kind: 'tag', u, prev: S.tags[u] ? { ...S.tags[u] } : null });
  if (on) S.tags[u] = { keep: 1, label: label || (S.tags[u] && S.tags[u].label) || '' };
  else delete S.tags[u];
  save('tags');
}
function setMark(u, type) {
  pushUndo({ kind: 'mark', u, prev: S.marks[u] ? { ...S.marks[u] } : null });
  if (type) S.marks[u] = { type, at: Date.now() }; else delete S.marks[u];
  save('marks');
}
function skip(u) {
  pushUndo({ kind: 'skip', u, prev: [...S.queue.skipped] });
  S.queue.skipped = S.queue.skipped.filter(x => x !== u).concat(u);
  save('queue');
}
function undo() {
  const e = S.undo.pop();
  if (!e) return false;
  if (e.kind === 'tag') { if (e.prev) S.tags[e.u] = e.prev; else delete S.tags[e.u]; save('tags'); }
  if (e.kind === 'mark') { if (e.prev) S.marks[e.u] = e.prev; else delete S.marks[e.u]; save('marks'); }
  if (e.kind === 'skip') { S.queue.skipped = e.prev; save('queue'); }
  return true;
}

/* ---------- shared bits of UI ---------- */
function avatar(p, size = '') {
  const ch = (p.u.match(/[a-z0-9]/) || ['?'])[0].toUpperCase();
  const src = Photos.get(p.u);
  return `<span class="av rel-${relOf(p)} ${size}" data-av="${esc(p.u)}" aria-hidden="true">${esc(ch)}${src ? `<img class="pf" src="${esc(src)}" alt="" referrerpolicy="no-referrer">` : ''}</span>`;
}
// A photo arrived: put it on every avatar for that username already on screen.
function showPhoto(u, src) {
  document.querySelectorAll(`.av[data-av="${u}"]`).forEach(el => {
    if (el.querySelector('.pf')) return;
    const im = document.createElement('img');
    im.className = 'pf'; im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = src;
    el.appendChild(im);
  });
}
function refreshPhotoStatus() { const st = $('#photo-status'); if (st) st.textContent = photoStatus(); }
function photoStatus() {
  const s = Photos.status();
  const today = s.limited ? `Today's ${s.limit} lookups are used up. More load tomorrow.` : `${s.used} of ${s.limit} lookups used today.`;
  return `${today} ${s.keeps ? `${fmt(s.saved)} saved on this phone.` : 'Photos can\'t be saved on this device, so they reload each day.'}`;
}
// Photos for the accounts about to be reviewed come first.
function wantReviewPhotos() {
  if (S.settings.photos !== 'on' || !S.L || !S.guide.swipeTip) return;
  Photos.want(activeQueue().slice(0, Photos.LIMIT).map(p => p.u));
}
const header = (title, sub = '') => `<header class="lt"><h1>${esc(title)}</h1>${sub ? `<p class="sub">${sub}</p>` : ''}</header>`;
const stepList = items => `<ol class="steps">${items.map(s => `<li>${s}</li>`).join('')}</ol>`;

/* ---------- Home ---------- */
function lens(r1, r2, d) {
  if (d >= r1 + r2) return 0;
  if (d <= Math.abs(r1 - r2)) return Math.PI * Math.min(r1, r2) ** 2;
  const x = (d * d + r1 * r1 - r2 * r2) / (2 * d), y = d - x;
  return r1 * r1 * Math.acos(x / r1) - x * Math.sqrt(r1 * r1 - x * x) + r2 * r2 * Math.acos(y / r2) - y * Math.sqrt(r2 * r2 - y * y);
}
function vennSVG(a, m, b) {
  const A = a + m, B = b + m;
  const W0 = 320, H0 = 176, R0 = (H0 - 12) / 2, cy0 = H0 / 2;
  const wrap = inner => `<svg class="venn${S.vennSeen || reduceMotion ? '' : ' venn-in'}" viewBox="0 0 ${W0} ${H0}" role="img" aria-label="Diagram: ${fmt(a)} accounts you follow don't follow back, ${fmt(m)} are mutual, ${fmt(b)} follow you without you following back">${inner}</svg>`;
  // An empty region is not drawn at all, so the picture never suggests people who aren't there.
  if (!a || !b) {
    if (!m) {
      const cls = a ? 'v-you' : 'v-them', seg = a ? 'notback' : 'fans';
      return wrap(`<circle class="${cls}" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/><circle class="hit" data-act="list" data-seg="${seg}" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/>`);
    }
    if (!a && !b) return wrap(`<circle class="v-both" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/><circle class="hit" data-act="list" data-seg="mutual" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/>`);
    const outerCls = a ? 'v-you' : 'v-them', seg = a ? 'notback' : 'fans', total = a ? A : B;
    const r = Math.min(Math.max(R0 * Math.sqrt(m / total), R0 * 0.3), R0 * 0.9);
    const cx = W0 / 2 + (a ? 1 : -1) * (R0 - r) * 0.55;
    return wrap(`<circle class="${outerCls}" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/><circle class="v-both" cx="${cx.toFixed(1)}" cy="${cy0}" r="${r.toFixed(1)}"/>
      <circle class="hit" data-act="list" data-seg="${seg}" cx="${W0 / 2}" cy="${cy0}" r="${R0}"/><circle class="hit" data-act="list" data-seg="mutual" cx="${cx.toFixed(1)}" cy="${cy0}" r="${r.toFixed(1)}"/>`);
  }
  let r1 = Math.sqrt(Math.max(A, 1)), r2 = Math.sqrt(Math.max(B, 1));
  const big = Math.max(r1, r2);
  r1 = Math.max(r1 / big, 0.55); r2 = Math.max(r2 / big, 0.55);
  let d;
  if (m === 0) d = r1 + r2 + 0.08;
  else {
    const target = (m / Math.max(A, 1)) * Math.PI * r1 * r1;
    let lo = Math.abs(r1 - r2), hi = r1 + r2;
    for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (lens(r1, r2, mid) > target) lo = mid; else hi = mid; }
    d = Math.min(Math.max((lo + hi) / 2, Math.abs(r1 - r2) + 0.16), r1 + r2 - 0.16);
  }
  const W = 320, H = 176, s = Math.min((W - 16) / (r1 + d + r2), (H - 12) / (2 * Math.max(r1, r2)));
  const R1 = r1 * s, R2 = r2 * s, D = d * s, cy = H / 2;
  const x1 = (W - (R1 + D + R2)) / 2 + R1, x2 = x1 + D;
  const f = n => n.toFixed(1);
  let hit = '';
  let lensPath = '';
  if (m > 0) {
    const ax = (D * D + R1 * R1 - R2 * R2) / (2 * D), h = Math.sqrt(Math.max(R1 * R1 - ax * ax, 0));
    const px = x1 + ax, top = `${f(px)} ${f(cy - h)}`, bot = `${f(px)} ${f(cy + h)}`;
    const l1 = ax < 0 ? 1 : 0, l2 = D - ax < 0 ? 1 : 0;
    lensPath = `M${top}A${f(R1)} ${f(R1)} 0 ${l1} 1 ${bot}A${f(R2)} ${f(R2)} 0 ${l2} 1 ${top}Z`;
    hit = `<path class="hit" data-act="list" data-seg="notback" d="M${top}A${f(R1)} ${f(R1)} 0 ${1 - l1} 0 ${bot}A${f(R2)} ${f(R2)} 0 ${l2} 1 ${top}Z"/>
      <path class="hit" data-act="list" data-seg="fans" d="M${top}A${f(R2)} ${f(R2)} 0 ${1 - l2} 1 ${bot}A${f(R1)} ${f(R1)} 0 ${l1} 0 ${top}Z"/>
      <path class="hit" data-act="list" data-seg="mutual" d="${lensPath}"/>`;
  } else {
    hit = `<circle class="hit" data-act="list" data-seg="notback" cx="${f(x1)}" cy="${cy}" r="${f(R1)}"/>
      <circle class="hit" data-act="list" data-seg="fans" cx="${f(x2)}" cy="${cy}" r="${f(R2)}"/>`;
  }
  const anim = S.vennSeen || reduceMotion ? '' : ' venn-in';
  return `<svg class="venn${anim}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diagram: ${fmt(a)} accounts you follow don't follow back, ${fmt(m)} are mutual, ${fmt(b)} follow you without you following back">
    <circle class="v-you" cx="${f(x1)}" cy="${cy}" r="${f(R1)}"/>
    <circle class="v-them" cx="${f(x2)}" cy="${cy}" r="${f(R2)}"/>
    ${lensPath ? `<path class="v-both" d="${lensPath}"/>` : ''}${hit}</svg>`;
}

function growthSeries() {
  if (!S.L) return null;
  const ts = S.L.followers.map(p => p.ti).filter(Boolean).sort((x, y) => x - y);
  if (ts.length < 20 || ts[ts.length - 1] - ts[0] < 90 * 86400) return null;
  return ts;
}
function growthChart(ts) {
  const W = 320, H = 120, n = ts.length, t0 = ts[0], t1 = ts[n - 1];
  const N = 64, pts = [];
  let j = 0;
  for (let i = 0; i <= N; i++) {
    const t = t0 + ((t1 - t0) * i) / N;
    while (j < n && ts[j] <= t) j++;
    pts.push([(i / N) * W, H - 6 - (j / n) * (H - 14)]);
  }
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Cumulative count of your current followers by the date they followed you">
    <path class="chart-area" d="${line}L${W} ${H}L0 ${H}Z"/><path class="chart-line" d="${line}"/></svg>
    <div class="chart-axis"><span>${monthSec(t0)}</span><span>${monthSec(t1)}</span></div>`;
}

function setupSteps() {
  const g = S.guide;
  const needInstall = isIOS && !isStandalone;
  const steps = [];
  if (needInstall) steps.push({
    id: 'installed', title: 'Add Mutuals to your Home Screen',
    body: `<p>Do this first. An app on your Home Screen keeps its data; a Safari tab can lose it after a week without visits, and the two don't share data.</p>${stepList(INSTALL_STEPS)}
      <button class="btn btn-quiet" data-act="guide-done" data-step="installed">Skip, use it in Safari</button>`,
  });
  steps.push({
    id: 'requested', title: 'Ask Instagram for your lists',
    body: `<p>Instagram lets you download your own followers and following lists. Requesting takes about a minute.</p>
      <p>Instagram opens on top of this screen, so the button shows you the three settings to remember before it sends you there.</p>
      <button class="btn btn-primary" data-act="export-go">Open Instagram's export page</button>
      ${stepList(REQUEST_STEPS)}
      <button class="btn" data-act="guide-done" data-step="requested">I've requested it</button>
      <p class="fine">Button not landing on the right page? ${FIND_TEXT} Menu names can differ slightly between Instagram versions.</p>`,
  }, {
    id: 'downloaded', title: 'Download the ZIP file',
    body: `${stepList(DOWNLOAD_STEPS)}<button class="btn" data-act="guide-done" data-step="downloaded">I've downloaded it</button>`,
  }, {
    id: 'import', title: 'Import it here',
    body: `<p>Tap the button, then pick the ZIP from <b>Files</b>, usually in <b>Downloads</b>. You don't need to unzip it.</p>
      <button class="btn btn-primary" data-act="import">Import export</button>
      <p class="fine">${I.lock} The file is read on this phone. Nothing is uploaded.</p>`,
  });
  const firstOpen = steps.find(s => s.id === 'import' || !g[s.id]).id;
  const open = g.open && steps.some(s => s.id === g.open) ? g.open : firstOpen;
  return `<ol class="setup">${steps.map((s, i) => {
    const done = s.id !== 'import' && g[s.id];
    const isOpen = s.id === open;
    return `<li class="setup-step${done ? ' done' : ''}${isOpen ? ' open' : ''}">
      <button class="setup-head" data-act="guide-open" data-step="${s.id}" aria-expanded="${isOpen}">
        <span class="setup-n">${done ? I.check : i + 1}</span><span class="setup-title">${s.title}</span>${I.chev}
      </button>
      ${isOpen ? `<div class="setup-body">${s.body}</div>` : ''}
    </li>`;
  }).join('')}</ol>`;
}

function viewHome() {
  if (!S.L) {
    return `${header('Mutuals', 'See who follows you back on Instagram. Private, free, and set up in a few short steps.')}
      ${setupSteps()}
      <p class="foot-link"><button class="link" data-act="import">Already have your export? Import it now</button></p>
      <p class="foot-link"><button class="link" data-act="topic" data-id="privacy">How Mutuals keeps your account safe</button></p>`;
  }
  const L = S.L, snap = S.snap;
  const left = toReview().length, kept = L.notback.filter(p => isKept(p.u)).length, marked = L.notback.filter(p => markOf(p.u)).length;
  const ratio = L.following.length ? (L.followers.length / L.following.length) : 0;
  const cut = snap.at / 1000 - 30 * 86400;
  const recent = L.followers.filter(p => p.ti >= cut);
  const hasDates = L.followers.some(p => p.ti);
  const last = S.changes[S.changes.length - 1];
  const age = Math.floor((Date.now() - snap.at) / DAY);
  const series = growthSeries();
  const html = `${header('Mutuals', `Lists from your export of ${esc(dateMs(snap.at))}`)}
    <section class="hero">
      ${vennSVG(L.notback.length, L.mutual.length, L.fans.length)}
      <div class="legend">
        <button data-act="list" data-seg="notback"><span class="dot rel-out"></span><b>${fmt(L.notback.length)}</b><span>Don't follow you back</span></button>
        <button data-act="list" data-seg="mutual"><span class="dot rel-both"></span><b>${fmt(L.mutual.length)}</b><span>Mutual</span></button>
        <button data-act="list" data-seg="fans"><span class="dot rel-in"></span><b>${fmt(L.fans.length)}</b><span>You don't follow back</span></button>
      </div>
    </section>
    ${left ? `<section class="next">
        <div><h2>${plural(left, 'account', 'accounts')} to review</h2>
        <p>${kept || marked ? `${fmt(kept)} kept, ${fmt(marked)} marked unfollowed.` : 'Go through them one at a time. It keeps your place.'}</p></div>
        <button class="btn btn-primary" data-act="tab" data-tab="review">${kept || marked || S.queue.skipped.length ? 'Continue reviewing' : 'Start reviewing'}</button>
      </section>`
      : L.notback.length ? `<section class="next"><div><h2>Review finished</h2><p>Import a fresh export to confirm your changes in Instagram.</p></div>
        <button class="btn" data-act="topic" data-id="refresh">How to refresh</button></section>` : ''}
    <div class="group">
      <button class="cell" data-act="rec-open"><span>Recommended to unfollow<small>${hasAct() ? 'Accounts you follow but never like or comment on' : 'Chosen by your preferences'}</small></span><b>${fmt(recList().length)}</b>${I.chev}</button>
    </div>
    <div class="group">
      <button class="cell" data-act="list" data-seg="followers"><span>Followers</span><b>${fmt(L.followers.length)}</b>${I.chev}</button>
      <button class="cell" data-act="list" data-seg="following"><span>Following</span><b>${fmt(L.following.length)}</b>${I.chev}</button>
      <button class="cell" data-act="ratio"><span>Followers per account you follow</span><b>${L.following.length ? ratio.toFixed(2) : 'n/a'}</b>${I.chev}</button>
    </div>
    <h2 class="group-title">Recent changes</h2>
    <div class="group">
      ${hasDates ? `<button class="cell" data-act="custom" data-list="recent"><span>New followers, 30 days before export</span><b>${fmt(recent.length)}</b>${I.chev}</button>` : ''}
      ${last ? `<button class="cell" data-act="custom" data-list="lost"><span>Lost followers since ${esc(dateMs(last.prevAt))}</span><b>${fmt(last.lost.length)}</b>${I.chev}</button>
        <button class="cell" data-act="custom" data-list="gained"><span>Gained followers since ${esc(dateMs(last.prevAt))}</span><b>${fmt(last.gained.length)}</b>${I.chev}</button>`
      : `<button class="cell" data-act="topic" data-id="history"><span>Lost followers<small>Needs a second import to compare</small></span>${I.chev}</button>`}
    </div>
    ${series ? `<h2 class="group-title">When your followers followed you</h2>
      <section class="panel">${growthChart(series)}
      <p class="fine">Counts the people who follow you now, by the date they followed. People who left aren't in the export, so past totals may have been higher.</p></section>` : ''}
    ${age >= 14 ? `<section class="note"><p><b>These lists are ${age} days old.</b> Instagram doesn't send updates, so import a new export to refresh.</p>
      <button class="btn" data-act="topic" data-id="refresh">How to refresh</button></section>` : ''}
    ${isIOS && !isStandalone ? `<section class="note"><p><b>Using Safari?</b> Add Mutuals to your Home Screen so iOS keeps your data.</p>
      <button class="btn" data-act="install-help">Show me how</button></section>` : ''}
    <p class="foot-link"><button class="link" data-act="tab" data-tab="more">Help and step-by-step guides</button></p>`;
  S.vennSeen = true;
  return html;
}

/* ---------- People ---------- */
const SEGS = [
  ['notback', 'Don\'t follow back'], ['fans', 'You don\'t follow back'], ['mutual', 'Mutual'],
  ['following', 'Following'], ['followers', 'Followers'], ['pending', 'Requested'],
];
const SORTS = { newest: 'Newest', oldest: 'Oldest', az: 'A to Z', quiet: 'Least contact' };
const LABELS = ['Friend', 'Creator', 'Business', 'Celebrity', 'Other'];
const ROW = 64;
let vl = { items: [], start: -1, end: -1 };

function segItems(seg) {
  if (seg === 'pending') return S.pending;
  return S.L ? S.L[seg] : [];
}
function currentItems(opts = {}) {
  const pv = S.pv;
  let items = pv.custom ? pv.custom.users.map(person) : segItems(pv.seg).slice();
  if (!pv.custom && pv.seg === 'notback') {
    if (pv.filter === 'review') items = items.filter(p => !isKept(p.u) && !markOf(p.u));
    else if (pv.filter === 'kept') items = items.filter(p => isKept(p.u));
    else if (pv.filter === 'marked') items = items.filter(p => markOf(p.u));
  }
  if (!opts.beforeType) {
    if (pv.type) items = items.filter(p => typeKey(p) === pv.type);
    const q = pv.q.trim().toLowerCase().replace(/^@/, '');
    if (q) items = items.filter(p => p.u.includes(q));
  } else return items;
  const key = p => (pv.custom ? Math.max(p.to, p.ti) : (pv.seg === 'fans' || pv.seg === 'followers') ? p.ti : pv.seg === 'mutual' ? Math.max(p.to, p.ti) : p.to);
  if (pv.sort === 'az') items.sort((a, b) => (a.u < b.u ? -1 : a.u > b.u ? 1 : 0));
  else if (pv.sort === 'quiet') items.sort((a, b) => interCount(a) - interCount(b) || (a.x ? a.x[4] : 0) - (b.x ? b.x[4] : 0) || (a.u < b.u ? -1 : 1));
  else if (!(pv.custom && pv.custom.keepOrder && pv.sort === 'newest')) {
    const dir = pv.sort === 'newest' ? -1 : 1;
    items.sort((a, b) => { const ka = key(a), kb = key(b); if (!ka !== !kb) return ka ? -1 : 1; return (ka - kb) * dir || (a.u < b.u ? -1 : 1); });
  }
  return items;
}
function rowMeta(p) {
  const pv = S.pv, seg = pv.custom ? null : pv.seg;
  if (p.pending) return p.to ? `Requested ${monthSec(p.to)}` : 'Request not accepted yet';
  const k = Known.get(p.u);
  if (k && !(pv.custom && pv.custom.why)) return [k[0], k[1]].filter(Boolean).join(', ');
  if (seg === 'notback' || seg === 'following') return p.to ? `You followed ${monthSec(p.to)}` : 'Follow date not in export';
  if (seg === 'fans' || seg === 'followers') return p.ti ? `Followed you ${monthSec(p.ti)}` : 'Follow date not in export';
  if (seg === 'mutual') return 'You follow each other';
  if (pv.custom && pv.custom.why) return whyList(p).slice(1).join(', ') || REL_TEXT[relOf(p)];
  return REL_TEXT[relOf(p)];
}
function rowHTML(p, i) {
  const kept = isKept(p.u), mark = markOf(p.u);
  const g = typeOf(p);
  const tag = mark ? `<span class="tag tag-mark">${mark === 'unfollowed' ? 'Marked unfollowed' : 'Marked followed'}</span>`
    : kept ? `<span class="tag">${esc((S.tags[p.u].label) || 'Kept')}</span>`
    : Known.get(p.u) ? `<span class="tag tag-known">Well known</span>`
    : g ? `<span class="tag tag-guess" title="Guess from the username">${TYPE_NAME[g.type]}?</span>` : '';
  return `<div class="row" style="transform:translateY(${i * ROW}px)" data-u="${esc(p.u)}">
    <div class="row-under"><span class="ru-l">${kept ? 'Remove keep' : 'Keep'}</span><span class="ru-r">Open</span></div>
    <div class="row-main${p.out ? ' can-keep' : ''}" data-act="profile" data-u="${esc(p.u)}" role="button" tabindex="0">
      ${avatar(p)}
      <span class="row-text"><span class="un">${esc(p.u)}</span><span class="meta">${esc(rowMeta(p))}</span></span>
      ${tag}
      <a class="pill" ${openAttrs(p.u)} aria-label="Open ${esc(p.u)} in Instagram">Open</a>
    </div></div>`;
}
function paintList(force) {
  const el = $('#vlist');
  if (!el) return;
  const view = $('#view'), n = vl.items.length;
  const top = view.scrollTop - el.offsetTop;
  const start = Math.max(0, Math.floor(top / ROW) - 8);
  const end = Math.min(n, Math.ceil((top + view.clientHeight) / ROW) + 8);
  if (!force && start === vl.start && end === vl.end) return;
  vl.start = start; vl.end = end;
  let h = '';
  for (let i = start; i < end; i++) h += rowHTML(vl.items[i], i);
  el.innerHTML = h;
}
function filterChips() {
  if (!S.L) return '';
  const pv = S.pv;
  let status = '';
  if (!pv.custom && pv.seg === 'notback') {
    const nb = S.L.notback;
    const c = { review: nb.filter(p => !isKept(p.u) && !markOf(p.u)).length, kept: nb.filter(p => isKept(p.u)).length, marked: nb.filter(p => markOf(p.u)).length, all: nb.length };
    const names = { review: 'To review', kept: 'Kept', marked: 'Marked', all: 'All' };
    status = Object.keys(names).map(k => `<button class="chip${pv.filter === k ? ' on' : ''}" data-act="filter" data-filter="${k}">${names[k]} <i>${fmt(c[k])}</i></button>`).join('');
  }
  // Account-type guesses, counted over the list as currently filtered by status.
  const n = { known: 0, business: 0, creator: 0, fan: 0, none: 0 };
  for (const p of currentItems({ beforeType: true })) n[typeKey(p)]++;
  const tn = { none: 'No hint', known: 'Well known', creator: 'Creator?', business: 'Business?', fan: 'Fan page?' };
  const types = (n.known + n.business + n.creator + n.fan) ? Object.keys(tn).filter(k => n[k] || pv.type === k)
    .map(k => `<button class="chip chip-type${pv.type === k ? ' on' : ''}" data-act="type" data-type="${k}">${tn[k]} <i>${fmt(n[k])}</i></button>`).join('') : '';
  return status + (status && types ? '<span class="chip-sep" aria-hidden="true"></span>' : '') + types;
}
function emptyState() {
  const pv = S.pv;
  if (pv.q.trim()) return `<div class="empty"><h2>No usernames match "${esc(pv.q.trim())}"</h2><p>Search looks at usernames only. Names and bios aren't in Instagram's export.</p></div>`;
  if (pv.type) return `<div class="empty"><h2>No accounts with that guess here</h2><p>Tap the highlighted chip again to clear it.</p></div>`;
  if (pv.custom) return `<div class="empty"><h2>Nobody here</h2><p>${esc(pv.custom.empty || 'This list is empty.')}</p></div>`;
  if (pv.seg === 'notback') {
    if (pv.filter === 'review') return `<div class="empty"><h2>Nothing left to review</h2><p>Everyone you follow either follows you back, is kept, or is marked as unfollowed.</p></div>`;
    if (pv.filter === 'kept') return `<div class="empty"><h2>No kept accounts yet</h2><p>Swipe a row to the right to keep an account you follow on purpose.</p></div>`;
    if (pv.filter === 'marked') return `<div class="empty"><h2>Nothing marked yet</h2><p>After you unfollow someone in Instagram, Mutuals asks and marks them here until your next import confirms it.</p></div>`;
  }
  if (pv.seg === 'pending') return `<div class="empty"><h2>No pending requests</h2><p>Follow requests you sent to private accounts that haven't been accepted show up here.</p></div>`;
  return `<div class="empty"><h2>Nobody here</h2><p>This list is empty in your export.</p></div>`;
}
function refreshList() {
  vl.items = currentItems(); vl.start = vl.end = -1;
  const el = $('#vlist');
  if (!el) return;
  el.style.height = vl.items.length * ROW + 'px';
  $('#list-empty').innerHTML = vl.items.length ? '' : emptyState();
  $('#filters').innerHTML = filterChips();
  $('#list-count').textContent = vl.items.length ? plural(vl.items.length, 'account', 'accounts') : '';
  paintList(true);
}
function viewPeople() {
  if (!S.L) return `${header('People')}${noData('Your lists appear here after you import your Instagram export.')}`;
  const pv = S.pv;
  const segs = SEGS.filter(([k]) => k !== 'pending' || S.pending.length);
  return `${header('People')}
    <div class="sticky">
      <label class="search">${I.search}<input id="q" type="search" inputmode="search" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" placeholder="Search usernames" value="${esc(pv.q)}" aria-label="Search usernames"></label>
      ${pv.custom ? `<div class="segs"><button class="seg on" data-act="custom-clear">${esc(pv.custom.title)} ${I.x}</button></div>`
      : `<div class="segs" role="tablist">${segs.map(([k, name]) => `<button class="seg${pv.seg === k ? ' on' : ''}" role="tab" aria-selected="${pv.seg === k}" data-act="seg" data-seg="${k}">${name}</button>`).join('')}</div>`}
      <div class="listbar"><div id="filters" class="chips"></div>
        <button class="sortbtn" data-act="sort">${I.sort}<span id="sort-label">${SORTS[pv.sort]}</span></button></div>
    </div>
    ${S.guide.listTip ? '' : `<div class="hint"><p><b>Swipe a row right</b> to keep an account, <b>left</b> to open it in Instagram. Tap a row for details.</p><button data-act="hint-done" aria-label="Dismiss tip">${I.x}</button></div>`}
    <p id="list-count" class="list-count"></p>
    <div id="vlist" class="vlist"></div><div id="list-empty"></div>`;
}
const noData = msg => `<div class="empty"><h2>No lists yet</h2><p>${msg}</p><button class="btn btn-primary" data-act="tab" data-tab="home">Set up Mutuals</button></div>`;

/* ---------- Review ---------- */
function viewReview() {
  if (!S.L) return `${header('Review')}${noData('Review shows accounts that don\'t follow you back, one at a time.')}`;
  const rec = S.reviewMode === 'rec';
  const q = activeQueue(), total = rec ? q.length : S.L.notback.length, left = q.length, done = total - left;
  const modes = `<div class="switcher mode" role="tablist">
      <button role="tab" aria-selected="${!rec}" class="${rec ? '' : 'on'}" data-act="review-mode" data-mode="all">One by one</button>
      <button role="tab" aria-selected="${rec}" class="${rec ? 'on' : ''}" data-act="review-mode" data-mode="rec">Recommended</button></div>`;
  const head = header('Review', rec ? `${plural(left, 'account', 'accounts')} recommended to unfollow` : total ? `${fmt(left)} left of ${fmt(total)} who don't follow you back` : '') + modes;
  const bar = rec ? `<button class="recbar" data-act="rec-prefs"><span>${esc(recSummary())}</span><b>Change</b></button>`
    : total ? `<div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${total}" aria-valuenow="${done}"><i style="width:${(done / total) * 100}%"></i></div>` : '';
  if (rec && !left) {
    return `${head}${bar}<div class="empty"><h2>No accounts match</h2>
      <p>Nobody fits these preferences right now. Loosen one of them to see more.</p>
      <button class="btn btn-primary" data-act="rec-prefs">Change preferences</button>
      ${S.undo.length ? `<button class="btn btn-quiet" data-act="undo">Undo last choice</button>` : ''}</div>`;
  }
  if (!total) return `${head}<div class="empty"><h2>Everyone follows you back</h2><p>There's nobody to review one by one. Recommended can still look at everyone you follow.</p></div>`;
  if (!left) {
    return `${head}${bar}<div class="empty"><h2>You're through the list</h2>
      <p>To confirm your unfollows in Instagram and pick up new changes, import a fresh export.</p>
      <button class="btn btn-primary" data-act="topic" data-id="refresh">How to refresh</button>
      ${S.undo.length ? `<button class="btn btn-quiet" data-act="undo">Undo last choice</button>` : ''}</div>`;
  }
  if (!S.guide.swipeTip) {
    const ex = { u: 'instagram', out: true, in: false, to: 0, ti: 0 };
    return `${head}${bar}
    <div class="deck">
      <div class="card ghost" aria-hidden="true"></div>
      <article class="card swipeable practice demo" data-u="instagram" data-practice="1">
        <span class="stamp stamp-keep">Keep</span><span class="stamp stamp-skip">Skip</span>
        <p class="practice-tag">Practice card</p>
        ${avatar(ex, 'xl')}
        <h2 class="card-name">@instagram</h2>
        <p class="card-meta">Try it on this example. Nothing is saved.</p>
        <div class="swipe-hint" aria-hidden="true"><span>${I.back}Swipe left to skip</span><span>Swipe right to keep${I.fwd}</span></div>
      </article>
    </div>
    <div class="deck-actions">
      <button class="round" data-act="practice" data-dir="skip">${I.skip}<span>Skip</span></button>
      <p class="practice-note">Swipe the card, or tap <b>Skip</b> or <b>Keep</b>. The buttons sit on the side you swipe to.</p>
      <button class="round" data-act="practice" data-dir="keep">${I.keep}<span>Keep</span></button>
    </div>
    <p class="foot-link"><button class="link" data-act="practice" data-dir="none">Skip the practice</button></p>`;
  }
  const p = q[0], confirming = S.confirmU === p.u;
  return `${head}${bar}
    <div class="deck">
      ${q[1] ? `<div class="card ghost" aria-hidden="true"></div>` : ''}
      <article class="card${confirming ? '' : ' swipeable'}" data-u="${esc(p.u)}">
        <span class="stamp stamp-keep">Keep</span><span class="stamp stamp-skip">Skip</span>
        ${avatar(p, 'xl')}
        <h2 class="card-name">@${esc(p.u)}</h2>
        ${confirming ? `<p class="card-q">Did you unfollow this account?</p>`
        : `<p class="card-meta">${p.to ? `You followed ${esc(dateSec(p.to))}` : 'Follow date not in export'}</p><p class="card-meta rel-text-${p.in ? 'both' : 'out'}">${p.in ? 'Follows you back' : 'Doesn\'t follow you back'}</p>
           ${interLine(p)}${closeLine(p)}${knownLine(p)}
           ${typeOf(p) && !Known.get(p.u) ? `<p class="card-guess">Looks like ${TYPE_LOOKS[typeOf(p).type]}<small>A guess from the word "${esc(typeOf(p).word)}" in the username</small></p>` : ''}
           <button class="link" data-act="profile" data-u="${esc(p.u)}">Details</button>`}
      </article>
    </div>
    ${confirming ? `<div class="deck-actions two">
        <button class="btn" data-act="confirm-no">No, still following</button>
        <button class="btn btn-primary" data-act="mark" data-u="${esc(p.u)}" data-type="unfollowed">Yes, I unfollowed</button>
      </div>`
    : `<div class="deck-actions">
        <button class="round" data-act="skip" data-u="${esc(p.u)}">${I.skip}<span>Skip</span></button>
        <a class="btn btn-primary btn-open" ${openAttrs(p.u)}>${I.out}Open in Instagram</a>
        <button class="round" data-act="keep" data-u="${esc(p.u)}">${I.keep}<span>Keep</span></button>
      </div>`}
    <div class="deck-foot">
      <button class="link" data-act="undo" ${S.undo.length ? '' : 'disabled'}>${I.undo}Undo</button>
      ${rec ? `<button class="link" data-act="rec-all">See all ${fmt(left)}</button>`
      : `<button class="link" data-act="order">${I.sort}${{ oldest: 'Oldest follows first', newest: 'Newest follows first', plain: 'Personal-looking first' }[S.queue.order] || 'Oldest follows first'}</button>`}
    </div>
    ${rec ? `<p class="fine pad center">Instagram can pause the Unfollow button for a while if you unfollow a lot of accounts quickly. If that happens, stop and carry on later.</p>` : ''}
    <p class="foot-link"><button class="link" data-act="topic" data-id="${rec ? 'recs' : 'review'}">${rec ? 'How recommendations work' : 'How review works'}</button></p>`;
}

function donePractice(dir) {
  S.guide.swipeTip = true; save('guide'); haptic(); render();
  if (dir === 'keep') toast('That was a keep: it stays off your review list. Real accounts start now.', { ms: 4200 });
  else if (dir === 'skip') toast('That was a skip: it comes back later. Real accounts start now.', { ms: 4200 });
}

/* ---------- Activity ---------- */
function names(list, max = 6) {
  if (!list.length) return '';
  return `<span class="names">${list.slice(0, max).map(u => '@' + esc(u)).join(', ')}${list.length > max ? ` and ${fmt(list.length - max)} more` : ''}</span>`;
}
function viewActivity() {
  if (!S.L) return `${header('Activity')}${noData('Changes between your imports appear here.')}`;
  const ch = S.changes.slice().reverse();
  const hist = S.history.slice().reverse();
  const snap = S.snap;
  const block = (c) => {
    const rows = [
      ['gained', 'Started following you', c.gained], ['lost', 'Stopped following you', c.lost],
      ['followed', 'You started following', c.followed], ['unfollowed', 'You stopped following', c.unfollowed],
    ].filter(r => r[2].length);
    return `<h2 class="group-title">${esc(dateMs(c.prevAt))} to ${esc(dateMs(c.at))}</h2>
      <div class="group">${rows.length ? rows.map(([k, label, list]) => `<button class="cell" data-act="change" data-at="${c.at}" data-key="${k}">
        <span>${label}<small>${names(list)}</small></span><b>${fmt(list.length)}</b>${I.chev}</button>`).join('')
      : '<div class="cell"><span>No changes between these two exports</span></div>'}</div>`;
  };
  const extra = [];
  if (S.pending.length) extra.push(`<button class="cell" data-act="list" data-seg="pending"><span>Follow requests you sent, not accepted yet</span><b>${fmt(S.pending.length)}</b>${I.chev}</button>`);
  if (snap.unfollowed && snap.unfollowed.length) extra.push(`<button class="cell" data-act="custom" data-list="selfunf"><span>Accounts you recently unfollowed<small>From Instagram's own record in the export</small></span><b>${fmt(snap.unfollowed.length)}</b>${I.chev}</button>`);
  return `${header('Activity', 'What changed between your imports')}
    ${ch.length ? ch.map(block).join('') : `<section class="note"><p><b>One import so far.</b> An export only shows who follows you now. Import a newer one later and Mutuals lists who you gained and lost in between.</p>
      <button class="btn" data-act="topic" data-id="history">How it works</button></section>`}
    ${extra.length ? `<h2 class="group-title">Also in your export</h2><div class="group">${extra.join('')}</div>` : ''}
    <h2 class="group-title">Imports</h2>
    <div class="group">${hist.map(h => `<div class="cell static"><span>${esc(dateMs(h.at))}<small>${fmt(h.followers)} followers, ${fmt(h.following)} following, ${fmt(h.notback)} not following back</small></span></div>`).join('')}</div>
    <p class="fine pad">A renamed account shows up as one lost and one gained. Deleted and deactivated accounts show as lost.</p>`;
}

/* ---------- More ---------- */
function viewMore() {
  const s = S.settings;
  const seg = (name, val, opts) => `<div class="switcher" role="radiogroup">${opts.map(([k, label]) => `<button role="radio" aria-checked="${val === k}" class="${val === k ? 'on' : ''}" data-act="set" data-name="${name}" data-value="${k}">${label}</button>`).join('')}</div>`;
  const kept = Object.keys(S.tags).filter(isKept).length;
  return `${header('More')}
    <h2 class="group-title">Guide</h2>
    <div class="group">${TOPICS.map(t => `<button class="cell" data-act="topic" data-id="${t.id}"><span>${esc(t.title)}<small>${esc(t.blurb)}</small></span>${I.chev}</button>`).join('')}</div>
    <h2 class="group-title">Your data</h2>
    <div class="group">
      <button class="cell" data-act="import"><span>Import export<small>${S.snap ? `Current lists are from ${esc(dateMs(S.snap.at))}` : 'ZIP, JSON or HTML from Instagram'}</small></span>${I.chev}</button>
      ${S.snap ? `<button class="cell" data-act="kept"><span>Kept accounts</span><b>${fmt(kept)}</b>${I.chev}</button>
      <button class="cell" data-act="report"><span>What the last import read<small>Files used, chats matched, and what was left unread</small></span>${I.chev}</button>
      <button class="cell" data-act="backup"><span>Back up<small>Save your lists, kept accounts and history to a file</small></span>${I.chev}</button>` : ''}
      <button class="cell" data-act="import"><span>Restore a backup<small>Pick a Mutuals backup file</small></span>${I.chev}</button>
      <button class="cell danger" data-act="erase-ask"><span>Erase all data</span></button>
    </div>
    <h2 class="group-title">Appearance</h2>
    <div class="group pad-in">${seg('theme', s.theme, [['auto', 'Match iPhone'], ['light', 'Light'], ['dark', 'Dark']])}</div>
    ${isMobile ? `<h2 class="group-title">Open profiles in</h2>
    <div class="group pad-in">${seg('open', s.open, [['app', 'Instagram app'], ['web', 'Browser']])}</div>` : ''}
    <h2 class="group-title">Profile photos</h2>
    <div class="group pad-in">${seg('photos', s.photos === 'on' ? 'on' : 'off', [['off', 'Off'], ['on', 'On']])}</div>
    <p class="fine pad">Instagram's export has no photos. When this is on, Mutuals asks <a class="inline-link" href="https://unavatar.io" target="_blank" rel="noopener">unavatar.io</a>, a separate free service, for each account's public photo. That service sees the usernames it is asked about, about ${Photos.LIMIT} a day, starting with the accounts next in Review. It never touches your Instagram login.</p>
    ${s.photos === 'on' ? `<p class="fine pad" id="photo-status">${esc(photoStatus())}</p>
    ${Photos.status().saved ? `<div class="group"><button class="cell" data-act="photos-clear"><span>Delete saved photos</span></button></div>` : ''}` : ''}
    <h2 class="group-title">Describe well-known accounts</h2>
    <div class="group pad-in">${seg('known', s.known === 'on' ? 'on' : 'off', [['off', 'Off'], ['on', 'On']])}</div>
    <p class="fine pad">When this is on, Mutuals asks <a class="inline-link" href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a>, the free database behind Wikipedia, which accounts you follow are listed there, and shows their name and a one-line description. Wikidata sees those usernames. Only public figures, brands and organisations are listed, so most accounts won't get one.</p>
    ${s.known === 'on' ? `<p class="fine pad" id="known-status">${esc(knownStatus())}</p>` : ''}
    <p class="fine pad">${I.lock} ${store.persistent ? 'Your lists are stored on this device only.' : 'This browser is blocking storage, so data lasts only until you close the page.'}
    Mutuals is a personal tool and is not affiliated with Instagram or Meta. Version 1.7.</p>`;
}

/* ---------- profile sheet ---------- */
function profileSheet(u) {
  const p = person(u), rel = relOf(p), kept = isKept(u), mark = markOf(u);
  const fact = (label, value) => `<div class="fact"><span>${label}</span><b>${value}</b></div>`;
  const facts = p.pending
    ? fact('Follow request', p.to ? `Sent ${esc(dateSec(p.to))}` : 'Sent, not accepted yet')
    : fact('You follow them', p.out ? (p.to ? `Since ${esc(dateSec(p.to))}` : 'Yes, date not in export') : 'No')
      + fact('They follow you', p.in ? (p.ti ? `Since ${esc(dateSec(p.ti))}` : 'Yes, date not in export') : 'No');
  return `<div class="profile">
    ${avatar(p, 'xl')}
    <h2 class="card-name">@${esc(u)}</h2>
    <p class="relpill rel-bg-${p.pending ? 'none' : rel}">${p.pending ? 'Follow request pending' : REL_TEXT[rel]}</p>
    ${interLine(p)}${closeLine(p)}${knownLine(p)}
    ${mark ? `<p class="fine">You marked this account as ${mark}. Your next import confirms it.</p>` : ''}
    <a class="btn btn-primary btn-open" ${openAttrs(u)}>${I.out}Open in Instagram</a>
    ${p.out ? `<button class="btn" data-act="keep-toggle" data-u="${esc(u)}">${kept ? 'Stop keeping' : 'Keep following on purpose'}</button>` : ''}
    ${kept ? `<div class="labels" role="radiogroup" aria-label="Label">${LABELS.map(l => `<button class="chip${S.tags[u].label === l ? ' on' : ''}" data-act="label" data-u="${esc(u)}" data-label="${l}">${l}</button>`).join('')}</div>` : ''}
    ${rel === 'out' && !kept ? `<button class="btn btn-quiet" data-act="mark" data-u="${esc(u)}" data-type="${mark ? '' : 'unfollowed'}">${mark ? 'Remove the unfollowed mark' : 'I\'ve unfollowed this account'}</button>` : ''}
    ${rel === 'in' ? `<button class="btn btn-quiet" data-act="mark" data-u="${esc(u)}" data-type="${mark ? '' : 'followed'}">${mark ? 'Remove the followed mark' : 'I\'ve followed this account back'}</button>` : ''}
    <div class="facts">${facts}${fact('Account type', S.tags[u] && S.tags[u].label ? `${esc(S.tags[u].label)}, your label`
      : Known.get(u) ? `Well-known account<small>Listed on Wikidata</small>`
      : typeOf(p) ? `Looks like ${TYPE_LOOKS[typeOf(p).type]}<small>A guess from "${esc(typeOf(p).word)}" in the username</small>` : `No hint in the username<small>Often a personal account</small>`)}${S.snap ? fact('Source', `Export of ${esc(dateMs(S.snap.at))}`) : ''}</div>
    <div class="unavail">${I.info}<p><b>Bio, verified badge and mutual followers aren't available.</b> Instagram's export has usernames and dates only. ${S.settings.known === 'on' ? 'Names and descriptions appear only for accounts listed on Wikidata.' : 'Names for well-known accounts can be turned on under More.'} ${S.settings.photos === 'on' ? 'The photo, when one shows, comes from unavatar.io.' : 'Photos are off; you can turn them on under More.'} Mutuals never looks accounts up online, so the account type is a guess from the username and can be wrong. Open the profile to see the rest.</p></div>
    <button class="btn btn-quiet" data-act="copy" data-u="${esc(u)}">Copy username</button>
  </div>`;
}

/* ---------- import ---------- */
const fail = (title, body) => Object.assign(new Error(title), { title, body });

async function readFiles(fileList) {
  const texts = [], threads = [], other = {};
  let at = 0, zipNames = 0;
  for (const f of fileList) {
    const isZip = /\.zip$/i.test(f.name) || /zip/i.test(f.type);
    if (isZip) {
      let entries;
      try { entries = await listZip(f); }
      catch { throw fail('That file couldn\'t be opened', 'It doesn\'t look like a complete ZIP. Download the export from Instagram again and wait for the download to finish before importing.'); }
      zipNames += entries.length;
      const want = entries.filter(e => isWanted(e.name));
      for (const e of entries) {
        // Message threads are read later, and only the ones that can be tied to an account you follow.
        const key = threadKey(e.name);
        if (key) { threads.push({ file: f, entry: e, key }); continue; }
        if (isWanted(e.name) || !/\.(json|html?)$/i.test(e.name)) continue;
        // Everything else is only counted by folder, so the import report can say what was left unread.
        const parts = e.name.split('/').slice(0, -1);
        if (parts.length > 1 && /^instagram-/i.test(parts[0])) parts.shift();
        const folder = /(^|\/)messages\//.test(e.name) ? 'messages (other than inbox chats)' : parts.slice(0, 2).join('/') || '(top level)';
        const o = other[folder] || (other[folder] = [0, []]);
        o[0]++; if (o[1].length < 4) o[1].push(e.name.split('/').pop());
      }
      for (const e of want) {
        try { texts.push({ name: e.name, text: await readEntry(f, e) }); }
        catch (err) {
          if (err.message === 'no-inflate') throw fail('This iPhone can\'t open ZIP files in the browser', 'Open the Files app and tap the ZIP once to unzip it. Then tap Import again, open the new folder, go to connections, then followers_and_following, and select both followers_1.json and following.json.');
          throw fail('Part of the ZIP couldn\'t be read', 'Download the export from Instagram again and import the new file.');
        }
        at = Math.max(at, e.mtime);
      }
    } else {
      const text = await f.text();
      if (/^\s*\{\s*"mutualsBackup"/.test(text)) return { backup: text };
      texts.push({ name: f.name, text });
      at = Math.max(at, f.lastModified || 0);
    }
  }
  return { texts, at, zipNames, threads, other };
}

async function handleFiles(fileList) {
  const files = [...fileList];
  if (!files.length) return;
  openSheet(`<div class="importing"><h2>Reading your export</h2><p class="fine" id="imp-note">This happens on your phone. Nothing is uploaded.</p>
    <div class="sk sk-row"></div><div class="sk sk-row"></div><div class="sk sk-row"></div></div>`, { locked: true });
  try {
    const got = await readFiles(files);
    if (got.backup) { await restoreBackup(got.backup); return; }
    const res = parseExport(got.texts);
    res.msg = {}; res.threads = [0, 0];
    if (got.threads && got.threads.length) {
      // A chat is matched to an account when the chat's name, reduced to letters and digits,
      // equals exactly one username among the people you follow or who follow you.
      const byKey = new Map();
      for (const [u] of res.following.concat(res.followers)) { const k = plainKey(u); byKey.set(k, byKey.has(k) && byKey.get(k) !== u ? null : u); }
      const folders = new Set(got.threads.map(t => t.entry.name.replace(/\/[^/]+$/, '')));
      const mine = got.threads.filter(t => byKey.get(t.key));
      const counted = new Set();
      res.actSeen.push('messages');
      const note = $('#imp-note');
      let i = 0;
      for (const t of mine) {
        if (note && i++ % 10 === 0) note.textContent = `Reading your chats, ${i} of ${mine.length}. Message text is never kept.`;
        let data;
        try { data = JSON.parse(await readEntry(t.file, t.entry)); } catch { continue; }
        if (!data || !Array.isArray(data.messages) || (Array.isArray(data.participants) && data.participants.length > 2)) continue;
        const u = byKey.get(t.key), m = res.msg[u] || (res.msg[u] = [0, 0]);
        counted.add(t.entry.name.replace(/\/[^/]+$/, ''));
        m[0] += data.messages.length;
        for (const x of data.messages) { const ts = Math.floor((x && x.timestamp_ms) / 1000) || 0; if (ts > m[1]) m[1] = ts; }
      }
      res.threads = [counted.size, folders.size];
    }
    res.other = got.other || {};
    const { followers, following, seen } = res;
    if (!seen.followers && !seen.following) {
      throw fail('No followers or following lists in that file',
        got.zipNames ? 'The ZIP is a valid Instagram export but doesn\'t include your connections. Request a new export and tick <b>Followers and following</b> under Customize information.'
          : 'Pick the ZIP from Instagram, or select both <b>followers_1.json</b> and <b>following.json</b> at the same time.');
    }
    if (!seen.followers || !seen.following) {
      const have = seen.followers ? 'followers' : 'following', miss = seen.followers ? 'following' : 'followers';
      throw fail(`Found your ${have} list but not your ${miss} list`,
        `Mutuals needs both to compare them. If you're picking loose files, select <b>followers_1.json</b> and <b>following.json</b> together. If you picked the ZIP, request a new export with <b>Followers and following</b> ticked.`);
    }
    if (!followers.length && !following.length) {
      throw fail('The lists in that export are empty', 'Request a new export with <b>Date range</b> set to <b>All time</b> and <b>Format</b> set to <b>JSON</b>.');
    }
    S.pendingImport = { res, at: got.at };
    const undated = res.formats.includes('html') && !followers.some(p => p[1]);
    openSheet(`<div class="result">
      <h2>Do these match your profile?</h2>
      <div class="totals"><div><b>${fmt(followers.length)}</b><span>followers</span></div><div><b>${fmt(following.length)}</b><span>following</span></div></div>
      <p>Compare them with the numbers on your Instagram profile. A difference of a few accounts is normal.</p>
      ${undated ? '<p class="fine">Dates couldn\'t be read from this HTML export. Lists still work. Choose JSON next time to get follow dates.</p>' : ''}
      ${res.actSeen.length ? `<p class="fine">Also found your ${res.actSeen.map(k => ({ likes: 'likes', comments: 'comments', stories: 'story reactions', saved: 'saved posts', searches: 'profile searches', messages: 'messages' }[k])).join(', ')}. Mutuals uses them to recommend who to unfollow.</p>` : ''}
      <button class="btn btn-primary" data-act="import-commit">Looks right</button>
      <button class="btn" data-act="import-low">The numbers are much lower</button>
    </div>`, { locked: true });
  } catch (e) {
    openSheet(`<div class="result"><h2>${esc(e.title || 'That import didn\'t work')}</h2>
      <p>${e.body || 'Something unexpected happened while reading the file. Try the ZIP exactly as Instagram provided it.'}</p>
      <button class="btn btn-primary" data-act="import">Choose another file</button>
      <button class="btn" data-act="topic" data-id="export">Show the export steps</button>
      <button class="btn btn-quiet" data-act="sheet-close">Close</button></div>`);
  }
}

function diff(prevPairs, curPairs) {
  const prev = new Set(prevPairs.map(p => p[0])), cur = new Set(curPairs.map(p => p[0]));
  return { added: [...cur].filter(u => !prev.has(u)), removed: [...prev].filter(u => !cur.has(u)) };
}
function summarize(snap, at) {
  const fo = new Set(snap.followers.map(p => p[0]));
  let mutual = 0;
  for (const [u] of snap.following) if (fo.has(u)) mutual++;
  return { at, followers: snap.followers.length, following: snap.following.length, mutual, notback: snap.following.length - mutual };
}

async function commitImport() {
  const pi = S.pendingImport;
  if (!pi) return;
  S.pendingImport = null;
  const { res } = pi;
  const now = Date.now();
  const newest = Math.max(0, ...res.followers.map(p => p[1]), ...res.following.map(p => p[1])) * 1000;
  let at = pi.at && pi.at > 1e12 ? pi.at : now;
  at = Math.min(Math.max(at, newest), now);
  const snap = { at, importedAt: now, followers: res.followers, following: res.following, pending: res.pending, unfollowed: res.unfollowed };
  const prev = S.snap;
  snap.close = res.close || [];
  snap.report = { used: res.used.slice(0, 60), threads: res.threads || [0, 0], other: Object.entries(res.other || {}).map(([f, [n, names]]) => [f, n, names]).sort((a, b) => b[1] - a[1]).slice(0, 30) };
  if (res.actSeen && res.actSeen.length) {
    // Count your likes, comments, story reactions and saves per account you follow or who follows you.
    const known = new Set(res.following.map(p => p[0]).concat(res.followers.map(p => p[0])));
    // Per account: [likes, comments, story reactions, saves, time of the latest, messages, profile searches]
    const act = {}, totals = {};
    const slot = u => act[u] || (act[u] = [0, 0, 0, 0, 0, 0, 0]);
    [['likes', 0], ['comments', 1], ['stories', 2], ['saved', 3], ['searches', 6]].forEach(([kind, i]) => {
      for (const [u, t] of res.act[kind] || []) {
        if (!known.has(u)) continue;
        const a = slot(u);
        a[i]++; if (t > a[4]) a[4] = t;
        totals[kind] = (totals[kind] || 0) + 1;
      }
    });
    for (const [u, [n, t]] of Object.entries(res.msg || {})) {
      if (!n) continue;
      const a = slot(u);
      a[5] += n; if (t > a[4]) a[4] = t;
      totals.messages = (totals.messages || 0) + n;
    }
    Object.assign(snap, { act, actKinds: res.actSeen, actTotals: totals, actAt: at });
  } else if (prev && prev.act) {
    // This export has no activity in it: keep what the last one told us.
    Object.assign(snap, { act: prev.act, actKinds: prev.actKinds, actTotals: prev.actTotals, actAt: prev.actAt });
  }
  const first = !prev;
  let msg;
  if (prev && at < prev.at - 3600000) {
    S.history.push(summarize(snap, at));
    S.history.sort((a, b) => a.at - b.at);
    await save('history');
    closeSheet(); render();
    toast(`That export is from ${dateMs(at)}, older than your current lists. It was added to your import history only.`, { ms: 6000 });
    return;
  }
  if (prev) {
    const f = diff(prev.followers, snap.followers), g = diff(prev.following, snap.following);
    const changed = f.added.length + f.removed.length + g.added.length + g.removed.length;
    if (changed) {
      S.changes.push({ at, prevAt: prev.at, gained: f.added, lost: f.removed, followed: g.added, unfollowed: g.removed });
      if (S.changes.length > 60) S.changes.shift();
      S.history.push(summarize(snap, at));
      msg = `Updated. ${plural(f.added.length, 'new follower', 'new followers')}, ${fmt(f.removed.length)} lost.`;
    } else {
      if (S.history.length) S.history[S.history.length - 1].at = at; else S.history.push(summarize(snap, at));
      msg = 'No changes since your last import.';
    }
  } else S.history.push(summarize(snap, at));

  // Check the marks you made by hand against what Instagram now reports.
  const following = new Set(snap.following.map(p => p[0]));
  let confirmed = 0, stale = 0;
  for (const [u, m] of Object.entries(S.marks)) {
    const isDone = m.type === 'unfollowed' ? !following.has(u) : following.has(u);
    if (isDone) { delete S.marks[u]; confirmed++; }
    else if (at > m.at + DAY) { delete S.marks[u]; stale++; }
  }
  S.snap = snap; S.undo = []; S.confirmU = null;
  build();
  const nb = new Set(S.L.notback.map(p => p.u));
  S.queue.skipped = S.queue.skipped.filter(u => nb.has(u));
  S.guide.requested = S.guide.downloaded = true;
  S.pv = { seg: 'notback', q: '', sort: 'newest', filter: 'review', custom: null, type: null };
  S.vennSeen = false;
  S.reviewMode = 'all';
  await save('snap', 'history', 'changes', 'marks', 'queue', 'guide');
  store.askPersist();
  closeSheet();
  S.tab = 'home';
  render(true);
  haptic();
  if (first) msg = `Imported. ${plural(S.L.notback.length, 'account doesn\'t', 'accounts don\'t')} follow you back.`;
  if (stale) msg += ` ${plural(stale, 'account', 'accounts')} you marked ${stale === 1 ? 'is' : 'are'} still unchanged in Instagram, so the mark was removed.`;
  else if (confirmed) msg += ` ${plural(confirmed, 'mark', 'marks')} confirmed.`;
  toast(msg, { ms: stale ? 7000 : 3600 });
}

/* ---------- backup ---------- */
async function backup() {
  const data = { mutualsBackup: 1, savedAt: Date.now() };
  for (const k of KEYS) data[k] = S[k];
  const name = `mutuals-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'Mutuals backup' }); return; }
  } catch (e) { if (e && e.name === 'AbortError') return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Backup saved to your downloads.');
}
async function restoreBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw fail('That backup file is damaged', 'It couldn\'t be read. Pick a different Mutuals backup file.'); }
  if (!data || data.mutualsBackup !== 1) throw fail('That isn\'t a Mutuals backup', 'Pick a file named mutuals-backup with a date in its name.');
  const okPairs = v => Array.isArray(v) && v.every(p => Array.isArray(p) && /^[a-z0-9._]{1,30}$/.test(p[0]) && typeof p[1] === 'number');
  if (data.snap && !(okPairs(data.snap.followers) && okPairs(data.snap.following))) throw fail('That backup file is damaged', 'Its lists are not in the expected format.');
  for (const k of KEYS) if (data[k] !== undefined && data[k] !== null) S[k] = data[k];
  await save(...KEYS);
  Photos.setEnabled(S.settings.photos === 'on'); Known.setEnabled(S.settings.known === 'on');
  applyTheme(); build(); closeSheet();
  S.tab = 'home'; render(true);
  toast('Backup restored.');
}

/* ---------- theme ---------- */
function applyTheme() {
  const t = S.settings.theme;
  const root = document.documentElement;
  if (t === 'light' || t === 'dark') root.setAttribute('data-theme', t); else root.removeAttribute('data-theme');
  try { if (t === 'auto') localStorage.removeItem('mutuals-theme'); else localStorage.setItem('mutuals-theme', t); } catch {}
  const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach(m => m.setAttribute('content', dark ? '#000000' : '#F3F2F7'));
}

/* ---------- render ---------- */
const TABS = [['home', 'Home', I.home], ['people', 'People', I.people], ['review', 'Review', I.review], ['activity', 'Activity', I.activity], ['more', 'More', I.more]];
const VIEWS = { home: viewHome, people: viewPeople, review: viewReview, activity: viewActivity, more: viewMore };

function renderTabs() {
  const left = toReview().length;
  $('#tabbar').innerHTML = TABS.map(([k, label, icon]) => `<button class="tab${S.tab === k ? ' on' : ''}" data-act="tab" data-tab="${k}" ${S.tab === k ? 'aria-current="page"' : ''}>
    <span class="tab-ic">${icon}${k === 'review' && left ? `<i class="badge">${left > 999 ? '999+' : left}</i>` : ''}</span><span>${label}</span></button>`).join('');
}
function render(resetScroll) {
  const view = $('#view');
  const keep = resetScroll ? 0 : view.scrollTop;
  view.innerHTML = `<div class="page page-${S.tab}">${VIEWS[S.tab]()}</div>`;
  renderTabs();
  if (S.tab === 'people' && S.L) refreshList();
  view.scrollTop = keep;
  if (S.tab === 'people') paintList(true);
  if (S.tab === 'review' || S.tab === 'home') { wantReviewPhotos(); wantKnown(); }
}
function go(tab) {
  if (S.tab === tab) { $('#view').scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' }); return; }
  S.tab = tab; S.confirmU = null;
  render(true);
  if (tab === 'review' && S.L && !S.guide.reviewTip && toReview().length) {
    openSheet(`<article class="topic"><h2>How review works</h2>
      <p>One account at a time, so you never lose your place.</p>
      ${stepList(['Tap <b>Open in Instagram</b> and decide there. To unfollow, tap <b>Following</b>, then <b>Unfollow</b>.', 'Come back to Mutuals. It asks what you did and moves on.', 'Swipe right or tap <b>Keep</b> for accounts you follow on purpose. Swipe left or tap <b>Skip</b> to decide later.'])}
      <button class="btn btn-primary" data-act="tip-done">Got it</button></article>`);
  }
}
function showList(seg, custom) {
  S.pv = { ...S.pv, seg: seg || S.pv.seg, q: '', custom: custom || null, type: null };
  if (seg === 'notback') S.pv.filter = 'review';
  closeSheet();
  S.tab = 'people';
  render(true);
}
function afterAccountChange(u) {
  if (S.tab === 'people') { refreshList(); renderTabs(); }
  else render();
}

/* ---------- events ---------- */
const A = {
  tab: el => { haptic(); go(el.dataset.tab); },
  'sheet-close': () => closeSheet(),
  'toast-action': () => { const f = toast.onAction; $('#toast-root').innerHTML = ''; if (f) f(); },
  import: () => { closeSheet(); const f = $('#file'); f.value = ''; f.click(); },
  'import-commit': () => commitImport(),
  'import-low': () => {
    S.pendingImport = null;
    openSheet(`<div class="result"><h2>The export is probably missing people</h2>
      <p>This almost always means <b>Date range</b> wasn't set to <b>All time</b>, so Instagram only included recent follows. Nothing was imported.</p>
      ${stepList(['Request a new export in Instagram.', 'Under <b>Date range</b>, choose <b>All time</b>.', 'Keep <b>Followers and following</b> ticked and <b>Format</b> on JSON.', 'Import the new ZIP here.'])}
      <button class="btn btn-primary" data-act="topic" data-id="export">Show all export steps</button>
      <button class="btn btn-quiet" data-act="sheet-close">Close</button></div>`);
  },
  topic: el => {
    const t = TOPICS.find(x => x.id === el.dataset.id);
    if (t) openSheet(`<article class="topic"><h2>${esc(t.title)}</h2>${t.html()}</article>`, { tall: true });
  },
  'install-help': () => openSheet(`<article class="topic"><h2>Add Mutuals to your Home Screen</h2>
    <p>Installed, it opens full screen like any app and iOS keeps its data. Do this before importing: the Home Screen app and Safari don't share data.</p>${stepList(INSTALL_STEPS)}</article>`),
  'guide-open': el => { S.guide.open = el.dataset.step; save('guide'); render(); },
  'guide-done': el => {
    S.guide[el.dataset.step] = true; S.guide.open = null; save('guide'); haptic(); closeSheet(); render();
    if (el.dataset.step === 'requested') toast('Instagram emails you when the file is ready. Then download it and import it here.', { ms: 5000 });
  },
  'export-go': () => exportSheet(false),
  'export-open': () => { S.exportAway = true; },
  'copy-steps': async () => {
    try { await navigator.clipboard.writeText(STEPS_TEXT); toast('Steps copied. Paste them into Notes to keep them handy.'); }
    catch { toast('Copy isn\'t available here.'); }
  },
  'hint-done': () => { S.guide.listTip = true; save('guide'); render(); },
  'tip-done': () => { S.guide.reviewTip = true; save('guide'); closeSheet(); },
  'review-mode': el => {
    if (el.dataset.mode === 'rec') { haptic(); openRec(); return; }
    S.reviewMode = 'all'; S.confirmU = null; haptic(); render(true);
  },
  'rec-open': () => openRec(),
  'rec-prefs': () => openSheet(recPrefs(), { tall: true }),
  'rec-set': el => {
    S.rec[el.dataset.name] = el.dataset.value; save('rec');
    const top = $('#sheet-root .sheet-body').scrollTop;
    openSheet(recPrefs(), { tall: true }); $('#sheet-root .sheet-body').scrollTop = top;
    if (S.tab === 'review') render();
  },
  'rec-skip': el => {
    const k = el.dataset.type;
    S.rec.skip = S.rec.skip.includes(k) ? S.rec.skip.filter(x => x !== k) : S.rec.skip.concat(k); save('rec');
    const top = $('#sheet-root .sheet-body').scrollTop;
    openSheet(recPrefs(), { tall: true }); $('#sheet-root .sheet-body').scrollTop = top;
    if (S.tab === 'review') render();
  },
  'rec-apply': () => { closeSheet(); S.queue.skipped = []; save('queue'); render(true); },
  'rec-all': () => showList(null, { title: 'Recommended to unfollow', users: recList().map(p => p.u), keepOrder: true, why: true, empty: 'Nobody fits your recommendation preferences.' }),
  practice: el => donePractice(el.dataset.dir),
  list: el => showList(el.dataset.seg),
  ratio: () => {
    const L = S.L;
    openSheet(`<article class="topic"><h2>Followers per account you follow</h2>
      <p>${fmt(L.followers.length)} followers divided by ${fmt(L.following.length)} following${L.following.length ? ` is ${(L.followers.length / L.following.length).toFixed(2)}` : ''}.</p>
      <p>Above 1 means more people follow you than you follow. Below 1 means the opposite. It's only a rough signal.</p></article>`);
  },
  custom: el => {
    const k = el.dataset.list, last = S.changes[S.changes.length - 1];
    if (k === 'recent') {
      const cut = S.snap.at / 1000 - 30 * 86400;
      showList(null, { title: 'New followers, 30 days before export', users: S.L.followers.filter(p => p.ti >= cut).sort((a, b) => b.ti - a.ti).map(p => p.u), keepOrder: true, empty: 'Nobody started following you in the 30 days before this export.' });
    } else if (k === 'lost' && last) showList(null, { title: `Lost since ${dateMs(last.prevAt)}`, users: last.lost, empty: 'Nobody stopped following you between your last two imports.' });
    else if (k === 'gained' && last) showList(null, { title: `Gained since ${dateMs(last.prevAt)}`, users: last.gained, empty: 'No new followers between your last two imports.' });
    else if (k === 'selfunf') showList(null, { title: 'You recently unfollowed', users: S.snap.unfollowed.map(p => p[0]) });
  },
  change: el => {
    const c = S.changes.find(x => String(x.at) === el.dataset.at);
    const titles = { gained: 'Started following you', lost: 'Stopped following you', followed: 'You started following', unfollowed: 'You stopped following' };
    if (c) showList(null, { title: titles[el.dataset.key], users: c[el.dataset.key] });
  },
  'custom-clear': () => { S.pv.custom = null; S.pv.type = null; render(true); },
  seg: el => { S.pv.seg = el.dataset.seg; S.pv.type = null; haptic(); render(true); },
  type: el => { S.pv.type = S.pv.type === el.dataset.type ? null : el.dataset.type; $('#view').scrollTop = 0; refreshList(); },
  filter: el => { S.pv.filter = el.dataset.filter; $('#view').scrollTop = 0; refreshList(); },
  sort: () => {
    const keys = Object.keys(SORTS).filter(k => k !== 'quiet' || hasAct());
    S.pv.sort = keys[(keys.indexOf(S.pv.sort) + 1) % keys.length];
    $('#sort-label').textContent = SORTS[S.pv.sort];
    refreshList();
  },
  kept: () => { S.pv = { ...S.pv, seg: 'notback', filter: 'kept', q: '', custom: null, type: null }; S.tab = 'people'; render(true); },
  profile: el => { openSheet(profileSheet(el.dataset.u)); if (S.settings.photos === 'on' && !person(el.dataset.u).gone) Photos.want([el.dataset.u], true); },
  open: el => { haptic(); beginOpen(el.dataset.u); },
  keep: el => {
    const u = el.dataset.u;
    setKeep(u, true); S.confirmU = null; haptic(); closeSheet(); afterAccountChange(u);
    toast(`Keeping @${u}`, { action: 'Undo', onAction: () => { undo(); afterAccountChange(u); } });
  },
  'keep-toggle': el => { const u = el.dataset.u; setKeep(u, !isKept(u)); haptic(); afterAccountChange(u); openSheet(profileSheet(u)); },
  label: el => {
    const u = el.dataset.u, l = el.dataset.label;
    S.tags[u] = { keep: 1, label: S.tags[u] && S.tags[u].label === l ? '' : l };
    save('tags'); afterAccountChange(u); openSheet(profileSheet(u));
  },
  mark: el => {
    const u = el.dataset.u, type = el.dataset.type || null;
    setMark(u, type); S.confirmU = null; haptic(); closeSheet(); afterAccountChange(u);
    if (type) toast(`Marked @${u} as ${type}`, { action: 'Undo', onAction: () => { undo(); afterAccountChange(u); } });
  },
  skip: el => { skip(el.dataset.u); haptic(); render(); },
  'confirm-no': () => { S.confirmU = null; render(); },
  undo: () => { if (undo()) { S.confirmU = null; haptic(); render(); } },
  order: () => {
    const o = ['oldest', 'newest', 'plain'];
    S.queue.order = o[(o.indexOf(S.queue.order) + 1) % o.length]; S.queue.skipped = []; save('queue'); render();
  },
  copy: async el => {
    try { await navigator.clipboard.writeText(el.dataset.u); toast('Username copied'); }
    catch { toast('Copy isn\'t available here. Press and hold the username instead.'); }
  },
  set: el => {
    S.settings[el.dataset.name] = el.dataset.value; save('settings');
    if (el.dataset.name === 'theme') applyTheme();
    if (el.dataset.name === 'photos') { Photos.setEnabled(el.dataset.value === 'on'); wantReviewPhotos(); }
    if (el.dataset.name === 'known') { Known.setEnabled(el.dataset.value === 'on'); wantKnown(); }
    haptic(); render();
  },
  'photos-clear': async () => { await Photos.clear(); render(); toast('Saved photos deleted.'); },
  report: () => {
    const r = S.snap && S.snap.report;
    if (!r) { openSheet(`<div class="result"><h2>No details for this import</h2><p>Import your export again and the list of files it read will appear here.</p><button class="btn btn-primary" data-act="import">Import export</button></div>`); return; }
    const names = { followers: 'followers', following: 'following', pending: 'pending requests', unfollowed: 'recently unfollowed', close: 'close friends and favorites', likes: 'likes', comments: 'comments', stories: 'story reactions', saved: 'saves', searches: 'profile searches' };
    openSheet(`<article class="topic"><h2>What the last import read</h2>
      <h3>Used</h3>
      <ul class="plain tight">${r.used.map(f => `<li><b>${esc(f.name)}</b>: ${plural(f.count, 'record', 'records')} as ${names[f.kind] || esc(f.kind)}</li>`).join('')}
      ${r.threads[1] ? `<li><b>Chats</b>: ${fmt(r.threads[0])} of ${fmt(r.threads[1])} matched to an account you follow. Only message counts and dates are kept, never the text.</li>` : ''}</ul>
      <h3>Not used</h3>
      ${r.other.length ? `<ul class="plain tight">${r.other.map(([folder, n, names]) => `<li>${esc(folder)}: ${plural(n, 'file', 'files')}${names && names.length ? `<small>${esc(names.join(', '))}${n > names.length ? ', and more' : ''}</small>` : ''}</li>`).join('')}</ul>
      <p class="fine">Mutuals doesn't read these yet. If one of them should count, copy this list and send it to whoever set Mutuals up for you.</p>` : '<p>Nothing else was in the export.</p>'}
      <button class="btn" data-act="report-copy">Copy this list</button></article>`, { tall: true });
  },
  'report-copy': async () => {
    const r = S.snap.report;
    const text = ['Mutuals import report', 'Used:'].concat(r.used.map(f => `  ${f.name}: ${f.count} (${f.kind})`), [`Chats matched: ${r.threads[0]} of ${r.threads[1]}`, 'Not used:'], r.other.map(([f, n, names]) => `  ${f}: ${n} files${names && names.length ? ' (' + names.join(', ') + ')' : ''}`)).join('\n');
    try { await navigator.clipboard.writeText(text); toast('List copied.'); } catch { toast('Copy isn\'t available here. Take a screenshot instead.'); }
  },
  backup: () => backup(),
  'erase-ask': () => openSheet(`<div class="result"><h2>Erase everything in Mutuals?</h2>
    <p>This removes your imported lists, kept accounts, marks and history from this device. It can't be undone. Your Instagram account isn't affected.</p>
    <button class="btn btn-danger" data-act="erase">Erase all data</button><button class="btn" data-act="sheet-close">Cancel</button></div>`),
  erase: async () => {
    Photos.reset(); Known.reset();
    await store.clear();
    Object.assign(S, { snap: null, tags: {}, marks: {}, queue: { skipped: [], order: 'oldest' }, history: [], changes: [], undo: [], confirmU: null,
      settings: { theme: 'auto', open: 'app', photos: 'off', known: 'off' }, guide: { installed: false, requested: false, downloaded: false, reviewTip: false, swipeTip: false, listTip: false, open: null },
      rec: { scope: 'notback', quiet: '12', age: '1', skip: [], auto: 'ask' }, reviewMode: 'all',
      pv: { seg: 'notback', q: '', sort: 'newest', filter: 'review', custom: null, type: null } });
    applyTheme(); build(); closeSheet(); S.tab = 'home'; render(true);
    toast('All data erased.');
  },
};

document.addEventListener('click', e => {
  if (suppressClick) { suppressClick = false; e.preventDefault(); return; }
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const fn = A[el.dataset.act];
  if (!fn) return;
  if (el.tagName !== 'A') e.preventDefault();
  fn(el, e);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !$('#sheet-root').dataset.locked) closeSheet();
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.row-main')) { e.preventDefault(); e.target.click(); }
});
$('#file').addEventListener('change', e => { const files = [...e.target.files]; e.target.value = ''; handleFiles(files); });
document.addEventListener('input', e => {
  if (e.target.id === 'q') { S.pv.q = e.target.value; $('#view').scrollTop = 0; refreshList(); }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'q') e.target.blur(); });

let scrollRaf = 0;
$('#view').addEventListener('scroll', () => {
  if (S.tab !== 'people' || scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; paintList(false); });
}, { passive: true });
addEventListener('resize', () => { if (S.tab === 'people') paintList(true); });

/* swipe: rows (right = keep, left = open) and the review card (right = keep, left = skip) */
let sw = null;
const view = $('#view');
view.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('a,button:not(.row-main)')) return;
  const el = e.target.closest('.row-main, .card.swipeable');
  if (!el) return;
  el.classList.remove('demo');
  sw = { el, x: e.clientX, y: e.clientY, dx: 0, active: false, id: e.pointerId, card: el.classList.contains('card') };
});
view.addEventListener('pointermove', e => {
  if (!sw || e.pointerId !== sw.id) return;
  const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
  if (!sw.active) {
    if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      sw.active = true;
      try { sw.el.setPointerCapture(e.pointerId); } catch {}
      sw.el.classList.add('dragging');
    } else { if (Math.abs(dy) > 14) sw = null; return; }
  }
  let x = dx;
  if (!sw.card && dx > 0 && !sw.el.classList.contains('can-keep')) x = dx * 0.15;
  sw.dx = x;
  if (sw.card) {
    sw.el.style.transform = `translateX(${x}px) rotate(${x / 22}deg)`;
    sw.el.style.setProperty('--keep', Math.min(Math.max(x / 90, 0), 1));
    sw.el.style.setProperty('--skip', Math.min(Math.max(-x / 90, 0), 1));
  } else {
    sw.el.style.transform = `translateX(${x}px)`;
    sw.el.parentElement.dataset.dir = x > 0 ? 'r' : 'l';
    sw.el.parentElement.classList.toggle('armed', Math.abs(x) > 84);
  }
});
function endSwipe(e, cancelled) {
  if (!sw || (e && e.pointerId !== sw.id)) return;
  const s = sw; sw = null;
  if (!s.active) return;
  suppressClick = true; setTimeout(() => { suppressClick = false; }, 60);
  const u = (s.card ? s.el : s.el.parentElement).dataset.u;
  const far = Math.abs(s.dx) > (s.card ? 96 : 84);
  s.el.classList.remove('dragging');
  s.el.style.transform = '';
  if (s.card) { s.el.style.removeProperty('--keep'); s.el.style.removeProperty('--skip'); }
  else { s.el.parentElement.classList.remove('armed'); }
  if (cancelled || !far) return;
  haptic();
  if (s.card && s.el.dataset.practice) { donePractice(s.dx > 0 ? 'keep' : 'skip'); return; }
  if (s.card) {
    if (s.dx > 0) { setKeep(u, true); toast(`Keeping @${u}`, { action: 'Undo', onAction: () => { undo(); render(); } }); }
    else skip(u);
    render();
  } else if (s.dx > 0) {
    const on = !isKept(u);
    setKeep(u, on); refreshList(); renderTabs();
    toast(on ? `Keeping @${u}` : `No longer keeping @${u}`, { action: 'Undo', onAction: () => { undo(); refreshList(); renderTabs(); } });
  } else openProgrammatic(u);
}
view.addEventListener('pointerup', e => endSwipe(e, false));
view.addEventListener('pointercancel', e => endSwipe(e, true));

/* ---------- start ---------- */
async function start() {
  await load();
  await Photos.init(S.settings.photos === 'on', showPhoto, refreshPhotoStatus);
  await Known.init(S.settings.known === 'on', knownFound, refreshKnownStatus);
  applyTheme();
  if (isStandalone && !S.guide.installed) { S.guide.installed = true; save('guide'); }
  render(true);
  if (S.snap) store.askPersist();
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
    try {
      const had = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!had || reloaded) return;
        reloaded = true;
        if (!S.pendingImport && !$('#sheet-root').innerHTML) location.reload();
        else toast('Mutuals was updated. Close and reopen it to get the new version.', { ms: 6000 });
      });
      await navigator.serviceWorker.register('sw.js');
    } catch {}
  }
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
start();

