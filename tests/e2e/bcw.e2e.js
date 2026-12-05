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

async function gotoStep(page, n) {
  await page.getByRole('navigation', { name: 'ステップ' }).getByRole('button').nth(n - 1).click();
}
async function answerAll(page, label) {
  const groups = page.locator('[data-testid^="q-"]');
  const c = await groups.count();
  for (let i = 0; i < c; i++) await groups.nth(i).getByRole('button', { name: label }).click();
}

test('questions show target behaviour substituted', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  const body = await page.getByTestId('step-panel-2').innerText();
  assert.ok(!body.includes('{行動}'));
  assert.ok(body.includes('スタッフはアルコール手指消毒を正しい手技で行える'));
  assert.strictEqual(await page.locator('[data-testid^="q-"]').count(), 12);
  // fallback to theme name when 何を is empty
  await gotoStep(page, 1);
  await page.getByLabel('何を').fill('');
  await gotoStep(page, 2);
  const body2 = await page.getByTestId('step-panel-2').innerText();
  assert.ok(!body2.includes('{行動}'));
  assert.ok(body2.includes('スタッフは' + HH + 'を正しい手技で行える'));
});

test('disclaimer shown on diagnosis step', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  assert.ok(await page.getByText('この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません').first().isVisible());
});

test('answering all 5 -> all components 強み; radar has 6 axes', async (page) => {
  const { errors } = await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  await answerAll(page, 'とてもそう思う');
  await page.getByLabel('現場の声・気づき（任意）').first().fill('手荒れの訴えあり');
  await page.getByRole('button', { name: '次へ' }).click();
  const panel = page.getByTestId('step-panel-3');
  await panel.waitFor();
  assert.strictEqual(await page.locator('[data-testid^="class-"]').filter({ hasText: '強み' }).count(), 6);
  assert.strictEqual(await page.getByTestId('radar-axis').count(), 6);
  assert.strictEqual(await page.getByTestId('radar-ring').count(), 5);
  assert.ok(await panel.getByText('現場の声：手荒れの訴えあり').isVisible());
  assert.deepStrictEqual(errors, []);
});

test('mixed answers classify focus/watch and unanswered counts as 判定不能', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  const g = (id) => page.getByTestId('q-' + id);
  await g('cap_phys_1').getByRole('button', { name: '全くそう思わない' }).click();
  await g('cap_phys_2').getByRole('button', { name: '全くそう思わない' }).click();
  await g('cap_psy_1').getByRole('button', { name: 'どちらともいえない' }).click();
  await g('cap_psy_2').getByRole('button', { name: 'どちらともいえない' }).click();
  await g('opp_phys_1').getByRole('button', { name: 'わからない' }).click();
  await gotoStep(page, 3);
  assert.strictEqual(await page.getByTestId('class-cap_phys').innerText(), '重点課題');
  assert.strictEqual(await page.getByTestId('class-cap_psy').innerText(), '要注意');
  assert.strictEqual(await page.getByTestId('class-opp_phys').innerText(), '判定不能');
  assert.strictEqual(await page.getByTestId('class-mot_auto').innerText(), '判定不能');
});

test('all わからない -> 判定不能 and next step shows 判定に必要な回答が不足しています', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  await answerAll(page, 'わからない');
  await page.getByRole('button', { name: '次へ' }).click();
  assert.strictEqual(await page.locator('[data-testid^="class-"]').filter({ hasText: '判定不能' }).count(), 6);
  assert.strictEqual(await page.getByTestId('radar').getByText('判定不能').count(), 6);
  await page.getByRole('button', { name: '次へ' }).click();
  assert.ok(await page.getByText('判定に必要な回答が不足しています').isVisible());
});

test('no "弱点" text anywhere', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  for (let s = 1; s <= 5; s++) {
    await gotoStep(page, s);
    assert.ok(!(await page.locator('body').innerText()).includes('弱点'), 'step ' + s);
  }
  await gotoStep(page, 2);
  await answerAll(page, 'あまりそう思わない');
  await gotoStep(page, 3);
  assert.ok(!(await page.locator('body').innerText()).includes('弱点'));
});

test('answers persist across step navigation', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  await page.getByTestId('q-cap_phys_1').getByRole('button', { name: 'ややそう思う' }).click();
  await gotoStep(page, 3);
  await gotoStep(page, 2);
  assert.strictEqual(await page.getByTestId('q-cap_phys_1').getByRole('button', { name: 'ややそう思う' }).getAttribute('aria-pressed'), 'true');
});

test('theme free-text mode persists across navigation and does not flip to preset', async (page) => {
  await openApp(page);
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('対象項目').selectOption({ label: '自由入力' });
  await gotoStep(page, 2);
  await gotoStep(page, 1);
  assert.ok(await page.getByLabel('項目名（自由入力）').isVisible());
  await page.getByLabel('項目名（自由入力）').fill(HH);
  await gotoStep(page, 2);
  await gotoStep(page, 1);
  assert.ok(await page.getByLabel('項目名（自由入力）').isVisible());
  assert.strictEqual(await page.getByLabel('項目名（自由入力）').inputValue(), HH);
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
