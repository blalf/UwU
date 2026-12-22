// Calculs purs, sans DOM (testés dans tests/unit.mjs).
const nf = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
export const num = (v) => nf.format(v);
export function dur(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), p = (n) => String(n).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(s % 60)}` : `${m}:${p(s % 60)}`;
}
export function parseNum(t) {
  t = String(t).replace(/[\s\u202f\u00a0]/g, '').replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : null;
}
const isDur = (f, fields) => f.kind === 'duration' || (f.kind === 'calc' && f.op === 'div' && fields.find((x) => x.id === f.a)?.kind === 'duration' && fields.find((x) => x.id === f.b)?.kind !== 'duration');
export function fmt(v, f, fields = []) {
  if (v === null || v === undefined) return '';
  return (isDur(f, fields) ? dur(v) : num(v)) + (f.unit ? ' ' + f.unit : '');
}
export const inputs = (exo) => exo.fields.filter((f) => f.kind !== 'calc');

function combine(a, b, f, fields) {
  if (a == null || b == null) return null;
  const da = fields.find((x) => x.id === f.a)?.kind === 'duration', dbb = fields.find((x) => x.id === f.b)?.kind === 'duration';
  if (f.op === 'mul') return a * b;
  // nombre ÷ durée = par heure (10 km en 1 h = 10) ; durée ÷ nombre = temps par unité
  const d = dbb && !da ? b / 3600 : b;
  return d ? a / d : null;
}
export function setValue(set, f, fields) {
  // auto : mesure saisie à la main, ou calculée depuis deux autres si elle est vide
  if (f.kind !== 'calc') return set[f.id] ?? (f.auto ? combine(set[f.auto.a], set[f.auto.b], f.auto, fields) : null);
  return combine(set[f.a], set[f.b], f, fields);
}
// agg : 'best' | 'total' | 'mean'
export function entryValue(entry, f, fields, agg = 'best') {
  if (f.kind === 'calc' && f.op === 'div' && agg !== 'best') { // moyenne pondérée, pas moyenne des ratios
    const ok = entry.sets.filter((s) => s[f.a] != null && s[f.b] != null);
    if (!ok.length) return null;
    return combine(ok.reduce((t, s) => t + s[f.a], 0), ok.reduce((t, s) => t + s[f.b], 0), f, fields);
  }
  const vs = entry.sets.map((s) => setValue(s, f, fields)).filter((v) => v != null);
  if (!vs.length) return null;
  if (agg === 'total') return vs.reduce((a, b) => a + b, 0);
  if (agg === 'mean') return vs.reduce((a, b) => a + b, 0) / vs.length;
  return f.better === 'down' ? Math.min(...vs) : Math.max(...vs);
}
export function record(entries, f, fields) {
  if (f.better === 'none') return null;
  let best = null;
  for (const e of entries) {
    const v = entryValue(e, f, fields);
    if (v == null) continue;
    if (!best || (f.better === 'down' ? v < best.v : v > best.v) || (v === best.v && e.at < best.at)) best = { v, at: e.at, id: e.id };
  }
  return best;
}
// Mesures dont `entry` bat le record parmi `others`. Une première séance n'est pas un record.
export function newRecords(entry, others, fields) {
  return fields.filter((f) => {
    const old = record(others, f, fields), v = entryValue(entry, f, fields);
    return f.better !== 'none' && old && v != null && (f.better === 'down' ? v < old.v - 1e-9 : v > old.v + 1e-9);
  });
}
export const setValues = (set, exo) => inputs(exo).map((f) => fmt(setValue(set, f, exo.fields), f, exo.fields)).filter(Boolean);
export const mainField = (exo) => exo.fields.find((f) => f.main) || exo.fields[0];
export const setText = (set, exo) => setValues(set, exo).join(', ');
export function summary(entry, exo) {
  if (!entry.sets.length) return 'Fait';
  const t = entry.sets.map((s) => setText(s, exo)).filter(Boolean);
  if (!t.length) return 'Fait';
  if (t.length === 1) return t[0];
  if (t.every((x) => x === t[0])) return `${t.length} séries, ${t[0]}`;
  const f = mainField(exo), best = entryValue(entry, f, exo.fields);
  return `${t.length} séries` + (best == null ? '' : `, ${f.better === 'down' ? 'min' : 'max'} ${fmt(best, f, exo.fields)}`);
}

/* ---------- dates (toujours en heure locale) ---------- */
export const dayStart = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDays = (t, n) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };
export const weekStart = (t) => { const d = new Date(dayStart(t)); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d.getTime(); };
export function ago(t, now = Date.now()) {
  const n = Math.round((dayStart(now) - dayStart(t)) / 864e5);
  if (n < 0) return new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
  if (n === 0) return 'aujourd\'hui';
  if (n === 1) return 'hier';
  if (n < 31) return `il y a ${n} j`;
  if (n < 365) return `il y a ${Math.round(n / 30.4)} mois`;
  const y = Math.round(n / 365); return `il y a ${y} an${y > 1 ? 's' : ''}`;
}
export function weeks(entries, n, now = Date.now()) { // jours actifs par semaine
  const out = [];
  for (let i = n - 1; i >= 0; i--) out.push({ start: addDays(weekStart(now), -7 * i), days: new Set() });
  for (const e of entries) { const w = out.find((x) => x.start === weekStart(e.at)); w?.days.add(dayStart(e.at)); }
  return out.map((w) => ({ start: w.start, n: w.days.size }));
}
