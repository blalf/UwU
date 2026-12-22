// Une séance = une liste d'exos faits ensemble. Affichage : une ligne par exo, ses séries à la suite.
import * as st from './store.js';
import { S, node, children, uid, colorOf } from './store.js';
import { h, icon, iconBtn, btn, sheet, toast, guard } from './ui.js';
import { entryForm, sortSheet, plural } from './forms.js';
import * as x from './stats.js';
const rerender = () => self.dispatchEvent(new Event('uwu:render'));
const date = (t) => { const s = new Date(t).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }); return s[0].toUpperCase() + s.slice(1); };
const exosOf = (s) => s.exos.map(node).filter((n) => n?.type === 'exo');

/* Créer (sans id) ou modifier une séance. `from` : séance à refaire. */
export function seanceForm({ id, from } = {}) {
  const live = !id && st.openSeance();
  if (live) { location.hash = `#/s/${live.id}`; return toast(`Termine d'abord « ${live.name} ».`); }
  const old = id && S.seances.get(id), src = old || from;
  const s = { id: old?.id || uid(), name: src?.name || '', at: old?.at || Date.now(), end: old?.end || null, exos: src ? exosOf(src).map((n) => n.id) : [] };
  const past = [...new Map(st.seances().reverse().map((p) => [p.name, p])).values()].reverse().slice(0, 8);
  return sheet(old ? 'Modifier la séance' : 'Nouvelle séance', (api) => {
    const name = h('input', { value: s.name, maxlength: 80, autocomplete: 'off', placeholder: 'Séance', oninput: (e) => (s.name = e.target.value) });
    const list = h('div', { class: 'picks' }), go = btn('', null, 'main');
    const count = () => (go.textContent = old ? 'Enregistrer' : s.exos.length ? `Commencer avec ${plural(s.exos.length, 'exo')}` : 'Commencer sans exo');
    const draw = () => {
      const group = (parent, title) => {
        const exos = children(parent, 'exo');
        return [exos.length > 0 && [title && h('h3', {}, title), ...exos.map((n) => h('label', { class: 'pick' }, h('span', {}, n.name),
          h('input', { type: 'checkbox', checked: s.exos.includes(n.id), onchange: (e) => { s.exos = e.target.checked ? [...s.exos, n.id] : s.exos.filter((i) => i !== n.id); count(); } })))],
          children(parent, 'cat').map((c) => group(c.id, title ? `${title} / ${c.name}` : c.name))];
      };
      list.replaceChildren(...group(null, '').flat(9).filter(Boolean)); count();
    };
    draw();
    go.addEventListener('click', guard(async () => {
      s.name = s.name.trim() || 'Séance';
      if (!old) s.at = Date.now();
      await st.saveSeance(s); await api.close();
      if (old) rerender(); else location.hash = `#/s/${s.id}`;
    }));
    return [
      !old && past.length > 0 && h('div', { class: 'field' }, h('span', {}, 'Refaire'), h('div', { class: 'chips' }, past.map((p) =>
        h('button', { type: 'button', class: 'chip', onclick: () => { s.name = name.value = p.name; s.exos = exosOf(p).map((n) => n.id); draw(); } }, p.name)))),
      h('label', { class: 'field' }, h('span', {}, 'Nom'), name),
      h('div', { class: 'field' }, h('span', {}, 'Exos'), list),
      h('div', { class: 'actions sticky' }, go)];
  }, { cls: 'tall' });
}

const cells = (sets, exo, cls = '') => (sets.length ? sets.map((s) => h('td', { class: cls }, x.parts(s, exo).sort((a, b) => b.main - a.main).map((p) => h('span', { class: p.main ? 'main-v' : '' }, h('b', {}, p.v), p.u && ` ${p.u}`)))) : [h('td', { class: cls }, h('span', {}, 'Fait'))]);
export function seancePage(id, header) {
  const s = S.seances.get(id);
  if (!s) return [header('Introuvable', { up: '#/seances' }), h('p', { class: 'muted' }, 'Cette séance n\'existe plus.')];
  const exos = exosOf(s), mine = st.seanceEntries(id);
  let ghosts = false;
  const rows = exos.flatMap((n) => {
    const done = mine.filter((e) => e.exo === n.id);
    const row = (e) => {
      const last = !e && st.entriesOf(n.id).find((o) => o.seance !== id && o.at < (s.end || Infinity));
      if (last) ghosts = true;
      return h('tr', { 'data-c': colorOf(n), class: e ? 'done' : '' },
        h('th', { scope: 'row' }, h('button', { type: 'button', 'aria-label': `${n.name}, ${e ? 'modifier' : 'noter'}`, onclick: () => entryForm(n.id, n.multi && !s.end ? null : e?.id, id) }, h('i', {}, icon(e ? 'check' : 'plus')), h('span', {}, n.name))),
        ...(e ? cells(e.sets, n) : last ? cells(last.sets, n, 'ghost') : [h('td', { class: 'ghost never' }, h('span', {}, 'Jamais fait'))]));
    };
    return done.length ? done.map(row) : [row()];
  });
  const cols = Math.max(0, ...rows.map((r) => r.children.length));
  rows.forEach((r) => {
    const never = r.querySelector('.never');
    if (never) never.colSpan = cols - 1; // sinon ce texte élargit la première série
    r.append(h('td', { class: 'fill', colspan: never ? 1 : cols - r.children.length + 1 }));
  }); // absorbe la largeur restante
  return [
    header(s.name, { up: '#/seances', actions: [iconBtn('edit', 'Gérer cette séance', () => menu(s))] }),
    h('p', { class: 'muted' }, date(s.at) + (s.end ? '' : ', en cours')),
    rows.length > 0 ? h('section', {}, h('div', { class: 'grid-t', tabindex: 0, role: 'region', 'aria-label': 'Stats par exo' }, h('table', {}, h('tbody', {}, rows))),
      ghosts && h('p', { class: 'muted legend' }, 'En gris : la dernière fois.'))
      : h('p', { class: 'muted empty-s' }, 'Aucun exo dans cette séance.'),
    h('section', { class: 'stack' }, btn('Ajouter ou retirer des exos', () => seanceForm({ id }), 'plain wide'),
      s.end ? btn('Refaire cette séance', () => seanceForm({ from: s }), 'main wide')
        : btn('Terminer la séance', guard(async () => { await st.saveSeance({ ...s, end: Date.now() }); rerender(); toast('Séance terminée.'); }), 'main wide')),
  ];
}
function menu(s) {
  const del = (withStats) => guard(async () => {
    const undo = await st.removeSeance(s.id, withStats);
    location.replace('#/seances');
    toast(`« ${s.name} » supprimée.`, { label: 'Annuler', run: guard(async () => { await undo(); rerender(); }) });
  });
  const item = (title, sub, run, cls = '') => (api) => h('button', { type: 'button', class: 'choice ' + cls, onclick: async () => { await api.close(); run(); } }, h('strong', {}, title), sub && h('span', {}, sub));
  sheet(s.name, (api) => [
    item('Modifier', 'Nom et exos', () => seanceForm({ id: s.id })),
    s.exos.length > 1 && item('Changer l\'ordre', '', () => sortSheet(exosOf(s), (exos) => st.saveSeance({ ...S.seances.get(s.id), exos }))),
    s.end && item('Rouvrir', 'Pour la continuer', guard(async () => {
      if (st.openSeance()) return toast('Une autre séance est en cours.');
      await st.saveSeance({ ...S.seances.get(s.id), end: null }); rerender();
    })),
    item('Supprimer la séance', 'Les stats restent dans l\'historique des exos', del(false), 'danger-t'),
    st.seanceEntries(s.id).length > 0 && item('Supprimer la séance et ses stats', '', del(true), 'danger-t'),
  ].filter(Boolean).map((f) => f(api)));
}
export function seancesPage(header) {
  const all = st.seances(), live = st.openSeance();
  const row = (s) => { const exos = exosOf(s); return h('li', {}, h('a', { class: 'entry', href: `#/s/${s.id}` }, h('span', { class: 'txt' }, h('strong', {}, s.name), h('small', {}, `${date(s.at)}${s.end ? '' : ', en cours'}`), h('small', {}, exos.map((n) => n.name).join(', ') || 'Aucun exo')))); };
  return [header('Séances'),
    live ? h('a', { class: 'live', href: `#/s/${live.id}` }, h('span', {}, h('strong', {}, live.name), h('small', {}, 'Séance en cours')), icon('next')) : btn('Nouvelle séance', () => seanceForm(), 'main wide'),
    h('section', {}, all.length ? h('ul', { class: 'list entries' }, all.filter((s) => s !== live).map(row)) : h('p', { class: 'muted' }, 'Une séance regroupe les exos que tu fais ensemble, avec une ligne par exo. Tu pourras la refaire en repartant de tes derniers chiffres.'))];
}
