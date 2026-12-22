// node tests/unit.mjs
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
globalThis.self = globalThis; globalThis.APP_VERSION = 'test';
globalThis.addEventListener ||= () => {}; globalThis.document = { hidden: false };
const x = await import('../js/stats.js');
const st = await import('../js/store.js');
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
assert.equal(x.entryValue({ sets: [{ d: 0, t: 5 }] }, pace, R), null);
assert.equal(x.parseNum('82,5'), 82.5); assert.equal(x.parseNum('1.2.3'), null); assert.equal(x.parseNum('abc'), null);
assert.equal(x.dur(3661), '1:01:01'); assert.equal(x.dur(59.7), '1:00');
assert.equal(x.summary(e, { fields: M }), '2 séries, max 85 kg');
const d = st.normalize({ nodes: [{ id: 'a', type: 'cat', parent: 'b', name: 'A' }, { id: 'b', type: 'cat', parent: 'a', name: 'B' }, { id: 'x', type: 'exo', parent: 'zzz', name: '<img src=x>', fields: [kg] }], entries: [{ id: '1', exo: 'x', at: 5, sets: [{ k: 'NaN', r: 2 }] }, { id: '2', exo: 'nope', at: 5 }] });
assert(!(d.nodes.get('a').parent && d.nodes.get('b').parent)); assert.equal(d.nodes.get('x').parent, null); assert.equal(d.entries.size, 1); assert.deepEqual(d.entries.get('1').sets, [{ r: 2 }]);
assert.throws(() => st.normalize({ foo: 1 }));
const vit = { id: 'w', name: 'Vitesse', unit: 'km/h', kind: 'number', better: 'up', auto: { op: 'div', a: 'd', b: 't' } }, C = [t, km, vit];
assert.equal(x.entryValue({ sets: [{ d: 10, t: 3000 }] }, vit, C), 12); assert.equal(x.entryValue({ sets: [{ d: 10, t: 3000, w: 11 }] }, vit, C), 11); assert.equal(x.entryValue({ sets: [{ d: 10 }] }, vit, C), null);
const mig = st.speedToPace({ nodes: [{ id: 'x', type: 'exo', fields: C }], entries: [{ id: '1', exo: 'x', sets: [{ d: 10, t: 3000 }, { w: 12 }] }] }), P = mig.nodes[0].fields;
assert.equal(x.fmt(x.setValue(mig.entries[0].sets[0], P[2], P), P[2], P), '5:00 min/km'); assert.equal(x.fmt(x.setValue(mig.entries[0].sets[1], P[2], P), P[2], P), '5:00 min/km');
const n2 = st.normalize({ nodes: [{ id: 'x', type: 'exo', name: 'X', fields: C }], entries: [{ id: '1', exo: 'x', at: 5, seance: 's' }, { id: '2', exo: 'x', at: 5, seance: 'non' }], seances: [{ id: 's', at: 1, exos: ['x', 'x'] }] });
assert.equal(n2.entries.get('1').seance, 's'); assert.equal(n2.entries.get('2').seance, null); assert.deepEqual(n2.seances.get('s').exos, ['x']); assert.deepEqual(n2.nodes.get('x').fields[2].auto, vit.auto);
assert.deepEqual(x.parts({ k: 40, r: 10 }, { fields: [r, { ...kg, main: true }] }).map((p) => [p.v, p.u, p.main]), [['10', 'reps', false], ['40', 'kg', true]]);
const T = 1e12, g = st.groupSets([{ id: 'm', type: 'exo', multi: true }, { id: 'c', type: 'exo' }], [
  { id: '2', exo: 'm', at: T + 6e5, sets: [{ r: 2 }], note: 'b' }, { id: '1', exo: 'm', at: T, sets: [{ r: 1 }], note: 'a' }, { id: '3', exo: 'm', at: T + 864e5, sets: [{ r: 3 }] },
  { id: '4', exo: 'm', at: T + 7e5, sets: [{ r: 4 }], seance: 's' }, { id: '5', exo: 'c', at: T, sets: [{}] }, { id: '6', exo: 'c', at: T + 1, sets: [{}] }]);
assert.deepEqual(g.map((e) => e.id).sort(), ['1', '3', '4', '5', '6']); assert.deepEqual(g.find((e) => e.id === '1').sets, [{ r: 1 }, { r: 2 }]); assert.equal(g.find((e) => e.id === '1').note, 'a\nb');
const files = [...readFileSync('sw.js', 'utf8').match(/FILES = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
for (const f of files) assert(existsSync(f), 'sw.js liste un fichier absent : ' + f);
for (const f of ['db', 'store', 'stats', 'ui', 'forms', 'log', 'app', 'presets', 'seances']) assert(files.includes(`js/${f}.js`));
console.log('unit OK');
process.exit(0); // BroadcastChannel garde node ouvert
