# BCW × COM-B 感染対策診断アプリ Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** リンクナースが部署×行動ごとに COM-B 診断を行い、BCW 介入機能を APEASE で順位付けした実施案を得られる `bcw.html` と、ICT 用の比較ビューを作る。

**Architecture:** 画面は `bcw.html`（React 18 UMD + babel-standalone@6 の JSX、Tailwind CDN。既存 `cfir2.html` と同じ構成）。テストできるように、**純粋なロジックと内容データだけを JSX を使わない素の JS ファイル**に分ける（`bcw-data.js`、`bcw-logic.js`）。両ファイルとも `window.BCW_DATA` / `window.BCW` に公開し、Node からは `module.exports` で読めるようにする（UMD 風の末尾ガード）。「1ファイルの HTML」という設計書の制約からの変更点だが、目的はロジックのテストと臨床文面のレビューのしやすさ。GitHub Pages ではそのまま配信できる。

**Tech Stack:** React 18 UMD、babel-standalone@6.26.0、Tailwind CDN、Node 22 の `node --test`（単体テスト）、プリインストールの Playwright + Chromium（E2E）

**Spec:** `docs/superpowers/specs/2026-12-05-bcw-comb-app-design.md`

## Global Constraints

- `bcw.html` の JSX では `<>...</>`、`?.`、`??` を使わない（babel 6 で画面が真っ白になる。コミット 6d32ed4）。`<React.Fragment>` と `&&` / 三項演算子を使う。オブジェクトスプレッド `{...x}` は `cfir2.html` で動作実績があるので使ってよい。
- `bcw-data.js` / `bcw-logic.js` は ES2015 まで（`const`/アロー関数は可、`?.`、`??`、クラスフィールドは不可）。
- CDN の URL は `cfir2.html` と同じものを使う（react@18、react-dom@18、babel-standalone@6、cdn.tailwindcss.com）。
- localStorage キー：`n4i_bcw_library_v1`。JSON の `schema` は `"n4i-bcw/1"`。
- 判定のしきい値：**50未満＝重点課題、50〜74＝要注意、75以上＝強み**。要素スコア＝(平均−1)/4×100。
- APEASE 係数 = 0.2 + 0.8 × (合計/10)。未評価は 1 として計算する。評価対象は必要度の上位5つ。
- 必要度：対応要素のうち75未満のものについて最大の (100−スコア) を基本値とし、該当要素が1つ増えるごとに +10%（上限 +30%）。全候補の最大値で割って 0〜1 にする。
- 優先度 = 必要度 × APEASE 係数。段：上位2＝「最優先」、次の2＝「次に取り組む」、残り＝「検討」。
- 強制（coercion）と制限（restriction）には、順位にかかわらず注意書き「単独で用いず、他の介入と組み合わせてください」を表示する。
- 根拠のない組み合わせは出典を空欄にし、「この組み合わせを直接検証した研究は限られます」と表示する。
- 画面の言葉づかい：「弱点」は使わず「伸びしろ」「重点課題」と書く。「この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません」を診断画面に表示する。
- 配色は既存ページの teal / slate 系。印刷は A4 縦。
- 患者情報を入力させない。記入者は任意。
- 文献 PDF は OA（再配布可）のものだけをコミットする。

## Review Focus

1. **localStorage が使えない、または例外を投げる**（共用PC、InPrivate、容量超過）→ アプリは動き続け、「この端末では自動保存できません。ファイルに保存してください」と表示する。→ Task 3 にテストを置く。
2. **不正な JSON や別アプリの JSON を読み込む**（`cfir2.html` の書き出しファイルなど）→ 落ちずに「このアプリのファイルではありません」と表示する。同じ id はその件だけ上書きするか確認する。→ Task 2（`parseImport`）と Task 7 にテストを置く。
3. **重点課題も要注意もない／全問「わからない」** → 介入候補が空になる。NaN や空白画面ではなく「現状の強みを維持しましょう」または「判定に必要な回答が不足しています」を表示する。→ Task 2 と Task 5 にテストを置く。
4. **部署名に `/` `\` `:` などファイル名に使えない文字が入る** → 書き出しファイル名ではそれらを `_` に置き換える。→ Task 2 にテストを置く。
5. **実際の babel-standalone@6 で JSX が解釈できない** → 各画面タスクの E2E を、ローカルに置いた babel 6.26.0 で実行し、ページエラーが0件であることを確認する。→ Task 3〜7 にテストを置く。

---

## File Structure

| ファイル | 役割 |
|---|---|
| `bcw-data.js`（新規） | 内容データ：COM-B 要素、12問、介入機能9つ、Michie 対応表、項目プリセット10件（例文・具体例つき）、BCT 例、文献リスト、部署プリセット |
| `bcw-logic.js`（新規） | 純粋関数：採点、判定、必要度、候補、APEASE、優先度、書き出し／読み込みの検証、ファイル名、CSV |
| `bcw.html`（新規） | React 画面：ライブラリ、①〜⑤、比較ビュー、印刷 CSS |
| `tests/unit/*.test.js`（新規） | `node --test` 用 |
| `tests/e2e/bcw.e2e.js`、`tests/e2e/harness.js`（新規） | Playwright。CDN をローカルの vendor に差し替える |
| `tests/vendor/`（新規、.gitignore） | `npm pack` で取得した babel-standalone@6.26.0、react@18、react-dom@18 |
| `references/`（新規） | OA 論文 PDF と `README.md`（入手リスト） |
| `index.html`、`cfir2.html`（変更） | 新ページへのリンクを1つ追加 |

E2E ハーネス：`tests/e2e/harness.js` の `openApp(page)` は `page.route` で unpkg の3つの URL を `tests/vendor/` のファイルに差し替え、`cdn.tailwindcss.com` と Google Fonts は空の 200 応答にする。`file://` で `bcw.html` を開き、`pageerror` を配列に集めて返す。この環境では unpkg が遮断されているため、差し替えが必要。

---

### Task 1: 内容データ `bcw-data.js`

**Files:**
- Create: `bcw-data.js`
- Test: `tests/unit/data.test.js`

**Interfaces:**
- Produces: `BCW_DATA = { COMPONENTS, QUESTIONS, FUNCTIONS, MATRIX, THEMES, DEPT_PRESETS, REFERENCES, DISCLAIMER }`
  - `COMPONENTS`: `[{ id, name, group, plain }]`。id は `cap_phys, cap_psy, opp_phys, opp_soc, mot_ref, mot_auto` の6つで、この順に並べる
  - `QUESTIONS`: `[{ id: 'cap_phys_1', comp: 'cap_phys', text: 'スタッフは{行動}を正しい手技で行える' }, ...]` 12件。文面は設計書 §5② の表のとおり
  - `FUNCTIONS`: `{ education, persuasion, incentivisation, coercion, training, restriction, environmental_restructuring, modelling, enablement }`。各要素は `{ id, name, plain, bcts: string[], caution: boolean }`。`caution` は coercion と restriction だけ true
  - `MATRIX`: `{ [compId]: fnId[] }`。設計書 §5④ の表のとおり（実装者は Michie 2011 の原著 Table と照合する）
  - `THEMES`: `[{ id, name, target: { who, whenWhere, what }, examples: { [fnId]: { text, refs: string[] } } }]`。設計書 §8 の10件
  - `REFERENCES`: `{ [refId]: { short, citation, doi, oa: boolean } }`。設計書 §7 の11件
- 臨床文面（`examples[].text`）は下書き扱い。ファイル冒頭のコメントに「公開前に ICN が確認すること」と書く

- [ ] **Step 1: Write the failing test** `tests/unit/data.test.js`

```js
const D = require('../../bcw-data.js');
test('6 components in fixed order', () => assert.deepStrictEqual(D.COMPONENTS.map(c=>c.id), ['cap_phys','cap_psy','opp_phys','opp_soc','mot_ref','mot_auto']));
test('12 questions, 2 per component, all contain {行動}', ...);   // 各要素2問ずつ、text に '{行動}' を含む
test('matrix matches Michie 2011', () => assert.deepStrictEqual(D.MATRIX.cap_phys.sort(), ['enablement','training']) /* 6要素すべて設計書の表どおり */);
test('9 functions; caution only coercion & restriction', ...);
test('10 themes; every theme has an example for every function', ...);
test('every ref id used in examples exists in REFERENCES', ...);
test('hand hygiene theme cites at least gould2017 and allegranzi2013', ...);
```

- [ ] **Step 2: Run** `node --test tests/unit/data.test.js` → Expected: FAIL（Cannot find module）
- [ ] **Step 3: Implement `bcw-data.js`**。末尾は `if (typeof module !== 'undefined') module.exports = BCW_DATA; else window.BCW_DATA = BCW_DATA;`。具体例の文面は設計書 §7 の文献と各学会ガイドラインに基づいて書く。直接の根拠がない組み合わせは `refs: []` にする
- [ ] **Step 4: Run** `node --test tests/unit/data.test.js` → Expected: PASS
- [ ] **Step 5: Commit** `git add bcw-data.js tests/unit/data.test.js && git commit -m "feat(bcw): add COM-B/BCW content data"`

### Task 2: ロジック `bcw-logic.js`

**Files:**
- Create: `bcw-logic.js`
- Test: `tests/unit/logic.test.js`

**Interfaces:**
- Consumes: `BCW_DATA`（Node では require、ブラウザでは `window.BCW_DATA`）
- Produces（`window.BCW` / `module.exports`）:
  - `componentScores(answers) -> { [compId]: number|null }`：値は 1〜5 または null（わからない）。2問とも null なら null
  - `classify(score) -> 'focus'|'watch'|'strength'|'unknown'`
  - `needScores(scores) -> { [fnId]: number }`：0〜1。候補がなければ `{}`
  - `topCandidates(needs, n=5) -> fnId[]`：同点の場合は FUNCTIONS の定義順
  - `apeaseFactor(ratings) -> number`：ratings は `{P,A,Ac,S,E}`。値は 0|1|2|undefined
  - `prioritize(needs, apeaseByFn) -> [{ fn, need, factor, priority, tier: 'top'|'next'|'consider', sources: compId[] }]`：priority の降順。`sources` は理由の表示に使う
  - `newAssessment(partial) -> Assessment`：設計書 §6 の形。`schema: 'n4i-bcw/1'`、id は `crypto.randomUUID` があれば使い、なければ時刻＋乱数
  - `parseImport(text) -> { ok: true, items: Assessment[] } | { ok: false, error: string }`：単独のオブジェクトも配列も受け付ける。`schema` が違うものは error「このアプリのファイルではありません」
  - `exportFilename(a) -> string`：`BCW_{dept}_{theme先頭10字}_{date}.json`。`/\\:*?"<>|` と空白は `_` に置き換える
  - `toCSV(assessments) -> string`：BOM 付き。列は 部署, 項目, 評価日, 6要素スコア, 最優先1, 最優先2

- [ ] **Step 1: Write the failing tests** `tests/unit/logic.test.js`

```js
test('score mapping', () => { assert.strictEqual(L.componentScores({cap_phys_1:5,cap_phys_2:3}).cap_phys, 75); });
test('both unknown -> null', () => assert.strictEqual(L.componentScores({cap_phys_1:null,cap_phys_2:null}).cap_phys, null));
test('classify thresholds', () => assert.deepStrictEqual([49.9,50,74.9,75,null].map(L.classify), ['focus','watch','watch','strength','unknown']));
test('need: max gap + 10% per extra weak comp, cap +30%', () => {
  // opp_phys=25(gap75), opp_soc=50(gap50), others 100
  const n = L.needScores({cap_phys:100,cap_psy:100,opp_phys:25,opp_soc:50,mot_ref:100,mot_auto:100});
  // env_restructuring & enablement: 75*1.1=82.5 (max -> 1.0); restriction: 82.5 -> 1.0; modelling: 50 -> 50/82.5
  assert.strictEqual(n.enablement, 1); assert.ok(Math.abs(n.modelling - 50/82.5) < 1e-9);
  assert.strictEqual(n.education, undefined);
});
test('deep single gap beats broad shallow gaps', () => {
  // mot_ref=0 (gap100), other five = 70 (gap30)
  // education: max(30,100)*1.1=110 -> 1.0 ; persuasion: 110 -> 1.0 ; enablement: 30*1.3=39 -> 39/110
  const n = L.needScores({cap_phys:70,cap_psy:70,opp_phys:70,opp_soc:70,mot_ref:0,mot_auto:70});
  assert.strictEqual(n.education, 1); assert.ok(Math.abs(n.enablement - 39/110) < 1e-9);
});
test('no weak components -> empty', () => assert.deepStrictEqual(L.needScores({cap_phys:80,cap_psy:80,opp_phys:80,opp_soc:80,mot_ref:80,mot_auto:80}), {}));
test('all null -> empty', ...);
test('apeaseFactor', () => { assert.strictEqual(L.apeaseFactor({P:2,A:2,Ac:2,S:2,E:2}), 1); assert.strictEqual(L.apeaseFactor({}), 0.6); assert.strictEqual(L.apeaseFactor({P:0,A:0,Ac:0,S:0,E:0}), 0.2); });
test('prioritize tiers 2/2/rest', ...);
test('parseImport rejects cfir2 file and garbage', () => { assert.strictEqual(L.parseImport('{"dept":"x","ratings":{}}').ok, false); assert.strictEqual(L.parseImport('not json').ok, false); });
test('parseImport accepts single and array', ...);
test('exportFilename sanitizes', () => assert.strictEqual(L.exportFilename({dept:'外来/内科', theme:'手指衛生（5つのタイミング）', date:'2026-12-05'}), 'BCW_外来_内科_手指衛生（5つのタイミ_2026-12-05.json'));
test('toCSV has BOM and header', ...);
```


- [ ] **Step 2: Run** `node --test tests/unit/logic.test.js` → FAIL
- [ ] **Step 3: Implement** the signatures above in `bcw-logic.js`（末尾ガードは Task 1 と同じ）
- [ ] **Step 4: Run** `node --test tests/unit/` → PASS
- [ ] **Step 5: Commit** `feat(bcw): scoring, prioritisation, import/export logic`

### Task 3: 画面の骨組み、ライブラリ、① 設定、保存

**Files:**
- Create: `bcw.html`, `tests/e2e/harness.js`, `tests/e2e/bcw.e2e.js`, `.gitignore`（`tests/vendor/`）, `tests/vendor/README.md`（取得コマンド：`npm pack babel-standalone@6 react@18 react-dom@18` を展開）
- Test: `tests/e2e/bcw.e2e.js`

**Interfaces:**
- Consumes: `window.BCW_DATA`, `window.BCW`（`<script src="bcw-data.js">`、`<script src="bcw-logic.js">` を babel スクリプトより前に読み込む）
- Produces: `App` が保持する状態 `{ view: 'library'|'wizard'|'compare', step: 1..5, current: Assessment, library: Assessment[], dirtySinceExport: boolean }`。保存用関数 `storageLoad() / storageSave(lib) -> boolean`（例外は内部で捕捉し、失敗時は false を返す）
- E2E ハーネス：`openApp(page, { blockStorage?: boolean }) -> { errors: string[] }`

- [ ] **Step 1: Write failing E2E tests**
  - `renders library with no page errors under babel 6`：見出し「BCW×COM-B」が表示され、`errors.length === 0`
  - `create assessment: theme preset fills target behaviour`：「新規作成」→ 部署「ICU/HCU」→ 項目「手指衛生（5つのタイミング）」を選ぶと、ターゲット行動の「何を」欄が THEMES の値で埋まる
  - `persists to localStorage and reloads`
  - `localStorage blocked -> warning shown, app usable`：`blockStorage: true` のとき `Storage.prototype.setItem` が例外を投げる。「この端末では自動保存できません」が表示され、①から②へ進める
  - `export button visible on library and wizard; dirty banner after edit`
- [ ] **Step 2: Run** `node tests/e2e/bcw.e2e.js` → FAIL
- [ ] **Step 3: Implement** `bcw.html`：ヘッダー、ライブラリ（一覧、新規、削除、読み込み、全件書き出し）、ステップ表示 `['1 設定','2 COM-B診断','3 診断結果','4 介入の優先順位','5 実施計画・出力']`、① 設定フォーム
- [ ] **Step 4: Run** E2E → PASS
- [ ] **Step 5: Commit** `feat(bcw): app shell, library, settings step, storage fallback`

### Task 4: ② 診断と ③ 結果（レーダー図）

**Files:** Modify `bcw.html`; Test `tests/e2e/bcw.e2e.js`

**Interfaces:**
- Consumes: `BCW.componentScores`, `BCW.classify`
- Produces: `RadarChart({ scores })`：SVG、6軸、0/25/50/75/100 の同心円、null の要素は軸ラベルに「判定不能」と表示する

- [ ] **Step 1: Failing E2E tests**
  - `questions show target behaviour substituted`：`{行動}` が残っていない
  - `disclaimer shown on diagnosis step`（Global Constraints の文言）
  - `answering all 5 -> all components 強み; radar has 6 axes`
  - `all わからない -> 判定不能 and next step shows 判定に必要な回答が不足しています`
  - `no "弱点" text anywhere`
- [ ] **Step 2–4:** Run → FAIL → implement（5段階＋「わからない」ボタン、要素ごとの自由記述、結果画面）→ PASS
- [ ] **Step 5: Commit** `feat(bcw): COM-B diagnosis and results radar`

### Task 5: ④ APEASE と優先順位

**Files:** Modify `bcw.html`; Test `tests/e2e/bcw.e2e.js`

**Interfaces:**
- Consumes: `BCW.needScores`, `BCW.topCandidates`, `BCW.apeaseFactor`, `BCW.prioritize`, `BCW_DATA.THEMES[].examples`, `BCW_DATA.REFERENCES`
- Produces: `current.apease[fnId] = {P,A,Ac,S,E}`

- [ ] **Step 1: Failing E2E tests**
  - `only top 5 candidates are rated; others listed as その他の候補`
  - `rating card shows theme-specific example text, not only function name`
  - `changing APEASE reorders list and tier labels 最優先/次に取り組む/検討`
  - `coercion/restriction always show caution text`
  - `example without refs shows 'この組み合わせを直接検証した研究は限られます'`
  - `rationale names source components (e.g. 物理的機会)`
  - `no weak components -> '現状の強みを維持しましょう'`
- [ ] **Step 2–4:** Run → FAIL → implement → PASS
- [ ] **Step 5: Commit** `feat(bcw): APEASE rating and prioritised interventions`

### Task 6: ⑤ 実施計画、印刷、書き出し

**Files:** Modify `bcw.html`; Test `tests/e2e/bcw.e2e.js`

**Interfaces:**
- Consumes: `BCW.exportFilename`, `prioritize` の結果
- Produces: `current.plan: [{ fn, action, owner, due, metric }]`, `current.reassessDate`

- [ ] **Step 1: Failing E2E tests**
  - `plan rows prefilled from 最優先 interventions; editable`
  - `export downloads file named by exportFilename and clears dirty banner`（Playwright の `waitForEvent('download')`）
  - `re-import the downloaded file restores identical assessment`
  - `print media: only #printable-area visible`（`page.emulateMedia({media:'print'})` のあと、ヘッダーとボタン類が非表示）
- [ ] **Step 2–4:** Run → FAIL → implement → PASS
- [ ] **Step 5: Commit** `feat(bcw): action plan, print and JSON export`

### Task 7: ICT 比較ビュー

**Files:** Modify `bcw.html`; Test `tests/e2e/bcw.e2e.js`

**Interfaces:**
- Consumes: `BCW.parseImport`, `BCW.toCSV`, `BCW.prioritize`
- Produces: 比較ビューの状態 `{ rows: Assessment[], filterDept, filterTheme }`（ライブラリとは別に持ち、localStorage には保存しない）

- [ ] **Step 1: Failing E2E tests**
  - `loads 3 files via file input; table shows 3 rows with 6 colored score cells`
  - `bad file and cfir2 file are rejected with message; good files still load`
  - `same dept×theme rows sorted by date`
  - `filters by dept`
  - `CSV download has BOM`
- [ ] **Step 2–4:** Run → FAIL → implement（ヘッダーの「ICT 比較ビュー」タブ、ドラッグ＆ドロップ、ヒートマップの色は classify に対応）→ PASS
- [ ] **Step 5: Commit** `feat(bcw): ICT comparison view`

### Task 8: 文献 PDF、アプリ内の参考文献、サイト内リンク

**Files:**
- Create: `references/README.md`, `references/*.pdf`（OA のみ）
- Modify: `bcw.html`（参考文献モーダル）, `index.html`, `cfir2.html`（ナビに「BCW×COM-B」リンクを1つ追加）

- [ ] **Step 1:** PubMed のメタデータで `REFERENCES` の書誌（著者、年、巻、頁、DOI）を照合し、ずれがあれば `bcw-data.js` を直す
- [ ] **Step 2:** OA の PDF（PMC3096582、PMC6483670、PMC11934852、PMC6464541、ほかに見つかった OA のもの）を `references/{refId}.pdf` に保存する。`file` コマンドで PDF であることを確かめる（HTML のエラーページを保存しない）
- [ ] **Step 3:** `references/README.md` に全11件を載せ、保存済み／要手動入手（購読誌）を明記する
- [ ] **Step 4: Failing E2E** `references modal lists 11 refs with DOI links` → implement → PASS
- [ ] **Step 5:** `index.html` と `cfir2.html` のリンクを追加し、両ページの既存 E2E 相当の確認（ページエラー0件）を harness で実行する
- [ ] **Step 6: Commit** `docs(bcw): references and cross-links`

### Task 9: 最終確認

- [ ] `node --test tests/unit/` と `node tests/e2e/bcw.e2e.js` をすべて PASS させる
- [ ] 実際の babel-standalone@6.26.0 で、①〜⑤と比較ビューを通しでクリックし、ページエラー0件を確認する。各画面のスクリーンショット（deviceScaleFactor 2）をスクラッチパッドに保存する
- [ ] 設計書 §2「失敗とみなす状態」の4項目を画面で確認する
- [ ] プッシュする
