## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T11:42:37Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | src/graph/routes.ts > readObjectRoutes・readJsxRoutes の `own = index ? parent : ...`（根の親は `""`） | 最上位の `index` ルート（または根にある path のないレイアウトの直下の `index` ルート）のパスが `/` ではなく空文字 `""` になる。実行して確かめた（`{ index: true, element: <P/> }` を読むと `['', 'src/P.tsx#P']`）。エントリポイント定義の `/` は `normalizeRoutePath` で `/` になるので、`path: /` の機能は一致するルートが見つからず、`NO_ROUTE` の警告になって到達が 0 件になる。FR5.1 は「index のルートは親のパス、ルートは `/`」と定めている。`/` はトップ画面の機能を指す典型の書き方で、黙って未到達になる。テスト（graph.test.ts のルート読み取り）は index の入れ子を扱うが、根の index は確かめていない。 | index のルートの `own` も `normalizeRoutePath` に通して `/` にする。根の index ルートと、根のレイアウトの下の index ルートが `/` に一致するテストを 1 件足す。 | New |
| R-02 | Minor | src/graph/callGraph.ts > Resolver.resolveCallee（`any` の判定） | `react` が取り込めない環境（`npm install` していない対象）では、`const [a, setA] = useState(0)` の `setA(1)` のように、取り込めない関数の戻り値から出た値の呼び出しが `any` 型になり、`RECEIVER_UNKNOWN` の未解決になると読める（コードを読んだ範囲で、実行では確かめていない）。FR4.4 は取り込めない記号への呼び出しだけを外部とするので要求どおりだが、フィクスチャは `useState` を使わず、このケースはテストにない。実際のアプリで試すと未解決が増え、report.md の要確認が埋まるおそれがある。 | PoC の判定の前に、`node_modules` のない実アプリでの未解決の件数を見る。要求どおりで構わなければ、その旨をコードのまとめの「計画と違うところ」に注意として足す。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/construction/code-generation/traceability.json > NFR1・NFR3・NFR4・NFR7・FR5.3 の target | NFR1・NFR3・NFR7 の target がテスト（`test/e2e.test.ts`）で、実装の場所を指さない。NFR4 の target は `src/scan/project.ts`（`plugins` を消す）だけだが、emit を止める実装（`createAnalysisContext` の `noEmit` と `host.writeFile`）は `src/graph/callGraph.ts` にある。FR5.3 の警告の出力は `src/cli.ts` と `src/output/reportMarkdown.ts` にあり、target は `src/reach/reach.ts` だけ。NFR4（emit しない・プラグインを読み込まない・外部のプロセスを実行しない）には自動のテストがなく、確かめはコードのまとめの grep の 1 回だけである。 | target に実装のファイルも並べる（NFR4 に `src/graph/callGraph.ts`、FR5.3 に `src/cli.ts`・`src/output/reportMarkdown.ts`）。NFR4 に、`host.writeFile` が呼ばれると内部エラーになることを確かめる小さなテストを足すか、その確かめが grep だけだと明記する。 | New |
| R-04 | Minor | src/measure/units.ts > measureFile の署名の重複（`throw new InternalError(`duplicate signature`)`） | 構文上は読めるが型の誤りがあるファイル（同じ名前の関数宣言が離れた位置に 2 つある、など）で、シグネチャの重複が内部エラー（終了コード 3）になり、実行全体が止まる。FR3.4 の「重なれば内部エラー」には合うが、対象の実アプリに 1 つでも混じると結果が何も出ない。 | PoC の結果を見る段階で、重複を解析不可・要確認として続けるかを決める。今は要求どおりなので記録だけでよい。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | tests 35、pass 35、fail 0 | コードのまとめの記載と一致する。 |
| `npx tsc --noEmit -p tsconfig.json` | 終了コード 0、誤りなし | 型の検査は通る。 |
| `node src/cli.ts analyze ...`（フィクスチャ、出力先 `./fsa-out`） | 終了コード 0、ファイル 12・単位 14・呼び出し箇所 10・未解決 1、総量の整合 OK（code 134・comment 23・blank 20 が分数で一致） | 総量の整合の厳密さ、機能の内訳の和、`.d.ts` とテストの除外が期待どおり。 |
| 追加の探査（一時のディレクトリ、実行後に削除） | 参照の 2 つの位置（`map(a)`・`onClick={k.m}`・`String(b)`）と `memo` の単位、`obj[name]()` の `DYNAMIC`、コンストラクタなしの `new` とオブジェクトのメソッドの外部扱い、`loader` を起点にしないことは要求どおり。根の index のパスだけ `""` | Major の根拠。 |
| `grep` で `child_process`・`node:net`・`node:http`・`fetch(`・`spawn` | 該当なし（`plugins` は `delete compilerOptions.plugins` の 1 行だけ） | NFR3・NFR4 の禁止の事項は、実装に現れない。emit は `host.writeFile` が内部エラーにして止める。 |

### Summary

総量の整合（分数、許容誤差なし）、行の帰属、単位とシグネチャ、呼び出し箇所の 2 つの参照の位置、決まった順の出力は要求に合い、テストも実際の挙動を確かめている。承認の前に見てほしいのは、根の index ルートのパスが `/` にならず、`path: /` の機能が黙って未到達になる点（Major、直しは小さい）である。
