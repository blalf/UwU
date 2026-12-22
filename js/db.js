// IndexedDB. Le nom est préfixé car le stockage est partagé entre toutes les apps de blalf.github.io.
// Règle : ne jamais renommer DB_NAME ni supprimer un store, sinon les données sont perdues.
const DB_NAME = 'uwu-sport';
const DB_VERSION = 2;
export const STORES = ['nodes', 'entries', 'seances', 'meta', 'backups', 'logs'];
let dbp;

export function open() {
  return (dbp ||= new Promise((ok, ko) => {
    const r = indexedDB.open(DB_NAME, DB_VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      const make = (n, o) => db.objectStoreNames.contains(n) || db.createObjectStore(n, o);
      make('nodes', { keyPath: 'id' });
      make('entries', { keyPath: 'id' });
      make('seances', { keyPath: 'id' }); // v2
      make('meta', { keyPath: 'key' });
      make('backups', { keyPath: 'at' });
      make('logs', { keyPath: 'n', autoIncrement: true });
    };
    r.onsuccess = () => {
      r.result.onversionchange = () => { r.result.close(); dbp = null; };
      ok(r.result);
    };
    r.onerror = () => ko(r.error);
  }));
}
const wrap = (r) => new Promise((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });

export async function all(store) { return wrap((await open()).transaction(store).objectStore(store).getAll()); }
export async function get(store, key) { return wrap((await open()).transaction(store).objectStore(store).get(key)); }

// ops : [{store, put}|{store, del}|{store, clear:true}] dans UNE transaction : tout passe ou rien.
export async function write(ops) {
  if (!ops.length) return;
  const t = (await open()).transaction([...new Set(ops.map((o) => o.store))], 'readwrite');
  const done = new Promise((ok, ko) => {
    t.oncomplete = ok;
    t.onerror = t.onabort = () => ko(t.error || new Error('Écriture annulée'));
  });
  for (const o of ops) {
    const s = t.objectStore(o.store);
    if (o.clear) s.clear(); else if ('del' in o) s.delete(o.del); else s.put(o.put);
  }
  return done;
}
