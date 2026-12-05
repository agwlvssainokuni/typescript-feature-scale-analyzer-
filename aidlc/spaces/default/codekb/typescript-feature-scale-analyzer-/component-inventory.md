# 部品の一覧

各部品は `src/` の直下のディレクトリ（または入口のファイル）です。見出しの名前は `reverse-engineering-timestamp.md` の `analyzed.components` と一致させています。

### cli

- 場所：`src/cli.ts`（215 行）
- 責務：引数の解析（`OPTIONS` は `--project-root`・`--entrypoints`・`--output-dir` の 3 つで固定）、各段の呼び出しの順序、進みと要約の表示、起点の警告（`NO_ROUTE`・`ELEMENT_NOT_UNIT`・`UNIT_NOT_FOUND`）の標準エラーへの表示、例外から終了コード（0〜3）への変換。全単位のシグネチャの集合を作って `computeReach` に渡す。
- 公開：`main(argv, env)`、`defaultEnvironment()`、`CliEnvironment`、`EXIT_*`、`TOOL_VERSION`。
- 依存：ほかのすべての部品。

### core

- 場所：`src/core/fraction.ts`・`errors.ts`・`display.ts`
- 責務：`bigint` の既約分数 `Fraction` と `FractionTriple`、`InputError`・`InternalError`・`formatInputIssues`、表示の加工（`sanitize`・`tableCell`）と HALF_UP の丸め（`roundHalfUpHundredths`・`displayValue`）。
- 依存：なし（部品の中だけ）。

### scan

- 場所：`src/scan/project.ts`
- 責務：対象ルートの実体のパスを求め、直下の `tsconfig.json` を読み、`.ts`・`.tsx`（`.d.ts`・テスト・`node_modules`・`__tests__` を除く）を辞書順に列挙（`files`）。`fileNames` のすべてをプログラムの根（`programFiles`）として別に返す。`plugins` を消し `noEmit` にした設定を返す。対象の判定は `isTargetRelativePath` の固定の規則だけで、利用者の除外の指定は受け取らない。`samples/mastersmith2/count-lines.ts` からも呼ばれる。
- 公開：`scanProject`、`isTargetRelativePath`、`compareStrings`、`ScannedProject`。
- 依存：`core`、`typescript`。

### input

- 場所：`src/input/entrypoints.ts`
- 責務：エントリポイント定義の YAML を信頼できない入力として読み、字句の確かめと形の確かめをして `EntrypointDefinition` を返す。機能は `routes` と `units`（`<相対パス>#<名前>`）の少なくとも一方を持つ。
- 公開：`loadEntrypoints`、`parseEntrypoints`、`FeatureSpec`、`RouteSpec`、`UnitSpec`、`EntrypointDefinition`。
- 依存：`core`、`yaml`。

### measure

- 場所：`src/measure/lines.ts`・`units.ts`
- 責務：UTF-8 の読み取り（BOM・読めないバイト）、物理行の分割（LF・CRLF・CR）、コメントの印による code・comment・blank の分類、単位の収集（最上位の関数・`memo`／`forwardRef`・既定のエクスポート・クラスのメンバー、オーバーロードのまとめ）、行の帰属（単位の中・外・未帰属）。構文エラーのファイルは `UNPARSED`。
- 公開：`readSource`、`measureFile`、`nodeKey`、`Unit`、`ClassInfo`、`FileMeasurement`、`LineCounts`。
- 依存：`core`、`scan`（`compareStrings`）、`typescript`。

### graph

- 場所：`src/graph/callGraph.ts`・`routes.ts`
- 責務：計測で読んだ本文でプログラムを組み立て（`writeFile` は内部エラー）、型チェッカーで呼び出し先を単位・外部・未解決（理由つき）に決めて呼び出し箇所を集める。決め方は記号の宣言の構文の種類だけによる：単位の索引（`unitByDeclaration`）に当たれば単位、本体のない宣言は `NO_IMPLEMENTATION`、引数・変数・分割代入などは外部。実装を探して広げる処理はない。React Router のルート定義（ファクトリの配列と `<Routes>`）からパスと `element` の単位を読み、`element` の JSX を呼び出し箇所から除く。
- 公開：`createAnalysisContext`、`buildCallGraph`、`Resolver`（`resolveCallee`・`resolveReference`）、`isIntrinsicTag`、`expressionText`、`UNRESOLVED_REASONS`、`readRoutes`、`normalizeRoutePath`、`joinRoutePath`、`CallSite`（`kind`：`CALL`・`NEW`・`JSX`・`REFERENCE`）、`UnresolvedCall`、`CallGraph`、`AnalysisContext`、`RouteEntry`、`RouteTable`。
- 依存：`core`、`scan`、`measure`、`typescript`。

### reach

- 場所：`src/reach/reach.ts`
- 責務：機能ごとに起点を決め（ルートの `element` の単位と、全単位のシグネチャに完全一致する `units`。警告 `NO_ROUTE`・`ELEMENT_NOT_UNIT`・`UNIT_NOT_FOUND`）、呼び出し箇所の辺（呼び出し元→呼び出し先のシグネチャ）を幅優先でたどり、単位ごとの到達した機能の集合と機能ごとの到達した単位の数を返す。到達の種類は `ENTRY_POINT`（距離 0）と `DIRECT` の 2 つ。
- 公開：`computeReach`、`describeWarning`、`ReachResult`、`ReachRecord`、`EntryPointWarning`。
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
- 責務：段ごとのテスト（core 5・input 7・scan 3・measure 7・graph 7・reach 3・allocation 4）と CLI の e2e 6、計 42 件。`NO_IMPLEMENTATION` は `graph.test.ts:97`（`props.api.save()`）と `e2e.test.ts:115`（フィクスチャで 1 件）で確かめている。フィクスチャは受注・顧客の 2 画面の小さな React アプリ（オブジェクトの配列と JSX の 2 つのルートの書き方、`memo`・既定のエクスポート・どこからも呼ばれない関数・テストのファイルを含む）。
- 依存：`src/` の各部品、`node:test`。
