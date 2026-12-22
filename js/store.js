// État en mémoire + persistance. Un "node" est une catégorie ('cat') ou un exo ('exo'), rangé n'importe où.
import * as db from './db.js';
import { log } from './log.js';

export const SCHEMA = 4; // 4 : vitesse de course en min/km ; 2 : séances ; 3 : un exo fait une fois = une seule entrée avec toutes ses séries
// Pour faire évoluer les données : SCHEMA = 5 et MIGRATIONS[5] = (data) => dataModifiée. Une copie est gardée avant.
const MIGRATIONS = { 3: (d) => ({ ...d, entries: groupSets(d.nodes, d.entries) }), 4: speedToPace };
export function speedToPace(d) { // la vitesse automatique passe de km/h à min/km, valeurs tapées à la main comprises
  const ids = new Set(), isSpeed = (f) => f?.kind === 'number' && f.auto?.op === 'div' && f.unit === 'km/h';
  const nodes = d.nodes.map((n) => (!n?.fields?.some(isSpeed) ? n : { ...n, fields: n.fields.map((f) => {
    if (!isSpeed(f)) return f;
    ids.add(f.id);
    const { step, ...rest } = f;
    return { ...rest, kind: 'duration', short: true, unit: 'min/km', better: 'down', auto: { op: 'div', a: f.auto.b, b: f.auto.a } };
  }) }));
  const conv = ([k, v]) => (ids.has(k) ? (v > 0 ? [[k, Math.round(3600 / v)]] : []) : [[k, v]]);
  return { ...d, nodes, entries: d.entries.map((e) => (e?.sets ? { ...e, sets: e.sets.map((s) => Object.fromEntries(Object.entries(s || {}).flatMap(conv))) } : e)) };
}
// Deux enregistrements d'un exo à séries vont ensemble : même séance, ou hors séance à moins de 3 h d'écart.
const GAP = 3 * 36e5;
export const sameGo = (a, b) => (a.seance || null) === (b.seance || null) && (!!a.seance || Math.abs(a.at - b.at) < GAP);
export function groupSets(nodes, entries) {
  const multi = new Set(nodes.filter((n) => n?.type === 'exo' && n.multi).map((n) => n.id)), out = [];
  for (const e of [...entries].sort((a, b) => a.at - b.at)) {
    const into = multi.has(e.exo) && out.findLast((o) => o.exo === e.exo && sameGo(o, e));
    if (!into) out.push({ ...e });
    else { into.sets = [...(into.sets || []), ...(e.sets || [])]; into.note = [into.note, e.note].filter(Boolean).join('\n'); }
  }
  return out;
}
export const COLORS = ['rouge', 'bleu', 'vert', 'jaune', 'orange', 'rose', 'violet', 'turquoise', 'gris'];
export const S = { nodes: new Map(), entries: new Map(), seances: new Map(), meta: new Map() };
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
  if (f.main) o.main = true;
  if (f.base) o.base = str(f.base, 60); // champ de base d'un exo de base : non supprimable
  if (o.kind === 'duration' && f.short) o.short = true; // minutes et secondes seulement
  if (o.kind !== 'calc' && f.auto) o.auto = { a: str(f.auto.a), b: str(f.auto.b), op: pick(f.auto.op, ['mul', 'div'], 'mul') };
  if (o.kind === 'calc') { o.a = str(f.a); o.b = str(f.b); o.op = pick(f.op, ['mul', 'div'], 'mul'); }
  return o;
}
export function normalize(raw) {
  if (!raw || !Array.isArray(raw.nodes) || !Array.isArray(raw.entries)) throw new Error('Ce fichier n\'est pas une sauvegarde UwU.');
  const nodes = new Map(), entries = new Map(), seances = new Map();
  const cleanFields = (l) => (Array.isArray(l) ? l : []).map(cleanField).filter(Boolean);
  raw.nodes.forEach((n, i) => {
    if (!n || typeof n !== 'object' || !n.id) return;
    const o = { id: str(String(n.id)), type: pick(n.type, ['cat', 'exo'], 'cat'), parent: n.parent ? str(String(n.parent)) : null, name: str(n.name, 80) || 'Sans nom', emoji: str(n.emoji, 30), color: COLORS.includes(n.color) ? n.color : null, order: Number.isFinite(n.order) ? n.order : i, created: Number(n.created) || Date.now() };
    if (n.preset) o.preset = str(n.preset);
    if (o.type === 'exo') { o.multi = !!n.multi; o.fields = cleanFields(n.fields); } else if (n.tpl) o.tpl = { multi: !!n.tpl.multi, fields: cleanFields(n.tpl.fields) };
    nodes.set(o.id, o);
  });
  for (const n of nodes.values()) {
    if (n.parent && nodes.get(n.parent)?.type !== 'cat') n.parent = null;
    const seen = new Set([n.id]);
    for (let p = n; p.parent; p = nodes.get(p.parent)) { if (seen.has(p.parent)) { n.parent = null; break; } seen.add(p.parent); }
  }
  for (const s of Array.isArray(raw.seances) ? raw.seances : []) {
    if (!s || !s.id || !Number.isFinite(s.at)) continue;
    seances.set(String(s.id), { id: String(s.id), name: str(s.name, 80) || 'Séance', at: s.at, end: Number.isFinite(s.end) ? s.end : null, exos: [...new Set((Array.isArray(s.exos) ? s.exos : []).map(String))] });
  }
  for (const e of raw.entries) {
    if (!e || !e.id || nodes.get(String(e.exo))?.type !== 'exo' || !Number.isFinite(e.at)) continue;
    const sets = (Array.isArray(e.sets) ? e.sets : []).filter((s) => s && typeof s === 'object')
      .map((s) => Object.fromEntries(Object.entries(s).filter(([, v]) => Number.isFinite(v))));
    entries.set(String(e.id), { id: String(e.id), exo: String(e.exo), at: e.at, sets, note: str(e.note, 2000), seance: seances.has(String(e.seance)) ? String(e.seance) : null });
  }
  return { nodes, entries, seances };
}

/* ---------- chargement ---------- */
async function reload() {
  const [nodes, entries, seances, meta] = await Promise.all(['nodes', 'entries', 'seances', 'meta'].map(db.all));
  Object.assign(S, normalize({ nodes, entries, seances }));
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
async function commit(event, { putN = [], delN = [], putE = [], delE = [], putS = [], delS = [] }) {
  await db.write([
    ...putN.map((put) => ({ store: 'nodes', put })), ...delN.map((del) => ({ store: 'nodes', del })),
    ...putE.map((put) => ({ store: 'entries', put })), ...delE.map((del) => ({ store: 'entries', del })),
    ...putS.map((put) => ({ store: 'seances', put })), ...delS.map((del) => ({ store: 'seances', del })),
  ]);
  putN.forEach((n) => S.nodes.set(n.id, n)); delN.forEach((i) => S.nodes.delete(i));
  putE.forEach((e) => S.entries.set(e.id, e)); delE.forEach((i) => S.entries.delete(i));
  putS.forEach((s) => S.seances.set(s.id, s)); delS.forEach((i) => S.seances.delete(i));
  log('info', event, { putN: putN.map((n) => ({ id: n.id, type: n.type, name: n.name })), delN, putE: putE.length > 5 ? putE.length : putE, delE, putS, delS });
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
  if (!old || old.parent !== n.parent) n.order = Math.max(-1, ...children(n.parent).map((c) => c.order)) + 1;
  await commit('node.save', { putN: [n] });
}
export const addNodes = (putN) => commit('node.add', { putN });
export function saveEntry(e) { // une stat rangée dans une séance ajoute l'exo à cette séance
  const s = e.seance && S.seances.get(e.seance);
  return commit('entry.save', { putE: [e], putS: s && !s.exos.includes(e.exo) ? [{ ...s, exos: [...s.exos, e.exo] }] : [] });
}
export const seances = () => [...S.seances.values()].sort((a, b) => b.at - a.at);
// Saisie gardée uniquement si l'app est coupée en plein milieu, et pendant 12 h max. Fermer la fiche la jette.
export const draftKey = (exo, entry) => `draft:${exo}${entry ? ':' + entry : ''}`;
export const draftOf = (exo, entry) => { const d = getMeta(draftKey(exo, entry)); return d && Date.now() - (d.t || 0) < 432e5 ? d : null; };
export const openSeance = () => seances().find((s) => !s.end);
export const seanceEntries = (id) => [...S.entries.values()].filter((e) => e.seance === id).sort((a, b) => a.at - b.at);
export function saveSeance(s) { // retirer un exo de la séance garde ses stats, juste plus rangées là
  const out = seanceEntries(s.id).filter((e) => !s.exos.includes(e.exo)).map((e) => ({ ...e, seance: null }));
  return commit('seance.save', { putS: [s], putE: out });
}
export async function removeSeance(id, withStats) {
  const s = S.seances.get(id), es = seanceEntries(id);
  await commit('seance.delete', { delS: [id], ...(withStats ? { delE: es.map((e) => e.id) } : { putE: es.map((e) => ({ ...e, seance: null })) }) });
  return () => commit('seance.restore', { putS: [s], putE: es });
}
export const reorder = (ids) => commit('reorder', { putN: ids.map((id, order) => ({ ...node(id), order })) });
// Les suppressions renvoient de quoi annuler.
export const isFixed = (id) => subtree(id).some((n) => n.preset);
export async function removeNode(id) {
  if (isFixed(id)) throw new Error('les catégories et exos de base ne se suppriment pas.');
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
export const snapshot = () => ({ app: 'uwu-sport', schema: SCHEMA, version: self.APP_VERSION, exported: new Date().toISOString(), nodes: [...S.nodes.values()], entries: [...S.entries.values()], seances: [...S.seances.values()] });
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
  await db.write([{ store: 'nodes', clear: true }, { store: 'entries', clear: true }, { store: 'seances', clear: true },
    ...[...d.nodes.values()].map((put) => ({ store: 'nodes', put })), ...[...d.entries.values()].map((put) => ({ store: 'entries', put })), ...[...d.seances.values()].map((put) => ({ store: 'seances', put }))]);
  Object.assign(S, d);
  chan?.postMessage('change');
}
export async function importData(raw, mode) {
  if (raw?.schema > SCHEMA) throw new Error('Cette sauvegarde vient d\'une version plus récente. Mets l\'app à jour d\'abord.');
  for (let v = (raw?.schema || 1) + 1; v <= SCHEMA; v++) if (MIGRATIONS[v]) raw = MIGRATIONS[v](raw);
  const d = normalize(raw);
  await backup('avant import');
  if (mode === 'merge') await replaceAll({ nodes: [...new Map([...S.nodes, ...d.nodes]).values()], entries: [...new Map([...S.entries, ...d.entries]).values()], seances: [...new Map([...S.seances, ...d.seances]).values()] });
  else await replaceAll(raw);
  log('info', 'import', { mode, nodes: d.nodes.size, entries: d.entries.size });
}
