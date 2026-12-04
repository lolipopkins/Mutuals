// Everything stays in this browser's IndexedDB. Nothing is sent anywhere.
const DB = 'mutuals', STORE = 'kv';
let dbp = null;
const mem = new Map();
let useMem = false;

function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    let rq;
    try { rq = indexedDB.open(DB, 1); } catch (e) { rej(e); return; }
    rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
    rq.onsuccess = () => res(rq.result);
    rq.onerror = () => rej(rq.error);
    rq.onblocked = () => rej(new Error('blocked'));
  }).catch(e => { useMem = true; return null; });
  return dbp;
}

function tx(mode, fn) {
  return open().then(db => {
    if (!db) return fn(null);
    return new Promise((res, rej) => {
      const t = db.transaction(STORE, mode);
      const r = fn(t.objectStore(STORE));
      // Commit straight away so a tap followed by closing the app is not lost.
      if (mode === 'readwrite' && t.commit) { try { t.commit(); } catch {} }
      t.oncomplete = () => res(r && 'result' in r ? r.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    });
  });
}

export const store = {
  get persistent() { return !useMem; },
  async get(key, fallback) {
    try {
      const v = await tx('readonly', s => s ? s.get(key) : { result: mem.get(key) });
      return v === undefined ? fallback : v;
    } catch { return mem.has(key) ? mem.get(key) : fallback; }
  },
  async set(key, value) {
    mem.set(key, value);
    try { await tx('readwrite', s => s ? s.put(value, key) : null); return true; }
    catch { useMem = true; return false; }
  },
  async clear() {
    mem.clear();
    try { await tx('readwrite', s => s ? s.clear() : null); } catch {}
    try { localStorage.removeItem('mutuals-theme'); } catch {}
  },
  async askPersist() {
    try { if (navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch {}
    return false;
  },
};
