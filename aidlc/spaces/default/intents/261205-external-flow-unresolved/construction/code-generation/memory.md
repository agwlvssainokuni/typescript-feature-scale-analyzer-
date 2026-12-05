<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-06 — Step 1：Node v26.14.0 で `node --test test/flow.test.ts` は 13 件すべて通り、`npx tsc --noEmit -p tsconfig.json` も通った。全体の `npm test` は 67 件すべて通る。この作業の単位の命令は `unit-test-instructions.md` のとおり `node --test test/flow.test.ts test/output.test.ts test/graph.test.ts test/e2e.test.ts` とする。
- 2026-12-06 — Step 2 の前に、新しいフィクスチャ（`test/fixtures/flow-app/src/external/`）を置いたうえで、src を変える前のコード（`b3a09f9` と同じ src）で数を取った。除外なし：未解決 16＋外部 7＝23、辺 43。`src/external/excluded/**` を除外：24、辺 42。`src/handlers.ts` を除外：34、辺 26。これを前の版の値として、和と辺の集合を確かめるテストに使う（フィクスチャのコミットは Step 5）。
- 2026-12-06 — Step 2：「ソース」は `isTargetSourceFile` と同じく計測の対象の .d.ts でないファイルとし、呼び出し先の宣言がすべてそれ以外（.d.ts・外部の依存・除外したファイル）なら外部の呼び出しの結果とした（BR1.2）。ソースの宣言で決まらないもの（abstract など）は今までどおり不明。

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
