# コード生成の計画（Code Generation Plan）

## Summary
- Builds: `--exclude` の glob の除外と、インターフェース・関数の型・props・引数・変数・継承を通る呼び出しを実装へ広げる処理、mastersmith2 での前後の比べ
- Touches: `src/scan/exclude.ts`（新規）、`src/graph/flowIndex.ts`（新規）、`src/graph/callGraph.ts`、`src/cli.ts`、`src/scan/project.ts`、`src/reach/reach.ts`、`src/output/reportMarkdown.ts`、`test/`、`samples/mastersmith2/compare.ts`（新規）、`.gitignore`
- Tests: 新しいテストは 3 ファイルで 22 件（除外 8、値の流れ・継承 10、CLI と report の結合 4）。既存の 42 件は、期待の変わるものを理由のコメントつきで直す

前提：方法論は test-after（層ごとに実装してからテスト）、テストの量は Standard（部品ごとに 5〜8 件と、境目の結合のテスト）。範囲は refactor なので、既存のテストを緑のまま保つ。前の版は、コード生成を始める前のコミット（`b933824`、`src/` は `7145be3` と同じ）とする。

## 手順

### 準備

- [x] **Step 1**：テストの実行環境を確かめる。`node --test test/graph.test.ts` が動くことと、`npx tsc --noEmit -p tsconfig.json` が通ることを確かめ、`unit-test-instructions.md` の命令を決める。（NFR4）

### 除外（BR2）

- [x] **Step 2**：`src/scan/exclude.ts` を作る。中身は次の 3 つ。（BR2.1・BR2.2・BR2.4、FR2.1・FR2.2）
  - `parseExcludePatterns(texts)`：誤りのときは入力の誤りを投げ、直し方を示す。
  - `compileGlob(pattern)`：`**` は 0 個以上の段、`*` は `/` を含まない並び、`?` は `/` 以外の 1 文字とし、パスの全体に当て、大文字と小文字を区別する。
  - `applyExcludes(relativePaths, patterns)`：除外の集合と、パターンごとの当たった数を返す。
- [x] **Step 3**：`src/cli.ts` に `--exclude <glob>`（何度でも書ける）を足し、使い方の文も直す。`src/scan/project.ts` の走査の結果に除外を当て、ファイルの一覧と計測の一覧から外す。プログラムの根には残す。当たらないパターンは、標準エラーに警告を出す。（BR2.3・BR2.4、FR2.1・FR2.3、NFR5）
- [x] **Step 4**：`src/reach/reach.ts` で、起点（`units` のシグネチャ、ルートの `element` の単位）が除外したファイルにあれば、入力の誤り（終了コード 1）にする。誤りの文には直し方を添える。（BR2.5、FR2.3）
- [x] **Step 5**：`src/output/reportMarkdown.ts` の算出方法の節に、使った除外のパターンと当たった数を書く。当たらないパターンの警告も書く。（BR2.6・BR2.4、FR2.4）
- [x] **Step 6**：除外のテスト `test/exclude.test.ts` を書いて動かす（8 件）。
  - 正常：`**` の当てはめ（0 段と複数段）、`*` と `?`、大文字と小文字の区別。
  - 誤り：空、`[` などの文字、先頭の `/` と `./`、段の一部の `**`。
  - 当たらないパターンは警告になり、続く。

### 実装へ広げる（BR1）

- [x] **Step 7**：`src/graph/flowIndex.ts` を作る。除外していないソースのファイルの全体を 1 度走査し、次の 2 つの索引を作る。受け口の鍵は、宣言のノードの相対パスと位置とする。（BR1.8・BR1.9・BR1.7、FR1.2、NFR2）
  - **流れ込む場所の索引**（受け口の鍵 → 値の式の一覧）。流れ込む場所は次のとおり。
    - 実引数から仮引数へ。rest の仮引数を含む。展開の実引数は出どころ不明とする。
    - JSX の属性から props のメンバーへ。展開の属性を含む。
    - オブジェクトのリテラルのプロパティから、文脈の型のメンバーへ。
    - 変数の初期値と、変数への代入。
    - クラスのプロパティの初期値と、`this.x = v`。
    - return の値から関数の戻り値の受け口へ。
  - **継承の索引**：`extends`・`implements`・インターフェースの `extends` を推移的にたどる。
- [x] **Step 8**：`src/graph/flowIndex.ts` に、値の流れのたどりと継承の集め方を足す。（BR1.2・BR1.3・BR1.6、FR1.2・FR1.4）
  - **値の流れのたどり**：経由と戻り値の段数を組で持つ幅優先。上限は経由 5 段・戻り値 3 段・候補 50 件で、定数にまとめる。
    - 既知の包み（`useCallback`・`memo`・`forwardRef`）は、最初の引数の値を見る。
    - 条件の式は、両方の枝の値を見る。
    - 上限に当たらなかった受け口の結果だけを使い回す。
  - **継承の集め方**：型チェッカーでメンバーを求める。受け継いだものも含め、同じ実装は 1 つにまとめる。
- [ ] **Step 9**：`src/graph/callGraph.ts` の `resolveCallee` に、広げる対象の判定を足す。（BR1.1・BR1.4・BR1.5・BR1.6、FR1.1・FR1.3〜FR1.6）
  - **判定の位置**：宣言が単位に当たるかの判定の後、型が `any` かの判定の前に置く。
  - **宣言の種類**ごとに、rules.md の表のとおりに集める。宣言が複数なら和を取る。
  - **候補から単位へ**：候補を、それを含むいちばん内側の単位に結び付ける。除外したファイルや単位の外にある候補は、外部として数える。
  - **結果**：呼び出し 1 つが複数の辺を持てるようにし、結果と理由の対応表のとおりに記録する。
  - **今までの辺**：親のメソッドへの辺は、上限に当たっても残す。
  - **未解決の理由**：`UnresolvedReason` に `NO_VALUE_FLOW`・`PARTIAL_FLOW`・`FLOW_LIMIT` を足す。
  - **report の要確認の節**：新しい理由を並べ、`PARTIAL_FLOW` には「辺は作った」と書き添える（Q2）。
- [ ] **Step 10**：値の流れと継承のテストを書いて動かす（10 件）。新しいフィクスチャは `test/fixtures/flow-app/` に置き、テストは `test/flow.test.ts` に書く。
  - props で渡したハンドラー、分割代入の props、引数の関数、変数の関数、インターフェースの実装（オブジェクトのリテラルと `implements`）、abstract のメソッドと子の上書き、`useCallback` で包んだ値。
  - 出どころの一部が不明なら `PARTIAL_FLOW`。
  - 流れ込みがなければ `NO_VALUE_FLOW`。
  - 深い連鎖なら `FLOW_LIMIT` になり、今までの辺は残る。
  - 同じ入力を 2 回解析すると、出力が一致する。
- [ ] **Step 11**：既存のテスト（`test/graph.test.ts`・`test/e2e.test.ts` など）のうち、広げたことで期待が変わるものを直す。直した箇所には、理由をコメントで添える（Q8）。直した後に、全部のテストと型チェックを通す。（NFR4）

### CLI と report の結合

- [ ] **Step 12**：CLI と report の結合のテストを `test/e2e.test.ts` に足し、動かす（4 件）。
  - `--exclude` で計測と合計からファイルが外れ、総量の整合が OK になる。
  - 誤ったパターンは終了コード 1 になる。
  - 起点が除外に当たると終了コード 1 になる。
  - report.md に、除外のパターンと新しい理由が出る。

### 比べ（BR3）

- [ ] **Step 13**：`.gitignore` に `.fsa-baseline/` を足し、`samples/mastersmith2/compare.ts` を作る。（BR3.1〜BR3.5、FR3.1〜FR3.4、NFR3）
  - **版の読み込み**：前の版（`.fsa-baseline/src`）と後の版（`src`）の部品を、動的な import で読み込む。
  - **除外**：どちらの版も、走査の結果の一覧から同じ除外を外してから動かす。
  - **値の持ち手の呼び出し**：1 つの関数で両方の版について数える。
  - **数えるもの**：未到達の割合、未解決の理由ごとの件数、退行の辺、経過時間、効き目の合否。
  - **出力**：前の版のコミットの ID と使った除外を、標準出力に出す。手元の絶対パスは置き換える。

### 記録

- [ ] **Step 14**：`README` または使い方の文に `--exclude` を書き、`code-summary.md` と `traceability.json` を作る。（FR2.1、FR2.4）

mastersmith2 での実行と結果の記録（`samples/mastersmith2/` に書く）は、次の Build and Test でする。

## 手順と要求の対応

| 手順 | 規則 | 要求 |
|---|---|---|
| Step 2〜6 | BR2.1〜BR2.6 | FR2.1〜FR2.4、NFR5 |
| Step 7〜11 | BR1.1〜BR1.9 | FR1.1〜FR1.6、NFR1、NFR2、NFR4 |
| Step 12 | BR1.5・BR2.3・BR2.5・BR2.6 | FR1.4、FR2.2〜FR2.4 |
| Step 13 | BR3.1〜BR3.5 | FR3.1〜FR3.4、NFR3 |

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
