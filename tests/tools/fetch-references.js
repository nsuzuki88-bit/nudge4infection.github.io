// 使い方: node tests/tools/fetch-references.js
// 公開ライセンス (CC BY 等) の文献だけ、Europe PMC の全文 XML から references/<refId>.pdf を作る。
// 購読誌・書籍・Cochrane（CC 表示なし）は対象外。出版社 PDF が取得できないため XML から再構成する。
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const OUT = path.resolve(__dirname, '..', '..', 'references');
// refId -> PMCID（Europe PMC で license が CC かつ全文 XML が取得できるもの）
const TARGETS = { michie2011: 'PMC3096582', greene2022: 'PMC9052851' };

function curl(url) {
  return execFileSync('curl', ['-sfL', url], { maxBuffer: 200 * 1024 * 1024 }).toString('utf8');
}

// ブラウザ内で実行：JATS XML -> 簡易 HTML
function jatsToHtml(xmlText, meta) {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const q = (n, sel) => n.querySelector(sel);
  const inline = (n) => {
    let h = '';
    n.childNodes.forEach((c) => {
      if (c.nodeType === 3) { h += esc(c.nodeValue); return; }
      if (c.nodeType !== 1) return;
      const t = c.localName;
      if (t === 'italic') h += '<i>' + inline(c) + '</i>';
      else if (t === 'bold') h += '<b>' + inline(c) + '</b>';
      else if (t === 'sup') h += '<sup>' + inline(c) + '</sup>';
      else if (t === 'sub') h += '<sub>' + inline(c) + '</sub>';
      else if (t === 'xref' || t === 'ext-link' || t === 'monospace' || t === 'underline' || t === 'named-content') h += inline(c);
      else if (t === 'inline-formula' || t === 'mml:math') h += esc(c.textContent);
      else h += inline(c);
    });
    return h;
  };
  const block = (n, depth) => {
    let h = '';
    n.childNodes.forEach((c) => {
      if (c.nodeType !== 1) return;
      const t = c.localName;
      if (t === 'sec') {
        const ti = q(c, ':scope > title');
        const lvl = Math.min(depth + 2, 5);
        if (ti) h += '<h' + lvl + '>' + inline(ti) + '</h' + lvl + '>';
        h += block(c, depth + 1);
      } else if (t === 'p') h += '<p>' + inline(c) + '</p>';
      else if (t === 'list') {
        const tag = c.getAttribute('list-type') === 'order' ? 'ol' : 'ul';
        h += '<' + tag + '>';
        c.querySelectorAll(':scope > list-item').forEach((li) => { h += '<li>' + inline(li) + '</li>'; });
        h += '</' + tag + '>';
      } else if (t === 'table-wrap') {
        const cap = q(c, 'caption');
        h += '<div class="fig"><b>' + esc(((q(c, 'label') || {}).textContent) || '') + '</b> ' + (cap ? inline(cap) : '') + '</div>';
        const tb = q(c, 'table');
        if (tb) h += '<table>' + tb.innerHTML.replace(/ xmlns="[^"]*"/g, '') + '</table>';
      } else if (t === 'fig') {
        const cap = q(c, 'caption');
        h += '<div class="fig">[' + esc(((q(c, 'label') || {}).textContent) || '図') + '：図の画像は省略] ' + (cap ? inline(cap) : '') + '</div>';
      }
    });
    return h;
  };
  const front = q(doc, 'front');
  const title = inline(q(front, 'article-title'));
  const authors = [];
  let contribs = front.querySelectorAll('contrib[contrib-type="author"]');
  if (!contribs.length) contribs = front.querySelectorAll('contrib-group[content-type="author"] contrib, contrib');
  contribs.forEach((c) => {
    const sn = q(c, 'surname'), gn = q(c, 'given-names');
    if (sn) authors.push(esc((gn ? gn.textContent + ' ' : '') + sn.textContent));
    else { const sm = q(c, 'string-name'); if (sm) authors.push(esc(sm.textContent.replace(/\s+/g, ' ').trim())); }
  });
  if (!authors.length) throw new Error('no authors found in JATS XML');
  const abs = q(front, 'abstract');
  const lic = q(front, 'permissions license');
  const body = q(doc, 'body');
  let h = '<h1>' + title + '</h1><p class="au">' + authors.join(', ') + '</p>';
  h += '<div class="box"><b>引用:</b> ' + esc(meta.citation) + '<br><b>DOI:</b> https://doi.org/' + esc(meta.doi) +
    '<br><b>PMCID:</b> ' + meta.pmcid + '<br><b>ライセンス:</b> ' + esc(meta.license) +
    '<br><small>この PDF は Europe PMC の全文 XML（PMC 公開版）から自動生成した読みやすい複製であり、出版社版 PDF ではありません。図の画像は含みません。正式な引用・参照には出版社版を確認してください。</small>' +
    (lic ? '<br><small>' + inline(lic) + '</small>' : '') + '</div>';
  if (abs) h += '<h2>Abstract</h2>' + block(abs, 0).replace(/<h3>/g, '<h4>').replace(/<\/h3>/g, '</h4>');
  if (body) h += block(body, 0);
  const refs = doc.querySelectorAll('ref-list ref');
  if (refs.length) {
    h += '<h2>References</h2><ol class="refs">';
    refs.forEach((r) => { h += '<li>' + esc(r.textContent.replace(/\s+/g, ' ').trim()) + '</li>'; });
    h += '</ol>';
  }
  return h;
}

const CSS = 'body{font-family:"Noto Serif CJK JP","Noto Sans CJK JP",serif;font-size:10pt;line-height:1.45;color:#111}' +
  'h1{font-size:16pt}h2{font-size:13pt;border-bottom:1px solid #999;margin-top:1.2em}h3{font-size:11.5pt}h4,h5{font-size:10.5pt}' +
  '.au{color:#333}.box{border:1px solid #999;padding:6px 8px;margin:8px 0;font-size:9pt;background:#f6f6f6}' +
  'table{border-collapse:collapse;font-size:8.5pt;width:100%}td,th{border:1px solid #888;padding:2px 4px;vertical-align:top}' +
  '.fig{font-size:9pt;margin:6px 0}.refs{font-size:8.5pt}';

(async () => {
  const browser = await chromium.launch();
  for (const id of Object.keys(TARGETS)) {
    const pmcid = TARGETS[id];
    const xml = curl('https://www.ebi.ac.uk/europepmc/webservices/rest/' + pmcid + '/fullTextXML');
    const refs = require('../../bcw-data.js').REFERENCES[id];
    const pm = xml.match(/<permissions>[\s\S]*?<\/permissions>/);
    const lm = pm && pm[0].match(/creativecommons\.org\/licenses\/([a-z-]+)\/(\d\.\d)/);
    if (!lm) throw new Error(id + ': <permissions><license> does not reference creativecommons.org; refusing to build PDF');
    const lic = 'CC ' + lm[1].toUpperCase() + ' ' + lm[2];
    const page = await browser.newPage();
    const html = await page.evaluate(`(${jatsToHtml.toString()})(${JSON.stringify(xml)}, ${JSON.stringify({ citation: refs.citation, doi: refs.doi, pmcid, license: lic })})`);
    await page.setContent('<html><head><meta charset="utf-8"><style>' + CSS + '</style></head><body>' + html + '</body></html>');
    await page.pdf({ path: path.join(OUT, id + '.pdf'), format: 'A4', margin: { top: '16mm', bottom: '16mm', left: '16mm', right: '16mm' }, printBackground: true });
    await page.close();
    console.log('wrote', id + '.pdf');
  }
  await browser.close();
})();
