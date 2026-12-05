/*
 * bcw-data.js — 行動変容ホイール（BCW）× COM-B 感染対策診断アプリの内容データ
 *
 * 【重要】THEMES[].examples[].text（臨床の具体例の文面）は下書きです。
 *        公開前に ICN（感染管理認定看護師）が確認すること。
 *        出典（refs）は、その文献が「その項目×その介入機能」の組み合わせを
 *        実際に支持している場合だけ付けています。直接の根拠がない組み合わせは refs: [] です。
 *
 * MATRIX について：
 *   COM-B モデルは Michie ら 2011（Implement Sci 6:42, REFERENCES.michie2011）による。
 *   COM-B 要素×介入機能の対応表（MATRIX）は、Michie, Atkins & West 2014
 *   『The Behaviour Change Wheel: A Guide to Designing Interventions』（REFERENCES.michie2014）の
 *   対応表に従う（設計書 §5④）。参考：2011 年原著の Table 2 では、自動的動機に
 *   「トレーニング」、社会的機会に「モデリング」が含まれていない。
 *
 * ES2015 まで（?. や ?? は使わない）。Node では require、ブラウザでは window.BCW_DATA。
 */
var BCW_DATA = (function () {
  var COMPONENTS = [
    { id: 'cap_phys', name: '身体的能力', group: 'C', plain: '手技を正しく行える体の技術や体力（手荒れ・負担がないことも含む）' },
    { id: 'cap_psy', name: '心理的能力', group: 'C', plain: '必要な場面やタイミングを知っていて、理由を理解し、判断できること' },
    { id: 'opp_phys', name: '物理的機会', group: 'O', plain: '物品・時間・場所など、行動しやすい環境が整っていること' },
    { id: 'opp_soc', name: '社会的機会', group: 'O', plain: '部署の雰囲気や周りの人の行動など、行動を後押しする人間関係や文化' },
    { id: 'mot_ref', name: '内省的動機', group: 'M', plain: '「大切だ」「自分の役割だ」と考えて、やろうと決めている気持ち' },
    { id: 'mot_auto', name: '自動的動機', group: 'M', plain: '習慣や感情など、意識しなくても自然に体が動く仕組み' }
  ];

  var QUESTIONS = [
    { id: 'cap_phys_1', comp: 'cap_phys', text: 'スタッフは{行動}を正しい手技で行える' },
    { id: 'cap_phys_2', comp: 'cap_phys', text: '手荒れや身体的負担など、{行動}を妨げる体の問題は少ない' },
    { id: 'cap_psy_1', comp: 'cap_psy', text: 'スタッフは{行動}が必要な場面・タイミングを説明できる' },
    { id: 'cap_psy_2', comp: 'cap_psy', text: 'スタッフは{行動}の目的と根拠を理解している' },
    { id: 'opp_phys_1', comp: 'opp_phys', text: '{行動}に必要な物品は、必要な場所にいつも揃っている' },
    { id: 'opp_phys_2', comp: 'opp_phys', text: '忙しい時間帯でも{行動}を行う時間的余裕がある' },
    { id: 'opp_soc_1', comp: 'opp_soc', text: '部署では、{行動}を行うのが当たり前という雰囲気がある' },
    { id: 'opp_soc_2', comp: 'opp_soc', text: '先輩や医師も{行動}を実践しており、声をかけ合える' },
    { id: 'mot_ref_1', comp: 'mot_ref', text: 'スタッフは{行動}が患者と自分を守るために重要だと考えている' },
    { id: 'mot_ref_2', comp: 'mot_ref', text: 'スタッフは{行動}を自分の役割だと考えている' },
    { id: 'mot_auto_1', comp: 'mot_auto', text: '{行動}は意識しなくても習慣として行われている' },
    { id: 'mot_auto_2', comp: 'mot_auto', text: '忙しいときでも{行動}を後回しにしたくない気持ちがある' }
  ];

  var FUNCTIONS = {
    education: { id: 'education', name: '教育', plain: '知識や理解を深める（なぜ必要か、いつ行うかを伝える）', bcts: ['健康への影響に関する情報', '行動の手順の説明', 'フィードバック'], caution: false },
    persuasion: { id: 'persuasion', name: '説得', plain: '言葉や事例で「やろう」という気持ちを引き出す', bcts: ['信頼できる情報源', '結果の顕在化（事例・データの提示）', '行動に関するフィードバック'], caution: false },
    incentivisation: { id: 'incentivisation', name: 'インセンティブ', plain: 'できたことを認め、ほめる・表彰するなど、報われる見通しをつくる', bcts: ['社会的報酬（称賛・承認）', '目標達成への報酬', '行動のセルフモニタリング'], caution: false },
    coercion: { id: 'coercion', name: '強制', plain: '行わないと不利益があるという見通しをつくる（単独では使わない）', bcts: ['行動に関するフィードバック', '未達成時の結果の予告', 'コミットメント'], caution: true },
    training: { id: 'training', name: 'トレーニング', plain: '実技や練習を通して手技を身につける', bcts: ['行動の実演', '反復練習', '技能に関するフィードバック', '段階的な課題'], caution: false },
    restriction: { id: 'restriction', name: '制限', plain: 'ルールで望ましくない行動の機会を減らす（単独では使わない）', bcts: ['ルールの設定', '環境の制限', '行動の代替'], caution: true },
    environmental_restructuring: { id: 'environmental_restructuring', name: '環境再構成', plain: '物の置き場所や仕組みを変えて、行動しやすくする', bcts: ['物理的環境の再構成', '行動の手がかり（プロンプト）', 'ものの追加'], caution: false },
    modelling: { id: 'modelling', name: 'モデリング', plain: '先輩やリーダーが手本を見せ、まねしたくなるようにする', bcts: ['行動の実演（手本）', '社会的比較', '社会的支援'], caution: false },
    enablement: { id: 'enablement', name: 'イネーブルメント', plain: '障害を取り除き、支援や仕組みで「できる」状態をつくる', bcts: ['問題解決', '目標設定', 'フィードバック', '社会的支援（実際的）'], caution: false }
  };

  var MATRIX = {
    cap_phys: ['training', 'enablement'],
    cap_psy: ['education', 'training', 'enablement'],
    opp_phys: ['restriction', 'environmental_restructuring', 'enablement'],
    opp_soc: ['restriction', 'environmental_restructuring', 'modelling', 'enablement'],
    mot_ref: ['education', 'persuasion', 'incentivisation', 'coercion'],
    mot_auto: ['persuasion', 'incentivisation', 'coercion', 'training', 'environmental_restructuring', 'modelling', 'enablement']
  };

  function ex(text, refs) { return { text: text, refs: refs || [] }; }

  var THEMES = [
    {
      id: 'hand_hygiene',
      name: '手指衛生（5つのタイミング）',
      target: { who: '病棟看護師', whenWhere: '患者に触れる前など5つのタイミングで', what: 'アルコール手指消毒' },
      examples: {
        education: ex('WHOの「手指衛生の5つのタイミング」と、手を介した伝播の仕組みを、入職時と年1回の研修で説明する。', ['allegranzi2013', 'gould2017']),
        persuasion: ex('直接観察による遵守率と部署の目標値を毎月の部署会で示し、手指を介した伝播事例を共有する。', ['gould2017', 'ivers2025']),
        incentivisation: ex('遵守率が向上した部署やチームを院内報や感染対策委員会で紹介し、取り組みを称える。', []),
        coercion: ex('遵守状況を部署の年間目標・評価項目の一つとして扱い、未達成時は改善計画を立てる（個人を責める使い方はしない）。', []),
        training: ex('入職時と年1回、手指消毒の実技研修を行い、蛍光ローションとブラックライトで擦り残しを確認する。', ['allegranzi2013', 'gould2017']),
        restriction: ex('付け爪・長い爪・指輪や腕時計の着用を禁止し、手指衛生を妨げる要因をルールで減らす（WHOガイドライン）。', []),
        environmental_restructuring: ex('ベッドサイドやカート、病室入口などポイントオブケアに速乾性手指消毒剤を設置し、目に入る位置に手がかり（ポスター等）を置く。', ['allegranzi2013', 'caris2018', 'gould2017']),
        modelling: ex('師長・医師・リンクナースが率先して5つのタイミングで手指消毒を行い、見える形で手本を示す。', []),
        enablement: ex('直接観察と消毒剤使用量のモニタリングを定期的に行って結果を返し、手荒れ対策としてハンドクリームを配備する。', ['gould2017', 'ivers2025', 'allegranzi2013'])
      }
    },
    {
      id: 'ppe',
      name: 'PPEの適切な着脱・廃棄',
      target: { who: '看護師・看護補助者', whenWhere: '接触・飛沫予防策の対象患者のケア時に', what: '個人防護具（PPE）の正しい着脱と廃棄' },
      examples: {
        education: ex('PPEの選択基準（予測される曝露に応じて選ぶ）と、脱衣時に汚染しやすいポイントを説明する。', []),
        persuasion: ex('脱衣時の自己汚染が起こりやすいことを、蛍光剤を使った実演結果などで具体的に示す。', []),
        incentivisation: ex('相互チェックで正しく着脱できたスタッフやチームを部署会で紹介する。', []),
        coercion: ex('PPEの着脱手順の確認を年次の必須研修とし、未受講者には受講を求める。', []),
        training: ex('着用・脱衣の順番（脱衣は手袋→ガウン→手指衛生→ゴーグル→マスク等）を、蛍光剤を用いた実技で練習する。', []),
        restriction: ex('ガウン・手袋を着けたままの病室外への移動やナースステーションへの立ち入りを禁止する。', []),
        environmental_restructuring: ex('病室入口にPPEセットと着脱手順のイラストを掲示し、室内出口近くに廃棄容器と手指消毒剤を置く。', []),
        modelling: ex('リンクナースや先輩が正しい着脱を実演し、新人や異動者と一緒に行う。', []),
        enablement: ex('サイズ違いの手袋やガウンを常備し、脱衣時に声をかけ合う「バディ確認」の仕組みをつくる。', [])
      }
    },
    {
      id: 'env_cleaning',
      name: '環境清拭（高頻度接触面）',
      target: { who: '看護師・看護補助者', whenWhere: '毎日決まった時間と患者の退院・転床時に', what: '高頻度接触面（ベッド柵、オーバーテーブル等）の清拭' },
      examples: {
        education: ex('高頻度接触面が病原体の伝播経路になることと、清拭の範囲・順番（きれいな所から汚れた所へ）を説明する。', []),
        persuasion: ex('ATP測定や蛍光マーカーで清拭前後の汚染状況を見える化し、部署で共有する。', []),
        incentivisation: ex('清拭チェックの達成率が高い部署・チームを感染対策委員会で紹介する。', []),
        coercion: ex('退院時清拭の完了確認を次の患者の入床条件とし、未実施の場合は記録で振り返る。', []),
        training: ex('清拭クロスの使い方（一方向に拭く、1面ごとに替える）を実技で練習する。', []),
        restriction: ex('清拭が終わるまでは次の患者を入床させないルールにする。', []),
        environmental_restructuring: ex('各病室やカートに環境清拭クロスを常備し、清拭対象のチェックリストをベッドサイドに掲示する。', []),
        modelling: ex('リンクナースが清拭の手順を実演し、勤務帯ごとに一緒に行う。', []),
        enablement: ex('担当（看護師・看護補助者・清掃業者）と清拭の時間帯を明確にし、蛍光マーカーでの定期点検と結果の返却を行う。', [])
      }
    },
    {
      id: 'cvc',
      name: '中心静脈カテーテルの管理（日々の必要性評価と早期抜去）',
      target: { who: '担当看護師と主治医', whenWhere: '毎日の回診・カンファレンスで', what: '中心静脈カテーテルの必要性評価と不要時の早期抜去' },
      examples: {
        education: ex('留置日数とともにカテーテル関連血流感染（CLABSI）のリスクが上がることと、抜去を検討する基準を説明する。', []),
        persuasion: ex('部署のCLABSI発生状況やデバイス使用比を定期的に示し、早期抜去の意義を共有する。', []),
        incentivisation: ex('CLABSIゼロ期間の継続を部署会や院内で称える。', []),
        coercion: ex('必要性評価の記録を毎日の必須項目とし、未記録が続く場合は回診で確認する。', []),
        training: ex('挿入部の観察とドレッシング交換、ハブの消毒（スクラブ・ザ・ハブ）を実技で練習する。', []),
        restriction: ex('末梢静脈で代替できる薬剤・輸液のみの場合は中心静脈カテーテルを新たに入れない基準を設ける。', []),
        environmental_restructuring: ex('電子カルテや温度板に「CVC留置日数」と「本日の必要性評価」欄を表示し、回診で確認する手がかりにする。', []),
        modelling: ex('医師と看護師のリーダーが回診で毎日「このカテーテルはまだ必要か」を声に出して確認する。', []),
        enablement: ex('抜去基準を満たす場合に看護師が医師へ抜去を提案できる手順書（チェックリスト）を整備する。', [])
      }
    },
    {
      id: 'urinary_catheter',
      name: '尿道カテーテルの早期抜去',
      target: { who: '担当看護師と主治医', whenWhere: '毎日の勤務帯で', what: '尿道カテーテルの必要性評価と早期抜去' },
      examples: {
        education: ex('適切な留置理由（尿量の厳密な測定、尿閉など）と、留置日数によるカテーテル関連尿路感染（CAUTI）のリスクを説明する。', []),
        persuasion: ex('部署のカテーテル使用比とCAUTI発生状況を示し、抜去後の患者の離床・ADL向上の事例を共有する。', []),
        incentivisation: ex('早期抜去率が向上した部署を感染対策委員会や院内報で紹介する。', []),
        coercion: ex('留置理由の記載を必須とし、理由の記載がない場合は翌日の回診で確認する。', []),
        training: ex('膀胱用超音波（残尿測定）の使い方と、抜去後の排尿評価の手順を練習する。', []),
        restriction: ex('適応のない留置（失禁のみ、看護の手間の軽減など）を行わないルールを定める。', []),
        environmental_restructuring: ex('電子カルテに留置日数と抜去リマインダーを表示し、48時間ごとに必要性評価を促す。', []),
        modelling: ex('リーダー看護師が申し送りで毎日カテーテルの必要性を確認する姿を見せる。', []),
        enablement: ex('適応がなくなった時点で看護師の判断で抜去できる院内プロトコール（看護師主導の抜去手順）を整備する。', [])
      }
    },
    {
      id: 'mdro_contact',
      name: 'MDRO保菌者への接触予防策',
      target: { who: '病棟スタッフ', whenWhere: 'MDRO保菌・感染患者の病室に入るときに', what: '接触予防策（手袋・ガウンの着用と専用物品の使用）' },
      examples: {
        education: ex('MDRO（MRSA、CRE、ESBL産生菌など）の伝播経路と、接触予防策が必要な理由・範囲を説明する。', []),
        persuasion: ex('院内でのMDRO新規検出数や伝播事例を示し、予防策の意義を共有する。', []),
        incentivisation: ex('新規伝播ゼロの期間を部署会で共有し、取り組みを称える。', []),
        coercion: ex('接触予防策の実施状況を定期ラウンドで確認し、指摘事項は部署の改善計画に組み込む。', []),
        training: ex('入室前の着用と退室前の脱衣の手順を、実際の病室の配置で練習する。', []),
        restriction: ex('聴診器や血圧計などの物品を患者専用とし、他患者との共用を禁止する。', []),
        environmental_restructuring: ex('病室入口に接触予防策の表示とPPE・手指消毒剤を置き、カルテにもフラグを表示する。', []),
        modelling: ex('医師やリーダー看護師が入室時に必ず予防策を行い、手本を示す。', []),
        enablement: ex('個室確保やコホーティングの判断手順を明確にし、検出時にICTからすぐ連絡が届く仕組みをつくる。', [])
      }
    },
    {
      id: 'sharps',
      name: '針刺し・切創防止（リキャップ禁止・廃棄容器の使用）',
      target: { who: '注射・採血を行うスタッフ', whenWhere: '使用直後にその場で', what: 'リキャップせずに使用済み鋭利器材を廃棄容器へ捨てること' },
      examples: {
        education: ex('針刺しで感染しうる病原体（HBV、HCV、HIV）と、リキャップ時に事故が多いことを説明する。', []),
        persuasion: ex('院内の針刺し・切創の発生状況と発生場面を示し、防げた事例として共有する。', []),
        incentivisation: ex('針刺しゼロ期間を部署で共有し、安全な行動を称える。', []),
        coercion: ex('針刺し発生時の報告と振り返りを必須とし、再発防止策を部署で立てる（報告者を責めない）。', []),
        training: ex('安全装置付き器材の操作と、携帯型廃棄容器への廃棄を実技で練習する。', []),
        restriction: ex('両手でのリキャップを禁止し、安全装置付き器材が使える場面では通常の針を使わないルールにする。', []),
        environmental_restructuring: ex('処置カートやトレイに携帯型廃棄容器を常備し、ベッドサイドで捨てられるようにする。', []),
        modelling: ex('先輩や医師が使用直後にその場で廃棄する手本を示し、新人と一緒に行う。', []),
        enablement: ex('安全装置付き器材の導入を進め、廃棄容器が8割程度になったら交換する手順を決める。', [])
      }
    },
    {
      id: 'blood_culture',
      name: '血液培養2セット採取',
      target: { who: '医師・看護師', whenWhere: '菌血症を疑い血液培養を採取するときに', what: '血液培養の2セット採取' },
      examples: {
        education: ex('1セットでは検出感度が下がることや、汚染菌との区別に2セットが必要な理由を説明する。', []),
        persuasion: ex('部署の2セット採取率と汚染率を定期的に示し、診断・治療に役立った事例を共有する。', []),
        incentivisation: ex('2セット採取率が向上した部署を感染対策委員会で紹介する。', []),
        coercion: ex('1セットのみの提出があった場合は検査部から確認の連絡を入れ、理由を記録する。', []),
        training: ex('皮膚消毒とボトル口の消毒、適切な採血量など、汚染を防ぐ採取手技を実技で練習する。', []),
        restriction: ex('オーダー時に1セットのみの選択を原則できないようにする（例外は理由を入力）。', []),
        environmental_restructuring: ex('2セット分のボトル・消毒物品をまとめた採取セットを用意し、電子カルテの初期設定を2セットにする。', []),
        modelling: ex('指導医やリーダー看護師が2セット採取を必ず行い、手順を一緒に確認する。', []),
        enablement: ex('採取手順書を処置室に掲示し、2セット採取率と汚染率を検査部から部署へ定期的に返す。', [])
      }
    },
    {
      id: 'antimicrobial',
      name: '抗菌薬の適正使用（培養結果に基づく見直し）',
      target: { who: '主治医と病棟薬剤師', whenWhere: '培養結果の判明時と投与開始後48〜72時間の時点で', what: '培養結果に基づく抗菌薬の見直し（デエスカレーション・中止の判断）' },
      examples: {
        education: ex('院内のアンチバイオグラムと、培養結果に基づく狭域化・中止の考え方を研修で説明する。', ['davey2017']),
        persuasion: ex('抗菌薬使用量や見直し実施率を診療科ごとに示し、抗菌薬適正使用支援チーム（AST）が個別に助言する。', ['davey2017', 'ivers2025']),
        incentivisation: ex('見直し実施率が高い診療科を院内で紹介し、取り組みを称える。', []),
        coercion: ex('長期投与や見直し未実施の症例をASTが確認し、診療科への報告対象とする。', []),
        training: ex('症例検討会で培養結果の読み方とデエスカレーションの判断を練習する。', []),
        restriction: ex('広域抗菌薬（カルバペネム系など）を届出制・許可制にする。', ['davey2017']),
        environmental_restructuring: ex('電子カルテで投与開始後72時間時点に見直しを促す表示（タイムアウト）を出す。', ['davey2017']),
        modelling: ex('指導医が回診で培養結果を確認して抗菌薬を見直す過程を、研修医の前で示す。', []),
        enablement: ex('ASTによる処方後監査とフィードバック（prospective audit and feedback）を定期的に行う。', ['davey2017', 'ivers2025'])
      }
    },
    {
      id: 'vaccination',
      name: '職員のワクチン接種',
      target: { who: '全職員', whenWhere: '入職時と毎年のインフルエンザ流行期前に', what: '推奨されるワクチンの接種' },
      examples: {
        education: ex('職員の接種が患者と自分・家族を守ることや、ワクチンの効果と副反応について説明会を開く。', []),
        persuasion: ex('部署別の接種率を示し、接種した職員の声や院内での流行事例を共有する。', []),
        incentivisation: ex('接種率が高い部署を院内で紹介し、取り組みを称える。', []),
        coercion: ex('接種しない場合は理由の申告を求め、流行期のマスク着用など代替策を案内する（不利益な扱いはしない）。', []),
        training: ex('接種を担当する職員向けに、接種手技と副反応への対応を確認する。', []),
        restriction: ex('麻疹・風疹・水痘など抗体のない職員は、感受性のある疾患の患者担当を一時的に外す（院内規程に基づく）。', []),
        environmental_restructuring: ex('勤務時間内に病棟まで出向く巡回接種を行い、予約なしで受けられるようにする。', []),
        modelling: ex('病院長や師長、医師が率先して接種し、その様子を職員に伝える。', []),
        enablement: ex('夜勤者や非常勤職員も受けられるよう複数の日時を設定し、費用を病院が負担する。', [])
      }
    }
  ];

  var DEPT_PRESETS = ['ICT/ICN（感染制御チーム）', '病棟（一般）', 'ICU/HCU', '手術室', '外来', '検査部門', 'リハビリテーション部門', '薬剤部', '栄養部門', '清掃・施設管理', '事務部門'];

  var REFERENCES = {
    michie2011: {
      short: 'Michie ら 2011（行動変容ホイール）',
      citation: 'Michie S, van Stralen MM, West R. The behaviour change wheel: a new method for characterising and designing behaviour change interventions. Implement Sci. 2011;6:42.',
      doi: '10.1186/1748-5908-6-42',
      oa: true
    },
    michie2014: {
      short: 'Michie ら 2014（BCW ガイド：COM-B と介入機能の対応表）',
      citation: 'Michie S, Atkins L, West R. The Behaviour Change Wheel: A Guide to Designing Interventions. London: Silverback Publishing; 2014.',
      doi: '',
      oa: false
    },
    keyworth2020: {
      short: 'Keyworth ら 2020（COM-B 簡易尺度）',
      citation: 'Keyworth C, Epton T, Goldthorpe J, Calam R, Armitage CJ. Acceptability, reliability, and validity of a brief measure of capabilities, opportunities, and motivations ("COM-B"). Br J Health Psychol. 2020;25(3):474-501.',
      doi: '10.1111/bjhp.12417',
      oa: false
    },
    gould2017: {
      short: 'Gould ら 2017（手指衛生介入の Cochrane レビュー）',
      citation: 'Gould DJ, Moralejo D, Drey N, Chudleigh JH, Taljaard M. Interventions to improve hand hygiene compliance in patient care. Cochrane Database Syst Rev. 2017;9:CD005186.',
      doi: '10.1002/14651858.CD005186.pub4',
      oa: true
    },
    allegranzi2013: {
      short: 'Allegranzi ら 2013（WHO 多角的手指衛生戦略）',
      citation: "Allegranzi B, Gayet-Ageron A, Damani N, et al. Global implementation of WHO's multimodal strategy for improvement of hand hygiene: a quasi-experimental study. Lancet Infect Dis. 2013;13(10):843-51.",
      doi: '10.1016/S1473-3099(13)70163-4',
      oa: false
    },
    lydon2017: {
      short: 'Lydon ら 2017（ICU の手指衛生介入を BCW で分類）',
      citation: 'Lydon S, Power M, McSharry J, et al. Interventions to improve hand hygiene compliance in the ICU: a systematic review. Crit Care Med. 2017;45(11):e1165-e1172.',
      doi: '10.1097/CCM.0000000000002691',
      oa: false
    },
    edwards2012: {
      short: 'Edwards ら 2012（感染対策と行動変容の系統的レビュー）',
      citation: 'Edwards R, Charani E, Sevdalis N, et al. Optimisation of infection prevention and control in acute health care by use of behaviour change: a systematic review. Lancet Infect Dis. 2012;12(4):318-29.',
      doi: '10.1016/S1473-3099(11)70283-3',
      oa: false
    },
    srigley2015: {
      short: 'Srigley ら 2015（手指衛生と行動変容理論）',
      citation: "Srigley JA, Corace K, Hargadon DP, et al. Applying psychological frameworks of behaviour change to improve healthcare worker hand hygiene: a systematic review. J Hosp Infect. 2015;91(3):202-10.",
      doi: '10.1016/j.jhin.2015.06.019',
      oa: false
    },
    ivers2025: {
      short: 'Ivers ら 2025（監査とフィードバックの Cochrane レビュー）',
      citation: 'Ivers NM, et al. Audit and feedback: effects on professional practice. Cochrane Database Syst Rev. 2025;CD000259.pub4.',
      doi: '10.1002/14651858.CD000259.pub4',
      oa: true
    },
    davey2017: {
      short: 'Davey ら 2017（入院患者の抗菌薬処方改善の Cochrane レビュー）',
      citation: 'Davey P, Marwick CA, Scott CL, et al. Interventions to improve antibiotic prescribing practices for hospital inpatients. Cochrane Database Syst Rev. 2017;2:CD003543.',
      doi: '10.1002/14651858.CD003543.pub4',
      oa: true
    },
    caris2018: {
      short: 'Caris ら 2018（ナッジによる手指衛生改善）',
      citation: 'Caris MG, Labuschagne HA, Dekker M, Kramer MHH, van Agtmael MA, Vandenbroucke-Grauls CMJE. Nudging to improve hand hygiene. J Hosp Infect. 2018;98(4):352-358.',
      doi: '10.1016/j.jhin.2017.09.023',
      oa: false
    },
    greene2022: {
      short: 'Greene ら 2022（感染対策における行動変容理論のスコーピングレビュー）',
      citation: 'Greene C, Wilson J. The use of behaviour change theory for infection prevention and control practices in healthcare settings: a scoping review. J Infect Prev. 2022;23(3):108-117.',
      doi: '10.1177/17571774211066779',
      oa: true
    }
  };

  var DISCLAIMER = 'この質問は文献を参考に作成した振り返り用であり、検証済みの尺度ではありません';

  return {
    COMPONENTS: COMPONENTS,
    QUESTIONS: QUESTIONS,
    FUNCTIONS: FUNCTIONS,
    MATRIX: MATRIX,
    THEMES: THEMES,
    DEPT_PRESETS: DEPT_PRESETS,
    REFERENCES: REFERENCES,
    DISCLAIMER: DISCLAIMER
  };
})();

if (typeof module !== 'undefined') module.exports = BCW_DATA; else window.BCW_DATA = BCW_DATA;
