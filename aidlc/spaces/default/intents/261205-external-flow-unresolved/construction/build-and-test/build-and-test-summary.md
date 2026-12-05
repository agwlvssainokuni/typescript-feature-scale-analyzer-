# ビルドとテストのまとめ（Build and Test Summary）

もとにしたコード生成の段階の文書：

- `construction/code-generation/code-generation-plan.md`：手順と、要求との対応
- `construction/code-generation/unit-test-instructions.md`：この作業のテストの命令（下の表で動かしたもの）
- `construction/code-generation/code-summary.md`：作ったファイル、計画からのずれ、R-09 の割り切り

## ビルドの状態

- **型チェック**：`npx tsc --noEmit -p tsconfig.json` は誤りなし。
- **ビルドの手順**：なし（Node 26 の型の取り除きで動かす）。
- **前提**：Node 24 以上で、`npm install` を済ませていること。

## 作ったテストの種類

| 種類 | 場所 | 件数 |
|---|---|---:|
| 単体（外部の出どころと数え直し） | `test/flow.test.ts`、フィクスチャ `test/fixtures/flow-app/` | 11（足した分） |
| 結合（全件のファイルと report） | `test/output.test.ts` | 6 |
| 実アプリでの結合と前後の比べ | `samples/mastersmith2/compare.ts`、`fsa analyze` | 手で動かす |
| 性能 | `fsa analyze` の経過時間 | 手で測る |
| 安全 | 出力のエスケープのテストと、コードを読んだ確かめ | — |

## 網羅の目安

範囲が refactor なので、行の網羅の下限はありません。もとからあったテストは緑のままです。BR1・BR2 にはそれぞれ 1 件以上のテストを当てています。

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| T-01 | org.md の Testing Posture（refactor） | もとからあったテストが緑のまま | 84 件中 84 件成功 | test-results.md | code-generation | Pass |
| T-02 | Test Strategy Standard | 部品ごとに 5〜8 件と、境目の結合のテスト | 単体 11・結合 6 | test-results.md | code-generation | Pass |
| T-03 | FR3.3 の 1 | `NO_VALUE_FLOW` が減る | 670 → 11 | samples/mastersmith2/results-external-flow-unresolved.md | build-and-test | Pass |
| T-04 | FR3.3 の 2 / FR1.5 | 辺の集合が一致する | 一致（1780 件） | 同上 | build-and-test | Pass |
| T-05 | FR3.3 の 3 | 未到達と機能ごとの規模が完全に一致する | 一致 | 同上 | build-and-test | Pass |
| T-06 | FR3.3 の 4 / FR1.5 | 未解決と外部の和が一致する | 3638 と 3638 | 同上 | build-and-test | Pass |
| T-07 | FR3.3 の 5 / FR2.2 | 全件のファイルの件数と report の合計が一致する | 16 と 16 | 同上 | build-and-test | Pass |
| T-08 | NFR1 | 同じ入力から同じ出力 | `unresolved.json` はバイト列が一致 | test-results.md | build-and-test | Pass |
| T-09 | NFR2 | 600 秒以内 | 3.97〜4.41 秒 | performance-test-instructions.md | build-and-test | Pass |
| T-10 | NFR3 | 結果に手元の絶対パスを書かない | 書いていない | samples/mastersmith2/results-external-flow-unresolved.md | build-and-test | Pass |
| T-11 | CI の実行 | 計画に CI の段階がない | — | 計画に CI Pipeline がない | — | N/A |

## 準備の状態

- **ビルド**：できている
- **テスト**：できている（84 件成功）
- **配布**：該当なし（手元で動かすツールで、配布の段階は計画にない）

## 残っていること・限界

- **残った未解決 16 件**：`Set` に入れた関数を回して呼ぶもの（`listener()`）などで、今の仕組みではたどれない。次の改善の候補。
- **和がずれる理論上の場合**：外部の印とソースの候補が別々の受け口で混ざると、和が 1 ずれる（コード生成のレビューの R-01。承認のときに risk として受けた）。mastersmith2 では和が一致したので、この対象では表に出ていない。
- **比べのスクリプトの終了コード**：不合格でも 0 を返す（コード生成のレビューの R-03。risk として受けた）。今回は出力の合否の表で判定した。
- **前の版のコピー**：`.fsa-baseline/` はコミット `b3a09f9` の前の版のまま残してある。要らなければ `git worktree remove .fsa-baseline` で片付けられる。
