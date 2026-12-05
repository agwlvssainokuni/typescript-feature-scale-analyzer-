# ビルドとテストのまとめ（Build and Test Summary）

上流：`construction/code-generation/code-generation-plan.md`・`construction/code-generation/unit-test-instructions.md`・`construction/code-generation/code-summary.md`。

## 全体の状態

- ビルド：成功（`npm ci`、型の誤り 0 件）。
- テスト：42 件中 42 件が通過（Node.js の中で実行）。
- 実アプリでの実行：止まらずに終わり（終了コード 0、3.36 秒）、総量の整合 OK、行数の独立の突き合わせも一致。mastersmith2 は変わっていない。

## テストの種類

Minimal の方針なので、追加のテストの手順のファイルは作っていない。

## カバレッジの見込み

poc のスコープは新しいテストの下限を足さず、Minimal の方針に行のカバレッジの下限はない。Testing Contract に CI での実行の義務はない。

## Target Verification Matrix

測れる目標の出どころは、この作業の要求（`inception/requirements-analysis/requirements.md`）と意図の文書の成功の基準である。NFR の段階はこの計画にない。

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| IC-SUCCESS | `ideation/intent-capture/intent-statement.md` 成功の基準 | 止まらずに解析し切り、数字を記録する | 終了コード 0、3.36 秒。数字は `samples/mastersmith2/results.md` に記録 | `test-results.md`、`samples/mastersmith2/results.md` | build-and-test | Met |
| FR1.1〜FR1.3 | `requirements.md` FR1 | `units` を読み、一致する単位を起点に、一致しなければ警告して続ける。`routes` だけの定義は変わらない | 期待どおり | `test/input.test.ts`・`test/reach.test.ts`・`test/e2e.test.ts`（42 件すべて通過） | build-and-test | Met |
| FR2.3 | `requirements.md` FR2.3 | 600 秒で止まらない（終了コード 3 でない） | 終了コード 0、3.36 秒 | `test-results.md` | build-and-test | Met |
| FR3.2 | `requirements.md` FR3.2 | `count-lines.ts` の合計が全体総量と一致し、e2e・設定の行が未到達の枠以下 | 3 種とも一致。e2e・設定の code 10,607 ≦ 未到達の code 20,922.39 | `test-results.md` | build-and-test | Met |
| NFR1 | `requirements.md` NFR1 | mastersmith2 の `git status --porcelain` が前後で同じ | 前後とも 0 行 | `test-results.md` | build-and-test | Met |
| NFR3 | `requirements.md` NFR3 | FR1 のテストを足し、既存の 37 件と型の確かめが通る | 42 件通過、型の誤り 0 件 | `test-results.md` | build-and-test | Met |
| NFR4 | `requirements.md` NFR4 | 結果に手元の絶対パスがない | 該当なし | `test-results.md`（`samples/` の検索） | build-and-test | Met |

## 準備の状態

- ビルドとテストの準備：できている。
- 配布：この作業の範囲外。

## 残っている事項

- Code Generation のレビューの Minor 4 件（R-01：`results.md` の一部の内訳は再現の手順のない参考値、R-02：「解析の精度の改善 = 高」の効き目は未測定、R-03：`computeReach` の `unitSignatures` の既定値、R-04：NFR2 の対象のファイル）は、承認のときにリスクとして受け入れた。次の作業で扱う。
