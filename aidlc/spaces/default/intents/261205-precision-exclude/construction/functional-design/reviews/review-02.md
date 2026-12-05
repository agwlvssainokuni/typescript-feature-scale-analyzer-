## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T13:39:11Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-00 | Major | aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/functional-spec.md > review findings table | The reviewer's findings table could not be read, so its rows are not listed here: the findings report could not be read: the New findings table header is, ID, Severity, Location, Finding, Required action, Status, ; it must be, Severity, Location, Finding, Required action, (an extra ID column is allowed). Write the whole review again with the required Prior findings and New findings tables | Address the reviewer's findings as written below this table. | Resolved (reviewer) |
| R-01 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/rules.md > BR1.9 の末尾（「受け口ごとのたどりの結果は使い回す」）と BR1.2・BR1.6（経由 5 段・戻り値 3 段の上限）。functional-spec.md > 2. 値の流れのたどり | 上限の段数は、その呼び出しの出発点から数えた経由の段数と戻り値の段数であるのに、受け口ごとの結果（候補・不明・上限）を呼び出しをまたいで使い回すと決めている。同じ受け口でも、出発点が違えば残りの段数が違うので、先にたどった呼び出しの結果を後の呼び出しが使うと、FLOW_LIMIT になるかどうかが呼び出しの処理順で決まる。順は決まった順なので再現はするが、どの呼び出しが FLOW_LIMIT になるかが段数の定義と合わなくなる。また、段数が経由と戻り値の 2 つあるのに、幅優先は 1 つの次元の「いちばん浅い」を前提にしていて、2 つの段数の組が違う経路で同じ受け口に届いたとき、先に届いた組だけを見る（V に入れた後は無視する）ことになる。 | 使い回すのは「上限に当たらなかった受け口の結果」だけ（残りの段数に依らない結果）にするか、使い回しをやめて呼び出しごとにたどる（NFR2 の 600 秒に収まるかは Code Generation で確かめる）かを決めて書く。2 つの段数の扱い（先に届いた組だけを見ることの是非）も 1 行で言い切る。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/rules.md > 「結果と未解決の理由の対応」の表、「候補はあるが、すべてが除外したファイルか単位の外」の行 | 候補がすべて除外したファイルか単位の外にあるとき、外部 1 件で未解決を作らないと決めているが、そのとき出どころの一部が不明（値の式に出どころ不明があった）でも PARTIAL_FLOW を付けない。FR1.4 の「取りこぼしが黙って隠れないようにする」は、単位の候補が 1 つ以上あるときの規定だが、この行は不明な出どころが隠れる。 | この行でも出どころの一部が不明なら PARTIAL_FLOW を記録する（辺はなし）か、隠してよい理由を 1 行書く。 | New |

> R-00 Reviewer note: 前回の R-01〜R-10 はすべて直った。R-01 受け口の突き合わせは BR1.8 で決まった。R-02 索引を 1 度だけ作る段階は BR1.9 で決まった。R-03 継承の集め方は BR1.3 と表がそろった。R-04 上限でも今までの辺を残す。R-05 前の版への除外は同じ段階で当てる。R-06 既知の包みは最初の引数をそのまま見る。R-07 幅優先と決まった順で結果が順に依存しない。R-08 ER 図の数と結果と理由の対応がそろった。R-09 比べの補助の取り出し先・依存・コミット ID・数え方が決まった。R-10 判定の位置と複数の宣言の和が決まった。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| なし（この段階の定義に検証ツールはない。traceability.json の対応は目で突き合わせた） | FR1.1〜FR3.4 の 14 件がすべて BR にたどれる | 要求の取りこぼしはない。BR1.7 は NFR1 から来る技術の規則として N/A と記録されている。 |

### Summary

前回の R-01〜R-10 はすべて直っており、受け口の突き合わせ、索引を 1 度だけ作る段階、継承の集め方、前の版への除外の当て方が、既存の callGraph.ts の差し込み位置（fromDeclarations と resolveCallee）に沿って実装できる形になった。残るのは、段数の上限と結果の使い回しの食い違い、一部が外部のときの PARTIAL_FLOW の扱いの 2 つの Minor で、Code Generation の前に直さなくても進められる。
