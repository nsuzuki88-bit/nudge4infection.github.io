// 最終確認用の通しウォークスルー（テストではなく一回限りの確認スクリプト）
// 実行: node tests/e2e/walkthrough.js [スクリーンショット出力先] [tailwind.jsのパス]
// Tailwind CDN は到達不能な環境があるため、tailwind.js を渡した場合のみスクリーンショット用に差し替える（bcw.html の URL は変更しない）
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { openApp } = require('./harness');

const OUT = process.argv[2] || path.join(__dirname, '..', '..', 'walkthrough-screens');
const TW = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
const HH = '手指衛生（5つのタイミング）';
const ALLC = ['cap_phys', 'cap_psy', 'opp_phys', 'opp_soc', 'mot_ref', 'mot_auto'];
let clicks = 0;
let n = 0;
const shot = async (page, name, full) => { n++; await page.screenshot({ path: path.join(OUT, String(n).padStart(2, '0') + '-' + name + '.png'), fullPage: full !== false }); };
const click = async (loc) => { clicks++; await loc.click(); };
const gotoStep = (page, k) => page.getByRole('navigation', { name: 'ステップ' }).getByRole('button').nth(k - 1).click();
const bodyText = (page) => page.locator('body').innerText();

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true });
  const page = await ctx.newPage();
  const report = {};
  const { errors } = await openApp(page, { tailwindFile: TW });
  await page.getByRole('heading', { name: /BCW×COM-B/ }).waitFor();
  await shot(page, 'library-empty');

  // ① 作成
  await click(page.getByRole('button', { name: '新規作成' }));
  await page.getByLabel('部署名').fill('ICU/HCU');
  await page.getByLabel('対象項目').selectOption({ label: HH });
  await shot(page, 'step1-assessment');

  // ② 12問（クリック数を数える）
  await gotoStep(page, 2);
  await shot(page, 'step2-diagnosis-top');
  const answers = {
    cap_phys_1: 'ややそう思う', cap_phys_2: 'とてもそう思う',
    cap_psy_1: 'あまりそう思わない', cap_psy_2: 'どちらともいえない',
    opp_phys_1: '全くそう思わない', opp_phys_2: 'あまりそう思わない',
    opp_soc_1: 'ややそう思う', opp_soc_2: 'どちらともいえない',
    mot_ref_1: 'あまりそう思わない', mot_ref_2: 'どちらともいえない',
    mot_auto_1: 'ややそう思う', mot_auto_2: 'とてもそう思う',
  };
  let qClicks = 0;
  for (const id of Object.keys(answers)) { await click(page.getByTestId('q-' + id).getByRole('button', { name: answers[id] })); qClicks++; }
  assert.strictEqual(qClicks, 12);
  await page.getByLabel('現場の声・気づき（任意）').first().fill('手荒れの訴えが多い');
  const t2 = await page.getByTestId('step-panel-2').innerText();
  report.disclaimer = t2.includes('この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません');
  report.blame2 = t2.includes('弱点');
  await page.getByTestId('q-mot_auto_2').scrollIntoViewIfNeeded();
  await shot(page, 'step2-diagnosis-answered');

  // ③
  await click(page.getByRole('button', { name: '次へ' }));
  await page.getByTestId('step-panel-3').waitFor();
  const classes = await page.locator('[data-testid^="class-"]').allInnerTexts();
  report.classes = classes;
  assert.ok(classes.includes('重点課題'), 'need at least one 重点課題');
  const t3 = await bodyText(page);
  report.blame3 = t3.includes('弱点');
  report.growth = t3.includes('伸びしろ');
  await shot(page, 'step3-result');

  // ④
  await click(page.getByRole('button', { name: '次へ' }));
  await page.getByTestId('step-panel-4').waitFor();
  const cards = await page.locator('[data-testid^="card-"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid').slice(5)));
  assert.strictEqual(cards.length, 5);
  await shot(page, 'step4-apease-initial');
  const pattern = [2, 1, 2, 1, 0];
  let aClicks = 0;
  for (let i = 0; i < cards.length; i++) {
    for (const k of ['P', 'A', 'Ac', 'S', 'E']) { await click(page.getByTestId('rate-' + cards[i] + '-' + k + '-' + pattern[(i + k.length) % 5 % 3])); aClicks++; }
  }
  assert.strictEqual(aClicks, 25);
  report.clicks = { questions: qClicks, apease: aClicks, total: qClicks + aClicks };
  const t4 = await bodyText(page);
  report.blame4 = t4.includes('弱点');
  report.cardsOrder = await Promise.all(cards.map(async (fn) => fn + ':' + (await page.getByTestId('tier-' + fn).innerText())));
  report.cautions = {};
  for (const fn of ['coercion', 'restriction']) {
    const shown = await page.getByTestId('card-' + fn).count();
    report.cautions[fn] = shown ? (await page.getByTestId('caution-' + fn).innerText()) : '(カード非表示)';
  }
  const noRefCards = [];
  for (const fn of cards) {
    const txt = await page.getByTestId('card-' + fn).innerText();
    noRefCards.push({ fn, hasDoi: (await page.getByTestId('card-' + fn).getByRole('link', { name: 'DOI' }).count()) > 0, emptyRefText: txt.includes('この組み合わせを直接検証した研究は限られます') });
  }
  report.refs = noRefCards;
  await shot(page, 'step4-apease-rated');

  // ⑤
  await click(page.getByRole('button', { name: '次へ' }));
  await page.getByTestId('step-panel-5').waitFor();
  await page.getByLabel('担当者 1').fill('リンクナース');
  await page.getByLabel('評価指標 1').fill('直接観察による手指衛生遵守率');
  await page.getByLabel('期限 1').fill('2027-03-01');
  await page.locator('#f-reassess').fill('2027-03-05');
  report.blame5 = (await bodyText(page)).includes('弱点');
  await shot(page, 'step5-plan');
  await page.emulateMedia({ media: 'print' });
  await shot(page, 'step5-plan-print-emulation');
  await page.emulateMedia({ media: 'screen' });
  await page.pdf({ path: path.join(OUT, 'step5-print.pdf'), format: 'A4', printBackground: true });

  // エクスポート
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /ファイルに保存/ }).click()]);
  const f1 = await dl.path();
  const data = JSON.parse(fs.readFileSync(f1, 'utf8'));
  assert.strictEqual(data.schema, 'n4i-bcw/1');
  const f1copy = path.join(OUT, 'export-ICU.json');
  fs.copyFileSync(f1, f1copy);
  await shot(page, 'export-done');

  // 2つ目の診断（外来）を作ってファイル化
  await page.getByRole('button', { name: '一覧へ' }).click();
  await shot(page, 'library-with-assessment');
  const other = Object.assign({}, data, { id: 'wt-other', dept: '外来', date: '2026-11-20', updatedAt: '2026-11-20T00:00:00.000Z' });
  other.answers = Object.assign({}, data.answers);
  Object.keys(other.answers).forEach((k) => { other.answers[k] = 4; });
  const f2 = path.join(OUT, 'export-outpatient.json');
  fs.writeFileSync(f2, JSON.stringify(other));

  // 比較ビュー
  await page.getByRole('button', { name: 'ICT 比較ビュー' }).click();
  await page.getByRole('heading', { name: 'ICT 比較ビュー' }).waitFor();
  await shot(page, 'compare-empty');
  await page.locator('input[type=file]').setInputFiles([f1copy, f2]);
  await page.getByTestId('compare-row').first().waitFor();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid=compare-row]').length === 2);
  report.blameCompare = (await bodyText(page)).includes('弱点');
  await shot(page, 'compare-2files');

  // 参考文献
  await page.getByRole('button', { name: '参考文献' }).click();
  await page.getByTestId('references-modal').waitFor();
  assert.strictEqual(await page.getByTestId('reference-item').count(), 12);
  await shot(page, 'references-modal', false);

  assert.deepStrictEqual(errors, []);
  report.pageErrors = errors.length;
  console.log(JSON.stringify(report, null, 2));
  console.log('screens:', fs.readdirSync(OUT).join(', '));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
