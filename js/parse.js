// Reads Instagram's "Export your information" files (JSON or HTML) into plain lists.
// Every shape handled here was checked against documented exports:
//  - followers_N.json : bare array, username in string_list_data[].value
//  - following.json   : { relationships_following: [...] }, username in title (2026) or value (older)
//  - label_values     : newer record shape used by some lists
//  - *.html           : same lists as pages of profile links
const USER_RE = /^[a-z0-9._]{1,30}$/;
const RESERVED = new Set(['p', 'reel', 'reels', 'explore', 'accounts', 'stories', 'tv', 'direct',
  'about', 'legal', 'privacy', 'developer', 'download', 'web', 'emails', 'challenge']);

export function normUser(s) {
  if (typeof s !== 'string') return null;
  const v = s.trim().replace(/^@/, '').toLowerCase();
  return USER_RE.test(v) ? v : null;
}

export function userFromHref(href) {
  if (typeof href !== 'string') return null;
  const m = href.match(/instagram\.com\/([^?#\s]+)/i);
  if (!m) return null;
  const segs = m[1].split('/').filter(Boolean);
  if (segs[0] === '_u') segs.shift();
  if (!segs.length || RESERVED.has(segs[0].toLowerCase())) return null;
  try { return normUser(decodeURIComponent(segs[0])); } catch { return null; }
}

function num(t) {
  let n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return 0;
  if (n > 1e12) n = Math.floor(n / 1000);
  return Math.floor(n);
}

function walk(node, out, depth) {
  if (!node || depth > 8) return;
  if (Array.isArray(node)) { for (const n of node) walk(n, out, depth + 1); return; }
  if (typeof node !== 'object') return;
  if (Array.isArray(node.string_list_data)) {
    if (!node.string_list_data.length) {
      const u = normUser(node.title);
      if (u) out.push([u, num(node.timestamp)]);
      return;
    }
    for (const s of node.string_list_data) {
      if (!s || typeof s !== 'object') continue;
      // A present-but-invalid value means "not a username": skip it rather than guess from the link.
      const hasValue = typeof s.value === 'string' && s.value.trim() !== '';
      const u = hasValue ? normUser(s.value) : (userFromHref(s.href) || normUser(node.title));
      if (u) out.push([u, num(s.timestamp)]);
    }
    return;
  }
  if (Array.isArray(node.label_values)) {
    let u = null, t = num(node.timestamp);
    for (const lv of node.label_values) {
      if (!lv || typeof lv !== 'object') continue;
      u = u || userFromHref(lv.href) || userFromHref(lv.value);
      if (!t) t = num(lv.timestamp);
    }
    if (!u) for (const lv of node.label_values) {
      if (lv && /user ?name/i.test(lv.label || '')) u = u || normUser(lv.value);
    }
    u = u || normUser(node.title);
    if (u) { out.push([u, t]); return; }
  }
  for (const k in node) {
    const v = node[k];
    if (v && typeof v === 'object') walk(v, out, depth + 1);
  }
}

const MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };
export function parseHtmlDate(s) {
  if (!s) return 0;
  const m = s.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4}),?\s+(?:at\s+)?(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]\.?m\.?)?/i);
  if (!m) return 0;
  const mo = MONTHS[m[1].toLowerCase()];
  if (mo === undefined) return 0;
  let h = +m[4];
  if (m[6]) { const pm = /^p/i.test(m[6]); h = (h % 12) + (pm ? 12 : 0); }
  const d = new Date(+m[3], mo, +m[2], h, +m[5]);
  return Number.isFinite(d.getTime()) ? Math.floor(d.getTime() / 1000) : 0;
}

function parseHtml(text) {
  const out = [];
  const doc = new DOMParser().parseFromString(text, 'text/html');
  for (const a of doc.querySelectorAll('a[href*="instagram.com"]')) {
    const u = userFromHref(a.getAttribute('href'));
    if (!u) continue;
    let t = 0, el = a;
    for (let i = 0; i < 3 && el && !t; i++) {
      let sib = el.nextElementSibling;
      while (sib && !t) { t = parseHtmlDate(sib.textContent); sib = sib.nextElementSibling; }
      el = el.parentElement;
    }
    out.push([u, t]);
  }
  return out;
}

// Your own activity toward other accounts: used only to recommend who to unfollow.
// [file name pattern, kind, folder the file must sit in when the name alone is ambiguous]
const ACT_FILES = [
  [/^liked_posts/, 'likes'], [/^liked_comments/, 'likes'],
  [/^post_comments/, 'comments'], [/^reels_comments/, 'comments'],
  [/^saved_posts/, 'saved'],
  [/^story_likes/, 'stories'], [/^(polls|emoji_sliders|questions|quizzes|countdowns)/, 'stories', /stor/],
  [/^(account|profile|user)[a-z_ ]*search/, 'searches'],
];
export function actKind(path) {
  const lower = path.toLowerCase(), base = lower.split('/').pop(), dir = lower.slice(0, -base.length);
  if (!/\.json$/.test(base)) return null;
  for (const [re, kind, folder] of ACT_FILES) if (re.test(base) && (!folder || folder.test(dir))) return kind;
  // File names drift between export versions, so the folder also counts.
  if (/story_(sticker_)?interactions\//.test(dir)) return 'stories';
  return null;
}

// Direct message threads live at messages/inbox/<chat name>_<id>/message_N.json.
// Returns the chat name reduced to letters and digits, or null for any other path.
export const plainKey = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export function threadKey(path) {
  const m = path.match(/(?:^|\/)messages\/inbox\/([^/]+)\/message_\d+\.json$/i);
  if (!m) return null;
  return plainKey(m[1].replace(/_\d+$/, '')) || null;
}

export function isWanted(path) {
  const base = path.split('/').pop().toLowerCase();
  if (!/\.(json|html?)$/.test(base)) return false;
  if (/hashtag/.test(base)) return false;
  return /^(followers|following|pending_follow_requests|recently_unfollowed|close_friends)/.test(base) || /favorit/.test(base) || !!actKind(path);
}

const OWNER = /owner|user ?name|author/i, SEARCHED = /owner|user ?name|author|search/i;
function latest(node, depth) {
  if (!node || typeof node !== 'object' || depth > 6) return 0;
  let m = Array.isArray(node) ? 0 : num(node.timestamp);
  for (const k in node) { const v = node[k]; if (v && typeof v === 'object') m = Math.max(m, latest(v, depth + 1)); }
  return m;
}
// Each record names the account whose post, comment or story you reacted to.
// The name sits in `title`, or under a key such as "Media Owner", depending on the file and year.
function walkAct(node, out, depth, key = OWNER) {
  if (!node || depth > 8) return;
  if (Array.isArray(node)) { for (const n of node) walkAct(n, out, depth + 1, key); return; }
  if (typeof node !== 'object') return;
  if ('string_list_data' in node || 'string_map_data' in node || 'label_values' in node) {
    let u = normUser(node.title);
    const map = node.string_map_data;
    if (!u && map && typeof map === 'object') for (const k in map) if (key.test(k) && map[k]) u = u || normUser(map[k].value);
    if (!u && Array.isArray(node.label_values)) for (const lv of node.label_values) if (lv && key.test(lv.label || '')) u = u || normUser(lv.value) || userFromHref(lv.href);
    if (u) out.push([u, latest(node, 0)]);
    return;
  }
  for (const k in node) { const v = node[k]; if (v && typeof v === 'object') walkAct(v, out, depth + 1, key); }
}

export function kindOf(name, data) {
  const base = name.split('/').pop().toLowerCase();
  if (/hashtag/.test(base)) return null;
  if (/^pending_follow_requests/.test(base)) return 'pending';
  if (/^close_friends/.test(base) || /favorit/.test(base)) return 'close';
  if (/^recently_unfollowed/.test(base)) return 'unfollowed';
  if (/^followers(_\d+)?\b/.test(base)) return 'followers';
  if (/^following(_\d+)?\b/.test(base)) return 'following';
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const keys = Object.keys(data).join(' ');
    if (/relationships_following\b/.test(keys)) return 'following';
    if (/relationships_followers\b/.test(keys)) return 'followers';
    if (/relationships_follow_requests_sent/.test(keys)) return 'pending';
    if (/relationships_unfollowed_users/.test(keys)) return 'unfollowed';
  }
  return null;
}

function dedupe(pairs) {
  const m = new Map();
  for (const [u, t] of pairs) { const prev = m.get(u); if (prev === undefined || t > prev) m.set(u, t); }
  return [...m];
}

// files: [{ name, text }]  ->  { followers, following, pending, unfollowed, used, skipped, formats }
export function parseExport(files) {
  const acc = { followers: [], following: [], pending: [], unfollowed: [], close: [] };
  const used = [], skipped = [], formats = new Set();
  const seen = { followers: false, following: false };
  const act = { likes: [], comments: [], stories: [], saved: [], searches: [] }, actSeen = [];
  for (const f of files) {
    const isHtml = /\.html?$/i.test(f.name) || /^\s*</.test(f.text);
    let data = null, pairs = [];
    const ak = isHtml ? null : actKind(f.name);
    if (ak) {
      try { data = JSON.parse(f.text); } catch { skipped.push(f.name); continue; }
      walkAct(data, pairs, 0, ak === 'searches' ? SEARCHED : OWNER);
      for (const p of pairs) act[ak].push(p);
      if (!actSeen.includes(ak)) actSeen.push(ak);
      used.push({ name: f.name.split('/').pop(), kind: ak, count: pairs.length });
      continue;
    }
    if (isHtml) {
      pairs = parseHtml(f.text);
    } else {
      try { data = JSON.parse(f.text); } catch { skipped.push(f.name); continue; }
      walk(data, pairs, 0);
    }
    const kind = kindOf(f.name, data);
    if (!kind) { skipped.push(f.name); continue; }
    if (kind in seen) seen[kind] = true;
    formats.add(isHtml ? 'html' : 'json');
    for (const p of pairs) acc[kind].push(p);
    used.push({ name: f.name.split('/').pop(), kind, count: pairs.length });
  }
  return {
    followers: dedupe(acc.followers), following: dedupe(acc.following),
    pending: dedupe(acc.pending), unfollowed: dedupe(acc.unfollowed), close: dedupe(acc.close).map(p => p[0]),
    used, skipped, seen, formats: [...formats], act, actSeen,
  };
}
