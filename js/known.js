// Optional descriptions for well-known accounts. Off unless turned on under More.
//
// Wikidata, the free database behind Wikipedia, records the Instagram username of
// many public figures, brands and organisations (property P2003). When this is on,
// Mutuals asks Wikidata which of the accounts you follow are listed, and keeps the
// name and one-line description it returns. Most ordinary accounts are not listed.
import { store } from './store.js';

const ENDPOINT = 'https://query.wikidata.org/sparql';
const BATCH = 40;                    // usernames per request
const GAP_MS = 800;
const RECHECK_MS = 30 * 86400000;    // look again after a month
const MAX_BATCHES = 60;              // per app launch, to stay a polite client

let found = {};                      // username -> [name, description]
let checked = {};                    // username -> when it was last looked up
let enabled = false, busy = false, failed = false, batches = 0, queue = [];
let onFound = () => {}, onState = () => {}, saveTimer = 0;

function saveSoon() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => store.set('known', { found, checked }), 400);
}

async function lookup(users) {
  const values = users.map(u => `"${u}"`).join(' ');
  const query = `SELECT ?ig ?itemLabel ?itemDescription WHERE { VALUES ?ig { ${values} } ?item wdt:P2003 ?ig . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } }`;
  const res = await fetch(`${ENDPOINT}?format=json&query=${encodeURIComponent(query)}`, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error('http ' + res.status);
  const data = await res.json();
  const out = {};
  for (const b of (data.results && data.results.bindings) || []) {
    const u = b.ig && String(b.ig.value).toLowerCase();
    if (!u || out[u] || !users.includes(u)) continue;
    let name = b.itemLabel ? String(b.itemLabel.value) : '';
    if (/^Q\d+$/.test(name)) name = '';          // no English name on file
    const desc = b.itemDescription ? String(b.itemDescription.value) : '';
    if (!name && !desc) continue;
    out[u] = [name.slice(0, 80), desc.slice(0, 140)];
  }
  return out;
}

async function pump() {
  if (busy || !enabled || failed || !queue.length) return;
  if (batches >= MAX_BATCHES) { queue = []; onState(); return; }
  busy = true;
  const batch = queue.splice(0, BATCH);
  try {
    const out = await lookup(batch);
    const now = Date.now(), hits = [];
    for (const u of batch) {
      checked[u] = now;
      if (out[u]) { found[u] = out[u]; hits.push(u); } else delete found[u];
    }
    batches++;
    saveSoon();
    if (enabled && hits.length) onFound(hits);
  } catch {
    failed = true;                  // offline or the service is busy: stop until next launch
    queue = [];
  }
  busy = false;
  onState();
  setTimeout(pump, GAP_MS);
}

export const Known = {
  async init(on, foundCb, stateCb) {
    const saved = await store.get('known', null);
    if (saved && saved.found) { found = saved.found; checked = saved.checked || {}; }
    enabled = on; onFound = foundCb; onState = stateCb;
  },
  setEnabled(on) { enabled = on; failed = false; if (!on) queue = []; },
  // [name, description] for a username, or null.
  get(u) { return enabled && found[u] ? found[u] : null; },
  want(users) {
    if (!enabled) return;
    const now = Date.now(), waiting = new Set(queue);
    for (const u of users) {
      if (waiting.has(u) || (checked[u] && now - checked[u] < RECHECK_MS)) continue;
      waiting.add(u); queue.push(u);
    }
    pump();
  },
  status() { return { checked: Object.keys(checked).length, found: Object.keys(found).length, waiting: queue.length, failed }; },
  reset() { found = {}; checked = {}; queue = []; enabled = false; failed = false; batches = 0; clearTimeout(saveTimer); },
  async clear() { found = {}; checked = {}; queue = []; clearTimeout(saveTimer); await store.set('known', { found, checked }); },
};
