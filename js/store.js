// État en mémoire + persistance. Un "node" est une catégorie ('cat') ou un exo ('exo'), rangé n'importe où.
import * as db from './db.js';
import { log } from './log.js';

export const SCHEMA = 1;
// Pour faire évoluer les données : SCHEMA = 2 et MIGRATIONS[2] = (data) => dataModifiée. Une copie est gardée avant.
const MIGRATIONS = {};
export const COLORS = ['rouge', 'bleu', 'vert', 'jaune', 'orange', 'rose', 'violet', 'turquoise', 'gris'];
export const S = { nodes: new Map(), entries: new Map(), meta: new Map() };
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const chan = 'BroadcastChannel' in self ? new BroadcastChannel('uwu-sport') : null;
export const onExternalChange = (fn) => chan && (chan.onmessage = async () => { await reload(); fn(); });

/* ---------- validation (chargement et import) ---------- */
const str = (v, max = 200) => (typeof v === 'string' ? v.slice(0, max) : '');
const pick = (v, list, d) => (list.includes(v) ? v : d);
function cleanField(f) {
  if (!f || typeof f !== 'object' || !f.id) return null;
  const o = { id: str(String(f.id)), name: str(f.name, 60) || 'Mesure', unit: str(f.unit, 20), kind: pick(f.kind, ['number', 'duration', 'calc'], 'number'), better: pick(f.better, ['up', 'down', 'none'], 'none') };
  if (o.kind === 'number') o.step = Number.isFinite(f.step) && f.step > 0 ? f.step : 1;
  if (o.kind === 'calc') { o.a = str(f.a); o.b = str(f.b); o.op = pick(f.op, ['mul', 'div'], 'mul'); }
  return o;
}
export function normalize(raw) {
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.entries)) throw new Error('Ce fichier n\'est pas une sauvegarde UwU.');
  const nodes = new Map(), entries = new Map();
  raw.nodes.forEach((n, i) => {
    if (!n || typeof n !== 'object' || !n.id) return;
    const o = { id: str(String(n.id)), type: pick(n.type, ['cat', 'exo'], 'cat'), parent: n.parent ? str(String(n.parent)) : null, name: str(n.name, 80) || 'Sans nom', emoji: str(n.emoji, 30), color: COLORS.includes(n.color) ? n.color : null, order: Number.isFinite(n.order) ? n.order : i, created: Number(n.created) || Date.now() };
    if (o.type === 'exo') { o.multi = !!n.multi; o.fields = (Array.isArray(n.fields) ? n.fields : []).map(cleanField).filter(Boolean); }
    nodes.set(o.id, o);
  });
  for (const n of nodes.values()) {
    if (n.parent && nodes.get(n.parent)?.type !== 'cat') n.parent = null;
    const seen = new Set([n.id]);
    for (let p = n; p.parent; p = nodes.get(p.parent)) { if (seen.has(p.parent)) { n.parent = null; break; } seen.add(p.parent); }
  }
  for (const e of raw.entries) {
    if (!e || !e.id || nodes.get(String(e.exo))?.type !== 'exo' || !Number.isFinite(e.at)) continue;
    const sets = (Array.isArray(e.sets) ? e.sets : []).filter((s) => s && typeof s === 'object')
      .map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => Number.isFinite(v))));
    entries.set(String(e.id), { id: String(e.id), exo: String(e.exo), at: e.at, sets, note: str(e.note, 2000) });
  }
  return { nodes, entries };
}

/* ---------- chargement ---------- */
async function reload() {
  const [nodes, entries, meta] = await Promise.all([db.all('nodes'), db.all('entries'), db.all('meta')]);
  Object.assign(S, normalize({ nodes, entries }));
  S.meta = new Map(meta.map((m) => [m.key, m.value]));
}
export async function load() {
  const t0 = performance.now();
  await reload();
  let from = getMeta('schema');
  if (from === undefined) await setMeta('schema', SCHEMA);
  else if (from < SCHEMA) {
    await backup('migration');
    let data = snapshot();
    while (from < SCHEMA) { from++; if (MIGRATIONS[from]) data = MIGRATIONS[from](data); log('info', 'migration', { to: from }); }
    await replaceAll(data);
    await setMeta('schema', SCHEMA);
  }
  log('info', 'load', { ms: Math.round(performance.now() - t0), nodes: S.nodes.size, entries: S.entries.size });
}
export const getMeta = (k, d) => (S.meta.has(k) ? S.meta.get(k) : d);
export async function setMeta(key, value) {
  if (value === undefined) { S.meta.delete(key); return db.write([{ store: 'meta', del: key }]); }
  S.meta.set(key, value);
  return db.write([{ store: 'meta', put: { key, value } }]);
}
// Écrit sur disque d'abord, puis en mémoire : si l'écriture échoue, l'écran ne ment pas.
async function commit(event, { putN = [], delN = [], putE = [], delE = [] }) {
  await db.write([
    ...putN.map((put) => ({ store: 'nodes', put })), ...delN.map((del) => ({ store: 'nodes', del })),
    ...putE.map((put) => ({ store: 'entries', put })), ...delE.map((del) => ({ store: 'entries', del })),
  ]);
  putN.forEach((n) => S.nodes.set(n.id, n)); delN.forEach((i) => S.nodes.delete(i));
  putE.forEach((e) => S.entries.set(e.id, e)); delE.forEach((i) => S.entries.delete(i));
  log('info', event, { putN: putN.map((n) => ({ id: n.id, type: n.type, name: n.name })), delN, putE: putE.length > 5 ? putE.length : putE, delE });
  chan?.postMessage('change');
}

/* ---------- lecture ---------- */
export const node = (id) => S.nodes.get(id);
export const children = (parent, type) => [...S.nodes.values()]
  .filter((n) => n.parent === (parent || null) && (!type || n.type === type)).sort((a, b) => a.order - b.order || a.created - b.created);
export function path(id) { const p = []; for (let n = node(id); n; n = node(n.parent)) p.unshift(n); return p; }
export const colorOf = (n) => { for (let c = n; c; c = node(c.parent)) if (c.color) return c.color; return 'gris'; };
export function subtree(id) { const out = [node(id)]; for (let i = 0; i < out.length; i++) out.push(...children(out[i].id)); return out; }
export const entriesOf = (exo) => [...S.entries.values()].filter((e) => e.exo === exo).sort((a, b) => b.at - a.at);
export function entriesUnder(id) {
  if (!id) return [...S.entries.values()].sort((a, b) => b.at - a.at);
  const ids = new Set(subtree(id).map((n) => n.id));
  return [...S.entries.values()].filter((e) => ids.has(e.exo)).sort((a, b) => b.at - a.at);
}

/* ---------- écriture ---------- */
export async function saveNode(n) {
  const old = node(n.id);
  if (!old || old.parent !== n.parent) n.order = Math.max(-1, ...children(n.parent, n.type).map((c) => c.order)) + 1;
  await commit('node.save', { putN: [n] });
}
export const saveEntry = (e) => commit('entry.save', { putE: [e] });
export const reorder = (ids) => commit('reorder', { putN: ids.map((id, order) => ({ ...node(id), order })) });
// Les suppressions renvoient de quoi annuler.
export async function removeNode(id) {
  const ns = subtree(id), es = entriesUnder(id);
  await commit('node.delete', { delN: ns.map((n) => n.id), delE: es.map((e) => e.id) });
  return () => commit('node.restore', { putN: ns, putE: es });
}
export async function removeEntry(id) {
  const e = S.entries.get(id);
  await commit('entry.delete', { delE: [id] });
  return () => commit('entry.restore', { putE: [e] });
}

/* ---------- sauvegardes ---------- */
export const snapshot = () => ({ app: 'uwu-sport', schema: SCHEMA, version: self.APP_VERSION, exported: new Date().toISOString(), nodes: [...S.nodes.values()], entries: [...S.entries.values()] });
export async function backup(reason) {
  if (!S.nodes.size) return;
  await db.write([{ store: 'backups', put: { at: Date.now(), reason, data: snapshot() } }]);
  const olds = (await backups()).slice(7);
  await db.write(olds.map((b) => ({ store: 'backups', del: b.at })));
  log('info', 'backup', { reason });
}
export const backups = async () => (await db.all('backups')).sort((a, b) => b.at - a.at);
export async function dailyBackup() {
  const last = (await backups())[0];
  if (!last || Date.now() - last.at > 864e5) await backup('auto');
}
async function replaceAll(raw) {
  const d = normalize(raw);
  await db.write([{ store: 'nodes', clear: true }, { store: 'entries', clear: true },
    ...[...d.nodes.values()].map((put) => ({ store: 'nodes', put })), ...[...d.entries.values()].map((put) => ({ store: 'entries', put }))]);
  Object.assign(S, d);
  chan?.postMessage('change');
}
export async function importData(raw, mode) {
  if (raw?.schema > SCHEMA) throw new Error('Cette sauvegarde vient d\'une version plus récente. Mets l\'app à jour d\'abord.');
  for (let v = (raw?.schema || 1) + 1; v <= SCHEMA; v++) if (MIGRATIONS[v]) raw = MIGRATIONS[v](raw);
  const d = normalize(raw);
  await backup('avant import');
  if (mode === 'merge') await replaceAll({ nodes: [...new Map([...S.nodes, ...d.nodes]).values()], entries: [...new Map([...S.entries, ...d.entries]).values()] });
  else await replaceAll(raw);
  log('info', 'import', { mode, nodes: d.nodes.size, entries: d.entries.size });
}
