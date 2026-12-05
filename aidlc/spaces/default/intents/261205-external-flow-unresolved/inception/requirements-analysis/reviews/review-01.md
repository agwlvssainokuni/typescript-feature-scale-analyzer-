## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-05T14:42:46Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > FR1.4（候補あり・不明なし） | 「外部の呼び出しを 1 件数える」が、候補への辺と同じ呼び出しを外部としても数える意味かどうかが曖昧。今のコードは、広げた結果の `external`（外部の候補の数）をすでに外部の呼び出しとして加算している。1 件を足すのか、既存の加算に含めるのかで、FR1.5 と FR3.3 の 4（未解決と外部の和が前後で一致）の合否が変わる。 | 1 つの呼び出しが外部に何件数えられるかを、数値例つきで 1 行書く。例：PARTIAL_FLOW だった呼び出しは「未解決 1 件」から「外部 1 件」に移るだけ、とする。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > FR1.2 / FR1.3 | 分割代入の隅の場合が決まっていない。入れ子の分割代入、残余要素（`...rest`）、既定値つき（`const [x = f()] = ...`）、要素を飛ばす書き方（`const [, setX] = ...`）、オブジェクトの分割代入の別名について、外部とするか不明のままにするかが書かれていない。FR1.3 は配列だけを受け口にする書き方で、オブジェクトの分割代入は既存の索引に頼る前提になっている。 | 上の隅の場合ごとに、対応する・不明のまま・範囲外のどれかを 1 行ずつ決める。または前提に理由つきで書く。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > FR2.1 / NFR1 | `unresolved.json` の隅の場合が未決。未解決が 0 件のときに空の配列 `[]` を出すのか、ファイルを作らないのかが書かれていない。前回の実行のファイルが残っているときの扱いも未記載。1 件の項目に列（今の未解決の記録にはない）を足すと、並べ方のキーを `report.md` と同じにしても同じ位置の並びが定まらない場合が出るので、決定性（NFR1）を保つ最終の並べ方のキーが要る。式に改行や引用符が入る場合の書き方も未定。 | 0 件のときは `[]` を書き、毎回上書きすると決める。並べ方のキーに列を足して全順序にする。式の書き方（改行・引用符）は機能の設計で決めると未決の事項に書き加える。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > NFR2 | 閾値が 2 つあり、矛盾して読める。「600 秒以内」と「前の版の 2 倍以内（約 9 秒）を目安」では、合否が人によって分かれる。「目安を超えたら原因を記録」だけでは、不合格にならない。 | 合否を決める閾値を 1 つにし、もう 1 つは参考値だと書く。例：2 倍以内（約 9 秒）を超えたら原因を記録して依頼者が判断する。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > FR1.2（ソースの外で宣言された値）と前提 | 宣言が複数あるとき（宣言の併合で、ソースの中と外の両方に宣言がある。例：`declare global`、`Window` の拡張）や、宣言が見つからないときの扱いが書かれていない。前提の基準は「宣言のファイルが計測の対象にあるか」だけで、混在や 0 件の場合に外部とするか不明とするかが決まらない。 | 宣言が混在するとき、宣言が 0 件のときの扱いを、外部・不明のどちらかに決めて書く。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/inception/requirements-analysis/requirements.md > FR3.1 / FR3.3 の 3 | 前の版のコミットが特定されていない（「コード生成を始める前のコミット」）。FR3.3 の 3 は「`src` の code の未到達の割合」と「機能ごとの規模」が一致するとだけあり、比べる数の許容差（完全一致か）と比べ方が書かれていない。 | 前の版のコミットは、機能の設計か計画で確定する。または比べの結果に取り出したコミットのハッシュを記録する、と書く。3 は完全一致とはっきり書く。 | New |
