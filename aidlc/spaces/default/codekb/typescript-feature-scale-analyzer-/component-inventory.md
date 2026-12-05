# 部品の一覧

各部品は、`src/` の直下のディレクトリ（または入口のファイル）です。`samples` だけは、リポジトリの `samples/mastersmith2/` です。見出しの名前は、`reverse-engineering-timestamp.md` の `analyzed.components` と一致させています。

### cli

- 場所：`src/cli.ts`（251 行）
- 責務：
  - 引数の解析。`OPTIONS` は `--project-root`・`--entrypoints`・`--output-dir`・`--exclude` で、`--exclude` だけくり返せる。
  - 各段の呼び出しの順序。
  - 進みと要約の表示。
  - 除外の警告と起点の警告の、標準エラーへの表示。
  - 例外から終了コード（0〜3）への変換。
- 順序の約束：
  - 起点の確かめ（`checkExcludedEntryPoints`）が通るまで、実行のディレクトリを作らない。
  - 実行のディレクトリは、到達解析のあとに作る（`cli.ts:179`）。
  - 出力は `writeReport` → `writeReconciliation` の順。`reconciliation.json` を最後に書く（`cli.ts:206-219`）。
  - `report.md` へは、`graph.unresolved` の全件と `externalCallCount` を渡す。
- 公開：`main(argv, env)`、`defaultEnvironment()`、`CliEnvironment`、`EXIT_*`、`TOOL_VERSION`。
- 依存：ほかのすべての部品。

### core

- 場所：`src/core/fraction.ts`・`errors.ts`・`display.ts`
- 責務：
  - `bigint` の既約分数 `Fraction` と `FractionTriple`。
  - `InputError`・`InternalError`・`formatInputIssues`。
  - 表示の加工（`sanitize`・`tableCell`）と、HALF_UP の丸め（`roundHalfUpHundredths`・`displayValue`）。
- 依存：なし（部品の中だけ）。

### scan

- 場所：`src/scan/project.ts`・`exclude.ts`
- 責務（`project.ts`）：
  - 対象ルートの実体のパスを求め、直下の `tsconfig.json` を読む。
  - `.ts`・`.tsx` を辞書順に列挙する。`.d.ts`・テスト・`node_modules`・`__tests__` は除く。
  - `--exclude` に当たったファイルは `files` から外し、`excludedFiles` に置く。
  - `fileNames` のすべてを、プログラムの根（`programFiles`）として返す。除外したファイルも残す。
  - パターンごとの当たった数（`excludeMatches`）を返す。
- 責務（`exclude.ts`）：glob を正規表現にし（`compileGlob`）、書き方を確かめる（`parseExcludePatterns`）。当てる（`applyExcludes`）。当たらないパターンの警告の文（`unmatchedWarning`）を持つ。
- 公開：`scanProject`、`isTargetRelativePath`、`compareStrings`、`ScannedProject`、`compileGlob`、`parseExcludePatterns`、`applyExcludes`、`unmatchedWarning`、`ExcludePattern`、`ExcludeMatch`。
- 依存：`core`、`typescript`。
- 呼び出し元：`samples/mastersmith2/count-lines.ts`・`compare.ts` からも呼ばれる。

### input

- 場所：`src/input/entrypoints.ts`
- 責務：エントリポイント定義の YAML を、信頼できない入力として読む。字句の確かめと形の確かめをして、`EntrypointDefinition` を返す。機能は、`routes` と `units`（`<相対パス>#<名前>`）の少なくとも一方を持つ。
- 公開：`loadEntrypoints`、`parseEntrypoints`、`FeatureSpec`、`RouteSpec`、`UnitSpec`、`EntrypointDefinition`。
- 依存：`core`、`yaml`。

### measure

- 場所：`src/measure/lines.ts`・`units.ts`
- 責務：
  - UTF-8 の読み取り（BOM・読めないバイト）。
  - 物理行の分割（LF・CRLF・CR）と、コメントの印による code・comment・blank の分類。
  - 単位の収集：最上位の関数、`memo`／`forwardRef`、既定のエクスポート、クラスのメンバー。オーバーロードは 1 つにまとめる。
  - 行の帰属（単位の中・外・未帰属）。
  - 構文エラーのファイルは `UNPARSED` にする。
- 公開：`readSource`、`measureFile`、`nodeKey`、`Unit`、`ClassInfo`、`FileMeasurement`、`LineCounts`。
- 依存：`core`、`scan`（`compareStrings`）、`typescript`。

### graph

- 場所：`src/graph/callGraph.ts`（556 行）・`flowIndex.ts`（571 行）・`routes.ts`
- 責務（`callGraph.ts`）：
  - 計測で読んだ本文でプログラムを組み立てる（`writeFile` は内部エラー）。
  - `AnalysisContext` を作る。対象のファイルと除外したファイルの、相対パスの索引を持つ。
  - `Resolver.resolveCallee` で、呼び出し先を `UNIT`・`EXTERNAL`・`UNRESOLVED`（理由つき）・`EXPANDED` のどれかに決める。
  - `buildCallGraph` で、呼び出し箇所・未解決・外部の呼び出しの数を集めて並べる。
  - `expand` は、広げる対象の宣言（`targetKindOf`：INTERFACE_MEMBER・TYPE_MEMBER・VALUE_HOLDER・ABSTRACT_METHOD・OVERRIDDEN_METHOD）の受け口をたどり、候補の単位へ辺を作る。結果によって `PARTIAL_FLOW`・`FLOW_LIMIT`・`NO_IMPLEMENTATION`・`NO_VALUE_FLOW` を記録する（`callGraph.ts:381-398`）。
- 責務（`flowIndex.ts`）：
  - 除外していないソースを 1 度だけ走査し、2 つの索引を作る。
    - 流れ込む場所の索引（受け口の鍵 → 値の式）
    - 継承の索引（型の宣言 → 子のクラス）
  - `traceSlots` で、受け口から値の流れを幅優先でたどり、`FlowResult` を返す。`FlowResult` は、候補・出どころ不明（真偽値）・上限を持つ。
  - 上限に当たらなかった受け口の結果を使い回す。
  - 外部の関数の戻り値、外部の型のメンバー、any、リテラルは、どれも同じ「出どころ不明」になる。
  - 配列の分割代入の要素は、流れ込みの索引に入らない（`flowIndex.ts:468-473`）。
- 責務（`routes.ts`）：React Router のルート定義（ファクトリの配列と `<Routes>`）から、パスと `element` の単位を読む。`element` の JSX は、呼び出し箇所から除く。
- 公開（`callGraph.ts`）：
  - 関数・クラス：`createAnalysisContext`、`buildCallGraph`、`Resolver`（`resolveCallee`・`resolveReference`・`excludedFileOf`）、`isIntrinsicTag`、`expressionText`
  - 定数：`UNRESOLVED_REASONS`
  - 型：`UnresolvedReason`、`ExpansionTargetKind`、`CallSite`（`kind`：`CALL`・`NEW`・`JSX`・`REFERENCE`）、`UnresolvedCall`、`CallGraph`、`Resolution`、`AnalysisContext`
- 公開（`flowIndex.ts`）：
  - クラス・型：`FlowIndex`、`FlowValue`、`FlowResult`
  - 定数：`FLOW_MAX_VIA`（5）、`FLOW_MAX_RETURN`（3）、`FLOW_MAX_CANDIDATES`（50）、`KNOWN_WRAPPERS`
  - 関数：`stripExpression`、`propertyNameText`、`isFunctionLikeWithBody`、`isKnownWrapperCallee`
- 公開（`routes.ts`）：`readRoutes`、`normalizeRoutePath`、`joinRoutePath`、`RouteEntry`、`RouteTable`。
- 依存：`core`、`scan`、`measure`、`typescript`。

### reach

- 場所：`src/reach/reach.ts`
- 責務：
  - 機能ごとに起点を決める。起点は、ルートの `element` の単位と、全単位のシグネチャに完全一致する `units`。警告は `NO_ROUTE`・`ELEMENT_NOT_UNIT`・`UNIT_NOT_FOUND`。
  - 起点が除外したファイルにあれば、入力の誤りにする（`checkExcludedEntryPoints`）。
  - 呼び出し箇所の辺を、幅優先でたどる。
  - 単位ごとの到達した機能の集合と、機能ごとの到達した単位の数を返す。
- 公開：`computeReach`、`checkExcludedEntryPoints`、`describeWarning`、`ReachResult`、`ReachRecord`、`EntryPointWarning`。
- 依存：`scan`（`compareStrings`）、`graph`（`normalizeRoutePath` と型）、`input`（型）。

### allocation

- 場所：`src/allocation/allocate.ts`
- 責務：
  - `EQUAL_REACH` の按分。単位の行は到達した機能の数で等分する。単位の外の行は、単位の行の比率で、機能と未到達・未帰属・解析不可の枠へ配る。
  - 総量の整合と、表示の丸めの注記。
- 公開：`allocate`、`reconcile`、`AllocationResult`、`Reconciliation`、`BUCKETS`、`ALLOCATION_MODE`。
- 依存：`core`、`scan`（`compareStrings`）、`measure`（型）。

### output

- 場所：`src/output/runDirectory.ts`（85 行）・`reportMarkdown.ts`（238 行）・`reconciliation.ts`（36 行）
- 責務（`runDirectory.ts`）：
  - 実行のディレクトリを作る。衝突したら最大 16 回作り直し、上書きしない。
  - `writeNewFile` は、`<実行のディレクトリ>/<相対の名前>` に新しくファイルを作る（`wx`）。下のディレクトリも作る。CR を含めば内部エラー。
- 責務（`reportMarkdown.ts`）：`report.md` の 5 つの節を描画する。
  - 未解決は、理由ごとに `MAX_UNRESOLVED_PER_REASON`（50）件まで載せる。
  - 超えた分は件数の文だけを書く。今は「この版では一覧のファイルを出しません」。
  - `REASON_NOTES` の説明を付ける。
- 責務（`reconciliation.ts`）：`result/reconciliation.json` を描画して書く。今の `result/` の下のファイルは、これだけ。
- 公開：`createRunDirectory`、`writeNewFile`、`formatRunTimestamp`、`formatStartedAt`、`MAX_RUN_DIRECTORY_ATTEMPTS`、`renderReport`、`writeReport`、`MAX_UNRESOLVED_PER_REASON`、`TOOL_VERSION`、`ReportModel`、`renderReconciliationJson`、`writeReconciliation`。
- 依存：`core`、`allocation`・`graph`・`reach`（型と定数）、`scan`（`unmatchedWarning`・`ExcludeMatch`）。

### types

- 場所：`src/types/node-shim.d.ts`
- 責務：`@types/node` の代わりに、使う Node の API の型を手で宣言する。対象は `fs`・`path`・`os`・`crypto`・`url`・`test`・`assert/strict`、`TextDecoder`、`process`、`import.meta`。
- 依存：なし。

### test

- 場所：`test/*.test.ts`（10 ファイル・67 件）、`test/fixtures/react-app/`・`test/fixtures/flow-app/`
- 責務：段ごとのテストと CLI の e2e。件数は、core 5・input 7・scan 3・exclude 8・measure 7・graph 7・flow 13・reach 3・allocation 4・e2e 10。
- `flow.test.ts` で確かめていること：
  - props・分割代入・引数・変数・implements・abstract・useCallback の広げ。
  - `PARTIAL_FLOW`（`Panel.tsx:5`。`ext.close` は外部の値）。
  - `NO_VALUE_FLOW`（`Panel.tsx:12` の `props.onPing()`。流れ込みなし）。
  - `FLOW_LIMIT`（経由・戻り値・候補の 3 つの上限）。
  - 使い回しの区別と、決定性。
- `e2e.test.ts` で確かめていること：
  - 決定性、対象ルートを変えないこと、終了コード、除外の誤りと警告。
  - 実行のディレクトリの中が `report.md` と `result/reconciliation.json` の 2 つだけであること（`:166`）。
  - フィクスチャの `NO_VALUE_FLOW` 1 件（`OrderRow.tsx:14`。react の型がないので props が any）。
- フィクスチャ：
  - `react-app`：受注・顧客の 2 画面の小さな React アプリ。react の型の宣言がない。
  - `flow-app`：`shims.d.ts` で react の `useCallback`・`memo` と外部のライブラリ `ext-lib` だけを宣言する。`useState`・`useNavigate` に当たる外部の関数の戻り値の例はない。
- 依存：`src/` の各部品、`node:test`。

### samples

- 場所：`samples/mastersmith2/`（`compare.ts` 411 行・`count-lines.ts`・`entrypoints.yaml`・`results.md`・`results-precision-exclude.md`）
- 責務（`compare.ts`）：前の版と後の版を、同じ入力と同じ除外で動かし、数字を Markdown で並べる。
  - 前の版は既定で `.fsa-baseline/src`。`--exclude` を持たない前提で、走査の一覧から除外を外す（`compare.ts:224-228`）。
  - 後の版は `scanProject` に除外を渡す。
  - 数えるもの：src の code とその未到達、全体総量、総量の整合、呼び出し箇所、辺、外部の呼び出し、値の持ち手の呼び出し（`countValueHolderCalls`）、理由ごとの未解決、機能ごとの規模、退行の辺、経過時間。
  - 効き目の合否は「src の code の未到達の割合が下がり、退行の辺が 0 件」に固定（`compare.ts:325`）。
- 責務（`count-lines.ts`）：ツールと同じ一覧を、ツールの行の分類で数える。
- 依存：`scan`、`input`、`core`、`measure`（`count-lines.ts`）。前後の版の `src/` は動的な import で読む。
