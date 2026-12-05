# コードのまとめ（Code Summary）— 実アプリ（mastersmith2 の frontend）での確かめ

## 作ったファイル・変えたファイル

| パス | 中身 |
|---|---|
| `src/input/entrypoints.ts` | 機能に任意の `units`（`<相対パス>#<名前>`）を足した。`routes` と `units` のどちらもない機能、空の値、空白を含む値、形の違う値、同じ機能の中の重複を、ファイル・行・項目・直し方つきの誤りにする。`FeatureSpec.units` は省略できる項目 |
| `src/reach/reach.ts` | `computeReach` に任意の第 4 引数 `unitSignatures` を足し、一致する単位を `ENTRY_POINT` にする。一致しなければ `UNIT_NOT_FOUND` の警告にして続ける |
| `src/cli.ts`・`src/output/reportMarkdown.ts` | `UNIT_NOT_FOUND` の警告を標準エラーと `report.md` の要確認の節に出す。`routes` だけの定義では前の版と同じ出力 |
| `test/input.test.ts`・`test/reach.test.ts`・`test/e2e.test.ts` | テストを 5 件足した（input 3・reach 1・e2e 1） |
| `samples/mastersmith2/entrypoints.yaml` | 11 機能・17 画面の定義（`units` だけ） |
| `samples/mastersmith2/count-lines.ts` | ツールの走査と行の分類で、`src`・`e2e`・設定のファイル・そのほかの行数を数える補助のスクリプト |
| `samples/mastersmith2/results.md` | 実行の結果（数字の記録）と分析のまとめ（候補 6 つの優先度と根拠） |

## 実アプリでの実行

```bash
/usr/bin/time -p perl -e 'alarm shift; exec @ARGV' 600 node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out
```

- 終了コードは 0 で、止まっていない。経過時間は 6.20 秒（`real`）。起点の警告は 0 件。
- 対象はファイル 388 件（`src` 325・`e2e` 58・設定 5）、単位 1,308 件。
- 総量の整合は OK。全体総量は code 43,120・comment 13,264・blank 3,593。
- `count-lines.ts` の合計（`src` code 32,513 と、`e2e`・設定の code 10,607）が、`grandTotals` と code・comment・blank のすべてで一致した。
- 未解決の呼び出しは 138 件。内訳は `NO_IMPLEMENTATION` 135 件（97.8%）、`DYNAMIC` 2 件、`RECEIVER_UNKNOWN` 1 件。解析不可のファイルは 0 件。
- mastersmith2 の `git status --porcelain` は、実行の前も後も空で同じだった。
- 詳しい数字と分析のまとめは `samples/mastersmith2/results.md` に書いた。分析のまとめでは、解析の精度の改善を優先度「高」とした。

## 直す候補

なし。止まった箇所も、前の作業の要求に明らかに反する結果もなかった。

## テストの結果

| コマンド | 結果 |
|---|---|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | 42 件中 42 件が通過（既存の 37 件と新しい 5 件） |
| `npx tsc --noEmit -p tsconfig.json` | 誤り 0 件 |

`count-lines.ts` は `tsconfig.json` の `include` の外にあるため、同じ設定で別に型を確かめた（誤り 0 件）。書いたテストはすべて動かした。

## 計画と違うところ

- 計画の Step 4 は `input` と `reach` のテストだけだったが、`test/e2e.test.ts` にも 1 件足した。CLI と `report.md` のつなぎを確かめ、警告が出ても終了コードが 0 のままであること（FR1.2）を確かめるため。
- 内訳の数字（理由とディレクトリごとの件数、ルートの一覧、段階ごとの時間）は、ツールの部品をその場で呼び直して数えた。段階ごとの時間は参考の値で、公式の経過時間は 6.20 秒。

## 観察（要求の違反ではない）

- ツールの静的なルートの読み取りが見つけたルートは 9 件だった。そのうち 8 件は `src/features/tables/testing/` のテスト用の部品、1 件は `main.tsx` の `/*` で、本番の登録のルートは 0 件。
- `src/**/testing/` のテスト用の部品（28 ファイル、code 2,160）も計測の対象に入る。
