# ビルドとテストのまとめ（Build and Test Summary）

上流：`construction/code-generation/code-generation-plan.md`・`construction/code-generation/unit-test-instructions.md`・`construction/code-generation/code-summary.md`。

## 全体の状態

- ビルド：成功（`npm ci`、`npx tsc --noEmit -p tsconfig.json` の誤り 0 件）。
- テスト：37 件中 37 件が通過（単体 32・end-to-end 5）。すべて Node.js の中で動かした。
- PoC の成功の基準：フィクスチャで端から端まで動き、総量の整合が OK、終了コード 0。

## テストの種類

Minimal の方針なので、追加のテストの手順のファイル（結合・性能・セキュリティ）は作っていない。単体のテストと end-to-end のテストは Code Generation で作った（`unit-test-instructions.md`）。

## カバレッジの見込み

poc のスコープは新しいテストの下限を足さず、Minimal の方針に行のカバレッジの下限はない。この作業は Unit に分けていない。

## 目標の検証の一覧

測れる目標の出どころは、要求（`inception/requirements-analysis/requirements.md`）の機能以外の要求と、意図の文書の成功の基準である。NFR の段階はこの計画にない。Testing Contract には CI での実行の義務はない（poc のスコープは足さない）。

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| IC-SUCCESS | `ideation/intent-capture/intent-statement.md` 成功の基準 | フィクスチャで①〜③と report.md が動き、総量の整合が OK | 終了コード 0、総量の整合 OK | `test-results.md` のフィクスチャでの実行、`test/e2e.test.ts` | build-and-test | Met |
| NFR1 | `requirements.md` NFR1 再現性 | 2 回の実行で、実行 ID・時刻を除き report.md と reconciliation.json が一致 | 一致 | `test-results.md` の 2 回の実行の比べ、`test/e2e.test.ts` | build-and-test | Met |
| NFR2 | `requirements.md` NFR2 説明可能性 | report.md に機能ごとの内訳と未解決・解析不可・見つからない起点が出る | 5 つの節と内訳が出て、内訳の和が規模と一致 | `test/e2e.test.ts` | build-and-test | Met |
| NFR3 | `requirements.md` NFR3 手元で完結 | 対象ルートが変わらず、出力先の外にファイルが増えない | 変わらない | `test/e2e.test.ts`、`git status --porcelain test/fixtures` が空 | build-and-test | Met |
| NFR4 | `requirements.md` NFR4 解析対象を動かさない | プラグインを読み込まず、出力しない | 読み込まず、出力のファイルもできない。`writeFile` は内部エラー | `test/graph.test.ts` の NFR4 のテスト | build-and-test | Met |
| NFR5 | `requirements.md` NFR5 3 つの OS で同じ結果 | 出力は UTF-8（BOM なし）・LF、相対パスは `/` 区切り、ソースは OS の既定の文字コードに頼らず読む | report.md と reconciliation.json の先頭に BOM がなく CR は 0 件、相対パスは `/` 区切り、ソースは `TextDecoder("utf-8")` で明示して読む。実行は macOS だけ | `test/e2e.test.ts`（BOM と CR の確かめ）、`test-results.md`、`src/measure/lines.ts` | build-and-test | Met |
| NFR6 | `requirements.md` NFR6 表示の加工 | 制御文字の `\uXXXX`、200 コードポイントで切る | 期待どおり | `test/core.test.ts` | build-and-test | Met |
| NFR7 | `requirements.md` NFR7 テスト | 要求ごとのテストと end-to-end のテストがある | 37 件、すべて通過 | `test-results.md` | build-and-test | Met |

## 準備の状態

- ビルドの準備：できている。
- テストの準備：できている（macOS で確かめた）。
- 配布の準備：この作業の範囲外（配布の仕組みは作らない）。

## 残っている事項と限界

- **NFR5 の合否の条件（BOM なし・LF・`/` 区切り・UTF-8 を明示して読む）は満たしたが、実行は macOS だけ**：Windows と Linux で実際に動かす手段（CI など）はこの計画にない。3 つの OS での実行の確かめは、全範囲の作業で CI を作るときに行う。
- コードのまとめの注意（R-02：`react` を入れていない対象では未解決が増える見込み、R-04：シグネチャの重複で実行が止まる、R-05：テストのためのホストの公開）は、全範囲の作業で扱う。
