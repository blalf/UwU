// Modèles posés au premier lancement. Tout reste modifiable et supprimable, et rien n'est recréé après suppression.
import * as st from './store.js';
import { uid } from './store.js';

function course() {
  const t = uid(), d = uid();
  return [{ id: uid(), type: 'exo', parent: null, name: 'Course à pied', emoji: '🏃', color: 'bleu', multi: false, fields: [
    { id: t, name: 'Temps', unit: '', kind: 'duration', better: 'none' },
    { id: d, name: 'Distance', unit: 'km', kind: 'number', better: 'up', step: 0.5, main: true },
    { id: uid(), name: 'Vitesse', unit: 'km/h', kind: 'number', better: 'up', step: 0.5, auto: { op: 'div', a: d, b: t } }, // calculée si laissée vide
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
];
function muscu() {
  // tpl : les nouveaux exos créés là-dedans partent avec Reps et Poids
  const root = { id: uid(), type: 'cat', parent: null, name: 'Musculation', emoji: '🏋️', color: 'rouge', tpl: { multi: true, fields: charge() } };
  return [root, ...MUSCU.flatMap(([name, emoji, exos], i) => {
    const cat = { id: uid(), type: 'cat', parent: root.id, name, emoji, color: null, order: i };
    return [cat, ...exos.map((n, k) => ({ id: uid(), type: 'exo', parent: cat.id, name: n, emoji: '', color: null, order: k, multi: true, fields: charge() }))];
  })];
}
// Ajoute les modèles dont le nom n'existe pas déjà à l'accueil. Renvoie le nombre ajouté.
export async function addPresets() {
  const have = new Set(st.children(null).map((n) => n.name.trim().toLowerCase()));
  const sets = [course(), muscu()].filter(([root]) => !have.has(root.name.toLowerCase()));
  let order = Math.max(-1, ...st.children(null).map((n) => n.order));
  for (const s of sets) s[0].order = ++order;
  if (sets.length) await st.addNodes(sets.flat().map((n) => ({ ...n, created: Date.now() })));
  return sets.length;
}
export async function seedOnce() {
  if (st.getMeta('seeded')) return;
  await addPresets();
  await st.setMeta('seeded', self.APP_VERSION);
}
