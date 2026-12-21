// Génère data/emojis.json depuis emojibase-data (MIT). Usage : node tools/emojis.mjs <dossier node_modules>
import { readFileSync, writeFileSync } from 'node:fs';
const root = process.argv[2];
const all = JSON.parse(readFileSync(`${root}/emojibase-data/fr/data.json`, 'utf8'));
const order = [6, 1, 0, 3, 4, 5, 7, 8, 9]; // activités d'abord
const names = { 0: 'Smileys', 1: 'Corps et gens', 3: 'Animaux et nature', 4: 'Nourriture', 5: 'Lieux et voyage', 6: 'Activités', 7: 'Objets', 8: 'Symboles', 9: 'Drapeaux' };
const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const out = order.map((g) => ({
  name: names[g],
  items: all.filter((e) => e.group === g && e.version <= 15).sort((a, b) => a.order - b.order)
    .map((e) => [e.emoji, strip([e.label, ...(e.tags || [])].join(' '))]),
}));
const sport = [28, 62, 27, 29, 61, 22]; // sous-groupes utiles pour du sport, remontés dans un onglet à part
out.unshift({ name: 'Sport', items: sport.flatMap((g) => all.filter((e) => e.subgroup === g && e.version <= 15).sort((a, b) => a.order - b.order))
  .map((e) => [e.emoji, strip([e.label, ...(e.tags || [])].join(' '))]) });
writeFileSync('data/emojis.json', JSON.stringify(out));
console.log(out.map((g) => `${g.name}: ${g.items.length}`).join('\n'));
