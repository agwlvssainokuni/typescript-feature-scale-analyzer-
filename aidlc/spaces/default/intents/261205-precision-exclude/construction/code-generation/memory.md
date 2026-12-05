<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

- 2026-12-05T13:55:00Z — Step 4 で計画の Touches にない `src/graph/routes.ts` と `src/graph/callGraph.ts` も直した。ルートの element が除外したファイルの部品を指すかは、到達の部品（reach.ts）だけでは分からないため、`AnalysisContext` に除外したファイルの索引を、`RouteEntry` に `elementExcludedFile` を足した
- 2026-12-05T13:55:00Z — Step 4 で `src/cli.ts` の実行のディレクトリを作る位置を、到達解析（起点の確かめ）の後に移した。起点が除外に当たる入力の誤りで、空の実行のディレクトリを残さないため。開始時刻は今までどおり①の前に決める

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
