<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

- 2026-12-05T14:20:00Z — 広げる対象は、宣言がプロジェクトのソース（対象のファイルか除外したファイル）にあるものだけとした。外部の依存（node_modules・.d.ts）の型のメンバーは今までどおり外部（要求の範囲外「外部のライブラリの中の実装への広げ」）。分割代入の要素で受け口が外部の型のメンバーだけのものも、今までどおり外部とした
- 2026-12-05T14:20:00Z — 宣言が複数で、広げる対象でも単位でもない宣言（外部の型のメンバーなど）が混ざるときは、その分を出どころ不明として数えた（候補があれば PARTIAL_FLOW）
- 2026-12-05T14:20:00Z — 値として流れ込んだクラスは、new ならコンストラクタ、JSX なら render の単位に結び付け、呼び出しなら外部とした（今までの declTarget と同じ扱い）
- 2026-12-05T14:20:00Z — 「単位の候補が 1 つ以上」の行の「その分」の外部の数は、単位にならない候補の実装の数とした。値の流れで局所の関数（呼び出し元の単位の中）に届いたときは、呼び出し元の単位自身への辺になる（BR1.4 のいちばん内側の単位）
- 2026-12-05T14:20:00Z — 既知の包みの見分けは、呼び出し先の名前（useCallback・memo・forwardRef と React.<名前>）だけで行い、取り込み元が react かは見ない
- 2026-12-05T14:40:00Z — 継承の索引は除外していないファイルのクラスだけから作る（BR1.9）ので、除外したファイルの中の implements・extends の子のクラスは候補にならず、外部としても数えない。除外したファイルの実装が外部になるのは、値の流れで除外したファイルの関数へ届いたとき（テストもその形で確かめた）
- 2026-12-05T14:40:00Z — Step 10 のテストは計画の 10 件に合わせ、「引数の関数」と「変数の関数」を 1 件にまとめた。flow-app のフィクスチャは react を入れずに `src/types/shims.d.ts` で react・外部の値・JSX の型を宣言した

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

- 2026-12-05T13:55:00Z — Step 4 で計画の Touches にない `src/graph/routes.ts` と `src/graph/callGraph.ts` も直した。ルートの element が除外したファイルの部品を指すかは、到達の部品（reach.ts）だけでは分からないため、`AnalysisContext` に除外したファイルの索引を、`RouteEntry` に `elementExcludedFile` を足した
- 2026-12-05T13:55:00Z — Step 4 で `src/cli.ts` の実行のディレクトリを作る位置を、到達解析（起点の確かめ）の後に移した。起点が除外に当たる入力の誤りで、空の実行のディレクトリを残さないため。開始時刻は今までどおり①の前に決める
- 2026-12-05T14:55:00Z — Step 12 の CLI の結合のテストは、`unit-test-instructions.md` の「子のプロセスで node src/cli.ts を動かし fsa-out/test-* に書く」でなく、既存の e2e と同じく `main()` を同じプロセスで呼び、OS の一時ディレクトリに書く形にした。既存の e2e の補助（時刻・乱数・作業ディレクトリの差し替え）をそのまま使え、リポジトリの中に出力を残さないため
- 2026-12-05T15:10:00Z — compare.ts の前の版のコミットの ID は、子のプロセスで git を動かさず、worktree の .git から HEAD を読んで求めた（ブランチなら参照をたどる）。動作の確かめは、mastersmith2 でなく react-app のフィクスチャに、前の版のディレクトリとして作業ツリーそのもの（--baseline-dir .）を渡して行った（mastersmith2 での実行は Build and Test）

## Tradeoffs
- 2026-12-05T15:10:00Z — src の未到達は、src のファイルだけで按分し直した未到達の枠とした。按分はファイルごとに閉じているので、全体の未到達の src の分と一致し、前の版の部品だけで同じ定義で数えられる
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
