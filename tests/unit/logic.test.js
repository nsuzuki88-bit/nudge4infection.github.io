const test = require('node:test');
const assert = require('node:assert');
const L = require('../../bcw-logic.js');
const D = require('../../bcw-data.js');
const ALL = (v) => ({ cap_phys: v, cap_psy: v, opp_phys: v, opp_soc: v, mot_ref: v, mot_auto: v });

test('score mapping', () => { assert.strictEqual(L.componentScores({ cap_phys_1: 5, cap_phys_2: 3 }).cap_phys, 75); });
test('one null uses the other', () => { assert.strictEqual(L.componentScores({ cap_phys_1: 1, cap_phys_2: null }).cap_phys, 0); });
test('both unknown -> null', () => assert.strictEqual(L.componentScores({ cap_phys_1: null, cap_phys_2: null }).cap_phys, null));
test('classify thresholds', () => assert.deepStrictEqual([49.9, 50, 74.9, 75, null].map(L.classify), ['focus', 'watch', 'watch', 'strength', 'unknown']));
test('need: max gap + 10% per extra weak comp, cap +30%', () => {
  const n = L.needScores({ cap_phys: 100, cap_psy: 100, opp_phys: 25, opp_soc: 50, mot_ref: 100, mot_auto: 100 });
  assert.strictEqual(n.enablement, 1); assert.strictEqual(n.restriction, 1);
  assert.ok(Math.abs(n.modelling - 50 / 82.5) < 1e-9);
  assert.strictEqual(n.education, undefined);
});
test('deep single gap beats broad shallow gaps', () => {
  const n = L.needScores({ cap_phys: 70, cap_psy: 70, opp_phys: 70, opp_soc: 70, mot_ref: 0, mot_auto: 70 });
  assert.strictEqual(n.education, 1); assert.ok(Math.abs(n.enablement - 39 / 110) < 1e-9);
});
test('no weak components -> empty', () => assert.deepStrictEqual(L.needScores(ALL(80)), {}));
test('all null -> empty', () => assert.deepStrictEqual(L.needScores(ALL(null)), {}));
test('topCandidates ties follow FUNCTIONS order', () => {
  const n = L.needScores(Object.assign(ALL(100), { mot_ref: 0 }));
  assert.deepStrictEqual(L.topCandidates(n, 3), ['education', 'persuasion', 'incentivisation']);
  assert.strictEqual(L.topCandidates(L.needScores(ALL(0))).length, 5);
});
test('apeaseFactor', () => {
  assert.strictEqual(L.apeaseFactor({ P: 2, A: 2, Ac: 2, S: 2, E: 2 }), 1);
  assert.strictEqual(L.apeaseFactor({}), 0.6);
  assert.strictEqual(L.apeaseFactor({ P: 0, A: 0, Ac: 0, S: 0, E: 0 }), 0.2);
});
test('prioritize tiers 2/2/1, then unrated rest', () => {
  const s = ALL(0); const n = L.needScores(s);
  const r = L.prioritize(n, {}, s);
  assert.strictEqual(r.length, 9);
  assert.deepStrictEqual(r.map((x) => x.tier), ['top', 'top', 'next', 'next', 'consider', 'consider', 'consider', 'consider', 'consider']);
  assert.ok(r.slice(0, 5).every((x) => x.rated)); assert.ok(r.slice(5).every((x) => !x.rated && x.factor === null));
  assert.ok(r[0].sources.length > 0);
});
test('apease can reorder top candidates', () => {
  const s = ALL(0); const n = L.needScores(s);
  const bad = { P: 0, A: 0, Ac: 0, S: 0, E: 0 };
  const r = L.prioritize(n, { education: bad }, s);
  assert.notStrictEqual(r[0].fn, 'education');
  for (let i = 1; i < 5; i++) assert.ok(r[i - 1].priority >= r[i].priority);
});
test('sources are weak comps ordered by gap desc', () => {
  const s = { cap_phys: 100, cap_psy: 100, opp_phys: 25, opp_soc: 50, mot_ref: 100, mot_auto: 100 };
  const r = L.prioritize(L.needScores(s), {}, s).find((x) => x.fn === 'enablement');
  assert.deepStrictEqual(r.sources, ['opp_phys', 'opp_soc']);
});
test('newAssessment shape', () => {
  const a = L.newAssessment({ dept: 'ICU' });
  assert.strictEqual(a.schema, 'n4i-bcw/1'); assert.strictEqual(a.dept, 'ICU'); assert.ok(a.id);
  assert.strictEqual(Object.keys(a.answers).length, 12);
  assert.notStrictEqual(L.newAssessment().id, a.id);
});
test('parseImport rejects cfir2 file and garbage', () => {
  assert.strictEqual(L.parseImport('{"dept":"x","ratings":{}}').ok, false);
  assert.strictEqual(L.parseImport('{"dept":"x","ratings":{}}').error, 'このアプリのファイルではありません');
  assert.strictEqual(L.parseImport('not json').ok, false);
  assert.strictEqual(L.parseImport('{"schema":"n4i-bcw/1","id":"a"}').error, 'このアプリのファイルではありません');
});
test('parseImport accepts single and array', () => {
  const a = L.newAssessment({ dept: 'A', theme: 'T' }), b = L.newAssessment({ dept: 'B', theme: 'T' });
  const one = L.parseImport(JSON.stringify(a)); assert.ok(one.ok); assert.strictEqual(one.items[0].id, a.id);
  const two = L.parseImport(JSON.stringify([a, b])); assert.ok(two.ok); assert.strictEqual(two.items.length, 2);
});
test('exportFilename sanitizes', () => assert.strictEqual(L.exportFilename({ dept: '外来/内科', theme: '手指衛生（5つのタイミング）', date: '2026-12-05' }), 'BCW_外来_内科_手指衛生（5つのタイ_2026-12-05.json'));
test('toCSV has BOM and header, escapes, shows top two', () => {
  const a = L.newAssessment({ dept: 'ICU,HCU', theme: 'say "hi"', date: '2026-12-05' });
  D.QUESTIONS.forEach((q) => { a.answers[q.id] = 1; });
  const csv = L.toCSV([a]);
  assert.strictEqual(csv.charCodeAt(0), 0xFEFF);
  const lines = csv.slice(1).split('\r\n');
  assert.strictEqual(lines[0], '部署,項目,評価日,身体的能力,心理的能力,物理的機会,社会的機会,内省的動機,自動的動機,最優先1,最優先2');
  assert.ok(lines[1].startsWith('"ICU,HCU","say ""hi""",2026-12-05,0,0,0,0,0,0,イネーブルメント,'));
});

test('prioritize: absent apease equals {} (0.6)', () => {
  const s = ALL(0), n = L.needScores(s);
  const a = L.prioritize(n, {}, s)[0], b = L.prioritize(n, { [a.fn]: {} }, s)[0];
  assert.strictEqual(a.factor, 0.6); assert.strictEqual(a.factor, b.factor);
});
test('prioritize with fewer than 5 candidates', () => {
  const s = Object.assign(ALL(100), { cap_phys: 0 }), n = L.needScores(s);
  const r = L.prioritize(n, {}, s);
  assert.strictEqual(r.length, 2); assert.ok(r.every((x) => x.rated));
  assert.deepStrictEqual(r.map((x) => x.tier), ['top', 'top']);
});
test('prioritize without scores -> sources []', () => {
  assert.deepStrictEqual(L.prioritize(L.needScores(ALL(0)), {})[0].sources, []);
});
test('parseImport [] rejected', () => {
  const r = L.parseImport('[]'); assert.strictEqual(r.ok, false); assert.strictEqual(r.error, 'このアプリのファイルではありません');
});
test('newAssessment ignores __proto__/constructor keys', () => {
  const a = L.newAssessment(JSON.parse('{"__proto__":{"x":1},"constructor":"c","dept":"D"}'));
  assert.strictEqual(a.dept, 'D'); assert.strictEqual(a.x, undefined); assert.strictEqual(typeof a.constructor, 'function');
});
test('toCSV neutralises formula cells', () => {
  const a = L.newAssessment({ dept: '=SUM(A1)', theme: '@x', date: '+1' });
  const row = L.toCSV([a]).split('\r\n')[1].split(',');
  assert.deepStrictEqual(row.slice(0, 3), ["'=SUM(A1)", "'@x", "'+1"]);
});
test('parseImport normalises null/non-object containers', () => {
  const r = L.parseImport(JSON.stringify({ schema: 'n4i-bcw/1', id: 'x', dept: 'd', theme: 't', answers: null, notes: [], target: 'a', apease: null, plan: {} }));
  assert.ok(r.ok);
  const a = r.items[0];
  assert.strictEqual(typeof a.answers, 'object'); assert.ok(!Array.isArray(a.answers)); assert.ok('cap_phys_1' in a.answers);
  assert.deepStrictEqual(a.notes, {}); assert.deepStrictEqual(a.apease, {});
  assert.deepStrictEqual(a.target, { who: '', whenWhere: '', what: '' });
  assert.deepStrictEqual(a.plan, []);
  assert.doesNotThrow(() => L.componentScores(a.answers));
});
