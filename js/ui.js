import { log } from './log.js';
// Tout le texte passe par des nœuds texte : aucune saisie n'est interprétée comme du HTML.
const SVG = new Set(['svg', 'path', 'g', 'line', 'circle', 'rect', 'text']);
export function h(tag, props = {}, ...kids) {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else if (k === 'checked' || k === 'selected' || k === 'disabled') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
const ICONS = {
  check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', close: 'M6 6l12 12M18 6L6 18',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', sort: 'M4 8h16M4 16h16', next: 'M9 5l7 7-7 7', trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.5M4 12h.5M4 18h.5',
  home: 'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10', journal: 'M5 6h14v14H5zM5 11h14M9 3v5M15 3v5', gear: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
};
export const icon = (n) => h('svg', { viewBox: '0 0 24 24', class: 'ico', 'aria-hidden': 'true' }, h('path', { d: ICONS[n] }));
export const iconBtn = (n, label, onclick, cls = '') => h('button', { type: 'button', class: 'ibtn ' + cls, 'aria-label': label, onclick }, icon(n));
export const btn = (label, onclick, cls = '') => h('button', { type: 'button', class: 'btn ' + cls, onclick }, label);
export const disc = (n, color, size = '') => h('span', { class: `disc ${size}`, 'data-c': color, 'aria-hidden': 'true' },
  h('span', {}, n.emoji || h('b', {}, [...n.name.trim()][0]?.toUpperCase() || '?')));

export function toast(msg, action) {
  const box = document.getElementById('toasts');
  const el = h('div', { class: 'toast' }, h('span', {}, msg),
    action && h('button', { type: 'button', onclick: () => { el.remove(); action.run(); } }, action.label));
  box.replaceChildren(el);
  if (box.showPopover) { box.popover = 'manual'; if (box.matches(':popover-open')) box.hidePopover(); box.showPopover(); } // passe au-dessus des feuilles
  if (!action?.sticky) setTimeout(() => el.remove(), action ? 8000 : 3500);
}
export function guard(fn) { // une action qui échoue doit se voir
  return async (...a) => {
    try { return await fn(...a); } catch (e) { log('error', 'action', e); toast(e?.name === 'QuotaExceededError' ? 'Plus de place sur le téléphone, rien n\'a été enregistré.' : `Pas enregistré : ${e.message}`); }
  };
}

/* ---------- feuilles (panneaux du bas), fermées par le bouton retour du tel ---------- */
const stack = [];
export const sheetOpen = () => stack.length > 0;
export function sheet(title, build, { cls = '' } = {}) {
  const before = document.activeElement;
  let closed;
  const done = new Promise((r) => (closed = r));
  const api = { done, close: () => { if (stack.at(-1) === api) history.back(); return done; } };
  const titleId = 'sheet-' + stack.length;
  const body = h('div', { class: 'sheet-body' });
  const el = h('dialog', { class: 'sheet ' + cls, 'aria-labelledby': titleId },
    h('header', {}, h('h2', { id: titleId }, title), iconBtn('close', 'Fermer', () => api.close())), body);
  el.addEventListener('cancel', (e) => { e.preventDefault(); api.close(); });
  // Sur Android le geste retour peut fermer le <dialog> directement : on resynchronise l'historique.
  el.addEventListener('close', () => { if (stack.includes(api)) api.close(); });
  el.addEventListener('click', (e) => { if (e.target === el) api.close(); });
  api.el = el;
  api._pop = () => { el.close(); el.remove(); before?.isConnected && before.focus({ preventScroll: true }); closed(); };
  const kids = build(api);
  body.append(...[kids].flat().filter(Boolean));
  document.body.append(el);
  el.showModal();
  el.querySelector('[autofocus]')?.focus();
  stack.push(api);
  history.pushState({ sheet: stack.length }, '');
  return api;
}
self.addEventListener('popstate', () => { if (stack.length) stack.pop()._pop(); });

export function confirmSheet(title, text, label) {
  return new Promise((ok) => {
    let yes = false;
    const s = sheet(title, (api) => [h('p', { class: 'muted' }, text),
      h('div', { class: 'actions' }, btn('Annuler', () => api.close()), btn(label, () => { yes = true; api.close(); }, 'danger'))]);
    s.done.then(() => ok(yes));
  });
}
export function seg(options, value, onchange, label) { // options : [[valeur, texte]]
  const el = h('div', { class: 'seg', role: 'group', 'aria-label': label });
  const draw = (v) => el.replaceChildren(...options.map(([k, t]) =>
    h('button', { type: 'button', 'aria-pressed': String(k === v), onclick: () => { draw(k); onchange(k); } }, t)));
  draw(value);
  return el;
}
export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
