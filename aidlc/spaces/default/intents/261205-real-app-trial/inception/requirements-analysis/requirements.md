# 要求（Requirements）— 実アプリ（mastersmith2 の frontend）での確かめ

## 出どころの読み方

- 上流の文書：意図の文書 `ideation/intent-capture/intent-statement.md`。ツールのコードの知識 `aidlc/spaces/default/codekb/typescript-feature-scale-analyzer-/` の `business-overview.md`・`architecture.md`・`code-structure.md`（と `code-quality-assessment.md` の「実アプリで試すときの危険」）。
- 回答：この段階の質問ファイル `inception/requirements-analysis/requirements-analysis-questions.md` の Q1〜Q5 を `[Q<n>]`、意図の整理の Q1〜Q4 を `[IC-Q<n>]` と書く。
- 前の作業の要求：`aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md` を `[前 FRn]` と書く。

## 1. 意図の分析（Intent analysis）

- TypeScript 版 fsa の PoC を、実際の React のアプリ（mastersmith2 の `frontend`、約 600 ファイル、機能の登録 11 件）で試し、未解決の呼び出し・到達・性能・止まるケースを数字で確かめ、全範囲の作業の優先度を決める材料にする。[IC-Q3]（意図の文書の解く問題）
- このアプリはルートを実行時に決めるので、静的なルート定義からは起点が見つからない。エントリポイント定義に画面の関数を起点として書けるようにすることが、試すための前提になる。[IC-Q1] [Q5]
- ツールの構成（①規模計測 → ②到達解析 → ③按分と出力）と、実アプリで試すときの危険（ルートの読み取りの制約、`React.lazy` の部品が単位にならないこと、呼び出しのグラフの準備がファイルの数の二乗で増えること）は、コードの知識の `architecture.md`・`code-structure.md`・`code-quality-assessment.md` による。

## 2. 機能の要求（Functional requirements）

### FR1 関数を起点に書けるエントリポイント定義

- **FR1.1** エントリポイント定義の機能に、任意の `units` の並びを書けるようにする。各要素はツールのシグネチャの形（`<相対パス>#<名前>`。例：`src/features/useradmin/UserAdminPage.tsx#UserAdminPage`）の文字列とする。相対パスは、`fsa analyze` の `--project-root` に渡す解析の対象ルートからの相対パス（`/` 区切り）で、エントリポイント定義のファイルの置き場所には左右されない。機能ごとに `routes` と `units` のどちらか 1 つ以上がなければ誤りとする。[Q5]
  - 合否：`units` だけの機能、`routes` だけの機能、両方の機能を読める。どちらもない機能、空の文字列、空白を含む値、`#` を含まない値、同じ機能の中の重複は、ファイル・行・項目・直し方を示して終了コード 1 になる。
- **FR1.2** `units` の各シグネチャに完全に一致する単位を、その機能の起点（`ENTRY_POINT`）とする。一致する単位がなければ誤りにせず、機能 ID とシグネチャを示した警告を標準エラーと `report.md` の要確認の節に出して、ほかの起点と機能の解析を続ける（ルートが見つからないときと同じ扱い）。[Q5] [前 FR5.3]
  - 合否：単体のテストで、一致する単位が起点になり、一致しないシグネチャが警告になって終了コードが 0 のままである。
- **FR1.3** `routes` だけの今までの定義は、変えずにそのまま読めて、結果も変わらない。[Q5]
  - 合否：前の作業のテスト 37 件がすべて通る。

### FR2 実アプリでの実行

- **FR2.1** mastersmith2 の `frontend` の機能の登録（`src/features/*/registration.ts`）11 件のすべてを、登録の `featureId` ごとに 1 機能として定義したエントリポイント定義を作る。各機能の `units` には、その登録の `routes` の `screen` が遅延読み込みしている画面の関数（`lazy(() => import('./X').then((m) => ({ default: m.X })))` の `./X` のファイルの `X`）を書く。[IC-Q2] [Q5]
  - 1 つの機能の中では、同じ画面の関数を 1 度だけ書く（複数のルートが同じ画面を使う roleadmin の `RoleDetailPage` なども 1 度だけ）。登録に画面が 1 つもない機能があれば、その機能は定義に入れず、理由を結果に記録する。[Q5]
  - 定義のファイルは `samples/mastersmith2/entrypoints.yaml` に置く。
  - 合否：11 機能すべてが定義にあり（画面のない機能を除く）、各機能の起点が警告なしに単位に当たる（当たらないものは理由を結果に記録する）。
- **FR2.2** `tsconfig.json` のとおりに、対象ルートを mastersmith2 の `frontend` のディレクトリにして解析する：`node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out`。ツールに除外の指定は足さない。[Q1]
- **FR2.3** 解析の経過時間と終了コードを記録する。実行には 10 分（600 秒）のタイムアウトを付け、超えたら打ち切って「止まった」と記録する。経過時間は、コマンドを起動した時刻から終了した時刻まで（`/usr/bin/time -p` の `real`）とする。終了コード 3 で終わるか、10 分を超えても終わらないことを「止まる」とする。一部のファイルを解析不可として飛ばして終わるのは止まったとみなさず、件数と理由を記録する。[Q2] [IC-Q3]
- **FR2.4** 止まった場合、または前の作業の要求に明らかに反する結果が出た場合は、AI が直す候補を根拠（再現の手順・該当のコード）とともに挙げ、直すかどうかは依頼者が決める。直すと決まったものだけをこの作業で直し、ほかは記録して全範囲の作業に回す。[Q3] [IC-Q4]

### FR3 数字の記録

- **FR3.1** 次を数字で記録する：総量の整合（code・comment・blank の全体総量と判定）、機能ごとの規模（code・comment・blank と内訳）、`UNREACHED`・`UNATTRIBUTED`・`UNPARSED` の枠、未解決の呼び出しの件数と理由ごとの内訳、解析不可のファイルの件数と理由、解析の経過時間。[IC-Q3]
- **FR3.2** `e2e` の下のファイルと、設定のファイル（`tsconfig.json` の `include` にある `vite.config.ts`・`vitest.config.ts`・`vitest.setup.ts`・`playwright.config.ts`・`playwright-secret-check-reporter.ts`）の code・comment・blank の行数を、ツールの行の分類と同じ決まりで数え、結果の中で分けて記録する。[Q1]
  - 数えるスクリプトは `samples/mastersmith2/count-lines.ts` に置き、ツールの行の分類（`src/measure/lines.ts`）を呼ぶ。結果の文書では、機能・枠の表とは別の表にする。
  - 合否：数えた e2e と設定のファイルの行数が、どの機能からも到達しないので `UNREACHED` の枠の行数以下であり、`src` の行数と合わせた合計が、ツールの全体総量（`reconciliation.json` の `grandTotals`）と code・comment・blank のそれぞれで一致する（独立した突き合わせ）。
- **FR3.3** 未解決の呼び出しは、理由ごとの件数に加え、多い理由について代表の例（ファイル・行・式）を数件記録する。[IC-Q3]

### FR4 分析のまとめ

- **FR4.1** 数字の記録に加え、全範囲の作業の候補（前の作業の後に挙げた候補 2〜7：解析の精度の改善、按分と入力を Java 版にそろえる、出力と `report` コマンド、`suggest-entrypoints`、品質の土台と配布、対象の広がり）ごとに、この結果から見た優先度（高・中・低）と、その根拠となる数字や観察を書く。根拠には、FR3 で記録した数字の項目を必ず 1 つ以上引く（例：「未解決の呼び出しの `RECEIVER_UNKNOWN` が N 件で全体の M%」）。[Q4]
  - 合否：6 つの候補すべてに優先度と根拠があり、各根拠が FR3 の数字の項目を 1 つ以上引いている。

## 3. 機能以外の要求（Non-functional requirements）

- **NFR1 対象のアプリを変えない**：mastersmith2 の作業ツリーは読むだけにする。解析の前後で、mastersmith2 の `git status --porcelain` が同じである。出力は mastersmith2 の外（このリポジトリの Git の対象外の `fsa-out/`）に書く。[IC-Q1]（意図の文書の範囲）
- **NFR2 手元で完結**：前の作業の NFR3・NFR4（ネットワークに接続しない、解析対象を動かさない）を保つ。[前 FR4.1]
- **NFR3 テスト**：FR1 の変更に、正しい場合と、誤り・境界の場合を 2 つ以上含むテストを足す。前の作業のテスト 37 件と型の確かめを通したままにする。
- **NFR4 結果の書き方**：結果とまとめには、手元の PC の絶対パスを書かない（対象ルートからの相対パスか、`<mastersmith2>` のような置き換えにする）。

## 4. 制約（Constraints）

- 直すのは、試すことを妨げる問題で、依頼者が直すと決めたものだけとする。[IC-Q4] [Q3]
- 合否の閾値は置かない。[IC-Q3]

## 5. 前提（Assumptions）

- 試す対象は、ローカルのクローン `/Users/agawa/Documents/project/git/mastersmith2/frontend`（`develop` のブランチ、変更なし、`node_modules` あり）の今の状態とする。理由：依頼者が指定したリポジトリのクローンで、すぐに試せるため。
- エントリポイント定義と結果とまとめは、このリポジトリの `samples/mastersmith2/` に置く。理由：Java 版の自己計測のサンプル（`samples/self-analysis/`）と同じ置き方で、後から同じ条件で計測し直せるため。ツールの出力そのもの（`fsa-out/`）は Git に入れず、必要な数字を結果の文書に写す。
- e2e と設定のファイルの行数（FR3.2）は、ツールの行の分類の部品を呼ぶ小さな補助のスクリプトで数える。理由：ツールの出力（`report.md`・`reconciliation.json`）にはファイルごとの行数が出ないため。

## 6. 範囲外（Out of scope）

- 機能の登録（`registration.ts`）をツールが読み取ること、除外の glob の指定。[IC-Q1] [Q1]
- 依頼者が直すと決めたもの以外の、精度や性能の改善（記録して全範囲の作業に回す）。[Q3]
- 前の作業の範囲外の事項（`report`・`suggest-entrypoints`、基盤コード定義、`CALL_COUNT`、中間データと jsonl・json・csv、配布の仕組み）。

## 7. 未決の事項（Open questions）

- 画面の関数がほかの画面の部品を共有する量は、実行してみないと分からない。按分の分数の量は結果で見る。
