import * as st from './store.js';
import { S, node, children, uid, COLORS, colorOf } from './store.js';
import { h, icon, iconBtn, btn, disc, sheet, seg, toast, guard, confirmSheet } from './ui.js';
import * as x from './stats.js';

const label = (text, ...ctl) => h('label', { class: 'field' }, h('span', {}, text), ...ctl);
export const plural = (n, s, p = s + 's') => `${n} ${n > 1 ? p : s}`;

/* ---------- emojis ---------- */
let emojis;
const loadEmojis = async () => (emojis ||= await (await fetch('data/emojis.json')).json());
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export async function pickEmoji(onpick) {
  const groups = await loadEmojis();
  sheet('Choisir un emoji', (api) => {
    const grid = h('div', { class: 'emojis' });
    const fill = (items) => grid.replaceChildren(...(items.length ? items.map(([e, t]) => h('button', { type: 'button', 'aria-label': t, onclick: () => { onpick(e); api.close(); } }, e)) : [h('p', { class: 'muted' }, 'Aucun emoji pour ce mot.')]));
    const used = [...new Set([...S.nodes.values()].map((n) => n.emoji).filter(Boolean))].map((e) => [e, 'déjà utilisé']);
    const tabs = [...(used.length ? [{ name: 'Déjà utilisés', items: used }] : []), ...groups];
    const bar = h('div', { class: 'chips scroll' });
    const go = (i) => { bar.replaceChildren(...tabs.map((g, k) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(k === i), onclick: () => go(k) }, g.name))); fill(tabs[i].items); grid.scrollTop = 0; };
    go(used.length ? 1 : 0);
    return [h('input', { type: 'search', placeholder: 'Chercher : course, vélo, bras', 'aria-label': 'Chercher un emoji', oninput: (e) => {
      const q = plain(e.target.value.trim());
      bar.hidden = !!q;
      if (!q) return go(used.length ? 1 : 0);
      const seen = new Set();
      fill(groups.flatMap((g) => g.items).filter(([c, t]) => q.split(/\s+/).every((w) => t.includes(w)) && !seen.has(c) && seen.add(c)).slice(0, 200));
    } }), bar, grid,
    btn('Sans emoji', () => { onpick(''); api.close(); }, 'plain')];
  }, { cls: 'tall' });
}

/* ---------- catégorie et exo ---------- */
function parentSelect(n, onchange) {
  const banned = new Set(node(n.id) ? st.subtree(n.id).map((c) => c.id) : []);
  const opts = [];
  const walk = (p, pre) => children(p, 'cat').forEach((c) => { if (banned.has(c.id)) return; opts.push([c.id, pre + c.name]); walk(c.id, pre + c.name + ' / '); });
  walk(null, '');
  return h('select', { onchange: (e) => onchange(e.target.value || null) },
    h('option', { value: '' }, 'Nulle part (accueil)'), opts.map(([v, t]) => h('option', { value: v, selected: v === n.parent }, t)));
}

export function chooseNew(parent) {
  const pick = (type) => async (api) => { await api.close(); nodeForm({ type, parent }); };
  sheet('Ajouter', (api) => [
    h('button', { type: 'button', class: 'choice', onclick: () => pick('exo')(api) }, h('strong', {}, 'Exo'), h('span', {}, 'Un truc précis dont tu enregistres les stats')),
    h('button', { type: 'button', class: 'choice', onclick: () => pick('cat')(api) }, h('strong', {}, parent ? 'Sous-catégorie' : 'Catégorie'), h('span', {}, 'Pour ranger des exos ou d\'autres catégories')),
  ]);
}

export function nodeForm({ type, parent = null, id }) {
  const old = id && node(id);
  const n = old ? structuredClone(old) : { id: uid(), type, parent, name: '', emoji: '', color: parent ? null : COLORS[children(null).length % COLORS.length], order: 0, created: Date.now(), ...(type === 'exo' ? fromTemplate(parent) : {}) };
  const isExo = n.type === 'exo';
  const title = old ? (isExo ? 'Modifier l\'exo' : 'Modifier la catégorie') : isExo ? 'Nouvel exo' : parent ? 'Nouvelle sous-catégorie' : 'Nouvelle catégorie';
  return sheet(title, (api) => {
    const face = h('button', { type: 'button', class: 'face', 'aria-label': 'Choisir un emoji', onclick: guard(() => pickEmoji((e) => { n.emoji = e; paint(); })) });
    const paint = () => face.replaceChildren(disc(n, n.color || colorOf(node(n.parent)), 'big'), h('span', {}, n.emoji ? 'Changer' : 'Emoji'));
    const name = h('input', { value: n.name, maxlength: 80, autocomplete: 'off', autofocus: !old, enterkeyhint: 'done', oninput: (e) => { n.name = e.target.value; if (!n.emoji) paint(); name.removeAttribute('aria-invalid'); } });
    const colors = h('div', { class: 'colors', role: 'group', 'aria-label': 'Couleur' });
    const paintColors = () => colors.replaceChildren(...[...(n.parent ? [null] : []), ...COLORS].map((c) =>
      h('button', { type: 'button', 'data-c': c || colorOf(node(n.parent)), class: c ? '' : 'inherit', 'aria-pressed': String(n.color === c), 'aria-label': c || 'Comme la catégorie parente', onclick: () => { n.color = c; paintColors(); paint(); } }, c ? '' : 'auto')));
    paint(); paintColors();
    const save = guard(async () => {
      n.name = n.name.trim();
      if (!n.name) { name.setAttribute('aria-invalid', 'true'); name.focus(); toast('Il manque un nom.'); return; }
      if (isExo) { const err = finishFields(n); if (err) return toast(err); }
      await st.saveNode(n);
      await api.close();
      if (!old) location.hash = `#/${isExo ? 'e' : 'c'}/${n.id}`; else self.dispatchEvent(new Event('uwu:render'));
    });
    return [
      h('div', { class: 'ident' }, face, label('Nom', name)),
      h('div', { class: 'field' }, h('span', {}, 'Couleur'), colors),
      isExo && fieldsEditor(n, !!old),
      (old || st.S.nodes.size > 0) && label('Rangé dans', parentSelect(n, (p) => { n.parent = p; if (!p && !n.color) n.color = 'gris'; paint(); paintColors(); })),
      h('div', { class: 'actions sticky' }, btn(old ? 'Enregistrer' : 'Créer', save, 'main')),
    ];
  }, { cls: isExo ? 'tall' : '' });
}

/* ---------- mesures d'un exo ---------- */
function copyFields(fields) {
  const map = new Map(fields.map((f) => [f.id, uid()])), ref = (r) => ({ a: map.get(r.a) || '', b: map.get(r.b) || '' });
  return fields.map((f) => ({ ...f, id: map.get(f.id), base: undefined, ...(f.kind === 'calc' ? ref(f) : {}), ...(f.auto ? { auto: { ...f.auto, ...ref(f.auto) } } : {}) }));
}
function fromTemplate(parent) { // un exo créé dans Musculation part avec Reps et Poids
  const tpl = st.path(parent).reverse().find((c) => c.tpl)?.tpl;
  return tpl ? { multi: tpl.multi, fields: copyFields(tpl.fields) } : { multi: false, fields: [newField()] };
}
const newField = () => ({ id: uid(), name: '', unit: '', kind: 'number', better: 'up', step: 1 });
function finishFields(n) {
  n.fields = n.fields.filter((f) => f.name.trim() || f.unit.trim() || f.kind === 'calc');
  for (const f of n.fields) {
    f.name = f.name.trim() || f.unit.trim(); f.unit = f.unit.trim();
    if (f.kind === 'calc') {
      const ok = (i) => n.fields.some((o) => o.id === i && o.kind !== 'calc');
      if (!f.name) return 'Donne un nom à ta mesure calculée.';
      if (!ok(f.a) || !ok(f.b)) return `« ${f.name} » : choisis les deux mesures à combiner.`;
    }
  }
}
function fieldsEditor(n, exists) {
  const used = new Set(exists ? st.entriesOf(n.id).flatMap((e) => e.sets.flatMap((s) => Object.keys(s))) : []);
  const list = h('div', { class: 'measures' });
  const draw = () => {
    const raw = n.fields.filter((f) => f.kind !== 'calc');
    const sel = (f, k) => h('select', { 'aria-label': k === 'a' ? 'Première mesure' : 'Deuxième mesure', onchange: (e) => (f[k] = e.target.value) },
      h('option', { value: '' }, 'Choisir'), raw.map((o) => h('option', { value: o.id, selected: o.id === f[k] }, o.name || o.unit || 'Sans nom')));
    const known = new Map();
    for (const e of S.nodes.values()) if (e.type === 'exo') e.fields.forEach((f) => f.kind !== 'calc' && known.set(`${f.name}|${f.unit}|${f.kind}`, f));
    n.fields.forEach((f) => known.delete(`${f.name}|${f.unit}|${f.kind}`));
    list.replaceChildren(
      ...n.fields.map((f) => h('div', { class: 'measure' },
        h('div', { class: 'row' },
          h('input', { value: f.name, placeholder: f.kind === 'calc' ? 'Nom du calcul' : 'Nom de la mesure', 'aria-label': 'Nom de la mesure', maxlength: 60, autocomplete: 'off', oninput: (e) => { f.name = e.target.value; list.querySelectorAll(`option[value="${CSS.escape(f.id)}"]`).forEach((o) => (o.textContent = f.name || f.unit || 'Sans nom')); } }),
          h('input', { value: f.unit, class: 'unit', placeholder: 'Unité', 'aria-label': 'Unité', maxlength: 20, autocomplete: 'off', autocapitalize: 'off', oninput: (e) => (f.unit = e.target.value) }),
          !f.base && iconBtn('trash', 'Retirer cette mesure', async () => {
            if ((used.has(f.id) || (exists && f.name)) && !(await confirmSheet(`Retirer le champ « ${f.name} » ?`, 'Il disparaît de l\'exo et de tout son historique. Pour effacer un jour, utilise plutôt la corbeille à côté de ce jour.', 'Retirer'))) return;
            n.fields = n.fields.filter((o) => o !== f); draw();
          })),
        f.kind === 'calc' && h('div', { class: 'row calc' }, sel(f, 'a'), seg([['mul', '×'], ['div', '÷']], f.op, (v) => (f.op = v), 'Opération'), sel(f, 'b')),
        f.kind !== 'calc' && !f.base && !used.has(f.id) && seg([['number', 'Nombre'], ['duration', 'Durée']], f.kind, (v) => { f.kind = v; delete f.auto; draw(); }, 'Type'),
        f.kind === 'number' && h('label', { class: 'row opt' }, h('span', {}, 'Pas des boutons + et −'),
          h('input', { class: 'unit', inputmode: 'decimal', value: x.num(f.step), onchange: (e) => { const v = x.parseNum(e.target.value); if (v > 0) f.step = v; e.target.value = x.num(f.step); } })))),
      known.size > 0 && h('div', { class: 'chips' }, h('span', { class: 'muted' }, 'Déjà utilisées :'), [...known.values()].slice(0, 10).map((f) =>
        h('button', { type: 'button', class: 'chip', onclick: () => { n.fields = n.fields.filter((o) => o.kind === 'calc' || o.name.trim() || o.unit.trim()); n.fields.push({ ...f, id: uid(), auto: undefined, main: undefined, base: undefined }); draw(); } }, f.name + (f.unit && f.unit !== f.name ? ` (${f.unit})` : '')))) || '',
      h('div', { class: 'row' },
        btn('+ Mesure', () => { n.fields.push(newField()); draw(); list.querySelectorAll('.measure')[n.fields.length - 1].querySelector('input').focus(); }, 'plain'),
      ),
    );
  };
  draw();
  const others = [...S.nodes.values()].filter((o) => o.type === 'exo' && o.id !== n.id && o.fields.length);
  const multi = h('input', { type: 'checkbox', checked: n.multi, onchange: (e) => (n.multi = e.target.checked) });
  return h('div', { class: 'field' },
    h('span', {}, 'Ce que tu mesures'),
    !exists && others.length > 0 && h('select', { 'aria-label': 'Copier les mesures d\'un autre exo', onchange: (e) => {
      const o = node(e.target.value); if (!o) return;
      n.fields = copyFields(o.fields);
      n.multi = multi.checked = o.multi; draw();
    } }, h('option', { value: '' }, 'Copier les mesures d\'un autre exo'), others.map((o) => h('option', { value: o.id }, st.path(o.id).map((p) => p.name).join(' / ')))),
    list,
    h('label', { class: 'switch' }, h('span', {}, 'Plusieurs séries'), multi));
}

/* ---------- noter des stats ---------- */
const split = (v, f) => { v = Math.round(v); const h = f.short ? 0 : Math.floor(v / 3600); return [h, Math.floor((v - h * 3600) / 60), v % 60]; };
const toRaw = (v, f) => (v == null ? '' : f.kind === 'duration' ? split(v, f).map((n) => String(n || '')) : x.num(v).replace(/[\s\u202f\u00a0]/g, ''));
function fromRaw(r, f) { // undefined = vide, null = invalide
  if (f.kind === 'duration') {
    if (!Array.isArray(r) || r.every((p) => !p)) return undefined;
    const p = r.map((v) => (v ? x.parseNum(v) : 0));
    return p.some((v) => v === null || v < 0) ? null : p[0] * 3600 + p[1] * 60 + p[2];
  }
  return !r ? undefined : x.parseNum(r);
}
const localISO = (t) => { const d = new Date(t); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export function entryForm(exoId, entryId, seanceId) {
  const exo = node(exoId), fields = x.inputs(exo), live = st.openSeance();
  // Avec entryId on rouvre un jour déjà noté, sans on en crée un nouveau.
  const old = entryId ? S.entries.get(entryId) : null, key = st.draftKey(exoId, entryId), draft = st.draftOf(exoId, entryId);
  const into = old ? old.seance : seanceId || live?.id || null, group = into && S.seances.get(into);
  const startAt = group?.end ? group.at : null; // séance déjà finie : on date les stats de ce jour-là
  const last = st.entriesOf(exoId).find((e) => e.id !== entryId && (!old || e.at < old.at));
  const rawSet = (s) => Object.fromEntries(fields.map((f) => [f.id, toRaw(s[f.id], f)]));
  const f0 = old && !draft
    ? { at: old.at, note: old.note, seance: into, rows: old.sets.length ? old.sets.map(rawSet) : [{}] }
    : draft ? { ...structuredClone(draft), ...(into ? { seance: into } : {}) } : { at: startAt, seance: into, note: '', rows: [{}] }; // un nouveau jour part vide
  let saved = false, touched = !!draft, timer;
  const keep = () => st.setMeta(key, { ...structuredClone(f0), t: Date.now() });
  const touch = () => { touched = true; clearTimeout(timer); timer = setTimeout(() => !saved && keep().catch(() => {}), 250); };

  const form = sheet(exo.name, (api) => {
    api.el.dataset.c = colorOf(exo);
    const rows = h('div', { class: 'sets', oninput: () => autos.forEach((a) => a()) });
    let autos = [];
    const computed = (f, r) => x.setValue(Object.fromEntries(fields.filter((o) => o !== f).map((o) => [o.id, fromRaw(r[o.id], o) ?? undefined])), f, exo.fields);
    const input = (f, r, i) => {
      if (f.kind === 'duration') {
        if (!Array.isArray(r[f.id])) r[f.id] = ['', '', ''];
        const box = h('div', { class: 'num', role: 'group', 'aria-label': f.name }, h('span', {}, f.name + (f.unit ? ` (${f.unit})` : '')),
          h('div', { class: 'time' }, ['h', 'min', 's'].map((u, k) => !(f.short && !k) && h('label', {},
            h('input', { inputmode: 'numeric', value: r[f.id][k], placeholder: '0', 'aria-label': `${f.name}, ${u}`, 'data-f': f.id, maxlength: 4, onfocus: (e) => e.target.select(), oninput: (e) => { r[f.id][k] = e.target.value.trim(); e.target.removeAttribute('aria-invalid'); touch(); } }), u))));
        if (f.auto) autos.push(() => {
          const v = computed(f, r), p = v == null ? null : split(v, f);
          box.querySelectorAll('input').forEach((el, k) => (el.placeholder = p ? p[f.short ? k + 1 : k] : 0));
        });
        return box;
      }
      const inp = h('input', { inputmode: 'decimal', value: r[f.id] || '', placeholder: '', 'aria-label': f.name, 'data-f': f.id, autocomplete: 'off', onfocus: (e) => e.target.select(), oninput: (e) => { r[f.id] = e.target.value.trim(); inp.removeAttribute('aria-invalid'); touch(); } });
      if (f.auto) autos.push(() => { // affiche en gris la valeur calculée
        const v = computed(f, r);
        inp.placeholder = v == null ? 'auto' : toRaw(v, f);
      });
      const bump = (d) => () => { const v = x.parseNum(inp.value) ?? 0; inp.value = r[f.id] = toRaw(Math.max(0, +(v + d * (f.step || 1)).toFixed(4)), f); inp.removeAttribute('aria-invalid'); autos.forEach((a) => a()); touch(); };
      return h('div', { class: 'num' }, h('span', {}, f.name + (f.unit && f.unit.toLowerCase() !== f.name.toLowerCase() ? ` (${f.unit})` : '')),
        h('div', { class: 'step' }, iconBtn('minus', `Moins, ${f.name}`, bump(-1)), inp, iconBtn('plus', `Plus, ${f.name}`, bump(1))));
    };
    const draw = () => {
      autos = [];
      rows.replaceChildren(...f0.rows.map((r, i) => h('div', { class: 'set' },
        exo.multi && h('div', { class: 'set-h' }, h('strong', {}, `Série ${i + 1}`), f0.rows.length > 1 && iconBtn('close', `Retirer la série ${i + 1}`, () => { f0.rows.splice(i, 1); draw(); touch(); })),
        h('div', { class: 'nums' }, fields.map((f) => input(f, r, i))))));
      autos.forEach((a) => a());
    };
    draw();
    const when = h('input', { type: 'datetime-local', value: localISO(f0.at || Date.now()), 'aria-label': 'Date et heure', onchange: (e) => { f0.at = e.target.value ? new Date(e.target.value).getTime() : null; touch(); } });
    const save = guard(async () => {
      if (saved) return;
      const sets = []; let bad = null;
      f0.rows.forEach((r, i) => {
        const s = old?.sets[i] ? Object.fromEntries(Object.entries(old.sets[i]).filter(([k]) => !fields.some((f) => f.id === k))) : {};
        let any = false;
        for (const f of fields) {
          const v = fromRaw(r[f.id], f);
          if (v === null) { bad ||= rows.children[i].querySelector(`[data-f="${f.id}"]`); bad.setAttribute('aria-invalid', 'true'); } else if (v !== undefined) { s[f.id] = v; any = true; }
        }
        if (any) sets.push(s);
      });
      if (bad) { bad.focus(); return toast('Ce champ attend un nombre.'); }
      if (fields.length && !sets.length && !f0.note.trim()) return toast('Remplis au moins une mesure.');
      const e = { id: old?.id || uid(), exo: exoId, at: f0.at || Date.now(), sets, note: f0.note.trim(), seance: S.seances.has(f0.seance) ? f0.seance : null };
      saved = true; clearTimeout(timer);
      try { await st.saveEntry(e); } catch (err) { saved = false; throw err; }
      await st.setMeta(key, undefined);
      navigator.vibrate?.(25);
      await api.close();
      self.dispatchEvent(new Event('uwu:render'));
      toast('Enregistré.');
    });
    return [
      !old && last && fields.length > 0 && h('div', { class: 'last' },
        h('span', {}, `Dernière fois (${x.ago(last.at)}) : ${x.summary(last, exo)}`),
      ),
      draft && h('p', { class: 'muted' }, 'Saisie commencée, reprise là où tu en étais. ', h('button', { type: 'button', class: 'link', onclick: guard(async () => { touched = false; await api.close(); entryForm(exoId, entryId, seanceId); }) }, entryId ? 'Annuler ces changements' : 'Repartir de zéro')),
      fields.length ? rows : h('p', { class: 'muted' }, 'Cet exo n\'a pas de mesure, tu enregistres juste que tu l\'as fait.'),
      exo.multi && fields.length > 0 && btn('+ Série', () => { f0.rows.push(structuredClone(f0.rows.at(-1) || {})); draw(); touch(); rows.lastChild.scrollIntoView({ block: 'nearest' }); }, 'plain wide'),
      label('Note', h('textarea', { rows: 2, value: f0.note, maxlength: 2000, oninput: (e) => { f0.note = e.target.value; touch(); } })),
      label('Quand', when),
      S.seances.size > 0 && label('Séance', h('select', { onchange: (e) => { f0.seance = e.target.value || null; touch(); } }, h('option', { value: '' }, 'Aucune'),
        [...new Set([group, ...st.seances().slice(0, 30)].filter(Boolean))].map((s) => h('option', { value: s.id, selected: s.id === f0.seance }, `${s.name}, ${x.ago(s.at)}`)))),
      h('div', { class: 'actions sticky' }, entryId && btn('Supprimer', guard(async () => {
        saved = true; await api.close(); await deleteDay(old.id);
      }), 'plain danger-t'), btn('Enregistrer', save, 'main')),
    ];
  }, { cls: 'tall' });
  return form.done.then(async () => {
    clearTimeout(timer);
    if (!saved) {
      await st.setMeta(key, undefined);
      if (touched) toast('Rien n\'a été enregistré.', { label: 'Reprendre', run: guard(async () => { await keep(); entryForm(exoId, entryId, seanceId); }) });
    }
    self.dispatchEvent(new Event('uwu:render'));
  });
}

export const deleteDay = guard(async (id) => {
  const e = S.entries.get(id), undo = await st.removeEntry(id);
  await st.setMeta(st.draftKey(e.exo, id), undefined);
  self.dispatchEvent(new Event('uwu:render'));
  toast('Jour supprimé.', { label: 'Annuler', run: guard(async () => { await undo(); self.dispatchEvent(new Event('uwu:render')); }) });
});

/* ---------- menu d'une catégorie ou d'un exo ---------- */
export function nodeMenu(id) {
  const n = node(id);
  sheet(n.name, (api) => [
    h('button', { type: 'button', class: 'choice', onclick: async () => { await api.close(); nodeForm({ id }); } }, h('strong', {}, 'Modifier'), h('span', {}, n.type === 'exo' ? 'Nom, emoji, mesures, rangement' : 'Nom, emoji, couleur, rangement')),
    n.type === 'cat' && children(id).length > 1 && h('button', { type: 'button', class: 'choice', onclick: async () => { await api.close(); reorderSheet(id); } }, h('strong', {}, 'Changer l\'ordre')),
    st.isFixed(id) ? h('p', { class: 'muted' }, n.type === 'exo' ? 'Exo de base, il ne se supprime pas. Pour effacer un jour, utilise la corbeille à côté de ce jour.' : 'Catégorie de base, elle ne se supprime pas.')
      : h('button', { type: 'button', class: 'choice danger-t', onclick: guard(async () => {
        await api.close();
        const exos = st.subtree(id).filter((c) => c.type === 'exo' && c.id !== id).length, es = st.entriesUnder(id).length;
        const what = [exos && plural(exos, 'exo'), es && plural(es, 'jour noté', 'jours notés')].filter(Boolean).join(' et ');
        if (!(await confirmSheet(`Supprimer « ${n.name} » ?`, what ? `Ça supprime aussi ${what}.` : n.type === 'exo' ? 'L\'exo disparaît de l\'app.' : 'La catégorie disparaît de l\'app.', 'Supprimer'))) return;
        const undo = await st.removeNode(id);
        location.replace(n.parent ? `#/c/${n.parent}` : '#/');
        toast(`« ${n.name} » supprimé.`, { label: 'Annuler', run: guard(async () => { await undo(); self.dispatchEvent(new Event('uwu:render')); }) });
      }) }, h('strong', {}, n.type === 'exo' ? 'Supprimer l\'exo' : 'Supprimer la catégorie')),
  ]);
}
function sortable(items) {
    const ul = h('ul', { class: 'reorder' }, items.map((n) => {
      const li = h('li', { 'data-id': n.id }, disc(n, colorOf(n), 'small'), h('span', {}, n.name));
      const move = (d) => { const o = d < 0 ? li.previousElementSibling : li.nextElementSibling; if (o) d < 0 ? o.before(li) : o.after(li); };
      const grip = h('button', { type: 'button', class: 'ibtn grip', 'aria-label': `Déplacer ${n.name} (flèches haut et bas au clavier)` }, icon('sort'));
      grip.addEventListener('pointerdown', (e) => { grip.setPointerCapture(e.pointerId); li.classList.add('drag'); });
      grip.addEventListener('pointermove', (e) => {
        if (!grip.hasPointerCapture(e.pointerId)) return;
        const p = li.previousElementSibling, q = li.nextElementSibling, mid = (o) => { const r = o.getBoundingClientRect(); return r.top + r.height / 2; };
        const cap = () => grip.setPointerCapture(e.pointerId); // déplacer le nœud relâche la capture
        if (p && e.clientY < mid(p)) { q ? ul.insertBefore(p, q) : ul.append(p); cap(); } else if (q && e.clientY > mid(q)) { ul.insertBefore(q, li); cap(); }
      });
      const end = () => li.classList.remove('drag');
      grip.addEventListener('pointerup', end); grip.addEventListener('pointercancel', end);
      grip.addEventListener('keydown', (e) => { const d = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (d) { e.preventDefault(); move(d); grip.focus(); } });
      li.append(grip);
      return li;
    }));
    return ul;
}
export function reorderSheet(parent) {
  const lists = [];
  const list = (items, title) => {
    if (items.length < 2) return null;
    lists.push(sortable(items));
    return [title && h('h3', {}, title), lists.at(-1)];
  };
  sheet('Changer l\'ordre', (api) => [...(parent ? [list(children(parent, 'cat'), 'Catégories'), list(children(parent, 'exo'), 'Exos')] : [list(children(null))]),
    h('div', { class: 'actions sticky' }, btn('Enregistrer', guard(async () => {
      for (const ul of lists) await st.reorder([...ul.children].map((li) => li.dataset.id));
      await api.close(); self.dispatchEvent(new Event('uwu:render'));
    }), 'main'))].flat());
}
export function sortSheet(items, onsave) {
  const ul = sortable(items);
  sheet('Changer l\'ordre', (api) => [ul, h('div', { class: 'actions sticky' }, btn('Enregistrer', guard(async () => { await onsave([...ul.children].map((li) => li.dataset.id)); await api.close(); self.dispatchEvent(new Event('uwu:render')); }), 'main'))]);
}
