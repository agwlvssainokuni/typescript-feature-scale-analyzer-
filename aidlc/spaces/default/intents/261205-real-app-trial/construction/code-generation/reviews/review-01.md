## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T12:51:12Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | samples/mastersmith2/results.md > 2.2 到達した単位の内訳、2.3 未到達の内訳（e2e 4801・src/app 2424 など）、2.4 式の形の分類 | これらの数字は、ツールの部品をその場で呼び直して数えた値で、そのための手順もスクリプトも残っていない。今回の再実行では、報告の出力（総量の整合、機能ごとの規模、枠、行数の突き合わせ）は一致した。ただし 577 単位、83 単位、式の形の分類（34・26・16 など）は、`report.md` や `count-lines.ts` からは再現できない。「同じ条件で計測し直せる」という置き方（要求の前提）に届いていない。 | 数え方を数行のスクリプトで `samples/mastersmith2/` に置く。難しければ、これらは再現手順のない参考値であることを results.md に明記する。 | New |
| R-02 | Minor | samples/mastersmith2/results.md > 4 分析のまとめ（解析の精度の改善 = 高） | 「高」の根拠は、`NO_IMPLEMENTATION` が 135 件（97.8%）という件数にとどまる。この件数が、`src` の未到達 31.7% をどれだけ増やしているかは測っていない。結果の文書の 5 節にも未測定と書かれている。優先度の根拠としては、効き目が仮説のままになっている。 | 優先度が仮説に基づくことを分析の行にも一言書く。または、未到達のうち呼び出しの取りこぼしに由来する分を粗く見積もった数字を足す。 | New |
| R-03 | Minor | src/reach/reach.ts > computeReach の引数 `unitSignatures` の既定値 `new Set()` | `unitSignatures` を渡し忘れた呼び出し側では、`units` の全シグネチャが `UNIT_NOT_FOUND` になる。黙って全部の起点が落ちる。今の呼び出し元は `cli.ts` だけで、そこでは渡している。 | 既定値をやめて必須の引数にする。または、`units` があるのに `unitSignatures` が未指定ならすぐに誤りにする。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261205-real-app-trial/construction/code-generation/traceability.json > NFR2 | NFR2（ネットワークに接続しない、解析対象を動かさない）の対象が `src/graph/callGraph.ts` になっている。この要求を直接示す成果物はなく、この作業で変えたファイルでもない。ファイルは 1 つで実在するので形式上は有効。 | 実在する 1 ファイルという条件は満たしているので、直さなくてよい。直すなら、NFR2 を「この作業では変更なし」の理由つきで `N/A` にするか、`results.md` の NFR1 の記録に寄せる。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | tests 42 / pass 42 / fail 0 | 既存の 37 件と新しい 5 件がすべて通る。FR1.3（`routes` だけの定義は今までどおり）と NFR3 を満たす。 |
| `npx tsc --noEmit -p tsconfig.json` | 終了コード 0（誤りなし） | 型の確かめは通る。`count-lines.ts` は `include` の外で、別の確かめを報告している。 |
| 実アプリでの再実行（`node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out`） | 終了コード 0。ファイル 388・単位 1308・呼び出し箇所 2431。総量の整合 OK。未解決の呼び出し 138 件。解析不可 0 件。標準エラーに起点の警告なし。 | results.md の 1 節と 2.1〜2.3 節の数字が一致した。経過時間 6.20 秒は再測定していない。 |
| `node samples/mastersmith2/count-lines.ts <mastersmith2>/frontend` | src 32513/10608/2706、e2e 9957/2453/839、config 650/203/48、合計 43120/13264/3593 | 合計が `grandTotals`（code 43120・comment 13264・blank 3593）と 3 種すべてで一致する。独立の突き合わせは成り立つ。e2e と設定の 10607 は未到達の code 20922.39 以下。 |
| 登録 11 件と `units` の突き合わせ | `registration.ts` の遅延読み込み 17 画面と、entrypoints.yaml の 17 件が、機能ごとに完全に一致する。同じ画面を使う 2 ルートも 1 度だけ。 | FR2.1 を満たす。11 機能すべてが定義にある。 |
| `grep -rn "/Users\|/home/" samples/` | 該当なし | NFR4 を満たす。 |
| `git -C <mastersmith2> status --porcelain` | 空 | mastersmith2 は変わっていない（NFR1）。`fsa-out` は `git check-ignore` で無視の対象。 |

### Summary

units の機能は FR1.1〜FR1.3 を満たす。検証は、`units` だけ・`routes` だけ・両方の読み込みと、誤り・重複・一致しない場合の警告と終了コード 0 の維持、テスト 42 件と型の確認、再実行の数字の一致、独立の行数の突き合わせまで行った。エントリポイント定義は 11 登録・17 画面をすべて覆い、候補 6 つにはすべて優先度と FR3 の数字を引いた根拠がある。指摘は再現性と根拠の厚みに関する Minor 4 件で、承認を妨げない。
