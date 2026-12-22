// Modèles posés au premier lancement. Tout reste modifiable et supprimable, et rien n'est recréé après suppression.
import * as st from './store.js';
import { uid } from './store.js';

function course() {
  const t = uid(), d = uid();
  return [{ id: uid(), type: 'exo', parent: null, name: 'Course à pied', emoji: '🏃', color: 'bleu', multi: false, fields: [
    { id: t, name: 'Temps', unit: '', kind: 'duration', better: 'none' },
    { id: d, name: 'Distance', unit: 'km', kind: 'number', better: 'up', step: 0.5, main: true },
    { id: uid(), name: 'Vitesse', unit: 'min/km', kind: 'duration', short: true, better: 'down', auto: { op: 'div', a: t, b: d } }, // calculée si laissée vide
  ] }];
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
function tree(name, emoji, color, cats, fields) { // un exo entre crochets se tient : on note sa durée
  // tpl : les nouveaux exos créés là-dedans partent avec les mêmes mesures
  const root = { id: uid(), type: 'cat', parent: null, name, emoji, color, tpl: { multi: true, fields: fields() } };
  return [root, ...branches(root, cats, fields)];
}
function branches(root, cats, fields, from = 0) {
  return cats.flatMap(([n, e, exos], i) => {
    const cat = { id: uid(), type: 'cat', parent: root.id, name: n, emoji: e, color: null, order: from + i };
    return [cat, ...exos.map((x, k) => ({ id: uid(), type: 'exo', parent: cat.id, name: [x].flat()[0], emoji: '', color: null, order: k, multi: true, fields: Array.isArray(x) ? tenu() : fields() }))];
  });
}
const PRESETS = {
  course,
  muscu: () => tree('Musculation', '🏋️', 'rouge', MUSCU, charge),
  cali: () => tree('Calisthénie', '🤸', 'vert', CALI, corps),
};
// Ajoute les modèles dont le nom n'existe pas déjà à l'accueil. Renvoie le nombre ajouté.
export async function addPresets(keys = Object.keys(PRESETS)) {
  const have = new Set(st.children(null).map((n) => n.name.trim().toLowerCase()));
  const sets = keys.map((k) => PRESETS[k]()).filter(([root]) => !have.has(root.name.toLowerCase()));
  let order = Math.max(-1, ...st.children(null).map((n) => n.order));
  for (const s of sets) s[0].order = ++order;
  if (sets.length) await st.addNodes(sets.flat().map((n) => ({ ...n, created: Date.now() })));
  return sets.length;
}
// « Autre » (v3.2.0) dans les Musculation et Calisthénie déjà présentes, même renommées : on les reconnaît à leurs mesures.
async function addOther() {
  for (const [field, cats, fields] of [['Poids', MUSCU, charge], ['Lest', CALI, corps]]) {
    const root = st.children(null, 'cat').find((c) => c.tpl?.fields.some((f) => f.name === field));
    if (!root) continue;
    const kids = st.children(root.id), abdos = kids.find((c) => c.type === 'cat' && c.name === 'Abdos');
    if (kids.some((c) => c.name.trim().toLowerCase() === 'autre')) continue;
    if (abdos) await st.saveNode({ ...abdos, name: 'Autre' }); // la v3.1.0 l'appelait Abdos
    else await st.addNodes(branches(root, cats.filter(([n]) => n === 'Autre'), fields, Math.max(-1, ...kids.map((k) => k.order)) + 1).map((n) => ({ ...n, created: Date.now() })));
  }
}
// Chaque modèle n'est posé qu'une fois : un modèle ajouté par une mise à jour arrive, un modèle supprimé ne revient pas.
export async function seedOnce() {
  const was = st.getMeta('seeded'), done = Array.isArray(was) ? was : was ? ['course', 'muscu'] : []; // texte = avant la v3.1.0
  const todo = Object.keys(PRESETS).filter((k) => !done.includes(k)), other = !done.includes('autre');
  if (!todo.length && !other) return;
  await addPresets(todo);
  if (other) await addOther();
  await st.setMeta('seeded', [...done, ...todo, ...(other ? ['autre'] : [])]);
}
