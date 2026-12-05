<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-06 — Step 1：Node v26.14.0 で `node --test test/flow.test.ts` は 13 件すべて通り、`npx tsc --noEmit -p tsconfig.json` も通った。全体の `npm test` は 67 件すべて通る。この作業の単位の命令は `unit-test-instructions.md` のとおり `node --test test/flow.test.ts test/output.test.ts test/graph.test.ts test/e2e.test.ts` とする。
- 2026-12-06 — Step 2 の前に、新しいフィクスチャ（`test/fixtures/flow-app/src/external/`）を置いたうえで、src を変える前のコード（`b3a09f9` と同じ src）で数を取った。除外なし：未解決 16＋外部 7＝23、辺 43。`src/external/excluded/**` を除外：24、辺 42。`src/handlers.ts` を除外：34、辺 26。これを前の版の値として、和と辺の集合を確かめるテストに使う（フィクスチャのコミットは Step 5）。
- 2026-12-06 — Step 10：`compare.ts` は、両方の版の `scanProject` に同じ除外のパターンを渡すようにし（前の版の一覧から外す処理はやめた）、合否の 5 は後の版の CLI の `main` を同じプロセスで呼んで `fsa-out/compare-after/` に書かせ、標準出力の「出力先」から実行のディレクトリを取って読む。結果にはリポジトリの直下からの相対パスだけを書く。前の版のコミットは今までどおり worktree の HEAD から読む。mastersmith2 では動かしていない（Build and Test で行う）。仕組みの確かめとして、react-app のフィクスチャで `--baseline-dir .`（後の版どうし）にして動かし、合否の 2〜5 が合格、1 は同じ版なので不合格になることを見た。
- 2026-12-06 — Step 9：期待が変わった既存のテストは 3 件だった。`test/flow.test.ts` の 2 件（`ext.close` が混ざる Panel の 5 行目は、PARTIAL_FLOW から未解決なしへ。除外なしと `src/handlers.ts` を除外したときの両方）と、`test/e2e.test.ts` の 1 件（実行のディレクトリのファイルが 2 つから 3 つへ）。`test/graph.test.ts` の未解決の並び・件数・外部の数は変わらなかった（行が違うので列の足しで順が変わらず、`const [v] = useState(0)` の v は呼ばれない）。e2e の決定性のテストに unresolved.json のバイト列の一致を足した。単位の命令で 47 件、全体の `npm test` で 84 件すべて通り、型チェックも通った。
- 2026-12-06 — Step 8：書く順の確かめは時刻に頼らず、実行のディレクトリを作った後に呼ばれる既存の差し替え口 `postAllocate` で `result/unresolved.json` を先に置いて書けなくし、終了コード 3・report.md はある・reconciliation.json はない、で確かめた。打ち切りの文は、any の値のメソッドの呼び出しを 55 件持つ一時のプロジェクトで CLI を動かして確かめた。
- 2026-12-06 — Step 6：並べ方の比べを `compareUnresolved`（`src/graph/callGraph.ts`）にまとめ、式は BR2.2 のとおり `sanitize` の加工後の文字列で比べる。report.md は理由ごとに `graph.unresolved` を絞るだけなので、同じ順になる。全件のファイルの場所は定数 `UNRESOLVED_JSON_PATH` として `reportMarkdown.ts` に置いた。
- 2026-12-06 — Step 2：「ソース」は `isTargetSourceFile` と同じく計測の対象の .d.ts でないファイルとし、呼び出し先の宣言がすべてそれ以外（.d.ts・外部の依存・除外したファイル）なら外部の呼び出しの結果とした（BR1.2）。ソースの宣言で決まらないもの（abstract など）は今までどおり不明。

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-12-06 — Step 3：配列の分割代入の要素で、分割される値が外部でないとき、設計は「不明」とするが、実装では不明の印を付けず何も足さないことにした。前の版はこの要素に流れ込みを持たなかったので、何も足さなければ前の版と同じになる（単独なら NO_VALUE_FLOW で、設計の結果と同じ）。不明の印を付けると、ほかの候補と混ざったときに前の版になかった PARTIAL_FLOW が増え、未解決と外部の和が変わるため。
- 2026-12-06 — Step 3：残余要素（`...rest`）は受け口に足さない（今までどおり流れ込みなし）。結果は不明と同じく辺を作らない。理由は上と同じ。
- 2026-12-06 — Step 7：計画と rules.md の BR2.2 は「書けなければ内部の誤り（終了コード 2）」とするが、このツールの内部エラーの終了コードは 3（`EXIT_INTERNAL_ERROR`）で、2 は総量の整合の NG（`EXIT_RECONCILIATION_NG`）に使われている。既存の約束を変えず、書けないときは既存の内部エラーの扱い（終了コード 3、途中まで書いた実行のディレクトリを残す旨を標準エラーに出す）にした。reconciliation.json は書かない点は設計どおり。
- 2026-12-06 — Step 5：計画の 10 件に加え、前の版の値（フィクスチャの 4 つの構成での未解決と外部の和、辺の数、辺の集合の SHA-256）と比べるテストを 1 件足した（`test/flow.test.ts` の新しい件は 11 件）。和が壊れたら落ちるテストを置くという依頼に合わせた。そのため `src/types/node-shim.d.ts` の `node:crypto` に `createHash` の型を足した。
- 2026-12-06 — Step 5：呼び出しごとの外部の件数は、グラフ全体の数からは分からないので、テストで `Resolver.resolveCallee` を直に呼んで確かめた。既存の 2 件（`ext.close` が混ざる Panel の PARTIAL_FLOW を期待するもの）は、計画どおり Step 9 で直すので、この時点では落ちたまま。

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-12-06 — Step 4：`expand` の、広げる対象でなく単位でもない宣言は、ソースの外の宣言なら外部の印、プロジェクトのソース（除外したファイルを含む）の宣言なら今までどおり不明とした。除外したファイルの本体のある実装をここで候補に加えると base が変わり、和が保てないため。R-11（流れ込みのない除外したファイルの値）は VALUE_HOLDER と TYPE_MEMBER に当て、実装を持ちうる INTERFACE_MEMBER には当てない。
- 2026-12-06 — Step 4 の後、フィクスチャの 4 つの構成（除外なし・`src/external/excluded/**`・`src/handlers.ts`・`src/services/fileStore.ts`）で、未解決と外部の和と辺の集合が前の版と一致した（23・24・34・23）。

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-06 — R-09 は同じ要素への流れ込みしか見ないので、外部の印の付く値（配列の要素、除外したファイルの流れ込みのない変数）とソースの候補が、別の受け口（条件の式・代入）を経てまとまると、未解決と外部の和が 1 増える。前の版ではこれらの出どころは「流れ込みなし」で何も足さなかったため。`FlowResult` に印をもう 1 つ持てば防げるが、`entities.md` の形（candidates・external・unknown）を越えるので入れていない。mastersmith2 で合否の 4 が満たされなければ、まずこの形を疑う（Build and Test で確かめる）。`code-summary.md` にも書いた。
- 2026-12-06 — Step 11：`code-summary.md` と `traceability.json` を作った。traceability は 33 件すべてを OK にし、`aidlc engine sensor-traceability` が pass:true を返した。最後の確かめで、単位の命令 47 件・全体の `npm test` 84 件がすべて通り、型チェックも通った。
