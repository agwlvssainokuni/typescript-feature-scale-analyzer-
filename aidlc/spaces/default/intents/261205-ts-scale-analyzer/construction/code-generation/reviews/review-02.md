## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T12:08:43Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | src/graph/routes.ts > readObjectRoutes・readJsxRoutes の `own = index ? parent : ...`（根の親は `""`） | 最上位の `index` ルート（または根にある path のないレイアウトの直下の `index` ルート）のパスが `/` ではなく空文字 `""` になる。実行して確かめた（`{ index: true, element: <P/> }` を読むと `['', 'src/P.tsx#P']`）。エントリポイント定義の `/` は `normalizeRoutePath` で `/` になるので、`path: /` の機能は一致するルートが見つからず、`NO_ROUTE` の警告になって到達が 0 件になる。FR5.1 は「index のルートは親のパス、ルートは `/`」と定めている。`/` はトップ画面の機能を指す典型の書き方で、黙って未到達になる。テスト（graph.test.ts のルート読み取り）は index の入れ子を扱うが、根の index は確かめていない。 | index のルートの `own` も `normalizeRoutePath` に通して `/` にする。根の index ルートと、根のレイアウトの下の index ルートが `/` に一致するテストを 1 件足す。 | Resolved (reviewer) |
| R-02 | Minor | src/graph/callGraph.ts > Resolver.resolveCallee（`any` の判定） | `react` が取り込めない環境（`npm install` していない対象）では、`const [a, setA] = useState(0)` の `setA(1)` のように、取り込めない関数の戻り値から出た値の呼び出しが `any` 型になり、`RECEIVER_UNKNOWN` の未解決になると読める（コードを読んだ範囲で、実行では確かめていない）。FR4.4 は取り込めない記号への呼び出しだけを外部とするので要求どおりだが、フィクスチャは `useState` を使わず、このケースはテストにない。実際のアプリで試すと未解決が増え、report.md の要確認が埋まるおそれがある。 | PoC の判定の前に、`node_modules` のない実アプリでの未解決の件数を見る。要求どおりで構わなければ、その旨をコードのまとめの「計画と違うところ」に注意として足す。 | Resolved (reviewer) |
| R-03 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/construction/code-generation/traceability.json > NFR1・NFR3・NFR4・NFR7・FR5.3 の target | NFR1・NFR3・NFR7 の target がテスト（`test/e2e.test.ts`）で、実装の場所を指さない。NFR4 の target は `src/scan/project.ts`（`plugins` を消す）だけだが、emit を止める実装（`createAnalysisContext` の `noEmit` と `host.writeFile`）は `src/graph/callGraph.ts` にある。FR5.3 の警告の出力は `src/cli.ts` と `src/output/reportMarkdown.ts` にあり、target は `src/reach/reach.ts` だけ。NFR4（emit しない・プラグインを読み込まない・外部のプロセスを実行しない）には自動のテストがなく、確かめはコードのまとめの grep の 1 回だけである。 | target に実装のファイルも並べる（NFR4 に `src/graph/callGraph.ts`、FR5.3 に `src/cli.ts`・`src/output/reportMarkdown.ts`）。NFR4 に、`host.writeFile` が呼ばれると内部エラーになることを確かめる小さなテストを足すか、その確かめが grep だけだと明記する。 | Resolved (reviewer) |
| R-04 | Minor | src/measure/units.ts > measureFile の署名の重複（`throw new InternalError(`duplicate signature`)`） | 構文上は読めるが型の誤りがあるファイル（同じ名前の関数宣言が離れた位置に 2 つある、など）で、シグネチャの重複が内部エラー（終了コード 3）になり、実行全体が止まる。FR3.4 の「重なれば内部エラー」には合うが、対象の実アプリに 1 つでも混じると結果が何も出ない。 | PoC の結果を見る段階で、重複を解析不可・要確認として続けるかを決める。今は要求どおりなので記録だけでよい。 | Resolved (reviewer) |
| R-05 | Minor | src/graph/callGraph.ts > AnalysisContext の `host` 項目 | NFR4 のテストのために、本体の型 `AnalysisContext` にコンパイラのホストの項目が足された。動きは変わらないが、テストのためだけの公開が本体に残る。 | PoC では許容できる。全範囲の作業で、テスト用の公開を分けるかを決める。 | New |

> R-01 Reviewer note: `src/graph/routes.ts` の `readObjectRoutes`・`readJsxRoutes` の両方で、index の own を `normalizeRoutePath(parent)` に通すようになり、根は `/` になる。`test/graph.test.ts` に、根の index と根の path のないレイアウト直下の index の両方（オブジェクト・JSX）を確かめるテストが入っている。

> R-02 Reviewer note: `code-summary.md` に「注意（指摘 R-02）」として、react を入れていない対象では戻り値の呼び出しが `RECEIVER_UNKNOWN` になる見込みと、要求 FR4.4 どおりであることが書かれている。

> R-03 Reviewer note: NFR4 の自動テストが `test/graph.test.ts` に足された（プラグインを読み込まない・出力を作らない・ホストの `writeFile` は内部エラー）。traceability.json の target は NFR1 が `src/cli.ts`、NFR3 が `src/output/runDirectory.ts`、NFR4 が `src/graph/callGraph.ts`、FR5.3 が `src/reach/reach.ts` の実装ファイルになった。NFR7 だけは `test/e2e.test.ts` のままだが、NFR7 が検証の要求なので許容できる。

> R-04 Reviewer note: `code-summary.md` に「注意（指摘 R-04）」として、シグネチャの重複で終了コード 3 になり実行全体が止まることと、全範囲の作業で判断することが書かれている。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | tests 37、pass 37、fail 0 | 全件が通る。R-01 と NFR4 のテストを含む。 |
| `npx tsc --noEmit -p tsconfig.json` | 終了コード 0（エラーなし） | 型の誤りなし。 |

### Summary

前回の指摘 R-01（根の index ルートが `/` にならない）は直っていて、テストもある。R-02・R-04 の注意はコードのまとめに記録され、R-03 の traceability の target と NFR4 のテストも直っている。未解決の Critical・Major はなく、承認してよい。
