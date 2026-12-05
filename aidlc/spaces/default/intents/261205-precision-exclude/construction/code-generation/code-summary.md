# コード生成のまとめ（Code Summary）

承認した計画（`code-generation-plan.md`）の Step 1〜14 を、その順に実装した。方法論は test-after、テストの量は Standard。前の版は `b933824`。

## 手順ごとのファイル

| 手順 | 作った・変えたファイル | 中身 |
|---|---|---|
| Step 1 | なし | `node --test test/graph.test.ts`（7 件成功）・`npx tsc --noEmit -p tsconfig.json`（誤りなし）・`npm test`（42 件成功）を確かめた |
| Step 2 | `src/scan/exclude.ts`（新規） | `parseExcludePatterns`（BR2.1 の誤りをすべて集めて入力の誤り）、`compileGlob`（`**`・`*`・`?`、全体に当て、大文字と小文字を区別）、`applyExcludes`（除外の集合とパターンごとの当たった数）、`unmatchedWarning` |
| Step 3 | `src/cli.ts`、`src/scan/project.ts` | `--exclude <glob>`（くり返し可）と使い方の文。`scanProject` が除外したファイルを `files` から外して `excludedFiles` に置き、`programFiles` には残す。当たらないパターンは標準エラーに警告。①の行に、除外を指定したときだけ「除外 n 件」を書き添える |
| Step 4 | `src/reach/reach.ts`、`src/graph/routes.ts`、`src/graph/callGraph.ts`、`src/cli.ts` | 起点（units のシグネチャのファイル・ルートの element の宣言のファイル）が除外したファイルにあれば、すべて集めて入力の誤り（終了コード 1）。`AnalysisContext.excludedRelativeByFileName`・`RouteEntry.elementExcludedFile`・`Resolver.excludedFileOf` を足した。実行のディレクトリは起点の確かめの後に作る |
| Step 5 | `src/output/reportMarkdown.ts`、`src/cli.ts` | 算出方法の節に、除外のパターン（書いた順）・当たった数・当たらないパターンの警告。指定がなければ「なし」 |
| Step 6 | `test/exclude.test.ts`（新規）、`package.json` | 除外のテスト 8 件。`npm test` に足した |
| Step 7 | `src/graph/flowIndex.ts`（新規） | 流れ込む場所の索引（実引数→仮引数・rest・展開、JSX の属性と展開→props のメンバー、オブジェクトのリテラル→文脈の型のメンバー、変数・既定の値・クラスのプロパティの初期値、代入、return とアロー関数の式の本体→戻り値）と継承の索引（extends・implements・インターフェースの extends を推移的に）。受け口の鍵は宣言のノードの鍵 |
| Step 8 | `src/graph/flowIndex.ts` | 値の流れのたどり（経由・戻り値の組で持つ幅優先、上限 経由 5・戻り値 3・候補 50 を定数に、既知の包み、条件の式、上限に当たらなかった受け口の結果だけを使い回す）と、継承の集め方（型チェッカーでメンバーを求め、同じ実装は 1 つに） |
| Step 9 | `src/graph/callGraph.ts`、`src/output/reportMarkdown.ts` | `resolveCallee` の判定の位置（単位の判定の後、any の判定の前）に `expand` を足した。宣言の種類ごとの集め方、候補から単位へ、結果と理由の対応、上限でも今までの辺を残す。`Resolution` に `EXPANDED`（複数の辺）を、`UnresolvedReason` に `NO_VALUE_FLOW`・`PARTIAL_FLOW`・`FLOW_LIMIT` を足した。呼び出し箇所の並びに呼び出し元を足した（BR1.7）。report の要確認に新しい理由の説明（`PARTIAL_FLOW` は「辺は作った」）、算出方法に「実装へ広げる」の行 |
| Step 10 | `test/flow.test.ts`（新規）、`test/fixtures/flow-app/`（新規）、`package.json` | 値の流れと継承のテスト 10 件 |
| Step 11 | `test/e2e.test.ts` | 期待の変わった 1 か所を、理由のコメントつきで直した（下の「既存のテストの変更」） |
| Step 12 | `test/e2e.test.ts` | CLI と report の結合のテスト 4 件 |
| Step 13 | `.gitignore`（`.fsa-baseline/` の 1 行だけ）、`samples/mastersmith2/compare.ts`（新規） | 前の版と後の版の部品を動的な import で読み、同じ除外を同じ段階で当てて、未到達の割合・未解決の理由ごとの件数・値の持ち手の呼び出し（1 つの関数で両方の版に）・退行の辺・経過時間・効き目の合否を数え、Markdown で標準出力に出す |
| Step 14 | このファイル、`traceability.json` | リポジトリに README はないので、`--exclude` の説明は使い方の文（`fsa analyze --help`）と report.md の算出方法に書いた |

## テストと型チェックの結果

| 命令 | 結果 |
|---|---|
| `node --test test/exclude.test.ts` | 8 件、成功 8・失敗 0 |
| `node --test test/flow.test.ts` | 13 件、成功 13・失敗 0 |
| `node --test test/exclude.test.ts test/flow.test.ts test/graph.test.ts test/e2e.test.ts`（この作業の命令） | 38 件、成功 38・失敗 0 |
| `npm test`（全体。`exclude.test.ts`・`flow.test.ts` を足した） | 67 件、成功 67・失敗 0（既存 42 件＋新規 25 件） |
| `npx tsc --noEmit -p tsconfig.json` | 誤りなし |
| `samples/mastersmith2/compare.ts` の型（`tsconfig.json` の対象外のため、同じ設定で単独に確かめた） | 誤りなし |
| `node samples/mastersmith2/compare.ts test/fixtures/react-app test/fixtures/react-app/entrypoints.yaml --baseline-dir .`（動くことの確かめ） | 終了コード 0 |

新しいテストの内訳：除外 8（`test/exclude.test.ts`）、値の流れと継承 13（`test/flow.test.ts`。計画の 10 件に、レビューの指摘 R-05 の 3 件を足した）、CLI と report の結合 4（`test/e2e.test.ts`）。

## レビューの指摘の反映

| 指摘 | 直したファイル | 中身 |
|---|---|---|
| R-03 | `src/cli.ts`、`src/reach/reach.ts`、`test/e2e.test.ts` | 起点が除外に当たる誤り（BR2.5）を ① の出力の前に確かめる。units は走査の直後に、ルートの element はルートを読んだ直後に、`checkExcludedEntryPoints` で確かめる。① の行は、ルートを読んで確かめた後に出す。終了コード 1 では標準出力は空（e2e のテストで確かめる）。`computeReach` の中の確かめは、部品として呼ばれたときのために残した |
| R-04 | `src/output/reportMarkdown.ts`、`test/e2e.test.ts` | 算出方法の「実装へ広げる」の次に「継承による広げでは、除外したファイルの中の子のクラスは候補にも外部にも数えない」の行を足した（振る舞いは変えない） |
| R-05 | `test/flow.test.ts`、`test/fixtures/flow-app/src/services/returns.ts`・`fanout.ts`・`reuse.ts`（新規） | 戻り値の 4 段の連鎖で FLOW_LIMIT になり今までの辺が残ること、候補の単位が 50 を超えると FLOW_LIMIT になり広げた辺を作らず今までの辺が残ること、使い回しの区別（上限に当たった遠い呼び出しの途中の受け口の結果を、近い呼び出しが受け継がないこと。遠いのが先と近いのが先の両方の順）のテスト 3 件。フィクスチャを足したので、経由の上限のテストの「deepTarget への辺がない」の確かめを start からの辺に絞った |

## 既存のテストの変更

- `test/e2e.test.ts` の 1 件目：`NO_IMPLEMENTATION（1 件）` を `NO_VALUE_FLOW（1 件）` に直した。`OrderRow` の `props.format(...)` は型のリテラルのメンバーの呼び出しで、今は値の流れで広げる対象になる。フィクスチャには react の型がなく、memo で包んだ `OrderRow` の props が any になって `format={formatAmount}` の流れ込みを結べないため、`NO_VALUE_FLOW` になる。理由はテストのコメントに書いた。
- ほかの既存のテスト（`graph.test.ts` を含む）は期待を変えずに通った。

## 計画からのずれ

- Step 4 で、計画の Touches にない `src/graph/routes.ts` と `src/graph/callGraph.ts` も直した（ルートの element が除外したファイルの部品を指すかを、到達の部品だけでは知れないため）。
- Step 4 で、`src/cli.ts` の実行のディレクトリを作る位置を到達解析の後に移した（起点が除外に当たる入力の誤りで、空の実行のディレクトリを残さないため）。開始時刻は今までどおり①の前に決める。
- Step 10 のテストは計画の 10 件に合わせ、「引数の関数」と「変数の関数」を 1 件にまとめた。
- Step 12 の CLI の結合のテストは、`unit-test-instructions.md` の子のプロセス・`fsa-out/test-*` でなく、既存の e2e と同じく `main()` を同じプロセスで呼び、OS の一時ディレクトリに書く形にした。
- 継承の索引は除外していないファイルのクラスだけから作る（BR1.9）ので、除外したファイルの中の子のクラスは候補にならず、外部としても数えない。除外したファイルの実装が外部になるのは、値の流れで除外したファイルの関数に届いたとき。

解釈と判断の詳細は `memory.md` に書いた。

## 次の段階へ

- mastersmith2 での前後の比べ（`git worktree add .fsa-baseline b933824` と `compare.ts` の実行、結果を `samples/mastersmith2/` に書く）は Build and Test で行う。
