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


// ---- Task 5: ④ APEASE ----
const ALLC = ['cap_phys', 'cap_psy', 'opp_phys', 'opp_soc', 'mot_ref', 'mot_auto'];
// weakComps は 1（全くそう思わない）、それ以外は 5。回答後に④へ移動
async function setupScenario(page, weakComps) {
  await createHandHygiene(page);
  await gotoStep(page, 2);
  for (const c of ALLC) {
    const label = weakComps.indexOf(c) >= 0 ? '全くそう思わない' : 'とてもそう思う';
    for (const n of [1, 2]) await page.getByTestId('q-' + c + '_' + n).getByRole('button', { name: label }).click();
  }
  await gotoStep(page, 4);
}
test('APEASE choices are plain questions with worded answers (cost: ◎ = little burden)', async (page) => {
  const { errors } = await openApp(page);
  await setupScenario(page, ALLC);
  const card = page.locator('[data-testid^="rate-card-"]').first();
  const fn = (await card.getAttribute('data-testid')).slice(10);
  const txt = await card.innerText();
  for (const q of ['実際に続けられそうですか', 'どのくらいかかりますか', '納得して取り組めそうですか', '悪い影響', '全員に届きますか']) assert.ok(txt.includes(q), q);
  assert.ok((await page.getByTestId('rate-' + fn + '-A-2').innerText()).includes('ほとんどかからない'));
  assert.ok((await page.getByTestId('rate-' + fn + '-A-0').innerText()).includes('大きい'));
  assert.ok((await page.getByTestId('rate-' + fn + '-P-1').innerText()).includes('工夫すればできる'));
  assert.ok((await page.getByTestId('apease-tips').innerText()).includes('迷ったら真ん中（○）'));
  await page.getByTestId('rate-' + fn + '-A-0').click();
  assert.strictEqual(await page.getByTestId('rate-' + fn + '-A-0').getAttribute('aria-pressed'), 'true');
  assert.deepStrictEqual(errors, []);
});

test('header links to the Word manual, which exists in the repo', async (page) => {
  const { errors } = await openApp(page);
  const link = page.getByTestId('manual-link');
  assert.ok(await link.isVisible());
  assert.strictEqual(await link.getAttribute('href'), './manual/bcw-manual.docx');
  const file = require('path').join(__dirname, '..', '..', 'manual', 'bcw-manual.docx');
  assert.ok(require('fs').statSync(file).size > 10000);
  assert.deepStrictEqual(errors, []);
});

const cardOrder = async (page) => page.locator('[data-testid^="card-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').slice(5)));

test('only top 5 candidates are rated; others listed as その他の候補', async (page) => {
  const { errors } = await openApp(page);
  await setupScenario(page, ALLC);
  assert.strictEqual(await page.locator('[data-testid^="card-"]').count(), 5);
  assert.strictEqual(await page.locator('[data-testid^="rate-"][aria-pressed]').count(), 5 * 5 * 3);
  assert.strictEqual(await page.locator('[data-testid^="rate-card-"]').count(), 5);
  const other = page.getByTestId('other-candidates');
  assert.ok(await other.getByText('その他の候補').isVisible());
  assert.strictEqual(await other.locator('li').count(), 4);
  const txt = await other.innerText();
  assert.ok(txt.includes('インセンティブ') && txt.includes('できたことを認め'));
  assert.strictEqual(await other.locator('[data-testid^="rate-"][aria-pressed]').count(), 0);
  assert.deepStrictEqual(errors, []);
});

test('rating card shows theme-specific example text, not only function name', async (page) => {
  await openApp(page);
  await setupScenario(page, ALLC);
  assert.ok((await page.getByTestId('example-education').innerText()).includes('WHOの「手指衛生の5つのタイミング」'));
  const link = page.getByTestId('card-education').getByRole('link', { name: 'DOI' }).first();
  assert.match(await link.getAttribute('href'), /^https:\/\/doi\.org\/10\./);
  // 自由入力のテーマでは機能の説明文のみ・出典行なし
  await page.getByRole('button', { name: '一覧へ' }).click();
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('対象項目').selectOption({ label: '自由入力' });
  await page.getByLabel('項目名（自由入力）').fill('独自の項目');
  await gotoStep(page, 2);
  for (const c of ALLC) for (const n of [1, 2]) await page.getByTestId('q-' + c + '_' + n).getByRole('button', { name: '全くそう思わない' }).click();
  await gotoStep(page, 4);
  // 例文がないので例文ブロックは出さない（説明文 plain- と同じ文が二重に出ないこと）
  assert.strictEqual(await page.getByTestId('example-education').count(), 0);
  assert.strictEqual(await page.getByTestId('plain-education').innerText(), '知識や理解を深める（なぜ必要か、いつ行うかを伝える）');
  const card = await page.getByTestId('card-education').innerText();
  assert.ok(!card.includes('出典') && !card.includes('直接検証した研究'));
  assert.strictEqual(card.split('知識や理解を深める（なぜ必要か').length - 1, 1);
});

test('changing APEASE reorders list and tier labels 最優先/次に取り組む/検討', async (page) => {
  await openApp(page);
  await setupScenario(page, ALLC);
  const before = await cardOrder(page);
  assert.strictEqual(before.length, 5);
  const tiers = async () => Promise.all((await cardOrder(page)).map((fn) => page.getByTestId('tier-' + fn).innerText()));
  assert.deepStrictEqual(await tiers(), ['最優先', '最優先', '次に取り組む', '次に取り組む', '検討']);
  const ratingOrder = () => page.locator('[data-testid^="rate-card-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').slice(10)));
  const fixedOrder = await ratingOrder();
  const first = before[0];
  for (const k of ['P', 'A', 'Ac', 'S', 'E']) await page.getByTestId('rate-' + first + '-' + k + '-0').click();
  const after = await cardOrder(page);
  assert.strictEqual(after[4], first);
  assert.strictEqual(after[0], before[1]);
  assert.deepStrictEqual(await ratingOrder(), fixedOrder); // 評価カードの順序は固定
  assert.strictEqual(await page.getByTestId('tier-' + first).innerText(), '検討');
  assert.strictEqual(await page.getByTestId('rate-' + first + '-P-0').getAttribute('aria-pressed'), 'true');
  // 保存されている
  const lib = JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')));
  assert.deepStrictEqual(lib[0].apease[first], { P: 0, A: 0, Ac: 0, S: 0, E: 0 });
  await page.getByTestId('rate-' + first + '-P-2').click();
  assert.deepStrictEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')))[0].apease[first], { P: 2, A: 0, Ac: 0, S: 0, E: 0 });
});

test('coercion/restriction always show caution text', async (page) => {
  await openApp(page);
  await setupScenario(page, ['mot_ref']);
  assert.ok(await page.getByTestId('card-coercion').isVisible());
  assert.ok((await page.getByTestId('caution-coercion').innerText()).includes('単独で用いず、他の介入と組み合わせてください'));
  assert.strictEqual(await page.getByTestId('caution-education').count(), 0);
});

test('restriction card shows caution text', async (page) => {
  await openApp(page);
  await setupScenario(page, ['opp_phys']);
  assert.ok(await page.getByTestId('card-restriction').isVisible());
  assert.ok((await page.getByTestId('caution-restriction').innerText()).includes('単独で用いず、他の介入と組み合わせてください'));
});

test("example without refs shows 'この組み合わせを直接検証した研究は限られます'", async (page) => {
  await openApp(page);
  await setupScenario(page, ['mot_ref']);
  assert.ok((await page.getByTestId('card-coercion').innerText()).includes('この組み合わせを直接検証した研究は限られます'));
  assert.ok(!(await page.getByTestId('card-education').innerText()).includes('この組み合わせを直接検証した研究は限られます'));
});

test('result card shows plain description and a BCT example (preset theme)', async (page) => {
  await openApp(page);
  await setupScenario(page, ALLC);
  const card = await page.getByTestId('card-education').innerText();
  assert.ok(card.includes('知識や理解を深める（なぜ必要か、いつ行うかを伝える）'));
  assert.ok(card.includes('代表的な技法：') && card.includes('健康への影響に関する情報'));
  assert.strictEqual(await page.getByTestId('plain-education').innerText(), '知識や理解を深める（なぜ必要か、いつ行うかを伝える）');
});

test('strength message adds partial note when some components are unanswered', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  for (const n of [1, 2]) await page.getByTestId('q-cap_phys_' + n).getByRole('button', { name: 'とてもそう思う' }).click();
  await gotoStep(page, 4);
  assert.ok(await page.getByText('現状の強みを維持しましょう').isVisible());
  assert.ok(await page.getByText('一部の要素は未回答のため判定していません').isVisible());
});

test('rationale names source components (e.g. 物理的機会)', async (page) => {
  await openApp(page);
  await setupScenario(page, ['opp_phys']);
  assert.strictEqual(await page.getByTestId('rationale-environmental_restructuring').innerText(), '物理的機会の伸びしろに対応');
  await gotoStep(page, 2);
  for (const n of [1, 2]) await page.getByTestId('q-cap_phys_' + n).getByRole('button', { name: '全くそう思わない' }).click();
  await gotoStep(page, 4);
  const r = await page.getByTestId('rationale-enablement').innerText();
  assert.ok(r.includes('物理的機会') && r.includes('・') && r.endsWith('の伸びしろに対応'));
});

test("no weak components -> '現状の強みを維持しましょう'", async (page) => {
  await openApp(page);
  await setupScenario(page, []);
  assert.ok(await page.getByText('現状の強みを維持しましょう').isVisible());
  assert.strictEqual(await page.getByTestId('partial-note').count(), 0);
  assert.strictEqual(await page.locator('[data-testid^="card-"]').count(), 0);
  assert.strictEqual(await page.getByText('判定に必要な回答が不足しています').count(), 0);
});

test('radar does not draw null component at radius 0', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  for (const n of [1, 2]) await page.getByTestId('q-cap_phys_' + n).getByRole('button', { name: 'とてもそう思う' }).click();
  for (const n of [1, 2]) await page.getByTestId('q-cap_psy_' + n).getByRole('button', { name: 'とてもそう思う' }).click();
  for (const n of [1, 2]) await page.getByTestId('q-opp_phys_' + n).getByRole('button', { name: 'とてもそう思う' }).click();
  await gotoStep(page, 3);
  const pts = await page.locator('[data-testid="radar"] polygon').last().getAttribute('points');
  assert.strictEqual(pts.trim().split(/\s+/).length, 3);
  assert.ok(!pts.includes('180.0,170.0'));
});

test('import with null containers does not white-screen', async (page) => {
  const { errors } = await openApp(page);
  const buf = Buffer.from(JSON.stringify({ schema: 'n4i-bcw/1', id: 'z1', dept: '外来', theme: HH, date: '2026-12-05', answers: null, notes: null, apease: null, target: null, plan: null }));
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: buf });
  await page.getByRole('button', { name: '開く' }).click();
  await gotoStep(page, 2);
  await gotoStep(page, 3);
  await gotoStep(page, 4);
  assert.ok(await page.getByText('判定に必要な回答が不足しています').isVisible());
  assert.deepStrictEqual(errors, []);
});

// ---- Task 6: step 5 ----
async function rateToPlan(page) {
  await createHandHygiene(page);
  await gotoStep(page, 2);
  await answerAll(page, 'あまりそう思わない');
  await gotoStep(page, 5);
  await page.getByTestId('step-panel-5').waitFor();
}
async function recordDownloadName(page) {
  await page.addInitScript(() => {
    const orig = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.__dlName = this.download; return orig.apply(this, arguments); };
  });
}

test('plan rows prefilled from 最優先 interventions; editable', async (page) => {
  const { errors } = await openApp(page);
  await rateToPlan(page);
  const rows = page.locator('[data-testid^="plan-row-"]');
  assert.strictEqual(await rows.count(), 2);
  const stored = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')))[0];
  const plan0 = (await stored()).plan;
  assert.strictEqual(plan0.length, 2);
  assert.ok(plan0[0].action.length > 0);
  assert.strictEqual(plan0[0].owner, '');
  assert.strictEqual(await page.getByLabel('評価指標 1').getAttribute('placeholder'), '例：直接観察による手指衛生遵守率、消毒剤使用量');
  await page.getByLabel('担当者 1').fill('リンクナース');
  await page.getByLabel('具体的な内容 1').fill('独自の内容');
  // user edits persist across navigation (no re-prefill)
  await gotoStep(page, 4);
  await gotoStep(page, 5);
  assert.strictEqual(await page.getByLabel('担当者 1').inputValue(), 'リンクナース');
  assert.strictEqual(await page.getByLabel('具体的な内容 1').inputValue(), '独自の内容');
  // delete a row, add a row
  await page.getByRole('button', { name: '行を削除 2' }).click();
  assert.strictEqual(await rows.count(), 1);
  await page.locator('#plan-add-fn').selectOption({ index: 1 });
  await page.getByRole('button', { name: '追加', exact: true }).click();
  assert.strictEqual(await rows.count(), 2);
  await page.getByLabel('期限 1').fill('2027-03-01');
  await page.locator('#f-reassess').fill('2027-03-05');
  const s = await stored();
  assert.strictEqual(s.plan.length, 2);
  assert.strictEqual(s.plan[0].owner, 'リンクナース');
  assert.strictEqual(s.plan[0].due, '2027-03-01');
  assert.strictEqual(s.reassessDate, '2027-03-05');
  assert.ok(await page.getByText('目安：3か月後').isVisible());
  assert.deepStrictEqual(errors, []);
});

test('export downloads file named by exportFilename and clears dirty banner', async (page) => {
  await recordDownloadName(page);
  await openApp(page);
  await rateToPlan(page);
  assert.ok(await page.getByText('未保存の変更があります。ファイルに保存してください').isVisible());
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ファイルに保存/ }).click()]);
  assert.ok(dl);
  assert.match(await page.evaluate(() => window.__dlName), /^BCW_ICU_HCU_手指衛生（5つのタイ_\d{4}-\d{2}-\d{2}\.json$/);
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
  // step-5 button reuses the same export
  await page.getByLabel('担当者 1').fill('x');
  assert.ok(await page.getByText('未保存の変更があります。ファイルに保存してください').isVisible());
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'JSONで書き出し' }).click()]);
  assert.ok(dl2);
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
});

test('re-import the downloaded single-assessment file restores identical assessment', async (page) => {
  await openApp(page);
  await rateToPlan(page);
  await page.getByLabel('担当者 1').fill('リンクナース');
  await page.locator('#f-reassess').fill('2027-03-05');
  const before = JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')))[0];
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ファイルに保存/ }).click()]);
  const p = await dl.path();
  const fileData = JSON.parse(require('fs').readFileSync(p, 'utf8'));
  assert.ok(!Array.isArray(fileData));
  assert.strictEqual(fileData.id, before.id);
  await page.getByRole('button', { name: '一覧へ' }).click();
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: '削除' }).click();
  assert.strictEqual(JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1'))).length, 0);
  await page.locator('input[type=file]').setInputFiles(p);
  await page.getByRole('button', { name: '開く' }).waitFor();
  const after = JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')));
  assert.strictEqual(after.length, 1);
  assert.deepStrictEqual(after[0], before);
});

test('print media: only #printable-area visible', async (page) => {
  await openApp(page);
  await rateToPlan(page);
  await page.emulateMedia({ media: 'print' });
  assert.ok(await page.getByTestId('printable-area').isVisible());
  assert.ok(await page.getByTestId('radar').isVisible());
  assert.ok(await page.getByTestId('print-priority').isVisible());
  assert.ok(await page.getByTestId('plan-table').isVisible());
  assert.ok(await page.getByText('この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません').isVisible());
  assert.ok(!(await page.getByRole('heading', { name: /BCW×COM-B/, level: 1 }).isVisible()));
  assert.ok(!(await page.getByRole('button', { name: /ファイルに保存/ }).isVisible()));
  assert.ok(!(await page.getByRole('button', { name: '印刷 / PDF保存' }).isVisible()));
  assert.ok(!(await page.getByRole('button', { name: '次へ' }).isVisible()));
  assert.ok(!(await page.getByRole('button', { name: '行を削除 1' }).isVisible()));
  assert.ok(!(await page.getByText('未保存の変更があります。ファイルに保存してください').isVisible()));
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector('header.no-print')).display), 'none');
  await page.emulateMedia({ media: 'screen' });
  assert.ok(await page.getByRole('button', { name: '印刷 / PDF保存' }).isVisible());
});

test('print button calls window.print', async (page) => {
  await page.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await openApp(page);
  await rateToPlan(page);
  await page.getByRole('button', { name: '印刷 / PDF保存' }).click();
  assert.strictEqual(await page.evaluate(() => window.__printed), 1);
});

test('print media shows full long action text and blank empty fields; prefill does not mark dirty', async (page) => {
  await openApp(page);
  await rateToPlan(page);
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 1); // from step 1-2 edits
  // fresh assessment: prefill alone must not add a dirty flag beyond creation edits
  const long = Array.from({ length: 12 }, (_, i) => '長い行' + i).join('\n');
  await page.getByLabel('具体的な内容 1').fill(long);
  await page.emulateMedia({ media: 'print' });
  const el = page.getByTestId('print-action-0');
  assert.ok(await el.isVisible());
  const txt = await el.innerText();
  assert.ok(txt.includes('長い行0') && txt.includes('長い行11'));
  assert.ok(!(await page.getByLabel('具体的な内容 1').isVisible()));
  assert.strictEqual((await page.getByTestId('print-metric-0').innerText()).trim(), '');
  assert.ok(!(await page.getByText('例：直接観察による手指衛生遵守率、消毒剤使用量').first().isVisible()));
  assert.strictEqual((await page.getByTestId('print-reassess').innerText()).trim(), '');
});

test('plan prefill alone does not set dirty flag or updatedAt', async (page) => {
  await openApp(page);
  await createHandHygiene(page);
  await gotoStep(page, 2);
  await answerAll(page, 'あまりそう思わない');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ファイルに保存/ }).click()]);
  assert.ok(dl);
  const get = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')))[0];
  const before = (await get()).updatedAt;
  await gotoStep(page, 5);
  await page.getByTestId('plan-row-0').waitFor();
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
  const after = await get();
  assert.strictEqual(after.updatedAt, before);
  assert.strictEqual(after.plan.length, 2);
});

// ---- Task 7: ICT comparison view ----
const QIDS = [];
['cap_phys', 'cap_psy', 'opp_phys', 'opp_soc', 'mot_ref', 'mot_auto'].forEach((c) => { QIDS.push(c + '_1', c + '_2'); });
const mkAssess = (o) => {
  const answers = {};
  QIDS.forEach((q) => { answers[q] = o.v === undefined ? 3 : o.v; });
  if (o.answers) Object.assign(answers, o.answers);
  return { schema: 'n4i-bcw/1', id: o.id, dept: o.dept, theme: o.theme || HH, date: o.date || '2026-12-01', author: '', target: { who: '', whenWhere: '', what: '' }, answers, notes: {}, apease: {}, plan: [], reassessDate: '', updatedAt: o.updatedAt || '2026-12-01T00:00:00.000Z' };
};
const jf = (name, data) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
async function openCompare(page) {
  const r = await openApp(page);
  await page.getByRole('button', { name: 'ICT 比較ビュー' }).click();
  await page.getByRole('heading', { name: 'ICT 比較ビュー' }).waitFor();
  return r;
}

test('loads 3 files via file input; table shows 3 rows with 6 colored score cells', async (page) => {
  const { errors } = await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('a.json', mkAssess({ id: 'a', dept: 'ICU', v: 1 })),
    jf('b.json', [mkAssess({ id: 'b', dept: '外来', v: 3 }), mkAssess({ id: 'c', dept: '内科', v: 5 })]),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  const rows = page.getByTestId('compare-row');
  assert.strictEqual(await rows.count(), 3);
  const classes = [];
  for (let i = 0; i < 3; i++) {
    const cells = rows.nth(i).locator('[data-testid^="cell-"]');
    assert.strictEqual(await cells.count(), 6);
    classes.push(await cells.first().getAttribute('data-class'));
  }
  // sorted by 部署 (ja): ICU, 内科, 外来 -> 部署 localeCompare ja ordering; just check set of classes
  assert.deepStrictEqual(classes.slice().sort(), ['focus', 'strength', 'watch']);
  const icu = rows.filter({ hasText: 'ICU' });
  assert.strictEqual((await icu.locator('[data-testid="cell-cap_phys"]').innerText()).trim(), '0');
  assert.strictEqual((await rows.filter({ hasText: '内科' }).locator('[data-testid="cell-cap_phys"]').innerText()).trim(), '100');
  assert.deepStrictEqual(errors, []);
});

test('unknown scores show dash; top interventions shown', async (page) => {
  await openCompare(page);
  const empty = mkAssess({ id: 'e', dept: '空', v: null });
  await page.locator('input[type=file]').setInputFiles([jf('e.json', empty), jf('f.json', mkAssess({ id: 'f', dept: '低', v: 1 }))]);
  await page.getByTestId('compare-row').first().waitFor();
  const er = page.getByTestId('compare-row').filter({ hasText: '空' });
  assert.strictEqual((await er.locator('[data-testid="cell-mot_auto"]').innerText()).trim(), '—');
  assert.strictEqual(await er.locator('[data-testid="cell-mot_auto"]').getAttribute('data-class'), 'unknown');
  assert.strictEqual((await er.getByTestId('compare-top').innerText()).trim(), '—');
  const lr = page.getByTestId('compare-row').filter({ hasText: '低' });
  const top = (await lr.getByTestId('compare-top').innerText()).trim();
  assert.ok(top !== '—' && top.includes('、'));
});

test('bad file and cfir2 file are rejected with message; good files still load', async (page) => {
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('good.json', mkAssess({ id: 'g', dept: 'ICU' })),
    { name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('これはJSONではない') },
    jf('cfir2.json', { schema: 'cfir2/1', id: 'x', dept: '外来', theme: 'x' }),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  assert.strictEqual(await page.getByTestId('compare-row').count(), 1);
  assert.ok(await page.getByText('bad.json：このアプリのファイルではありません').isVisible());
  assert.ok(await page.getByText('cfir2.json：このアプリのファイルではありません').isVisible());
});

test('same dept x theme rows sorted by date', async (page) => {
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('1.json', mkAssess({ id: 'm3', dept: 'ICU', date: '2027-03-01' })),
    jf('2.json', mkAssess({ id: 'm1', dept: 'ICU', date: '2026-06-01' })),
    jf('3.json', mkAssess({ id: 'm2', dept: 'ICU', date: '2026-12-01' })),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  const dates = await page.getByTestId('compare-row').evaluateAll((els) => els.map((e) => e.children[2].textContent));
  assert.deepStrictEqual(dates, ['2026-06-01', '2026-12-01', '2027-03-01']);
});

test('filters by dept and theme', async (page) => {
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('1.json', mkAssess({ id: '1', dept: 'ICU' })),
    jf('2.json', mkAssess({ id: '2', dept: '外来' })),
    jf('3.json', mkAssess({ id: '3', dept: '外来', theme: 'カテーテル関連血流感染予防' })),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  assert.strictEqual(await page.getByLabel('部署').inputValue(), '__all__');
  await page.getByLabel('部署').selectOption({ label: '外来' });
  assert.strictEqual(await page.getByTestId('compare-row').count(), 2);
  await page.getByLabel('項目').selectOption({ label: HH });
  assert.strictEqual(await page.getByTestId('compare-row').count(), 1);
  await page.getByLabel('項目').selectOption({ label: 'すべて' });
  await page.getByLabel('部署').selectOption({ label: 'すべて' });
  assert.strictEqual(await page.getByTestId('compare-row').count(), 3);
});

test('duplicate ids keep later updatedAt and show notice', async (page) => {
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('old.json', mkAssess({ id: 'd', dept: 'ICU', v: 1, updatedAt: '2026-01-01T00:00:00.000Z' })),
    jf('new.json', mkAssess({ id: 'd', dept: 'ICU', v: 5, updatedAt: '2026-06-01T00:00:00.000Z' })),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  assert.strictEqual(await page.getByTestId('compare-row').count(), 1);
  assert.strictEqual((await page.getByTestId('cell-cap_phys').innerText()).trim(), '100');
  assert.ok(await page.getByText('重複した診断を1件まとめました').isVisible());
  await page.locator('input[type=file]').setInputFiles(jf('other.json', mkAssess({ id: 'o', dept: '外来' })));
  await page.getByText('外来').first().waitFor({ state: 'attached' });
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=compare-row]').length === 2);
  assert.strictEqual(await page.getByTestId('dup-notice').count(), 0);
});

test('drag and drop onto drop zone loads files', async (page) => {
  await openCompare(page);
  const dt = await page.evaluateHandle((json) => {
    const d = new DataTransfer();
    d.items.add(new File([json], 'dropped.json', { type: 'application/json' }));
    return d;
  }, JSON.stringify(mkAssess({ id: 'dd', dept: 'ドロップ部署' })));
  await page.getByTestId('drop-zone').dispatchEvent('drop', { dataTransfer: dt });
  await page.getByTestId('compare-row').first().waitFor();
  assert.strictEqual(await page.getByTestId('compare-row').count(), 1);
});

test('CSV download has BOM; clear empties; compare does not touch library or localStorage', async (page) => {
  await recordDownloadName(page);
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles([
    jf('1.json', mkAssess({ id: '1', dept: 'ICU', v: 1 })),
    jf('2.json', mkAssess({ id: '2', dept: '外来' })),
  ]);
  await page.getByTestId('compare-row').first().waitFor();
  await page.getByLabel('部署').selectOption({ label: 'ICU' });
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'CSVで書き出し' }).click()]);
  assert.match(await page.evaluate(() => window.__dlName), /^BCW_比較_\d{4}-\d{2}-\d{2}\.csv$/);
  const buf = require('fs').readFileSync(await dl.path());
  assert.deepStrictEqual([buf[0], buf[1], buf[2]], [0xEF, 0xBB, 0xBF]);
  const text = buf.toString('utf8');
  assert.ok(text.includes('ICU') && !text.includes('外来') && text.includes('\r\n'));
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')), null);
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
  await page.getByRole('button', { name: 'クリア' }).click();
  assert.strictEqual(await page.getByTestId('compare-row').count(), 0);
  await page.getByRole('button', { name: '診断ライブラリ' }).click();
  assert.ok(await page.getByText('保存済みの診断（0件）').isVisible());
});

test('print button calls window.print in compare view; rows persist across tab switch', async (page) => {
  await page.addInitScript(() => { window.__printed = 0; window.print = () => { window.__printed++; }; });
  await openCompare(page);
  await page.locator('input[type=file]').setInputFiles(jf('1.json', mkAssess({ id: '1', dept: 'ICU' })));
  await page.getByTestId('compare-row').first().waitFor();
  await page.getByRole('button', { name: '印刷' }).click();
  assert.strictEqual(await page.evaluate(() => window.__printed), 1);
  await page.getByRole('button', { name: '診断ライブラリ' }).click();
  await page.getByRole('button', { name: 'ICT 比較ビュー' }).click();
  assert.strictEqual(await page.getByTestId('compare-row').count(), 1);
});

// ---- Task 7: library import overwrite confirm / dirty ----
test('library import of existing id asks confirm; cancel keeps existing, accept overwrites', async (page) => {
  await openApp(page);
  const first = mkAssess({ id: 'ow', dept: 'ICU', v: 1, updatedAt: '2026-01-01T00:00:00.000Z' });
  await page.locator('input[type=file]').setInputFiles(jf('a.json', first));
  await page.getByRole('button', { name: '開く' }).waitFor();
  const stored = async () => JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')));
  const second = mkAssess({ id: 'ow', dept: '上書き後', v: 5 });
  let msg = '';
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  await page.locator('input[type=file]').setInputFiles(jf('b.json', second));
  await page.waitForTimeout(300);
  assert.ok(msg.startsWith('同じ診断がすでにあります。上書きしますか？'));
  let lib = await stored();
  assert.strictEqual(lib.length, 1);
  assert.strictEqual(lib[0].dept, 'ICU');
  page.once('dialog', (d) => d.accept());
  await page.locator('input[type=file]').setInputFiles(jf('b.json', second));
  await page.getByText('上書き後').first().waitFor();
  lib = await stored();
  assert.strictEqual(lib.length, 1);
  assert.strictEqual(lib[0].dept, '上書き後');
});

test('library import does not set unsaved-export dirty flag', async (page) => {
  await openApp(page);
  await page.locator('input[type=file]').setInputFiles(jf('a.json', mkAssess({ id: 'nd', dept: 'ICU' })));
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.strictEqual(await page.getByText('未保存の変更があります。ファイルに保存してください').count(), 0);
});

test('print font-size 9px applies to compare table only, not step 5 plan table', async (page) => {
  await openApp(page);
  await rateToPlan(page);
  await page.emulateMedia({ media: 'print' });
  const planFs = await page.locator('[data-testid="printable-area"] table').first().evaluate((e) => getComputedStyle(e).fontSize);
  assert.notStrictEqual(planFs, '9px');
  await page.emulateMedia({ media: 'screen' });
  await page.getByRole('button', { name: 'ICT 比較ビュー' }).click();
  await page.locator('input[type=file]').setInputFiles(jf('1.json', mkAssess({ id: '1', dept: 'ICU' })));
  await page.getByTestId('compare-row').first().waitFor();
  await page.emulateMedia({ media: 'print' });
  assert.strictEqual(await page.getByTestId('compare-table').evaluate((e) => getComputedStyle(e).fontSize), '9px');
});

test('references modal lists 12 refs with DOI links', async (page) => {
  const refs = require('../../bcw-data.js').REFERENCES;
  const ids = Object.keys(refs);
  const withDoi = ids.filter((k) => refs[k].doi).length;
  assert.strictEqual(ids.length, 12);
  const { errors } = await openApp(page);
  await page.getByRole('button', { name: '参考文献' }).click();
  const modal = page.getByTestId('references-modal');
  await modal.waitFor();
  assert.strictEqual(await modal.getByTestId('reference-item').count(), 12);
  assert.strictEqual(await modal.locator('a[href^="https://doi.org/"]').count(), withDoi);
  assert.strictEqual(withDoi, 11);
  assert.ok((await modal.innerText()).indexOf('たたき台') >= 0);
  await modal.getByRole('button', { name: '閉じる' }).click();
  assert.strictEqual(await page.getByTestId('references-modal').count(), 0);
  assert.deepStrictEqual(errors, []);
});

for (const f of ['index.html', 'cfir2.html']) {
  test('sister page ' + f + ' renders with no errors and links to bcw.html', async (page) => {
    const { errors } = await openApp(page, { file: f });
    await page.locator('a[href="./bcw.html"]').first().waitFor();
    assert.ok((await page.locator('a[href="./bcw.html"]').first().innerText()).indexOf('BCW×COM-B') >= 0);
    assert.deepStrictEqual(errors, []);
  });
}

// ---- final review fixes ----
const DIRTY = '未保存の変更があります。ファイルに保存してください';
const libStored = async (page) => JSON.parse(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1')));

test('I-1: import with object in dept/theme/notes does not white-screen and survives reload', async (page) => {
  const { errors } = await openApp(page);
  const bad = mkAssess({ id: 'bad1', dept: '外来' });
  bad.dept = { a: 1 }; bad.theme = ['x']; bad.date = { d: 1 }; bad.author = { n: 1 };
  bad.target = { who: { x: 1 }, whenWhere: 3, what: null };
  bad.notes = { cap_phys: { t: 1 } }; bad.answers.cap_phys_1 = '5'; bad.apease = { education: { P: '2' } };
  bad.plan = [{ fn: 'education', action: { a: 1 }, owner: 1 }, 'junk'];
  await page.locator('input[type=file]').setInputFiles(jf('bad.json', bad));
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.ok(await page.getByText('（部署未入力）').isVisible());
  const s = (await libStored(page))[0];
  assert.strictEqual(s.dept, ''); assert.strictEqual(s.theme, ''); assert.strictEqual(s.target.whenWhere, '3');
  await page.reload();
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.ok((await page.locator('#root').evaluate((e) => e.children.length)) > 0);
  await page.getByRole('button', { name: '開く' }).click();
  for (const n of [2, 3, 4, 5]) await gotoStep(page, n);
  await page.getByTestId('step-panel-5').waitFor();
  assert.deepStrictEqual(errors, []);
});

test('I-1: bad entries already in localStorage are normalised on startup; corrupt JSON is backed up', async (page) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('n4i_bcw_library_v1', JSON.stringify([
      { schema: 'n4i-bcw/1', id: 'x1', dept: { a: 1 }, theme: 5, notes: { cap_phys: [1] }, plan: [null] },
      { schema: 'n4i-bcw/1' }, null, 'str',
    ]));
  });
  const { errors } = await openApp(page);
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.strictEqual(await page.getByRole('button', { name: '開く' }).count(), 1);
  assert.ok(await page.getByText('（部署未入力）').isVisible());
  await page.getByRole('button', { name: '開く' }).click();
  await gotoStep(page, 3);
  assert.deepStrictEqual(errors, []);
  // corrupt JSON: app starts empty and keeps a copy of the raw value
  await page.evaluate(() => localStorage.setItem('n4i_bcw_library_v1', '{not json'));
  await page.reload();
  await page.getByText('まだ診断がありません').waitFor();
  assert.strictEqual(await page.evaluate(() => localStorage.getItem('n4i_bcw_library_v1_corrupt')), '{not json');
});

test('I-2: exporting one assessment keeps banner while another has unsaved changes; export all clears', async (page) => {
  await openApp(page);
  await createHandHygiene(page);                       // A (dirty)
  await page.getByRole('button', { name: '一覧へ' }).click();
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('部署名').fill('外来');          // B (dirty)
  assert.ok(await page.getByText(DIRTY).isVisible());
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ファイルに保存', exact: true }).click()]);
  // B saved, A still unsaved -> banner stays, with a note
  assert.ok(await page.getByText(DIRTY).isVisible());
  assert.ok(await page.getByTestId('dirty-others').isVisible());
  // open A and save it -> no unsaved left
  await page.getByRole('button', { name: '一覧へ' }).click();
  await page.locator('div.p-5.flex-col', { hasText: 'ICU/HCU' }).getByRole('button', { name: '開く' }).click();
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'ファイルに保存', exact: true }).click()]);
  assert.strictEqual(await page.getByText(DIRTY).count(), 0);
  // edit both again, then 全件をファイルに保存 clears all
  await page.getByLabel('記入者（任意）').fill('x');
  await page.getByRole('button', { name: '一覧へ' }).click();
  await page.locator('div.p-5.flex-col', { hasText: '外来' }).getByRole('button', { name: '開く' }).click();
  await page.getByLabel('記入者（任意）').fill('y');
  await page.getByRole('button', { name: '一覧へ' }).click();
  assert.ok(await page.getByText(DIRTY).isVisible());
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '全件をファイルに保存' }).click()]);
  assert.strictEqual(await page.getByText(DIRTY).count(), 0);
  // deleting an item is an unsaved change until 全件 is exported
  page.once('dialog', (d) => d.accept());
  await page.getByRole('button', { name: '削除' }).first().click();
  assert.ok(await page.getByText(DIRTY).isVisible());
  await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '全件をファイルに保存' }).click()]);
  assert.strictEqual(await page.getByText(DIRTY).count(), 0);
});

test('I-3: overwrite confirm names the assessment and warns when the file copy is older', async (page) => {
  await openApp(page);
  const local = mkAssess({ id: 'ow3', dept: '5階東病棟', date: '2026-11-20', updatedAt: '2026-12-03T00:00:00.000Z' });
  await page.locator('input[type=file]').setInputFiles(jf('a.json', local));
  await page.getByRole('button', { name: '開く' }).waitFor();
  const older = mkAssess({ id: 'ow3', dept: '古い版', updatedAt: '2026-12-01T00:00:00.000Z' });
  let msg = '';
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  await page.locator('input[type=file]').setInputFiles(jf('old.json', older));
  await page.waitForTimeout(300);
  assert.ok(msg.includes('部署：5階東病棟'), msg);
  assert.ok(msg.includes('項目：' + HH), msg);
  assert.ok(msg.includes('評価日：2026-11-20'), msg);
  assert.ok(msg.includes('この端末の内容：') && msg.includes('ファイルの内容：'), msg);
  assert.ok(msg.includes('※ファイルの方が古い内容です'), msg);
  assert.strictEqual((await libStored(page))[0].dept, '5階東病棟');
  const newer = mkAssess({ id: 'ow3', dept: '新しい版', updatedAt: '2026-12-04T00:00:00.000Z' });
  page.once('dialog', (d) => { msg = d.message(); d.accept(); });
  await page.locator('input[type=file]').setInputFiles(jf('new.json', newer));
  await page.getByText('新しい版').first().waitFor();
  assert.ok(!msg.includes('ファイルの方が古い'), msg);
  assert.strictEqual((await libStored(page))[0].dept, '新しい版');
});

test('I-0: import a file whose name is a real Japanese export filename (buffer)', async (page) => {
  await openApp(page);
  await page.locator('input[type=file]').setInputFiles(jf('BCW_外来_手指衛生（5つのタイ_2026-12-05.json', mkAssess({ id: 'jp', dept: '外来' })));
  await page.getByRole('button', { name: '開く' }).waitFor();
  assert.ok(await page.getByText('外来').first().isVisible());
});

test('choosing a preset theme after typing target asks before replacing it', async (page) => {
  await openApp(page);
  await page.getByRole('button', { name: '新規作成' }).click();
  await page.getByLabel('何を').fill('独自の行動');
  let msg = '';
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  await page.getByLabel('対象項目').selectOption({ label: HH });
  assert.ok(msg.includes('置き換えますか'), msg);
  assert.strictEqual(await page.getByLabel('何を').inputValue(), '独自の行動');
  assert.strictEqual((await libStored(page))[0].theme, HH);
  page.once('dialog', (d) => d.accept());
  await page.getByLabel('対象項目').selectOption({ label: 'PPEの適切な着脱・廃棄' });
  assert.strictEqual(await page.getByLabel('何を').inputValue(), '個人防護具（PPE）の正しい着脱と廃棄');
});

test('bcw header links to cfir2.html', async (page) => {
  await openApp(page);
  assert.strictEqual(await page.locator('a[href="./cfir2.html"]').count(), 1);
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
