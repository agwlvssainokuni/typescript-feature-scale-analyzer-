# ビルドとテストのまとめ（Build and Test Summary）

もとにした文書（コード生成の段階のもの）：

- `construction/code-generation/code-generation-plan.md`：手順と要求の対応
- `construction/code-generation/unit-test-instructions.md`：この作業のテストの命令。下の表で動かした
- `construction/code-generation/code-summary.md`：作ったファイルと、計画からのずれ

## ビルドの状態

- **型チェック**：`npx tsc --noEmit -p tsconfig.json` は誤りなし。ビルドの手順はない（Node 26 の型の取り除きで動かす）。
- **前提**：Node 24 以上と、`npm install` 済みであること。

## 作ったテストの種類

| 種類 | 場所 | 件数 |
|---|---|---:|
| 単体（除外） | `test/exclude.test.ts` | 8 |
| 単体（値の流れと継承） | `test/flow.test.ts`、フィクスチャ `test/fixtures/flow-app/` | 13 |
| 結合（CLI と report） | `test/e2e.test.ts`（足した分） | 4 |
| 実アプリでの結合と前後の比べ | `samples/mastersmith2/compare.ts`、`fsa analyze` | 手で動かす |
| 性能 | `fsa analyze` の経過時間 | 手で測る |
| 安全 | 入力の確かめのテストと、コードを読んだ確かめ | — |

## 網羅の目安

範囲が refactor なので、行の網羅の下限はありません。もとからあったテストは緑のままです。新しい規則 BR1・BR2 には、それぞれ 1 件以上のテストを当てました。

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| T-01 | org.md Testing Posture（refactor） | もとからあったテストが緑のまま | 67 件中 67 件成功 | test-results.md | code-generation | Pass |
| T-02 | Test Strategy Standard | 部品ごとに 5〜8 件と、境目の結合のテスト | 除外 8・値の流れ 13・結合 4 | test-results.md | code-generation | Pass |
| T-03 | FR3.4 / BR3.3 | `src` の未到達の割合が前より下がる | 26.9% → 21.8% | samples/mastersmith2/results-precision-exclude.md | build-and-test | Pass |
| T-04 | FR3.4 / BR3.2 | 退行の辺が 0 件 | 0 件 | samples/mastersmith2/results-precision-exclude.md | build-and-test | Pass |
| T-05 | NFR1 | 同じ入力から同じ出力 | 実行 ID と開始時刻のほかは一致 | test-results.md | build-and-test | Pass |
| T-06 | NFR2 | 600 秒以内、前の版の 10 倍以内 | 4.2〜4.6 秒 | performance-test-instructions.md | build-and-test | Pass |
| T-07 | NFR3 | 結果に手元の絶対パスを書かない | 書いていない | samples/mastersmith2/results-precision-exclude.md | build-and-test | Pass |
| T-08 | NFR5 | 除外しても総量の整合が OK | 前・後とも OK | test-results.md | build-and-test | Pass |
| T-09 | FR2.2 / FR2.3 | 誤りのパターンと、起点が除外に当たるときは終了コード 1。当たらないパターンは警告 | どれもそのとおり | test-results.md | build-and-test | Pass |
| T-10 | CI の実行 | 計画に CI の段階がない | — | 計画に CI Pipeline がない | — | N/A |

## 準備の状態

- **ビルド**：できている
- **テスト**：できている（67 件成功）
- **配布**：該当なし（手元で動かすツールで、配布の段階は計画にない）

## 残っていること・限界

- `NO_VALUE_FLOW` が 670 件あり、要確認の一覧が長い。多くは、外部の関数が返した値（`useState` の更新関数、`navigate`）を呼ぶもの。次の改善の候補：出どころがすべて外部の呼び出しなら、外部として数える。
- 比べで数えた「値の持ち手の呼び出し」には、型のリテラルやインターフェースのメンバーの呼び出しが入らない。前後差は、効き目の一部しか表さない。合否は、未到達の割合と退行の辺で決めた。
- 継承の索引は、除外していないファイルだけから作る。除外したファイルの中の子のクラスは数えない（report.md の算出方法に書いた）。
- 前の版のディレクトリ `.fsa-baseline/` は残してある。要らなければ `git worktree remove .fsa-baseline` で片付けられる。
