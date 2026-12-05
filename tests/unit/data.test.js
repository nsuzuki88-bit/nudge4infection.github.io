const test = require('node:test');
const assert = require('node:assert');
const D = require('../../bcw-data.js');

const COMP_IDS = ['cap_phys', 'cap_psy', 'opp_phys', 'opp_soc', 'mot_ref', 'mot_auto'];
const FN_IDS = ['education', 'persuasion', 'incentivisation', 'coercion', 'training', 'restriction', 'environmental_restructuring', 'modelling', 'enablement'];

test('exports all top-level keys', () => {
  ['COMPONENTS', 'QUESTIONS', 'FUNCTIONS', 'MATRIX', 'THEMES', 'DEPT_PRESETS', 'REFERENCES', 'DISCLAIMER'].forEach(k => assert.ok(D[k], k));
});

test('6 components in fixed order', () => {
  assert.deepStrictEqual(D.COMPONENTS.map(c => c.id), COMP_IDS);
  D.COMPONENTS.forEach(c => {
    assert.ok(['C', 'O', 'M'].includes(c.group), c.id);
    assert.ok(c.name && c.plain, c.id);
  });
});

test('12 questions, 2 per component, all contain {行動}', () => {
  assert.strictEqual(D.QUESTIONS.length, 12);
  COMP_IDS.forEach(cid => {
    const qs = D.QUESTIONS.filter(q => q.comp === cid);
    assert.deepStrictEqual(qs.map(q => q.id), [cid + '_1', cid + '_2']);
  });
  D.QUESTIONS.forEach(q => assert.ok(q.text.includes('{行動}'), q.id));
  assert.strictEqual(D.QUESTIONS[0].text, 'スタッフは{行動}を正しい手技で行える');
});

test('matrix matches Michie 2014 BCW Guide (spec §5④ table)', () => {
  const expected = {
    cap_phys: ['enablement', 'training'],
    cap_psy: ['education', 'enablement', 'training'],
    opp_phys: ['enablement', 'environmental_restructuring', 'restriction'],
    opp_soc: ['enablement', 'environmental_restructuring', 'modelling', 'restriction'],
    mot_ref: ['coercion', 'education', 'incentivisation', 'persuasion'],
    mot_auto: ['coercion', 'enablement', 'environmental_restructuring', 'incentivisation', 'modelling', 'persuasion', 'training'],
  };
  assert.deepStrictEqual(Object.keys(D.MATRIX).sort(), COMP_IDS.slice().sort());
  COMP_IDS.forEach(cid => assert.deepStrictEqual(D.MATRIX[cid].slice().sort(), expected[cid], cid));
});

test('9 functions; caution only coercion & restriction', () => {
  assert.deepStrictEqual(Object.keys(D.FUNCTIONS).sort(), FN_IDS.slice().sort());
  FN_IDS.forEach(id => {
    const f = D.FUNCTIONS[id];
    assert.strictEqual(f.id, id);
    assert.ok(f.name && f.plain, id);
    assert.ok(Array.isArray(f.bcts) && f.bcts.length >= 2 && f.bcts.length <= 4, id);
    assert.strictEqual(f.caution, id === 'coercion' || id === 'restriction', id);
  });
});

test('10 themes; every theme has an example for every function', () => {
  assert.strictEqual(D.THEMES.length, 10);
  const ids = new Set();
  D.THEMES.forEach(t => {
    assert.ok(t.id && t.name, 'id/name');
    ids.add(t.id);
    ['who', 'whenWhere', 'what'].forEach(k => assert.ok(t.target[k], t.id + ' target.' + k));
    FN_IDS.forEach(fn => {
      const ex = t.examples[fn];
      assert.ok(ex && typeof ex.text === 'string' && ex.text.length > 0, t.id + ' ' + fn);
      assert.ok(Array.isArray(ex.refs), t.id + ' ' + fn + ' refs');
    });
  });
  assert.strictEqual(ids.size, 10);
  assert.ok(D.THEMES.some(t => t.name === '手指衛生（5つのタイミング）'));
});

test('every ref id used in examples exists in REFERENCES', () => {
  D.THEMES.forEach(t => FN_IDS.forEach(fn => t.examples[fn].refs.forEach(r => assert.ok(D.REFERENCES[r], t.id + ' ' + fn + ' ' + r))));
});

test('12 references with required fields', () => {
  const ids = ['michie2011', 'michie2014', 'keyworth2020', 'gould2017', 'allegranzi2013', 'lydon2017', 'edwards2012', 'srigley2015', 'ivers2025', 'davey2017', 'caris2018', 'greene2022'];
  assert.deepStrictEqual(Object.keys(D.REFERENCES).sort(), ids.slice().sort());
  Object.keys(D.REFERENCES).forEach(id => {
    const r = D.REFERENCES[id];
    assert.ok(r.short && r.citation, id);
  });
  assert.strictEqual(D.REFERENCES.michie2014.doi, '');
  assert.strictEqual(D.REFERENCES.michie2014.oa, false);
  Object.keys(D.REFERENCES).forEach(id => {
    const r = D.REFERENCES[id];
    assert.strictEqual(typeof r.oa, 'boolean', id);
    assert.strictEqual(typeof r.doi, 'string', id);
  });
  ['michie2011', 'gould2017', 'ivers2025', 'davey2017'].forEach(id => assert.strictEqual(D.REFERENCES[id].oa, true, id));
});

test('hand hygiene theme cites at least gould2017 and allegranzi2013', () => {
  const hh = D.THEMES.find(t => t.name === '手指衛生（5つのタイミング）');
  const used = new Set();
  Object.keys(hh.examples).forEach(fn => hh.examples[fn].refs.forEach(r => used.add(r)));
  assert.ok(used.has('gould2017'));
  assert.ok(used.has('allegranzi2013'));
});

test('dept presets and disclaimer', () => {
  assert.strictEqual(D.DEPT_PRESETS.length, 11);
  assert.ok(D.DEPT_PRESETS.includes('ICU/HCU'));
  assert.strictEqual(D.DISCLAIMER, 'この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません');
});

test('only hand_hygiene and antimicrobial themes carry refs (whitelist)', () => {
  const allowed = ['hand_hygiene', 'antimicrobial'];
  D.THEMES.forEach(t => {
    const n = FN_IDS.reduce((acc, fn) => acc + t.examples[fn].refs.length, 0);
    if (allowed.includes(t.id)) assert.ok(n > 0, t.id + ' should have refs');
    else assert.strictEqual(n, 0, t.id + ' should have no refs');
  });
});
