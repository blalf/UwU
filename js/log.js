// Journal technique local (jamais envoyé). Écriture groupée pour ne pas ralentir l'app.
import * as db from './db.js';
const MAX = 3000;
let queue = [], timer;
export function log(level, event, data) {
  const line = { t: Date.now(), v: self.APP_VERSION, level, event };
  if (data !== undefined) {
    line.data = data instanceof Error ? { message: data.message, stack: data.stack } : data;
  }
  (level === 'error' ? console.error : console.debug)('[uwu]', event, line.data ?? '');
  queue.push(line);
  if (level === 'error') flush(); else timer ||= setTimeout(flush, 1500);
}
export async function flush() {
  clearTimeout(timer); timer = null;
  const batch = queue; queue = [];
  if (!batch.length) return;
  try { await db.write(batch.map((put) => ({ store: 'logs', put }))); } catch (e) { console.error('logs', e); }
}
export async function trim() {
  const rows = await db.all('logs');
  if (rows.length > MAX) await db.write(rows.slice(0, rows.length - MAX).map((r) => ({ store: 'logs', del: r.n })));
}
export async function text() {
  await flush();
  return (await db.all('logs')).map((l) =>
    `${new Date(l.t).toISOString()} v${l.v} ${l.level.toUpperCase()} ${l.event}${l.data === undefined ? '' : ' ' + JSON.stringify(l.data)}`).join('\n');
}
self.addEventListener('error', (e) => log('error', 'window.error', { message: e.message, src: `${e.filename}:${e.lineno}`, stack: e.error?.stack }));
self.addEventListener('unhandledrejection', (e) => log('error', 'promise', { message: String(e.reason?.message || e.reason), stack: e.reason?.stack }));
self.addEventListener('visibilitychange', () => document.hidden && flush());
