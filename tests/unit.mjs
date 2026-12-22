// node tests/unit.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
globalThis.self = globalThis; globalThis.APP_VERSION = 'test';
globalThis.addEventListener ||= () => {}; globalThis.document = { hidden: false };
const x = await import('../js/stats.js');
const st = await import('../js/store.js');
const { niceTicks } = await import('../js/chart.js');
const kg = { id: 'k', name: 'Poids', unit: 'kg', kind: 'number', better: 'up' }, r = { id: 'r', name: 'Reps', unit: 'reps', kind: 'number', better: 'up' };
const vol = { id: 'v', name: 'Volume', unit: 'kg', kind: 'calc', op: 'mul', a: 'k', b: 'r', better: 'up' };
const km = { id: 'd', name: 'Distance', unit: 'km', kind: 'number', better: 'up' }, t = { id: 't', name: 'Temps', unit: '', kind: 'duration', better: 'none' };
const pace = { id: 'p', name: 'Allure', unit: '/km', kind: 'calc', op: 'div', a: 't', b: 'd', better: 'down' }, speed = { ...pace, id: 's', unit: 'km/h', a: 'd', b: 't', better: 'up' };
const M = [kg, r, vol], R = [km, t, pace, speed];
const e = { id: '1', at: 1, sets: [{ k: 80, r: 8 }, { k: 85, r: 5 }] };
assert.equal(x.entryValue(e, kg, M), 85); assert.equal(x.entryValue(e, vol, M, 'total'), 1065); assert.equal(x.entryValue(e, vol, M), 640);
const run = { id: 'a', at: 1, sets: [{ d: 10, t: 3000 }] };
assert.equal(x.fmt(x.entryValue(run, pace, R), pace, R), '5:00 /km'); assert.equal(x.fmt(x.entryValue(run, speed, R), speed, R), '12 km/h');
const split = { id: 'b', at: 2, sets: [{ d: 1, t: 300 }, { d: 3, t: 720 }] };
assert.equal(x.entryValue(split, pace, R, 'mean'), 255); assert.equal(x.entryValue(split, pace, R), 240);
assert.deepEqual(x.newRecords(split, [run], R).map((f) => f.id), ['p', 's']); assert.deepEqual(x.newRecords(run, [], R), []);
assert.equal(x.entryValue({ sets: [{ d: 0, t: 5 }] }, pace, R), null);
assert.equal(x.parseNum('82,5'), 82.5); assert.equal(x.parseNum('1.2.3'), null); assert.equal(x.parseNum('abc'), null);
assert.equal(x.dur(3661), '1:01:01'); assert.equal(x.dur(59.7), '1:00');
assert.equal(x.summary(e, { fields: M }), '2 séries, max 85 kg');
for (const [a, b] of [[80, 85], [0, 0], [5, 5], [0.1, 0.35], [240, 300], [1000, 125000]]) { const k = niceTicks(a, b); assert(k[0] <= a && k.at(-1) >= b && k.length < 9, `${a} ${b} ${k}`); }
const now = new Date(2026, 9, 26, 12).getTime(); // semaine du changement d'heure
assert.equal(x.weeks([{ at: new Date(2026, 9, 25, 23, 30).getTime() }, { at: now }], 2, now).map((w) => w.n).join(), '1,1');
const d = st.normalize({ nodes: [{ id: 'a', type: 'cat', parent: 'b', name: 'A' }, { id: 'b', type: 'cat', parent: 'a', name: 'B' }, { id: 'x', type: 'exo', parent: 'zzz', name: '<img src=x>', fields: [kg] }], entries: [{ id: '1', exo: 'x', at: 5, sets: [{ k: 'NaN', r: 2 }] }, { id: '2', exo: 'nope', at: 5 }] });
assert(!(d.nodes.get('a').parent && d.nodes.get('b').parent)); assert.equal(d.nodes.get('x').parent, null); assert.equal(d.entries.size, 1); assert.deepEqual(d.entries.get('1').sets, [{ r: 2 }]);
assert.throws(() => st.normalize({ foo: 1 }));
const vit = { id: 'w', name: 'Vitesse', unit: 'km/h', kind: 'number', better: 'up', auto: { op: 'div', a: 'd', b: 't' } }, C = [t, km, vit];
assert.equal(x.entryValue({ sets: [{ d: 10, t: 3000 }] }, vit, C), 12); assert.equal(x.entryValue({ sets: [{ d: 10, t: 3000, w: 11 }] }, vit, C), 11); assert.equal(x.entryValue({ sets: [{ d: 10 }] }, vit, C), null);
const n2 = st.normalize({ nodes: [{ id: 'x', type: 'exo', name: 'X', fields: C }], entries: [{ id: '1', exo: 'x', at: 5, seance: 's' }, { id: '2', exo: 'x', at: 5, seance: 'non' }], seances: [{ id: 's', at: 1, exos: ['x', 'x'] }] });
assert.equal(n2.entries.get('1').seance, 's'); assert.equal(n2.entries.get('2').seance, null); assert.deepEqual(n2.seances.get('s').exos, ['x']); assert.deepEqual(n2.nodes.get('x').fields[2].auto, vit.auto);
const files = [...readFileSync('sw.js', 'utf8').match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
for (const f of files) assert(existsSync(f), 'sw.js liste un fichier absent : ' + f);
for (const f of ['db', 'store', 'stats', 'ui', 'forms', 'chart', 'log', 'app', 'presets', 'seances']) assert(files.includes(`js/${f}.js`));
console.log('unit OK');
process.exit(0); // BroadcastChannel garde node ouvert
