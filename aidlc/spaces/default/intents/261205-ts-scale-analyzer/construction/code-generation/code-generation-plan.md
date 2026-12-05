# コードの計画（Code Generation Plan）— TypeScript 版 fsa の PoC

## Summary

- Builds: `fsa analyze` の端から端までの一本（行の計測 → 呼び出しのグラフと到達 → EQUAL_REACH の按分 → report.md と reconciliation.json）
- Touches: `package.json`・`tsconfig.json`・`src/`・`test/`（React のフィクスチャ `test/fixtures/react-app/` を含む）
- Tests: 単体のテスト約 12 件と end-to-end のテスト 4 件（Node.js の組み込みのテストランナー）

## 前提として読むもの

- 要求：`aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md`（FR1〜FR7、NFR1〜NFR7。以下の各手順の「要求」の列はこの ID）
- Java 版の規則の出どころ：`../java-feature-scale-analyzer/docs/spec/ja/`（要求の `[Java N 章]`）
- この作業は Unit に分けない 1 回の実装とする（poc のため Units Generation はない）。ユーザーストーリーもないので、各手順は要求の ID に結び付ける。

## 技術の選択

| 項目 | 選んだもの | 理由 |
|---|---|---|
| 実行環境 | Node.js 24 以上（手元は 26.14.0）。TypeScript のソースを Node.js の型の除去でそのまま動かす（ビルドの手順なし） | PoC で配布の仕組みを作らないため、ビルドを挟まずに済む。`erasableSyntaxOnly` で除去できる書き方に限る |
| 構文解析と型の解決 | `typescript@6.0.3`（コンパイラ API） | 最新の 7.x はネイティブ版で JavaScript から使える API（`main`）を持たない。6.x はコンパイラ API が安定している（要求の未決の事項への答え） |
| YAML | `yaml@2.9.1` | 文書・タグ・アンカー・別名を字句の段階で見分けられ、FR1.3 の禁止事項を確かめられる |
| テスト | Node.js の組み込みのテストランナー（`node --test`）と `node:assert/strict` | 依存を足さずに済む |
| 型の確かめ | `tsc --noEmit`（`typescript@6.0.3`） | 実行と別に型の誤りを見つける |

依存は上の 2 つ（`typescript`・`yaml`）だけとし、`package-lock.json` で版を固定する。どちらも Apache-2.0 か ISC で、ツールのライセンス（Apache-2.0）と両立する。

## ソースの構成

| パス | 役割 | 要求 |
|---|---|---|
| `src/cli.ts` | 起動の入口。引数の解釈、各段階を呼ぶ順番、標準出力の進み具合と要約、標準エラーの誤りの表示、終了コード | FR1.1・FR7.4・FR7.5 |
| `src/core/fraction.ts` | 分数（`bigint` の分子・分母、既約、分母 0 は内部エラー）と足し算・掛け算・文字列の形 | FR6.3 |
| `src/core/display.ts` | 表示のための値の加工（制御文字と双方向の文字の制御を `\uXXXX`、200 コードポイントで切る、表のセルの `\|` と改行）と、小数第 2 位の `HALF_UP` の丸め | NFR6・FR6.5 |
| `src/core/errors.ts` | 入力の誤り（項目つきの一覧、最大 20 件の表示）と内部エラーの型 | FR1.2・FR7.5 |
| `src/input/entrypoints.ts` | エントリポイント定義の YAML の読み込みと確かめ | FR1.2・FR1.3 |
| `src/scan/project.ts` | `tsconfig.json` の読み込みと対象ファイルの列挙・除外・並び | FR2.1・FR2.2 |
| `src/measure/lines.ts` | バイト列の読み込み（BOM・U+FFFD）、物理行の区切り（LF・CRLF・CR）、行の種類の分類 | FR3.1・FR3.2 |
| `src/measure/units.ts` | 単位の収集・範囲・シグネチャ、行の帰属、解析不可の判定 | FR3.3〜FR3.7 |
| `src/graph/callGraph.ts` | `ts.Program` と型チェッカーによる呼び出し箇所・外部の呼び出し・未解決の呼び出しの記録 | FR4.1〜FR4.6 |
| `src/graph/routes.ts` | React Router のルート定義の読み取りとパスの結合・正規化 | FR5.1 |
| `src/reach/reach.ts` | 起点の決定と、機能ごとの幅優先のたどり | FR5.2〜FR5.5 |
| `src/allocation/allocate.ts` | `EQUAL_REACH` の按分、単位の外の行の比率、枠、内訳、総量の整合、表示の丸めの注記 | FR6.1〜FR6.5 |
| `src/output/runDirectory.ts` | 実行 ID と実行のディレクトリの作成（既にあれば作り直し、最大 16 回） | FR7.1 |
| `src/output/reconciliation.ts` | `result/reconciliation.json` の書き出し | FR7.2 |
| `src/output/reportMarkdown.ts` | `report.md` の 5 つの節の書き出し | FR7.3・NFR2 |

## 実装の手順

方法は test-after（各層を実装してから、その層のテストを書いて動かす）。

- [x] Step 1：プロジェクトの骨組みを作る。`package.json`（`"type": "module"`、`engines.node >= 24`、`bin` の `fsa` に `src/cli.ts`、`scripts` の `fsa`・`typecheck`）、`tsconfig.json`（`strict`、`noEmit`、`module`・`moduleResolution` を `nodenext`、`allowImportingTsExtensions`、`erasableSyntaxOnly`、`verbatimModuleSyntax`、対象は `src` と `test`。フィクスチャは除く）、`.gitignore` に `node_modules/` と `fsa-out/` を足す（人のファイルなので、この 2 行を足すだけにする）。`npm install --save-exact typescript@6.0.3 yaml@2.9.1` を実行する。— 要求：FR1.1・制約
- [x] Step 2：テストの実行の準備。`node --test` で `test/**/*.test.ts` を動かせることを、空でない最小のテスト 1 件で確かめ、単位ごとのコマンドを `unit-test-instructions.md` に記録する。— 要求：NFR7
- [x] Step 3：共通の部品を実装する（`src/core/fraction.ts`・`display.ts`・`errors.ts`）。— 要求：FR6.3・FR6.5・NFR6
- [x] Step 4：共通の部品のテストを書いて動かす（`test/core.test.ts`：分数の既約と文字列の形・分母 0 の内部エラー、`HALF_UP` の丸め、表示の加工の制御文字と 200 コードポイント）。
- [x] Step 5：入力と走査を実装する（`src/input/entrypoints.ts`・`src/scan/project.ts`）。YAML はまず字句の段階で、タグ・アンカー・別名・2 つめ以降の文書を行つきの誤りにし、そのうえで項目（`schemaVersion`・`features`・`featureId`・`description`・`routes`・`path`）を確かめる。誤りは止めずに集め、行の順に並べる。走査は `ts.readConfigFile` と `ts.parseJsonConfigFileContent` で `tsconfig.json` のファイルの一覧を得て、対象ルートの配下の `.ts`・`.tsx` に絞り、`.d.ts`・`node_modules`・テストのファイルを除き、相対パス（`/` 区切り）の辞書順に並べる。— 要求：FR1.2・FR1.3・FR2.1・FR2.2
- [x] Step 6：入力と走査のテストを書いて動かす（`test/input.test.ts`：正しい定義の読み込み、`featureId` の欠けと重複・知らないキーの誤り、アンカーを含む YAML の誤り。`test/scan.test.ts`：`.d.ts` とテストのファイルが除かれ、並びが辞書順になる）。
- [x] Step 7：行の計測を実装する（`src/measure/lines.ts`）。ファイルはバイト列で読み、BOM を除き、UTF-8 として読めないバイトを U+FFFD に置き換える。物理行は LF・CRLF・単独の CR で区切る。行の種類は、構文木のすべての字句の前後のコメントの範囲を `ts.forEachLeadingCommentRange`・`ts.forEachTrailingCommentRange` で集め、「コメントの範囲の外に空白でない文字がある行は `CODE`、コメントの範囲の中にだけ空白でない文字がある行は `COMMENT`、どちらもない行は `BLANK`」とする。文字列・テンプレートリテラル・正規表現・JSX のテキストの中の `//` はコメントの範囲に入らないので `CODE` になり、テンプレートリテラルとブロックコメントの中の空白だけの行は `BLANK` になる。— 要求：FR3.1・FR3.2
- [x] Step 8：単位と行の帰属を実装する（`src/measure/units.ts`）。FR3.3 の単位（関数宣言、最上位のクラスのメンバー、変数に代入した関数式・アロー関数、既定のエクスポートの関数・クラス、`react` から取り込んだ `memo`・`forwardRef` で包んだもの）を集める。`memo`・`forwardRef` の判定は、型チェッカーではなく取り込み文のモジュール名が `react` であること（名前の取り込み、または `import React from "react"` の `React.memo`）で行う（要求の分析のレビューの指摘 R-08 への対応）。範囲は FR3.5、シグネチャは FR3.4 のとおりとし、重なれば内部エラー。行の持ち主と後ろから前への帰属は FR3.6 のとおりとし、ファイルごとの合計の一致を確かめる（違えば内部エラー）。構文解析の誤り（`parseDiagnostics` が 1 件以上）のファイルは解析不可とし、最初の誤りの文を理由にする。— 要求：FR3.3〜FR3.7
- [x] Step 9：行の計測と単位のテストを書いて動かす（`test/measure.test.ts`：文字列とテンプレートの中の `//`・行末コメント・閉じていないブロックコメントの続き・テンプレートの中の空行、最終行に改行がない場合と CR・CRLF、`memo`・`forwardRef`・`export default () =>` の単位とシグネチャ、JSDoc の帰属とファイル末尾のコメントの未帰属、構文エラーのファイルの解析不可）。
- [x] Step 10：呼び出しのグラフとルートを実装する（`src/graph/callGraph.ts`・`src/graph/routes.ts`）。対象の `tsconfig.json` の設定で `ts.createProgram` を作り、出力はしない。単位の中の呼び出し・`new`・JSX の要素（ドット付きのタグを含む）・2 つの位置の参照（呼び出しと `new` の引数、JSX の属性の値）を FR4.2 のとおりに集め、型チェッカーで宣言を求めて（別名の記号は `getAliasedSymbol` でたどる）、単位に当たれば呼び出し箇所、対象ファイルの外・取り込み先が見つからない・単位でないものは外部の呼び出し、決まらないものは FR4.5 の理由の未解決とする。単位の中のコールバックは囲む単位のものとする。ルートの定義の `element` の JSX は呼び出し箇所にしない。ルートは `createBrowserRouter`・`createHashRouter`・`createMemoryRouter` の配列と `<Routes>` の中の `<Route>` から読み、入れ子・`index`・`path` のないレイアウトのルートを FR5.1 のとおりに扱う。— 要求：FR4.1〜FR4.6・FR5.1
- [x] Step 11：呼び出しのグラフとルートのテストを書いて動かす（`test/graph.test.ts`：JSX の子・ハンドラーの中のアロー関数の呼び出し・引数と JSX の属性の参照が数えられ、変数への代入の参照は数えられない。`react` からの呼び出しが外部になる。`any` の値の呼び出しが `RECEIVER_UNKNOWN` になる。2 つの書き方のルートからパスと `element` の単位が読める）。
- [x] Step 12：到達を実装する（`src/reach/reach.ts`）。機能ごとに、正規化したパスの完全一致でルートを選び、`element` のタグが指す単位を起点にする。見つからなければ警告を集めて続ける。距離とシグネチャの辞書順の優先度で幅優先にたどり、`ENTRY_POINT`・`DIRECT` を記録する。— 要求：FR5.2〜FR5.5
- [x] Step 13：按分を実装する（`src/allocation/allocate.ts`）。FR6.1 の順（解析不可 → 単位 → 単位の外の比率 → 未帰属）で正確な分数の明細を作り、機能ごとの合計と内訳（`DIRECT`・`ALLOCATED`・`IMPLICIT` は 0）、3 つの枠、全体総量、総量の整合と差、表示の丸めの注記を求める。— 要求：FR6.1〜FR6.5
- [x] Step 14：到達と按分のテストを書いて動かす（`test/reach.test.ts`：起点が見つからない機能の警告、循環でも 1 回の到達。`test/allocation.test.ts`：10 行を 3 機能で分けて正確な値 10・表示 3.33 が 3 つ・注記の差 0.01、単位の外の行の比率（Java 版 11.6 の `Calc.java` の例を TypeScript の単位に置き換えたもの）、1 行を落とすと `NG`）。
- [x] Step 15：出力と CLI を実装する（`src/output/*.ts`・`src/cli.ts`）。実行 ID（UTC の秒と 8 桁の乱数）と実行のディレクトリ、`result/reconciliation.json`（2 つの空白の字下げ、LF）、`report.md` の 5 つの節（表のセルは加工する）、標準出力の 3 行と要約、標準エラーの入力の誤り（何が・どこで・なぜ・どう直すか）、終了コード 0・1・2・3。入力の誤りでは実行のディレクトリを作らない。テストのために、時刻と乱数と按分の結果の後処理を外から渡せる作りにする（細工した按分で `NG` を作るため）。— 要求：FR1.1・FR7.1〜FR7.5
- [x] Step 16：フィクスチャを作る（`test/fixtures/react-app/`）。`tsconfig.json`、`entrypoints.yaml`（2 つの機能 `ORDERS`・`CUSTOMERS`）と、約 10 ファイルの `.ts`・`.tsx`：オブジェクトの配列のルート（`src/router.tsx`。`path` のないレイアウトのルートと入れ子を含む）と JSX のルート（`src/App.tsx`）、2 つの画面（`src/pages/OrdersPage.tsx`・`CustomersPage.tsx`）、`memo` で包んだ子のコンポーネントと既定のエクスポートの関数、2 つの画面が共有するフック（`src/hooks/useList.ts`）と共通の関数（`src/lib/format.ts`。引数の参照と JSX の属性の参照と、数えない代入の参照）、ハンドラーから呼ぶ関数、どこからも呼ばれない関数とファイル末尾のコメント（`src/lib/legacy.ts`）。`react`・`react-router-dom` から取り込むが、`npm install` はしない（取り込みは外部の呼び出しになる）。— 要求：要求の前提（フィクスチャ）
- [x] Step 17：end-to-end のテストを書いて動かす（`test/e2e.test.ts`。CLI を子のプロセスではなく関数として呼ぶ）：フィクスチャで終了コード 0・総量の整合 `OK`・`report.md` の 5 つの節と内訳の和、同じフィクスチャの 2 回の実行で実行 ID・時刻の行を除いて `report.md` と `reconciliation.json` が一致、実行の後に対象ルートが変わらず出力先の外にファイルが増えない、入力の誤り（`featureId` の欠け）で終了コード 1 と出力先に何もできない、細工した按分で終了コード 2。— 要求：FR6.4・FR7.3・NFR1・NFR2・NFR3
- [x] Step 18：型の確かめ（`npm run typecheck`）と全テストを通し、`code-summary.md` に使い方（`node src/cli.ts analyze ...`）と作ったものをまとめる。— 要求：NFR7

### レビューの指摘への対応（ゲートで依頼された変更）

- [x] Step 19：根の `index` ルートのパスを直す（指摘 R-01）。`src/graph/routes.ts` のオブジェクトの配列と JSX の両方の読み取りで、`index` のルートのパスも `normalizeRoutePath` に通し、根の `index` ルートと、根にある `path` のないレイアウトの直下の `index` ルートのパスが `/` になるようにする。`test/graph.test.ts` に、この 2 つのルートが `/` になり、エントリポイント定義の `path: /` の機能の起点に当たることを確かめるテストを足す。— 要求：FR5.1・FR5.2
- [x] Step 20：NFR4（出力しない・プラグインを読み込まない）を確かめる小さなテストを足す（指摘 R-03）。`tsconfig.json` に `plugins` を書いた一時のプロジェクトを解析しても、プラグインの読み込みや出力のファイルが起きず、出力（`host.writeFile`）が呼ばれたら内部エラーになることを確かめる。— 要求：NFR4

## 確かめること（機能以外の要求）

- NFR3・NFR4：ソースに `node:http`・`node:net`・`fetch`・`child_process` を使わない。コンパイラ API は `createProgram` と型チェッカーだけを使い、`emit` を呼ばず、`tsconfig.json` の `plugins` を読み込まない。Step 18 で `grep` で確かめる。
- NFR5：出力は UTF-8（BOM なし）・LF で書き、相対パスは `/` 区切りにする。

## 作らないもの

要求の「7. 範囲外」のとおり。特に、中間データ・`jsonl`・`json`（`reconciliation.json` を除く）・`csv`、基盤コード定義、`CALL_COUNT`、暗黙の紐づけ、上書きへの広げ、設定ファイル、`--lang en`、配布の仕組みは作らない。

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "org",
  "ordering": "implement each applicable testable layer, then write and run that layer's tests.",
  "scope": "poc",
  "test_strategy": "minimal",
  "project_type": "greenfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Bootstrap the minimal test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:97bdefa0b0dfb6681c9f98e73e805644f4626c8f85c567117b7e777775aad8b5",
  "contract_sha256": "sha256:5b658c44eb383d5747fa81753fb83939c48af9b94d9994160fbfa50ef3dd5240"
}
```
