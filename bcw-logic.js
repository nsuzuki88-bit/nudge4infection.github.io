/*
 * bcw-logic.js — BCW × COM-B 診断アプリの純粋ロジック（DOM・localStorage には触れない）
 * ES2015 まで（?. や ?? は使わない）。Node では require、ブラウザでは window.BCW。
 */
var BCW = (function () {
  var D = typeof require !== 'undefined' ? require('./bcw-data.js') : window.BCW_DATA;
  var COMPONENTS = D.COMPONENTS;
  var QUESTIONS = D.QUESTIONS;
  var FUNCTIONS = D.FUNCTIONS;
  var MATRIX = D.MATRIX;
  var FN_IDS = Object.keys(FUNCTIONS);
  var SCHEMA = 'n4i-bcw/1';
  var NOT_OURS = 'このアプリのファイルではありません';

  function isNum(v) { return typeof v === 'number' && isFinite(v); }

  // 各要素 2 問の平均 → (平均-1)/4*100。有効回答なしなら null
  function componentScores(answers) {
    var out = {};
    var a = answers || {};
    COMPONENTS.forEach(function (c) {
      var vals = QUESTIONS.filter(function (q) { return q.comp === c.id; })
        .map(function (q) { return a[q.id]; })
        .filter(isNum);
      if (!vals.length) { out[c.id] = null; return; }
      var avg = vals.reduce(function (s, v) { return s + v; }, 0) / vals.length;
      out[c.id] = (avg - 1) / 4 * 100;
    });
    return out;
  }

  function classify(score) {
    if (!isNum(score)) return 'unknown';
    if (score < 50) return 'focus';
    if (score < 75) return 'watch';
    return 'strength';
  }

  function weakComponents(scores) {
    return COMPONENTS.filter(function (c) { return isNum(scores[c.id]) && scores[c.id] < 75; })
      .map(function (c) { return { id: c.id, gap: 100 - scores[c.id] }; });
  }

  // 必要度：最大ギャップ × (1 + 0.1×(該当要素数-1), 上限 +30%)、最大値で割って 0〜1
  function needScores(scores) {
    var weak = weakComponents(scores || {});
    var raw = {};
    var max = 0;
    FN_IDS.forEach(function (fn) {
      var linked = weak.filter(function (w) { return MATRIX[w.id].indexOf(fn) >= 0; });
      if (!linked.length) return;
      var base = Math.max.apply(null, linked.map(function (w) { return w.gap; }));
      var v = base * (1 + Math.min(0.3, 0.1 * (linked.length - 1)));
      raw[fn] = v;
      if (v > max) max = v;
    });
    var out = {};
    Object.keys(raw).forEach(function (fn) { out[fn] = max > 0 ? raw[fn] / max : 0; });
    return out;
  }

  function topCandidates(needs, n) {
    var limit = n === undefined ? 5 : n;
    return FN_IDS.filter(function (fn) { return isNum((needs || {})[fn]); })
      .map(function (fn, i) { return { fn: fn, i: i }; })
      .sort(function (x, y) { return (needs[y.fn] - needs[x.fn]) || (x.i - y.i); })
      .slice(0, limit)
      .map(function (o) { return o.fn; });
  }

  // 0.2 + 0.8 × 合計/10。未入力の項目は 1 点として数える
  function apeaseFactor(ratings) {
    var r = ratings || {};
    var sum = 0;
    ['P', 'A', 'Ac', 'S', 'E'].forEach(function (k) {
      sum += (r[k] === 0 || r[k] === 1 || r[k] === 2) ? r[k] : 1;
    });
    return (2 + 8 * sum / 10) / 10; // = 0.2 + 0.8 × 合計/10（浮動小数の誤差を避ける形）
  }

  function sourcesFor(fn, scores) {
    return weakComponents(scores || {})
      .filter(function (w) { return MATRIX[w.id].indexOf(fn) >= 0; })
      .sort(function (a, b) { return b.gap - a.gap; })
      .map(function (w) { return w.id; });
  }

  // scores は任意（sources 用）。ない場合 sources は []
  function prioritize(needs, apeaseByFn, scores) {
    var ap = apeaseByFn || {};
    var top = topCandidates(needs, 5);
    var rated = top.map(function (fn, i) {
      var factor = apeaseFactor(ap[fn] || {});
      return { fn: fn, need: needs[fn], factor: factor, priority: needs[fn] * factor, rated: true, idx: i };
    }).sort(function (a, b) { return (b.priority - a.priority) || (a.idx - b.idx); });
    rated.forEach(function (r, i) { r.tier = i < 2 ? 'top' : (i < 4 ? 'next' : 'consider'); delete r.idx; });
    var rest = topCandidates(needs, FN_IDS.length).slice(top.length).map(function (fn) {
      return { fn: fn, need: needs[fn], factor: null, priority: null, rated: false, tier: 'consider' };
    });
    return rated.concat(rest).map(function (r) {
      r.sources = sourcesFor(r.fn, scores);
      return r;
    });
  }

  function uuid() {
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function today() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  function newAssessment(partial) {
    var answers = {};
    QUESTIONS.forEach(function (q) { answers[q.id] = null; });
    var base = {
      schema: SCHEMA,
      id: uuid(),
      dept: '',
      theme: '',
      date: today(),
      author: '',
      target: { who: '', whenWhere: '', what: '' },
      answers: answers,
      notes: {},
      apease: {},
      plan: [],
      reassessDate: '',
      updatedAt: new Date().toISOString()
    };
    var p = partial || {};
    Object.keys(p).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      base[k] = p[k];
    });
    var isObj = function (v) { return v !== null && typeof v === 'object' && !Array.isArray(v); };
    ['answers', 'notes', 'target', 'apease'].forEach(function (k) {
      if (!isObj(base[k])) base[k] = k === 'answers' ? answers : (k === 'target' ? { who: '', whenWhere: '', what: '' } : {});
    });
    if (!Array.isArray(base.plan)) base.plan = [];
    return base;
  }

  function parseImport(text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { ok: false, error: 'JSONとして読み込めませんでした' }; }
    var arr = Array.isArray(data) ? data : [data];
    if (!arr.length) return { ok: false, error: NOT_OURS };
    var items = [];
    for (var i = 0; i < arr.length; i++) {
      var x = arr[i];
      if (!x || typeof x !== 'object' || x.schema !== SCHEMA ||
          x.id === undefined || x.id === null || x.dept === undefined || x.theme === undefined) {
        return { ok: false, error: NOT_OURS };
      }
      items.push(newAssessment(x));
    }
    return { ok: true, items: items };
  }

  function exportFilename(a) {
    var clean = function (s) { return String(s === undefined || s === null ? '' : s).replace(/[\/\\:*?"<>|\s]/g, '_'); };
    var theme = Array.from(String(a.theme || '')).slice(0, 10).join('');
    return 'BCW_' + clean(a.dept) + '_' + clean(theme) + '_' + clean(a.date) + '.json';
  }

  function csvField(v) {
    var s = v === null || v === undefined ? '' : String(v);
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }

  function toCSV(assessments) {
    var header = ['部署', '項目', '評価日']
      .concat(COMPONENTS.map(function (c) { return c.name; }))
      .concat(['最優先1', '最優先2']);
    var rows = [header].concat((assessments || []).map(function (a) {
      var scores = componentScores(a.answers);
      var pr = prioritize(needScores(scores), a.apease, scores)
        .filter(function (r) { return r.tier === 'top'; });
      var names = [0, 1].map(function (i) { return pr[i] ? FUNCTIONS[pr[i].fn].name : ''; });
      return [a.dept, a.theme, a.date]
        .concat(COMPONENTS.map(function (c) { return scores[c.id] === null ? '' : Math.round(scores[c.id]); }))
        .concat(names);
    }));
    return '\uFEFF' + rows.map(function (r) { return r.map(csvField).join(','); }).join('\r\n');
  }

  return {
    componentScores: componentScores,
    classify: classify,
    needScores: needScores,
    topCandidates: topCandidates,
    apeaseFactor: apeaseFactor,
    prioritize: prioritize,
    newAssessment: newAssessment,
    parseImport: parseImport,
    exportFilename: exportFilename,
    toCSV: toCSV
  };
})();

if (typeof module !== 'undefined') module.exports = BCW; else window.BCW = BCW;
