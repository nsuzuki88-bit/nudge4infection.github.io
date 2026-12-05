// E2E ハーネス：CDN を tests/vendor に差し替えてアプリを開く
const path = require('path');
const fs = require('fs');

const ORIGIN = 'http://app.local';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css' };

const ROOT = path.resolve(__dirname, '..', '..');
const VENDOR = path.join(ROOT, 'tests', 'vendor');

const CDN_MAP = [
  { re: /^https:\/\/unpkg\.com\/react@18\/umd\/react\.production\.min\.js/, file: 'react/umd/react.production.min.js' },
  { re: /^https:\/\/unpkg\.com\/react-dom@18\/umd\/react-dom\.production\.min\.js/, file: 'react-dom/umd/react-dom.production.min.js' },
  { re: /^https:\/\/unpkg\.com\/babel-standalone@6\/babel\.min\.js/, file: 'babel-standalone/babel.min.js' },
];

// openApp(page, { blockStorage?, file? = 'bcw.html', tailwindFile? }) -> { errors: string[] }
async function openApp(page, opts) {
  const o = opts || {};
  const file = o.file || 'bcw.html';
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  if (o.blockStorage) {
    await page.addInitScript(() => {
      Storage.prototype.setItem = function () { throw new Error('QuotaExceededError (blocked by test)'); };
    });
  }

  await page.route(/^https?:\/\//, (route) => {
    const url = route.request().url();
    if (url.indexOf(ORIGIN + '/') === 0) {
      // リポジトリ直下のファイルを同一オリジンで配信（file:// だと blob ダウンロード名が効かないため）
      const rel = decodeURIComponent(url.slice(ORIGIN.length + 1).split(/[?#]/)[0]);
      const full = path.join(ROOT, rel);
      if (full.indexOf(ROOT) !== 0 || !fs.existsSync(full)) return route.fulfill({ status: 404, body: 'not found' });
      return route.fulfill({ status: 200, contentType: MIME[path.extname(full)] || 'application/octet-stream', body: fs.readFileSync(full) });
    }
    if (/fonts\.googleapis\.com/.test(url)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    for (const m of CDN_MAP) {
      if (m.re.test(url)) {
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(path.join(VENDOR, m.file)) });
      }
    }
    if (/cdn\.tailwindcss\.com/.test(url)) {
      // o.tailwindFile: スクリーンショット用に実ファイル（例：@tailwindcss/browser）を差し込む。未指定ならスタブ
      const body = o.tailwindFile ? fs.readFileSync(o.tailwindFile) : '/* tailwind stub */';
      return route.fulfill({ status: 200, contentType: 'application/javascript', body });
    }
    return route.abort();
  });

  await page.goto(ORIGIN + '/' + file);
  return { errors };
}

module.exports = { openApp, ROOT };
