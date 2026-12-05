# コード生成の計画（Code Generation Plan）

## Summary
- Builds: 外部から来た値の呼び出しを外部として数え直す処理、未解決の全件の `result/unresolved.json`、前後の比べのスクリプトの手直し
- Touches: `src/graph/flowIndex.ts`、`src/graph/callGraph.ts`、`src/output/`（新規 `unresolvedJson.ts`、`reportMarkdown.ts`）、`src/cli.ts`、`test/`（フィクスチャ `test/fixtures/flow-app/` の足し）、`samples/mastersmith2/compare.ts`
- Tests: 新しいテストは 2 ファイルで 16 件（外部の出どころと数え直し 10、全件のファイルと report 6）。既存のテストのうち、並びと件数の期待が変わるものを理由のコメントつきで直す

前提：
- 方法論は test-after（層ごとに実装してからテスト）、テストの量は Standard。
- 範囲は refactor なので、既存のテストは緑のまま保つ。
- 前の版は、コード生成を始める前のコミット `b3a09f9` とする。

## 手順

### 準備

- [x] **Step 1**：テストの実行環境を確かめ、`unit-test-instructions.md` の命令を決める。（NFR4）
  - `node --test test/flow.test.ts` が動くこと。
  - `npx tsc --noEmit -p tsconfig.json` が通ること。

### 外部の出どころ（BR1）

- [x] **Step 2**：`src/graph/flowIndex.ts` の `FlowResult` に `external` を足す。値の分類を次のように直す。（BR1.1・BR1.2・BR1.5、FR1.1・FR1.2）
  - **宣言の分類（BR1.1）**：
    - 宣言がない → 不明。
    - 1 つでもソースにある → ソースの宣言をたどり、外の宣言には外部の印。
    - 除外したファイルの本体のある実装 → 候補のまま。
    - 除外したファイルの変数・プロパティ → 今までどおり流れ込みをたどり、流れ込みがないときだけ外部の印（レビューの R-11 の案）。
    - そのほかの外の宣言 → 外部の印。
  - **呼び出しの結果（BR1.2）**：呼び出し先の宣言がすべて外か除外したファイル → 外部の印。
  - **使い回し**：受け口ごとの使い回し（`traceCache`）に `external` も入れる。
- [ ] **Step 3**：`src/graph/flowIndex.ts` の索引に、配列の分割代入の要素を受け口として足す（入れ子を含む）。（BR1.3・BR1.4、FR1.3）
  - **流れ込む値**：いちばん外側の初期値の式。`FlowValue` に「配列の要素から来た値」の目印を足し、目印のある値は「外部の印か不明か」だけで評価して、候補へはたどらない（レビューの R-10 の案）。
  - **足さない場合**：その要素にほかの流れ込み（既定値・代入）があるときは足さず、今の扱いのままにする（レビューの R-09 の案）。未解決と外部の和を保つためで、この割り切りは `code-summary.md` に書く。
  - **オブジェクトの分割代入（BR1.4）**：外部の呼び出しの結果のメンバーで宣言が見つからないものは、外部の印にする。
- [ ] **Step 4**：`src/graph/callGraph.ts` の `Resolver.expand` の結果を、`rules.md` の「出どころの組み合わせと結果」の表のとおりにする。（BR1.6・BR1.7、FR1.4・FR1.5）
  - 外部の件数は「base ＋（外部の印があって未解決にならなければ 1）」。
  - 辺の作り方は変えない。
- [ ] **Step 5**：外部の出どころのテスト 10 件を `test/flow.test.ts` に足し、フィクスチャを `test/fixtures/flow-app/` に足して動かす。外部の関数の型は `shims.d.ts` に `useState`・`useNavigate` に当たる宣言として足す。テストの中身は次の 10 件。
  - `setX(...)` は外部になる。
  - `navigate(...)` は外部になる。
  - 外部の値のメソッドは外部になる。
  - 除外したファイルの値は外部になる。
  - ソースと外の宣言が混ざると、ソースの候補へ辺を作り、外部を 1 足す。
  - `any` が出どころなら `NO_VALUE_FLOW` のまま。
  - 候補と外部が混ざると、辺を作り、外部は base ＋ 1、未解決なし。
  - 外部と不明が混ざると `PARTIAL_FLOW` のまま。
  - ソースのフックの配列の戻り値の要素は不明のままで、辺は増えない。
  - 既定値のある配列の要素は、今の扱いのまま。

### 全件のファイル（BR2）

- [ ] **Step 6**：未解決の扱いと `report.md` を直す。（BR2.1・BR2.4、FR2.1・FR2.3）
  - **列**：`src/graph/callGraph.ts` の `UnresolvedCall` に `column` を足す。呼び出し箇所と同じく、`at` の `getStart` から取る。
  - **並べ方**：`path`・`line`・`column`・`expression`・`reason`・`caller` にする。
  - **report.md**：`src/output/reportMarkdown.ts` で、打ち切ったときの文に「（全件は result/unresolved.json）」を足す。
- [ ] **Step 7**：`src/output/unresolvedJson.ts` を新しく作る。（BR2.2・BR2.3、FR2.1・FR2.2・FR2.4）
  - **書き方**：項目の順は `reason`・`path`・`line`・`column`・`caller`・`expression`。式は `sanitize` の加工だけ。インデントは 2、末尾に改行。0 件なら `[]`。
  - **書く順**：`src/cli.ts` で、`reconciliation.json` より前に書く。書けなければ内部の誤り（終了コード 2）とし、`reconciliation.json` は書かない。
- [ ] **Step 8**：全件のファイルと report のテスト 6 件を `test/output.test.ts` に新しく書き、`package.json` の `test` に足して動かす。テストの中身は次の 6 件。
  - 項目と順。
  - 並べ方（同じ行の 2 件を列で分ける）。
  - 0 件で `[]`。
  - 式の `sanitize`（制御文字・200 字）。
  - CLI で `reconciliation.json` が最後に書かれ、`unresolved.json` の件数が `report.md` の合計と一致する。
  - `report.md` の打ち切りの文に全件のファイルの場所が出る。
- [ ] **Step 9**：既存のテストのうち、期待が変わるものを直す（Q9）。対象は `test/e2e.test.ts`・`test/graph.test.ts`・`test/flow.test.ts` で、未解決の並び・件数、外部の呼び出しの数、実行のディレクトリのファイルの数を確かめているもの。直した箇所には理由をコメントで添え、全部のテストと型チェックを通す。（NFR4）

### 比べ（BR3）

- [ ] **Step 10**：`samples/mastersmith2/compare.ts` を直す。（BR3.1〜BR3.3、FR3.1〜FR3.4、NFR3）
  - **前の版**：前の版の `scanProject` にも同じ除外を渡す。コミットは今までどおり worktree の HEAD から読む。
  - **数えるもの**：外部の呼び出しの件数、未解決と外部の和、辺の集合の一致、未到達と機能ごとの規模の分数の完全一致。
  - **合否の 5（全件のファイル）**：後の版の CLI を `fsa-out/compare-after/` に動かし、`result/unresolved.json` の件数と `report.md` の未解決の合計を読み比べる。
  - **出力**：5 つの合否を出す。手元の絶対パスは置き換える。

### 記録

- [ ] **Step 11**：`code-summary.md` と `traceability.json` を作る。

mastersmith2 での実行と結果の記録は、次の Build and Test で行う。前の版の `.fsa-baseline/` の取り出し直しも、そこで行う。

## Assumptions

- Step 3 の、配列の要素にほかの流れ込みがあるときは分割される値を足さないという割り切りと、Step 2 の除外したファイルの変数の扱いは、機能の設計のレビューで残った R-09〜R-11 の案のとおりとする。承認のときに risk として受けた点を、計画で次のように決める。
  - R-09 は、未解決と外部の和（合否の 4）を守るため。
  - R-10・R-11 は、実装者の推測を残さないため。

## 手順と要求の対応

| 手順 | 規則 | 要求 |
|---|---|---|
| Step 2〜5 | BR1.1〜BR1.7 | FR1.1〜FR1.5、NFR4 |
| Step 6〜8 | BR2.1〜BR2.4 | FR2.1〜FR2.4、NFR1 |
| Step 9 | — | NFR4 |
| Step 10 | BR3.1〜BR3.3 | FR3.1〜FR3.4、NFR3 |

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "org",
  "ordering": "implement each applicable testable layer, then write and run that layer's tests.",
  "scope": "refactor",
  "test_strategy": "standard",
  "project_type": "brownfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop`, `classic` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    }
  ],
  "obligations": {
    "strategy": "standard",
    "strategy_volume": [
      "Five to eight tests per component.",
      "Unit tests plus integration tests for key boundaries.",
      "Add E2E, performance, or security tests when requirements demand them."
    ],
    "scope_floor": [
      "Keep the existing test suite green.",
      "This scope adds no extra new-test floor beyond the selected test strategy."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:660339547af66f012d8298de63f895cfcce600f8fe1ca4ab82be64618d9cf361",
  "contract_sha256": "sha256:f07680fc39b21fa9bd40e895ce92def548ebf81ccd6d3791ae7e0fafb590adba"
}
```
