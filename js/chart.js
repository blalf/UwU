import { h } from './ui.js';
const date = (t, o = { day: 'numeric', month: 'short' }) => new Date(t).toLocaleDateString('fr-FR', o);

export function niceTicks(lo, hi, steps) {
  if (lo === hi) { const p = Math.abs(lo) * 0.1 || 1; lo -= p; hi += p; }
  const raw = (hi - lo) / 3;
  let step;
  if (steps) step = steps.find((s) => s >= raw) || Math.ceil(raw / 3600) * 3600;
  else { const m = 10 ** Math.floor(Math.log10(raw)); step = [1, 2, 2.5, 5, 10].find((k) => k * m >= raw - 1e-12) * m; }
  const out = [];
  for (let i = Math.floor(lo / step + 1e-9); ; i++) { out.push(+(i * step).toFixed(6)); if (i * step >= hi - 1e-9) return out; }
}
const TIME = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600];

// pts : [{x: timestamp, y, id}] triés par date
export function lineChart(pts, { format, isTime, label, onpick }) {
  const W = 360, H = 190, L = 6, R = 12, T = 14, B = 24;
  const ys = pts.map((p) => p.y);
  let ticks = niceTicks(Math.min(...ys), Math.max(...ys), isTime ? TIME : null);
  if (Math.min(...ys) >= 0) ticks = ticks.filter((t) => t >= 0);
  const y0 = ticks[0], y1 = ticks.at(-1);
  const x0 = pts[0].x, x1 = pts.at(-1).x, gutter = Math.max(...ticks.map((t) => format(t).length)) * 6.2 + 8;
  const X = (x) => (x1 === x0 ? (L + gutter + W - R) / 2 : L + gutter + ((x - x0) / (x1 - x0)) * (W - R - L - gutter));
  const Y = (y) => H - B - ((y - y0) / (y1 - y0)) * (H - T - B);
  const cross = h('line', { y1: T, y2: H - B, class: 'cross' });
  const dot = h('circle', { r: 5, class: 'dot' });
  const read = h('p', { class: 'chart-read', 'aria-live': 'polite' });
  const show = (p) => {
    cross.setAttribute('x1', X(p.x)); cross.setAttribute('x2', X(p.x));
    dot.setAttribute('cx', X(p.x)); dot.setAttribute('cy', Y(p.y));
    read.replaceChildren(h('strong', {}, format(p.y)), ' ', date(p.x, { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }));
  };
  let i = pts.length - 1;
  const svg = h('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', tabindex: 0, 'aria-label': `${label}, ${pts.length} points. Les valeurs sont listées dans l'historique.` },
    ticks.map((t) => [h('line', { x1: L + gutter, x2: W - R, y1: Y(t), y2: Y(t), class: 'grid' }), h('text', { x: L + gutter - 6, y: Y(t) + 4, 'text-anchor': 'end' }, format(t))]),
    x1 === x0 ? h('text', { x: X(x0), y: H - 6, 'text-anchor': 'middle' }, date(x0))
      : [h('text', { x: L + gutter, y: H - 6 }, date(x0)), h('text', { x: W - R, y: H - 6, 'text-anchor': 'end' }, date(x1))],
    cross,
    h('path', { d: pts.map((p, k) => `${k ? 'L' : 'M'}${X(p.x).toFixed(1)} ${Y(p.y).toFixed(1)}`).join(''), class: 'line' }),
    pts.length <= 20 && pts.map((p) => h('circle', { cx: X(p.x), cy: Y(p.y), r: 3, class: 'pt' })),
    dot);
  const at = (ev) => {
    const r = svg.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * W;
    i = pts.reduce((b, p, k) => (Math.abs(X(p.x) - x) < Math.abs(X(pts[b].x) - x) ? k : b), 0);
    show(pts[i]);
  };
  svg.addEventListener('pointerdown', at); svg.addEventListener('pointermove', at);
  svg.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { i = Math.min(pts.length - 1, Math.max(0, i + d)); show(pts[i]); e.preventDefault(); }
  });
  show(pts[i]);
  return h('div', {}, read, svg);
}

export function weekBars(ws) {
  return h('div', { class: 'weeks', role: 'img', 'aria-label': 'Jours actifs par semaine : ' + ws.map((w) => `${date(w.start)} ${w.n}`).join(', ') },
    ws.map((w, i) => h('div', {}, h('b', {}, w.n || ''), h('i', { style: `height:${w.n ? (w.n / 7) * 72 : 2}px`, class: w.n ? '' : 'zero' }),
      h('small', {}, i === ws.length - 1 ? 'cette sem.' : i % 3 === 0 && i < ws.length - 2 ? date(w.start, { day: 'numeric', month: 'numeric' }) : ''))));
}
