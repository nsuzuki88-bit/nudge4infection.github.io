// 実行: node tests/e2e/bcw.e2e.js   （後続タスクはこのファイルの tests 配列に追記する）
const { chromium } = require('playwright');
const assert = require('node:assert');
const { openApp } = require('./harness');

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

const HH = '手指衛生（5つのタイミング）';

async function createHandHygiene(page) {
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('部署名').fill('ICU/HCU');
  await page.getByLabel('対象項目').selectOption({ label: HH });
}

test('renders library with no page errors under babel 6', async (page) => {
  const { errors } = await openApp(page);
  await page.getByRole('heading', { name: /BCW×COM-B/ }).waitFor();
  assert.strictEqual(await page.title(), 'Nudge4Infection BCW×COM-B');
  assert.deepStrictEqual(errors, []);
});

test('create assessment: theme preset fills target behaviour', async (page) => {
  const { errors } = await openApp(page);
  await createHandHygiene(page);
  assert.strictEqual(await page.getByLabel('何を').inputValue(), 'アルコール手指消毒');
  assert.strictEqual(await page.getByLabel('誰が').inputValue(), '病棟看護師');
  assert.strictEqual(await page.getByLabel('いつ・どこで').inputValue(), '患者に触れる前など5つのタイミングで');
  await page.getByLabel('何を').fill('擦式手指消毒');
  assert.strictEqual(await page.getByLabel('何を').inputValue(), '擦式手指消毒');
  assert.deepStrictEqual(errors, []);
});

test('free-text theme leaves target blank', async (page) => {
  await openApp(page);
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('対象項目').selectOption({ label: '自由入力' });
  await page.getByLabel('項目名（自由入力）').fill('独自の項目');
  assert.strictEqual(await page.getByLabel('何を').inputValue(), '');
});

test('persists to localStorage and reloads', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await page.getByRole('button', { name: '一覧へ' }).click();
  await page.reload();
  await page.getByRole('heading', { name: /BCW×COM-B/ }).waitFor();
  assert.ok(await page.getByText(HH).first().isVisible());
  const raw = await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1'));
  const lib = JSON.parse(raw);
  assert.strictEqual(lib.length, 1);
  assert.strictEqual(lib[0].schema, 'n4i-bcw/1');
  assert.strictEqual(lib[0].dept, 'ICU/HCU');
  assert.strictEqual(lib[0].target.what, 'アルコール手指消毒');
});

test('localStorage blocked -> warning shown, app usable', async (page) => {
  const { errors } = await openApp(page, { blockStorage: true });
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('部署名').fill('外来');
  assert.ok(await page.getByText('この端末では自動保存できません').first().isVisible());
  await page.getByRole('button', { name: '次へ' }).click();
  assert.ok(await page.getByText('2 COM-B診断').first().isVisible());
  assert.ok(await page.getByTestId('step-panel-2').isVisible());
  assert.deepStrictEqual(errors.filter((e) => !/blocked by test/.test(e)), []);
});

test('export button visible on library and wizard; dirty banner after edit', async (page) => {
  // headless Chromium は blob ダウンロードの非ASCIIファイル名を落とすため、a.download 属性を記録して検証する
  await page.addInitScript(() => {
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; return orig.apply(this, arguments); };
  });
  await openApp(page);
  assert.ok(await page.getByRole('button', { name: /ファイルに保存/ }).isVisible());
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
  await createHandHygiene(page);
  assert.ok(await page.getByRole('button', { name: /ファイルに保存/ }).isVisible());
  assert.ok(await page.getByText('未保存の変更があります。ファイルに保存してください').isVisible());
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /ファイルに保存/ }).click(),
  ]);
  assert.ok(dl);
  assert.match(await page.evaluate(() => window.__dlName), /^BCW_ICU_HCU_手指衛生（5つのタイ_\d{4}-\d{2}-\d{2}\.json$/);
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
  await page.getByLabel('記入者（任意）').fill('リンクナース');
  assert.ok(await page.getByText('未保存の変更があります。ファイルに保存してください').isVisible());
});

test('stepper navigation 次へ/戻る between steps', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await page.getByRole('button', { name: '次へ' }).click();
  assert.ok(await page.getByTestId('step-panel-2').isVisible());
  await page.getByRole('button', { name: '戻る' }).click();
  assert.ok(await page.getByLabel('部署名').isVisible());
});

test('delete and import round trip', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await page.getByRole('button', { name: '一覧へ' }).click();
  const [dl] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: /ファイルに保存/ }).click(),
  ]);
  const p = await dl.path();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: '削除' }).click();
  assert.strictEqual(await page.getByRole('button', { name: '開く' }).count(), 0);
  await page.locator('input[type=file]').setInputFiles(p);
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.ok(await page.getByText(HH).first().isVisible());
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
  await page.getByText('このアプリのファイルではありません').waitFor();
});

(async () => {
  const browser = await chromium.launch();
  let failed = 0;
  for (const t of tests) {
    const ctx = await browser.newContext({ acceptDownloads: true });
    const page = await ctx.newPage();
    try {
      await t.fn(page);
      console.log('PASS ' + t.name);
    } catch (e) {
      failed++;
      console.log('FAIL ' + t.name + '\n     ' + String(e && e.message || e).split('\n').slice(0, 6).join('\n     '));
    }
    await ctx.close();
  }
  await browser.close();
  console.log(failed ? failed + ' test(s) failed' : 'all ' + tests.length + ' tests passed');
  process.exit(failed ? 1 : 0);
})();
