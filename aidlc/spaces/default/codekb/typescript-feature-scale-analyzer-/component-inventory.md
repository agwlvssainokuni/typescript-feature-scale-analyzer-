# 部品の一覧

各部品は `src/` の直下のディレクトリ（または入口のファイル）です。見出しの名前は `reverse-engineering-timestamp.md` の `analyzed.components` と一致させています。

### cli

- 場所：`src/cli.ts`（210 行）
- 責務：引数の解析、各段の呼び出しの順序、進みと要約の表示、例外から終了コード（0〜3）への変換。
- 公開：`main(argv, env)`、`defaultEnvironment()`、`CliEnvironment`、`EXIT_*`、`TOOL_VERSION`。
- 依存：ほかのすべての部品。

### core

- 場所：`src/core/fraction.ts`・`errors.ts`・`display.ts`
- 責務：`bigint` の既約分数 `Fraction` と `FractionTriple`、`InputError`・`InternalError`・`formatInputIssues`、表示の加工（`sanitize`・`tableCell`）と HALF_UP の丸め（`roundHalfUpHundredths`・`displayValue`）。
- 依存：なし（部品の中だけ）。

### scan

- 場所：`src/scan/project.ts`
- 責務：対象ルートの実体のパスを求め、直下の `tsconfig.json` を読み、`.ts`・`.tsx`（`.d.ts`・テスト・`node_modules`・`__tests__` を除く）を辞書順に列挙。`plugins` を消し `noEmit` にした設定を返す。
- 公開：`scanProject`、`isTargetRelativePath`、`compareStrings`、`ScannedProject`。
- 依存：`core`、`typescript`。

### input

- 場所：`src/input/entrypoints.ts`
- 責務：エントリポイント定義の YAML を信頼できない入力として読み、字句の確かめと形の確かめをして `EntrypointDefinition` を返す。
- 公開：`loadEntrypoints`、`parseEntrypoints`、`FeatureSpec`、`RouteSpec`。
- 依存：`core`、`yaml`。

### measure

- 場所：`src/measure/lines.ts`・`units.ts`
- 責務：UTF-8 の読み取り（BOM・読めないバイト）、物理行の分割（LF・CRLF・CR）、コメントの印による code・comment・blank の分類、単位の収集（最上位の関数・`memo`／`forwardRef`・既定のエクスポート・クラスのメンバー、オーバーロードのまとめ）、行の帰属（単位の中・外・未帰属）。構文エラーのファイルは `UNPARSED`。
- 公開：`readSource`、`measureFile`、`nodeKey`、`Unit`、`ClassInfo`、`FileMeasurement`、`LineCounts`。
- 依存：`core`、`scan`（`compareStrings`）、`typescript`。

### graph

- 場所：`src/graph/callGraph.ts`・`routes.ts`
- 責務：計測で読んだ本文でプログラムを組み立て（`writeFile` は内部エラー）、型チェッカーで呼び出し先を単位・外部・未解決（理由つき）に決めて呼び出し箇所を集める。React Router のルート定義（ファクトリの配列と `<Routes>`）からパスと `element` の単位を読み、`element` の JSX を呼び出し箇所から除く。
- 公開：`createAnalysisContext`、`buildCallGraph`、`Resolver`、`readRoutes`、`normalizeRoutePath`、`joinRoutePath`、`CallSite`、`UnresolvedCall`、`RouteEntry`。
- 依存：`core`、`scan`、`measure`、`typescript`。

### reach

- 場所：`src/reach/reach.ts`
- 責務：機能ごとに起点を決め（警告 `NO_ROUTE`・`ELEMENT_NOT_UNIT`）、呼び出し箇所を幅優先でたどり、単位ごとの到達した機能の集合と機能ごとの到達した単位の数を返す。
- 公開：`computeReach`、`ReachResult`、`EntryPointWarning`。
- 依存：`scan`（`compareStrings`）、`graph`（`normalizeRoutePath` と型）、`input`（型）。

### allocation

- 場所：`src/allocation/allocate.ts`
- 責務：`EQUAL_REACH` の按分（単位の行を到達した機能の数で等分、単位の外の行を単位の行の比率で、未到達・未帰属・解析不可の枠へ）と、総量の整合・表示の丸めの注記。
- 公開：`allocate`、`reconcile`、`AllocationResult`、`Reconciliation`、`BUCKETS`、`ALLOCATION_MODE`。
- 依存：`core`、`scan`（`compareStrings`）、`measure`（型）。

### output

- 場所：`src/output/runDirectory.ts`・`reportMarkdown.ts`・`reconciliation.ts`
- 責務：実行のディレクトリの作成（衝突したら作り直し、上書きしない）、`report.md` と `result/reconciliation.json` の描画と書き込み（`wx`、CR を含めば内部エラー）。
- 公開：`createRunDirectory`、`writeNewFile`、`renderReport`、`writeReport`、`renderReconciliationJson`、`writeReconciliation`、`TOOL_VERSION`。
- 依存：`core`、`allocation`・`graph`・`reach`（型と定数）。

### types

- 場所：`src/types/node-shim.d.ts`
- 責務：`@types/node` の代わりに、使う Node の API（`fs`・`path`・`os`・`crypto`・`url`・`test`・`assert/strict`、`TextDecoder`、`process`、`import.meta`）の型を手で宣言する。
- 依存：なし。

### test

- 場所：`test/*.test.ts`、`test/fixtures/react-app/`
- 責務：段ごとのテスト（core・input・scan・measure・graph・reach・allocation）と CLI の e2e。フィクスチャは受注・顧客の 2 画面の小さな React アプリ（オブジェクトの配列と JSX の 2 つのルートの書き方、`memo`・既定のエクスポート・どこからも呼ばれない関数・テストのファイルを含む）。
- 依存：`src/` の各部品、`node:test`。
