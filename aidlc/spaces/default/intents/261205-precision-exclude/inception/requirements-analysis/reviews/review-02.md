## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-05T13:28:48Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR3.1 / 意図の分析 | 比べる数字（未到達の割合、広げられなかった件数など）は決めてあるが、「効き目があった」と言える合否の基準がない。ねらいは「効き目を数字で確かめる」だが、どの値がどうなれば成功か（例：`NO_IMPLEMENTATION` が前回の 135 件より減る、`src` の未到達が下がる、悪化した数字が出たときの扱い）が書かれていない。QA は結果を見ても合格・不合格を決められない。 | FR3 に合否の基準を足す（例：`NO_IMPLEMENTATION` と `src` の未到達の割合が前の版より下がること。下がらないときは、原因を results に記録して人が判断する、など）。基準を置かないなら、記録するだけだと明記する。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR1.2 / FR1.4 / FR1.6 / 未決の事項 | 値の流れの角が決まっていない。（a）一部の流れだけたどれた場合（props がソースの 1 か所からは渡され、別の 1 か所は外部や `any` から来る）でも「候補が 1 つ以上なら未解決にしない」となり、取りこぼしが黙って隠れる。（b）循環（再帰・相互参照）での打ち切りと、候補が大量に出たときの上限が未定。（c）たどる深さを設計に先送りしているが、深さの上限に当たったときの結果（未解決にするのか）が要求にない。決定性（NFR1）と性能（NFR2）の前提になる。 | FR1.4 に、一部しかたどれない場合の扱い（候補が出た上で流れを断った印を付けるか、`NO_VALUE_FLOW` を併記するか）を決めて書く。循環と深さの上限に当たったときの結果は「未解決にし理由を付ける」など要求として固定し、数値の上限だけを設計に残す。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR2.3 | 除外したファイルの中の実装が呼び出し先の候補になる場合（除外していない `src` の呼び出しが、`testing/**` のモックなどへ流れ込む）の扱いがない。「計測・到達・按分に入れない」と書かれているが、辺を作るのか、外部とするのか、未解決とするのかが決まっていない。除外した入口のファイル（`entrypoints` が除外に当たる場合）の扱いも同様に未決。選び方で未到達の割合と総量の整合（NFR5）が変わる。 | 除外されたファイルの単位への辺は作らず外部として数える（または別の扱い）と決め、入口の指定が除外に当たったときは入力の誤りにするかを FR2.3 に書く。合否の例も足す。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR1.1（3 つ目）/ FR1.2 | クラスのメソッドが `extends` の子で上書きされる場合、親の呼び出しで子の実装へ広げるのは値の流れではなく型の継承による。親自身の実装を残すか、`implements` のインターフェースに 1 つも実装が見つからないときの扱いが不明。 | 継承による広げ（親の実装も候補に残す、子が複数なら全部）を FR1.2 の例外として明記する。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR3.1 | 「外部の扱いだったうち値の流れの対象になるもの」は、前の版では外部として記録されず、数え方が定義されていない。前の版では数えられない数字は、同じ定義での比べにならない。 | 前の版でも数えられる定義（宣言の位置が引数・変数・プロパティにある関数の呼び出し、を外部の呼び出しから数える）を書くか、後の版だけの数字と明記する。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR2.1 / FR2.2 | 1 件もファイルに当たらないパターン（綴りの誤りの疑い）の扱いと、先頭の `/` や `./`・`` を含むパスの扱いが未決。誤って除外が効いていないことが利用者に伝わらない。 | 1 件も当たらないパターンは警告として `report.md` に出す、などを決める。先頭の `/`・`./` は誤りにするかを書く。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > NFR1〜NFR5 | 既に解決できていた辺が、広げたあとも失われない（退行しない）という要求がない。600 秒の上限は前回の 3〜6 秒に比べて緩く、遅くなったことを検出できない。 | 「前の版で解決していた辺は後の版でもすべて残る」を NFR か FR3 の確認に足す。性能は前回比の目安（例：10 倍以内）も添える。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261205-precision-exclude/inception/requirements-analysis/requirements.md > FR3.4 と FR3.2 | 退行なしの基準は、前の版で解決していた辺を「すべて」残すと書いているが、前の版には除外がないため、除外に当たるファイルが端になっている辺も対象に入る。後の版ではそれらの辺が除外で消えるので、そのままでは基準を満たせない。FR3.2 は数字から外すとしか書いておらず、辺には触れていない。 | FR3.4 の退行なしの比べでは、除外に当たるファイルが端になっている辺を前の版の側からも外す、と一文で書く。 | New |

> R-01 Reviewer note: FR3.4 に 2 つの合否の基準（未到達の割合が下がる、前の版の解決済みの辺がすべて残る）と、満たさないときの記録の決まりが入った。検証できる形になっている。

> R-02 Reviewer note: FR1.4 に、一部の流れが不明（`PARTIAL_FLOW`）、循環（その枝だけやめる）、上限（`FLOW_LIMIT`）、たどれない（`NO_VALUE_FLOW`）の扱いが要求として固定された。数値だけを設計に残している。

> R-03 Reviewer note: FR2.3 に、除外したファイルの実装は外部として数えること、起点が除外に当たると終了コード 1 になることが書かれ、合否もついた。

> R-04 Reviewer note: FR1.2 の例外として、継承による広げは型の関係で決めること、`extends` と `implements` の候補の範囲、見つからないときは FR1.4 の未解決にすることが明記された。

> R-05 Reviewer note: FR3.1 で、広げられなかった呼び出しの件数を、前の版でも呼び出しの宣言の位置から数えられる定義にした。

> R-06 Reviewer note: FR2.2 で、1 件も当たらない glob は警告にし、先頭の `/` や `./`・`../` の段は入力の誤りにすると決めた。

> R-07 Reviewer note: 退行なしは FR3.4 の 2 つ目の基準に、性能の前回比（10 倍以内の目安）は NFR2 に入った。

### Summary

前回の指摘 R-01〜R-07 は、すべて要求として固定され、検証できる形になった。残るのは退行なしの比べの対象を除外とそろえる軽い補足だけで、Functional Design に進める。
