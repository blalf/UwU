// Catégories et exos de base. Ils portent une clé `preset` : on peut les renommer ou les déplacer, pas les supprimer.
import * as st from './store.js';
import { S, uid } from './store.js';

function sortie() {
  const t = uid(), d = uid();
  return [
    { id: t, name: 'Temps', unit: '', kind: 'duration', better: 'none' },
    { id: d, name: 'Distance', unit: 'km', kind: 'number', better: 'up', step: 0.5, main: true },
    { id: uid(), name: 'Vitesse', unit: 'min/km', kind: 'duration', short: true, better: 'down', auto: { op: 'div', a: t, b: d } }, // calculée si laissée vide
  ];
}
const charge = () => [
  { id: uid(), name: 'Reps', unit: 'reps', kind: 'number', better: 'none', step: 1 },
  { id: uid(), name: 'Poids', unit: 'kg', kind: 'number', better: 'up', step: 2.5, main: true },
];
const MUSCU = [
  ['Bras', '💪', ['Curl haltères', 'Curl barre', 'Curl marteau', 'Extension triceps à la poulie', 'Barre au front']],
  ['Jambes', '🦵', ['Squat', 'Presse à cuisses', 'Fentes', 'Soulevé de terre roumain', 'Leg extension', 'Leg curl', 'Mollets debout']],
  ['Épaules', '🤷', ['Développé militaire', 'Élévations latérales', 'Oiseau', 'Face pull']],
  ['Dos et pecs', '👕', ['Développé couché', 'Développé incliné', 'Écarté à la poulie', 'Tractions', 'Tirage vertical', 'Rowing barre']],
  ['Autre', '🔥', ['Crunch à la poulie', 'Relevé de jambes suspendu', ['Gainage']]],
];
// Au poids du corps : le lest est facultatif, et les exos tenus se notent en durée.
const corps = () => [
  { id: uid(), name: 'Reps', unit: 'reps', kind: 'number', better: 'up', step: 1, main: true },
  { id: uid(), name: 'Lest', unit: 'kg', kind: 'number', better: 'up', step: 2.5 },
];
const tenu = () => [{ id: uid(), name: 'Durée', unit: '', kind: 'duration', short: true, better: 'up', main: true }];
const CALI = [
  ['Bras', '💪', ['Pompes diamant', 'Dips sur chaise', 'Tractions supination']],
  ['Jambes', '🦵', ['Squat', 'Fentes', 'Squat bulgare', 'Pont fessier', 'Mollets debout', ['Chaise contre un mur']]],
  ['Épaules', '🤷', ['Pompes pike', 'Pompes en équilibre au mur', ['Équilibre au mur']]],
  ['Dos et pecs', '👕', ['Pompes', 'Pompes déclinées', 'Tractions', 'Rowing inversé', 'Superman']],
  ['Autre', '🔥', ['Crunch', 'Relevé de jambes', 'Mountain climber', ['Gainage'], ['Gainage latéral']]],
];
// Un exo entre crochets se tient : on note sa durée.
const TREES = [
  { key: 'muscu', name: 'Musculation', emoji: '🏋️', color: 'rouge', fields: charge, cats: MUSCU, sign: 'Poids' },
  { key: 'cali', name: 'Calisthénie', emoji: '🤸', color: 'vert', fields: corps, cats: CALI, sign: 'Lest' },
];
// Remet les champs de base manquants d'un exo et les marque. `olds` : copies automatiques, pour retrouver les
// identifiants d'origine et donc réafficher les valeurs déjà notées.
function withBase(exo, defaults, strict, olds) {
  const left = [...exo.fields], ids = new Map(), out = [];
  const empty = !left.length;
  for (const d of defaults) {
    const i = left.findIndex((f) => f.base === d.name || (!f.base && same(f.name, d.name)));
    let f = i < 0 ? null : left.splice(i, 1)[0];
    if (!f && !strict && !empty) continue; // muscu : un champ retiré exprès avant la v3.5.0 reste retiré
    f ||= { ...d, id: olds.flatMap((b) => b.data.nodes.find((n) => n.id === exo.id)?.fields || []).find((o) => same(o.name, d.name) && o.kind === d.kind)?.id || d.id };
    ids.set(d.id, f.id);
    out.push({ ...f, base: d.name, ...(d.auto && f.kind === d.kind ? { auto: { ...d.auto, a: ids.get(d.auto.a), b: ids.get(d.auto.b) } } : {}) });
  }
  const fields = [...out, ...left];
  return JSON.stringify(fields) === JSON.stringify(exo.fields) ? null : { ...exo, fields };
}
const same = (a, b) => a.trim().toLowerCase() === b.toLowerCase();

// Lancé à chaque démarrage et après un import : reconnaît les éléments de base déjà là, recrée les catégories manquantes.
export async function ensurePresets() {
  const first = !st.getMeta('presets'), changed = new Map(), all = new Map(S.nodes);
  const put = (n) => { all.set(n.id, n); changed.set(n.id, n); return n; };
  const list = () => [...all.values()];
  const olds = await st.backups();
  const base = (n, defaults, strict) => { const f = withBase(n, defaults, strict, olds); if (f) put(f); };
  const kids = (p) => list().filter((n) => n.parent === p);
  const claimed = (key) => list().find((n) => n.preset === key);
  const claim = (key, guess, change = {}) => { // déjà marqué, sinon reconnu puis marqué
    const n = claimed(key); if (n) return n;
    const g = list().find((o) => !o.preset && guess(o));
    return g && put({ ...g, ...change, preset: key });
  };
  const make = (key, n) => put({ id: uid(), emoji: '', color: null, created: Date.now(), ...n, preset: key });
  const edge = (d) => { const o = kids(null).map((n) => n.order); return o.length ? (d < 0 ? Math.min(...o) - 1 : Math.max(...o) + 1) : 0; };

  // Sortie > Cap ou Marche. L'ancien exo « Course à pied » devient Cap avec tout son historique.
  const run = !claimed('sortie/cap') && list().find((n) => !n.preset && n.type === 'exo' && n.fields.some((f) => f.auto));
  const out = claim('sortie', (n) => n.type === 'cat' && !n.parent && same(n.name, 'Sortie'))
    || make('sortie', { type: 'cat', parent: null, name: 'Sortie', emoji: '👟', color: 'bleu', order: run && !run.parent ? run.order : edge(-1), tpl: { multi: false, fields: sortie() } });
  if (run) put({ ...run, preset: 'sortie/cap', parent: out.id, order: 0, color: null, name: same(run.name, 'Course à pied') ? 'Cap' : run.name });
  [['cap', 'Cap', '🏃'], ['marche', 'Marche', '🚶']].forEach(([k, name, emoji], order) =>
    base(claim(`sortie/${k}`, (n) => n.type === 'exo' && n.parent === out.id && same(n.name, name)) || make(`sortie/${k}`, { type: 'exo', parent: out.id, name, emoji, order, multi: false, fields: sortie() }), sortie(), true));

  for (const t of TREES) {
    const root = claim(t.key, (n) => n.type === 'cat' && !n.parent && n.tpl?.fields.some((f) => f.name === t.sign)) || claim(t.key, (n) => n.type === 'cat' && !n.parent && same(n.name, t.name))
      || make(t.key, { type: 'cat', parent: null, name: t.name, emoji: t.emoji, color: t.color, order: edge(1), tpl: { multi: true, fields: t.fields() } });
    t.cats.forEach(([name, emoji, exos], order) => {
      const key = `${t.key}/${name}`, inRoot = (n) => n.type === 'cat' && n.parent === root.id;
      let cat = claim(key, (n) => inRoot(n) && same(n.name, name)) || (name === 'Autre' && claim(key, (n) => inRoot(n) && n.name === 'Abdos', { name })); // Abdos : nom de la v3.1.0
      const fresh = !cat;
      cat ||= make(key, { type: 'cat', parent: root.id, name, emoji, order });
      exos.forEach((x, k) => {
        const exo = [x].flat()[0], id = `${key}/${exo}`;
        const defaults = Array.isArray(x) ? tenu() : t.fields(), there = claim(id, (n) => n.type === 'exo' && n.parent === cat.id && same(n.name, exo));
        if (there) return base(there, defaults);
        // Un exo absent d'une catégorie présente a été retiré exprès (avant la v3.4.0), sauf Squat, supprimé par erreur.
        if (fresh || (first && exo === 'Squat')) base(make(id, { type: 'exo', parent: cat.id, name: exo, order: k, multi: true, fields: defaults }), defaults);
      });
    });
  }
  // Exos ajoutés à la main dans une catégorie de base et restés sans aucun champ : on leur remet ceux de la catégorie, une fois.
  if (!st.getMeta('fieldsFixed')) {
    for (const n of list()) {
      if (n.type !== 'exo' || n.preset || n.fields.length) continue;
      let c = all.get(n.parent); while (c && !c.tpl) c = all.get(c.parent);
      if (c?.preset) put({ ...n, multi: c.tpl.multi, fields: c.preset === 'sortie' ? sortie() : TREES.find((t) => t.key === c.preset).fields() });
    }
  }
  if (changed.size) {
    if (first || !st.getMeta('fieldsFixed')) await st.backup(`avant v${self.APP_VERSION}`);
    await st.addNodes([...changed.values()]);
  }
  if (first) await st.setMeta('presets', self.APP_VERSION);
  if (!st.getMeta('fieldsFixed')) await st.setMeta('fieldsFixed', self.APP_VERSION);
}
