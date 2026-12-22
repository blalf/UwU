import * as st from './store.js';
import { S, node, children, colorOf } from './store.js';
import { h, icon, iconBtn, btn, disc, sheet, seg, toast, guard, confirmSheet, sheetOpen, download } from './ui.js';
import { chooseNew, nodeForm, entryForm, nodeMenu, reorderSheet } from './forms.js';
import { seancesPage, seancePage, seanceForm } from './seances.js';
import { addPresets, seedOnce } from './presets.js';
import { lineChart, weekBars } from './chart.js';
import * as x from './stats.js';
import * as logs from './log.js';
const { log } = logs;
const $ = (id) => document.getElementById(id);
const cap = (s) => s[0].toUpperCase() + s.slice(1);

/* ---------- morceaux communs ---------- */
function exoRow(n) {
  const last = st.entriesOf(n.id)[0], draft = st.getMeta('draft:' + n.id);
  return h('li', { class: 'exo', 'data-c': colorOf(n) },
    h('a', { href: `#/e/${n.id}` }, disc(n, colorOf(n)),
      h('span', { class: 'txt' }, h('strong', {}, n.name), h('small', {}, draft ? 'Saisie en cours' : last ? `${x.summary(last, n)}, ${x.ago(last.at)}` : 'Rien d\'enregistré'))),
    iconBtn('plus', `Noter mes stats, ${n.name}`, () => entryForm(n.id), 'log'));
}
const exoList = (ns) => h('ul', { class: 'list' }, ns.map(exoRow));
const rack = (ns) => h('ul', { class: 'rack' }, ns.map((n) => h('li', {}, h('a', { href: `#/${n.type === 'exo' ? 'e' : 'c'}/${n.id}` }, disc(n, colorOf(n), 'big'), h('strong', {}, n.name)))));
function entryRow(e, withName) {
  const exo = node(e.exo), sets = e.sets.map((s) => x.setText(s, exo)).filter(Boolean);
  const calc = exo.fields.filter((f) => f.kind === 'calc').map((f) => [f, x.entryValue(e, f, exo.fields, f.op === 'mul' ? 'total' : 'mean')]).filter(([, v]) => v != null);
  return h('li', {}, h('button', { type: 'button', class: 'entry', onclick: () => entryForm(e.exo, e.id) },
    withName && disc(exo, colorOf(exo), 'small'),
    h('span', { class: 'txt' },
      h('strong', {}, withName ? exo.name : cap(new Date(e.at).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }))),
      sets.length ? h('span', { class: 'sets-t' }, sets.map((t) => h('span', {}, t))) : h('span', {}, 'Fait'),
      calc.length > 0 && h('small', {}, calc.map(([f, v]) => `${f.name} ${x.fmt(v, f, exo.fields)}`).join(', ')),
      e.note && h('small', { class: 'note' }, e.note))));
}
function header(title, { up, actions = [], crumbs } = {}) {
  return h('header', { class: 'top' }, up && iconBtn('back', 'Retour', () => goUp(up)),
    h('div', {}, crumbs?.length > 0 && h('p', { class: 'crumbs' }, crumbs.map((c) => c.name).join(' / ')), h('h1', {}, title)), ...actions);
}

/* ---------- écrans ---------- */
function home() {
  const roots = children(null), es = st.entriesUnder(null), live = st.openSeance();
  if (!roots.length) return [header('UwU Sport'), h('section', { class: 'empty' },
    h('img', { src: 'icons/icon.svg', alt: '', width: 120, height: 120 }),
    h('p', {}, 'C\'est vide, à toi de tout créer. Commence par une catégorie pour ranger tes exos, ou par un exo direct.'),
    btn('Créer une catégorie', () => nodeForm({ type: 'cat' }), 'main'), btn('Créer un exo', () => nodeForm({ type: 'exo' }), 'plain'),
    btn('Remettre Course à pied et Musculation', guard(async () => { await addPresets(); render(); }), 'plain'),
    btn('Récupérer une sauvegarde', importFile, 'plain'))];
  const w0 = x.weekStart(Date.now()), active = new Set(es.map((e) => x.dayStart(e.at))), today = x.dayStart(Date.now());
  const days = Array.from({ length: 7 }, (_, i) => x.addDays(w0, i)), n = days.filter((d) => active.has(d)).length;
  const recent = [...new Set([...S.meta.keys()].filter((k) => k.startsWith('draft:')).map((k) => k.slice(6)).concat(es.map((e) => e.exo)))].map(node).filter(Boolean).slice(0, 4);
  return [
    header('UwU Sport', { actions: [roots.length > 1 ? iconBtn('sort', 'Changer l\'ordre', () => reorderSheet(null)) : ''] }),
    h('section', { class: 'week', 'aria-label': `${n} jour${n > 1 ? 's' : ''} de sport cette semaine` },
      days.map((d, i) => h('span', { class: `${active.has(d) ? 'on' : ''} ${d === today ? 'today' : ''}`, 'aria-hidden': 'true' }, h('i', {}), 'LMMJVSD'[i]))),
    live && h('a', { class: 'live', href: `#/s/${live.id}` }, h('span', {}, h('strong', {}, live.name), h('small', {}, 'Séance en cours')), icon('next')),
    h('section', {}, rack(roots)),
    !live && children(null).length > 0 && btn('Commencer une séance', () => seanceForm(), 'plain wide gap'),
    recent.length > 0 && h('section', {}, h('h2', {}, 'Derniers exos'), exoList(recent)),
  ];
}
function category(id) {
  const n = node(id); if (!n || n.type !== 'cat') return missing();
  const cats = children(id, 'cat'), exos = children(id, 'exo'), es = st.entriesUnder(id);
  return [
    header([n.emoji, n.name].filter(Boolean).join(' '), { up: n.parent ? `#/c/${n.parent}` : '#/', crumbs: st.path(id).slice(0, -1), actions: [iconBtn('edit', 'Gérer cette catégorie', () => nodeMenu(id))] }),
    cats.length > 0 && h('section', {}, rack(cats)),
    exos.length > 0 && h('section', {}, exoList(exos)),
    !cats.length && !exos.length && h('section', { class: 'empty' }, h('p', {}, 'Rien dans cette catégorie. Ajoute un exo, ou une sous-catégorie.'), btn('Créer un exo', () => nodeForm({ type: 'exo', parent: id }), 'main'), btn('Créer une sous-catégorie', () => nodeForm({ type: 'cat', parent: id }), 'plain')),
    es.length > 0 && h('section', { class: 'panel' }, h('h2', {}, 'Jours actifs par semaine'), weekBars(x.weeks(es, 12))),
  ];
}
const view = {}; // réglages d'affichage du graphique, par exo, le temps de la session
function exercise(id) {
  const n = node(id); if (!n || n.type !== 'exo') return missing();
  const es = st.entriesOf(id), c = colorOf(n);
  const recs = n.fields.map((f) => [f, x.record(es, f, n.fields)]).filter(([, r]) => r);
  const chart = h('section', { class: 'panel' });
  const v = (view[id] ||= { field: x.mainField(n)?.id, agg: 'best', range: '0' });
  const draw = () => {
    const plottable = n.fields.filter((f) => es.some((e) => x.entryValue(e, f, n.fields) != null));
    if (!plottable.length) return chart.remove();
    const f = plottable.find((o) => o.id === v.field) || plottable[0];
    const multi = es.some((e) => e.sets.length > 1), ratio = f.kind === 'calc' && f.op === 'div';
    const agg = !multi || (ratio && v.agg === 'total') ? 'best' : v.agg;
    const min = v.range === '0' ? 0 : x.addDays(Date.now(), -Number(v.range));
    const pts = es.filter((e) => e.at >= min).map((e) => ({ x: e.at, y: x.entryValue(e, f, n.fields, agg), id: e.id })).filter((p) => p.y != null).reverse();
    const format = (y) => x.fmt(y, f, n.fields), isTime = format(61).startsWith('1:01');
    const best = f.better === 'down' ? 'Min' : 'Max';
    chart.replaceChildren(
      ...[plottable.length > 1 ? h('div', { class: 'chips' }, plottable.map((o) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(o === f), onclick: () => { v.field = o.id; draw(); } }, o.name))) : h('h2', {}, f.name),
        multi && seg([['best', best], ...(ratio ? [] : [['total', 'Total']]), ['mean', 'Moyenne']], agg, (a) => { v.agg = a; draw(); }, 'Calcul'),
        pts.length ? lineChart(pts, { format, isTime, label: f.name }) : h('p', { class: 'muted' }, 'Rien sur cette période.'),
        es.length > 1 && seg([['30', '1 mois'], ['91', '3 mois'], ['365', '1 an'], ['0', 'Tout']], v.range, (r) => { v.range = r; draw(); }, 'Période')].filter(Boolean));
  };
  draw();
  const more = h('ul', { class: 'list entries' }, es.slice(0, 30).map((e) => entryRow(e)));
  return h('div', { 'data-c': c }, [
    header([n.emoji, n.name].filter(Boolean).join(' '), { up: n.parent ? `#/c/${n.parent}` : '#/', crumbs: st.path(id).slice(0, -1), actions: [iconBtn('edit', 'Gérer cet exo', () => nodeMenu(id))] }),
    btn(st.getMeta('draft:' + id) ? 'Reprendre la saisie en cours' : 'Noter mes stats', () => entryForm(id), 'main wide'),
    es.length > 0 && h('section', {}, h('h2', {}, 'La dernière fois'), h('ul', { class: 'list entries' }, entryRow(es[0]))),
    recs.length > 0 && h('section', { class: 'records' }, h('h2', {}, (recs.length > 1 ? 'Records' : 'Record') + (n.multi ? ' sur une série' : '')), h('dl', {}, recs.map(([f, r]) => h('div', {}, h('dt', {}, f.name), h('dd', {}, x.fmt(r.v, f, n.fields)), h('small', {}, x.ago(r.at)))))),
    es.length > 0 && chart.childNodes.length > 0 && chart,
    h('section', {}, h('h2', {}, es.length ? `Historique (${es.length})` : 'Historique'), es.length ? more : h('p', { class: 'muted' }, 'Ce que tu notes s\'affichera ici.'),
      es.length > 30 && btn('Tout afficher', (e) => { more.replaceChildren(...es.map((o) => entryRow(o))); e.target.remove(); }, 'plain wide')),
  ].filter(Boolean));
}
const missing = () => [header('Introuvable', { up: '#/' }), h('p', { class: 'muted' }, 'Cet élément n\'existe plus.')];

let month = null, day = null;
function journal() {
  month ??= new Date(new Date().getFullYear(), new Date().getMonth(), 1).getTime();
  const m = new Date(month), next = new Date(m.getFullYear(), m.getMonth() + 1, 1).getTime();
  const es = st.entriesUnder(null).filter((e) => e.at >= month && e.at < next), by = new Map();
  es.forEach((e) => { const d = x.dayStart(e.at); by.set(d, [...(by.get(d) || []), e]); });
  const go = (d) => { month = new Date(m.getFullYear(), m.getMonth() + d, 1).getTime(); day = null; render(); };
  const n = Math.round((x.dayStart(next) - x.dayStart(month)) / 864e5), today = x.dayStart(Date.now());
  const shown = [...by].filter(([d]) => !day || d === day);
  const all = st.entriesUnder(null);
  return [header('Journal'),
    h('section', { class: 'panel' },
      h('div', { class: 'cal-h' }, iconBtn('back', 'Mois précédent', () => go(-1)), h('h2', {}, cap(m.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }))), iconBtn('next', 'Mois suivant', () => go(1))),
      h('div', { class: 'cal' }, [...'LMMJVSD'].map((d) => h('small', { 'aria-hidden': 'true' }, d)), Array.from({ length: (m.getDay() + 6) % 7 }, () => h('i')),
        Array.from({ length: n }, (_, i) => { const d = x.addDays(month, i), c = by.get(d)?.length; return h('button', { type: 'button', class: `${c ? 'on' : ''} ${d === today ? 'today' : ''}`, disabled: !c, 'aria-pressed': String(d === day), 'aria-label': `${i + 1}${c ? `, ${c} exo${c > 1 ? 's' : ''}` : ''}`, onclick: () => { day = day === d ? null : d; render(); } }, i + 1); }))),
    shown.length ? shown.map(([d, l]) => h('section', {}, h('h2', {}, cap(new Date(d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }))), h('ul', { class: 'list entries' }, l.map((e) => entryRow(e, true)))))
      : h('p', { class: 'muted' }, 'Rien ce mois-ci.'),
    all.length > 0 && !day && h('section', { class: 'panel' }, h('h2', {}, 'Jours actifs par semaine'), weekBars(x.weeks(all, 12)))];
}

let installEvt = null;
self.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; if (route() === '#/reglages') render(); });
const fmtDate = (t) => new Date(t).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const exportFile = guard(async () => {
  download(`uwu-sport-${new Date().toLocaleDateString('sv')}.blalf`, JSON.stringify(st.snapshot(), null, 1));
  await st.setMeta('lastExport', Date.now()); log('info', 'export'); render();
});
function importFile() {
  const i = h('input', { type: 'file', hidden: true, onchange: guard(async () => {
    const file = i.files[0]; i.remove(); if (!file) return;
    let raw; try { raw = JSON.parse(await file.text()); } catch { return toast('Ce fichier n\'est pas une sauvegarde UwU.'); }
    const d = st.normalize(raw);
    const run = (mode) => guard(async (api) => { await st.importData(raw, mode); await api.close(); render(); toast('Sauvegarde importée.'); });
    if (!S.nodes.size) { await st.importData(raw, 'replace'); render(); return toast('Sauvegarde importée.'); }
    sheet('Importer la sauvegarde', (api) => [h('p', { class: 'muted' }, `Elle contient ${d.nodes.size} catégories et exos, ${d.entries.size} enregistrements et ${d.seances.size} séances.`),
      h('button', { type: 'button', class: 'choice', onclick: () => run('merge')(api) }, h('strong', {}, 'Fusionner'), h('span', {}, 'Ajoute ce qui manque. En cas de doublon, le fichier gagne.')),
      h('button', { type: 'button', class: 'choice danger-t', onclick: () => run('replace')(api) }, h('strong', {}, 'Tout remplacer'), h('span', {}, 'Efface ce qui est dans l\'app. Une copie automatique est gardée.'))]);
  }) });
  document.body.append(i); i.click();
}
function settings() {
  const last = st.getMeta('lastExport'), persisted = h('small', {}, '');
  navigator.storage?.persisted?.().then((p) => (persisted.textContent = p ? 'Stockage protégé par le navigateur.' : 'Stockage non protégé : installe l\'app et exporte de temps en temps.'));
  const row = (t, sub, onclick, cls = '') => h('li', {}, h('button', { type: 'button', class: 'entry ' + cls, onclick }, h('span', { class: 'txt' }, h('strong', {}, t), sub && h('small', {}, sub))));
  return [header('Réglages'),
    h('section', {}, h('h2', {}, 'Thème'), seg([['auto', 'Auto'], ['light', 'Clair'], ['dark', 'Sombre']], st.getMeta('theme', 'auto'), guard(async (t) => { applyTheme(t); await st.setMeta('theme', t); }), 'Thème')),
    h('section', {}, h('h2', {}, 'Données'), h('ul', { class: 'list entries' },
      row('Exporter', last ? `Dernier export : ${fmtDate(last)}` : 'Un fichier à garder ailleurs que sur ton tel. Jamais fait.', exportFile),
      row('Importer', 'Depuis un fichier exporté', importFile),
      row('Copies automatiques', 'Une par jour, les 7 dernières', guard(async () => {
        const bs = await st.backups();
        sheet('Copies automatiques', (api) => bs.length ? [h('p', { class: 'muted' }, 'Elles vivent dans l\'app : si tu la désinstalles, elles partent avec.'), h('ul', { class: 'list entries' }, bs.map((b) => row(fmtDate(b.at), `${b.data.entries.length} enregistrements, ${b.reason}`, guard(async () => {
          await api.close();
          if (await confirmSheet('Restaurer cette copie ?', 'Elle remplace ce qui est dans l\'app. L\'état actuel est copié avant.', 'Restaurer')) { await st.importData(b.data, 'replace'); render(); toast('Copie restaurée.'); }
        }))))] : h('p', { class: 'muted' }, 'Pas encore de copie.'));
      }))), persisted),
    h('section', {}, h('h2', {}, 'Modèles'), h('ul', { class: 'list entries' }, row('Remettre les modèles', 'Course à pied et Musculation, s\'ils ne sont plus à l\'accueil', guard(async () => { const n = await addPresets(); toast(n ? 'Modèles ajoutés à l\'accueil.' : 'Ils y sont déjà.'); })))),
    h('section', {}, h('h2', {}, 'App'), h('ul', { class: 'list entries' },
      installEvt && row('Installer l\'app', 'Sur l\'écran d\'accueil', async () => { installEvt.prompt(); await installEvt.userChoice; installEvt = null; render(); }),
      row('Chercher une mise à jour', `Version ${self.APP_VERSION}`, guard(async () => {
        const r = await navigator.serviceWorker?.getRegistration(); if (!r) return toast('Pas disponible ici.');
        try { await r.update(); } catch { return toast('Pas de connexion.'); }
        if (!r.installing && !r.waiting) toast('Tu as la dernière version.');
      })),
      row('Exporter les logs', 'Pour débugger, à envoyer à Claude', guard(async () => download(`uwu-logs-${Date.now()}.txt`, await logs.text())))))];
}

/* ---------- navigation ---------- */
const route = () => location.hash || '#/';
const trail = [];
function goUp(to) { if (trail.at(-2) === to) history.back(); else location.replace(to); }
let lastRoute;
function render() {
  const r = route(), [, kind, id] = r.split('/');
  const t0 = performance.now(), v = $('view');
  let kids;
  try { kids = kind === 'c' ? category(id) : kind === 'e' ? exercise(id) : kind === 's' ? seancePage(id, header) : kind === 'seances' ? seancesPage(header) : kind === 'journal' ? journal() : kind === 'reglages' ? settings() : home(); }
  catch (e) { log('error', 'render', e); kids = [header('Erreur', { up: '#/' }), h('p', { class: 'muted' }, 'Cet écran a planté. Tes données sont toujours là. Exporte les logs dans Réglages.')]; }
  v.replaceChildren(...[kids].flat(9).filter(Boolean), h('footer', {}, `v${self.APP_VERSION}`));
  const empty = !S.nodes.size;
  $('fab').replaceChildren(...((!kind || kind === 'c') && !empty && (kind !== 'c' || node(id)) ? [h('button', { type: 'button', class: 'fab', 'aria-label': 'Ajouter un exo ou une catégorie', onclick: () => chooseNew(kind === 'c' ? id : null) }, icon('plus'), 'Ajouter')] : []));
  const tab = kind === 's' ? 'seances' : ['seances', 'journal', 'reglages'].includes(kind) ? kind : '';
  $('tabs').replaceChildren(...[['', 'home', 'Exos'], ['seances', 'list', 'Séances'], ['journal', 'journal', 'Journal'], ['reglages', 'gear', 'Réglages']].map(([k, i, t]) => h('a', { href: '#/' + k, 'aria-current': tab === k ? 'page' : null }, icon(i), t)));
  if (r !== lastRoute) { scrollTo(0, 0); lastRoute = r; }
  log('debug', 'render', { route: r, ms: +(performance.now() - t0).toFixed(1) });
}
function track() { const r = route(); if (trail.at(-2) === r) trail.pop(); else if (trail.at(-1) !== r) trail.push(r); }
self.addEventListener('hashchange', () => { track(); render(); });
self.addEventListener('uwu:render', render);

/* ---------- thème ---------- */
const dark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme(t) {
  const d = t === 'dark' || (t === 'auto' && dark.matches);
  document.documentElement.dataset.theme = d ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]').content = d ? '#1a2028' : '#e6eaee';
}
dark.addEventListener('change', () => applyTheme(st.getMeta('theme', 'auto')));

/* ---------- mises à jour : jamais imposées au milieu d'une séance ---------- */
async function serviceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const r = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
  let asked = false;
  const offer = () => {
    if (!r.waiting || !navigator.serviceWorker.controller) return; // première installation : rien à proposer
    log('info', 'update.ready');
    toast('Nouvelle version prête.', { label: 'Mettre à jour', sticky: true, run: () => { asked = true; r.waiting?.postMessage('skipWaiting'); } });
  };
  offer();
  r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => w.state === 'installed' && offer()); });
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) { asked = false; location.reload(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
}

/* ---------- démarrage ---------- */
(async () => {
  if (history.state?.sheet) history.replaceState(null, '');
  try {
    log('info', 'start', { ua: navigator.userAgent, screen: `${innerWidth}x${innerHeight}`, standalone: matchMedia('(display-mode: standalone)').matches });
    await st.load();
    await seedOnce();
    applyTheme(st.getMeta('theme', 'auto'));
    track(); render();
    st.onExternalChange(() => !sheetOpen() && render());
    let dayAt = x.dayStart(Date.now());
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !sheetOpen() && x.dayStart(Date.now()) !== dayAt) { dayAt = x.dayStart(Date.now()); render(); } });
    const persisted = await navigator.storage?.persist?.();
    log('info', 'storage.persist', { persisted });
    await st.dailyBackup(); await logs.trim();
  } catch (e) {
    log('error', 'start', e);
    if (!$('view').children.length) $('view').append(h('p', { class: 'muted' }, `L'app n'arrive pas à lire ses données (${e.message}). Ferme-la complètement et rouvre-la, sans la désinstaller.`));
  }
  serviceWorker().catch((e) => log('error', 'sw', e));
})();
