## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T14:53:06Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.6 の表（1 行目）・BR1.7・BR1.1 | 「未解決と外部の和が前後で同じ」という約束が、規則どおりに実装すると 3 か所で崩れます。(1) 表の 1 行目は、外部の候補がある（`ec` が 1 以上）ときは「今までどおり」とします。ところが今のコード（`Resolver.expand`）は、候補がある `PARTIAL_FLOW` で未解決を 1 件、外部を `ec` 件数えます。外部の出どころを外部として数え直すと、`PARTIAL_FLOW` が消えて外部は `ec` のままなので、和は 1 減ります。BR1.7 の「未解決 1 件を外部 1 件に置き換える」と食い違っています。(2) BR1.1 は、除外したファイルの宣言を候補ではなく外部（`EXCLUDED_FILE`）に分けます。今の `evaluateDeclarations` はこれを候補に入れ、`unitOfCandidate` が未定義を返すので、外部が候補 1 つにつき 1 件になります。分類を変えると、同じ呼び出しで除外した実装が 2 つ以上あるとき、外部の数が 2 から 1 に変わります。「ほかの呼び出しの外部の数え方は変えない」にも反します。(3) Q3 の「ソースに宣言が 1 つでもあれば、外の宣言は見ない」は、これまで `unknown` として `PARTIAL_FLOW` になっていた呼び出しを、外部を足さずに未解決から外します。和が 1 減ります。 | 外部の件数の決め方を、1 つの式で書き切ってください。数え直しで未解決（`PARTIAL_FLOW`・`NO_VALUE_FLOW`）が外れた呼び出しは、外部の件数をちょうど 1 増やす、と決めます。外部の候補がある場合と、除外したファイルの実装を `candidates` に残すか `external` に移すかも、はっきり書いてください。Q3 の混在の場合も同じ式に入れます。BR1.6 の表に「外部の候補があるとき」の行を足し、BR1.7 と矛盾しないようにしてください。 | Resolved (reviewer) |
| R-02 | Major | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.3（2〜3 番目の場合・既定値）・BR1.4（既定値）、および BR3.2 の 2 と 3 | BR1.3 は、`const [a, b] = useFoo()` の `useFoo` が `return [fn, setFn]` と書くときや、配列のリテラルから分割するとき、その位置の要素の式（関数のリテラルや、ソースの関数への参照）を「値」として見ます。既定値 `[x = f]` も出どころに加えます。今は受け口に入らず `NO_VALUE_FLOW` だった呼び出しが、この処理でソースの候補に当たると、単位への辺が増えます。そうなると、辺の集合の一致（BR3.2 の 2）と、未到達・機能ごとの規模の完全一致（BR3.2 の 3）が崩れ、要求 FR1.5 の「辺は増えも減りもしない」と矛盾します。規則はこの衝突に触れていません。mastersmith2 に該当する形があるかどうかも調べておらず、合否が実装を終えてからの偶然に決まります。 | 次のどちらかを決めて、規則に書いてください。(a) 配列の位置からソースの候補へたどる処理をやめ、外部の出どころの伝え方だけに絞る（辺は増えない）。(b) たどりは残し、辺が増えるのは想定内だと決める。そのうえで合否の 2 と 3 を「増えた辺の一覧を結果に書き、依頼者が判断する」に直します。どちらの場合も、要求 FR1.5 との関係を明記してください。 | Resolved (reviewer) |
| R-03 | Major | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR2.2（式の切り方）・functional-design-questions.md > Q2、entities.md > UnresolvedFileEntry.expression | 「式は `report.md` と同じ文字列（120 字で切ったもの）」は、既存のコードと合っていません。今の `report.md` は `tableCell` を通します。これは `sanitize` で 200 コードポイントに切って `…` を付け、制御文字などを `uXXXX` に直し、さらに `\|` に、改行を空白にします。コードの中に 120 という値はありません。実装者は 120 字の切り詰めを新しく作るか、`tableCell` の結果をそのまま JSON に入れるか、どちらかを推測することになります。後者だと、Markdown 用の `\|` が JSON に混ざります。`path` と `caller` の文字列の扱いも決まっていません。`unresolved.json` の件数と並べ方（BR3.2 の 5、NFR1 の同じバイト列）の土台なので、ここが曖昧だと確かめが成り立ちません。 | 式の加工を 1 つに決めてください。例：式は `sanitize` と同じ 200 コードポイントで切り、`…` を付ける（Markdown の `\|` と改行の置き換えは入れない）。あるいは、切らずに生の文字列を JSON の標準のエスケープで書く。`path` と `caller` も同じ扱いにします。並べ方が加工後の文字列と加工前の式のどちらで比べるかも書き、Q2 と BR2.2 の「120 字」を直してください。 | Resolved (reviewer) |
| R-04 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/functional-spec.md > 3. 前後の比べの流れ・rules.md > BR3.2 の 5 | `compare.ts` は部品（`buildCallGraph` など）を同じプロセスの中で呼び、CLI は動かしません。そのため `result/unresolved.json` は作られません。「後の版では `unresolved.json` の件数を数える」の方法が書かれていません。描画の関数を呼んで件数を数えるだけなら、5 は常に成り立ち、確かめになりません。 | 5 は、後の版の CLI を一時の出力先で動かし、実際のファイルの件数と `report.md` の未解決の合計を読み比べると決めます。または、描画の関数の出力を数える場合は、「確かめにならない」と書いて外します。出力先は mastersmith2 の外にしてください。 | Resolved (reviewer) |
| R-05 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.3 / entities.md > ArrayElementSlot | 配列の要素の「位置の列」を `FlowValue` や `traceOne` の待ち行列にどう持たせるかが書かれていません。今の `FlowValue` は `node` と `memberName` だけで、`seen` と `traceCache` は受け口の鍵だけで重複を省きます。ソースの関数の `return` を位置つきでたどる（経由と戻り値の段数の上限との関係を含む）ときの、段数の数え方もありません。`return useState()` のような、配列のリテラルでない戻り値は「不明」になり、外部とは数えられません。この点の割り切りも書かれていません。 | `ArrayElementSlot` を `FlowValue` のどの項目で表すか、位置の列を待ち行列と使い回しの鍵に入れるかを決めてください。位置つきのたどりを、`return` の直接のリテラルだけに限るなら、そう書きます。 | Resolved (reviewer) |
| R-06 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR2.1・entities.md > UnresolvedCall.column | 列の取り方が一意ではありません。`record()` は位置を `at` から、式の文を JSX では `node.tagName` から取ります。また `lines.starts` は計測した本文で数えます。列が UTF-16 のコード単位か文字数か、`at` と `exprNode` のどちらかが書かれておらず、`callSites` の列と同じ数え方と言うだけです。`UnresolvedCall` の並べ替え（今は `path`・`line`・`expression`・`reason`）に `column` と `caller` を足すと、`report.md` の並びも変わります。BR2.4 はこれを受け入れていますが、既存のテストの期待が変わる点に触れていません。 | 列は `callSites` と同じ位置（`at` の `getStart`）から、同じ数え方で取ると書いてください。並べ替えの変更で直す既存テストを、コード生成の対象として挙げてください。 | Resolved (reviewer) |
| R-07 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.7（violation）・BR3.1 | BR1.7 の「違反は内部エラー」は、前の版を持たない実行中のツールでは検出できません。この約束を確かめるのは、実際には比べの 4 だけです。BR3.1 は前の版のハッシュを引数で受けますが、既存の `compare.ts` は取り出した worktree の HEAD からハッシュを読みます。引数と実際の取り出し先が食い違っても検出されません。 | BR1.7 の violation は「比べの 4 で確かめる」に直してください。引数のハッシュと worktree の HEAD が一致するか確かめる手順を BR3.1 に足すか、引数をやめて HEAD から読むままにします。 | Resolved (reviewer) |
| R-08 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/functional-spec.md > 4. エンティティの関係（erDiagram）・entities.md > OriginKind | `OriginKind` は説明用で、出力にも `FlowResult` にも持たせないと書かれていますが、図では `FlowResult` が `OriginKind` を記録する関係になっています。実装の `FlowResult` は `external` と `unknown` の真偽値だけです。`ArrayElementSlot` から `FlowResult` への関係も、実装の何に当たるのか読み取れません。 | 図から `OriginKind` を外すか、「実装には持たず、テストの名前のためだけ」と図の注に書いてください。`ArrayElementSlot` の関係は、受け口の鍵と `FlowValue` を使って描き直してください。 | Resolved (reviewer) |
| R-09 | Major | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.3 と BR1.7 | 配列の要素の受け口に、分割される式を新しい流れ込みとして足すと、ほかに流れ込みのある要素で和が崩れる。例：`const [x = fn] = useState()` や、後から `x = fn` と代入される要素。今のコードでは、既定値や代入だけが流れ込み、不明は付かないので、候補への辺ができて未解決も外部も 0 件。新しい設計では、足した流れ込みが外部の印か不明になり、その呼び出しが外部 1 件か PARTIAL_FLOW になる。前の版の「不明」だったものの置き換えではないので、BR1.7 の「外部の印は前の版の不明だけに付く」が成り立たず、合否 4（和の一致）が割れる。BR1.3 の「既定値は今の扱いを変えない」とも食い違う。 | 配列の要素に分割される式を足すのは、その要素にほかの流れ込み（既定値・代入）がないときだけにする。あるときは足さず、今のままにする。または、BR1.7 と合否 4 に、この場合を例外として書き、数え直しの対象を定義し直す。どちらかを選んで BR1.3 に書く。 | New |
| R-10 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/entities.md > ArrayElementSlot と functional-spec.md の第 2 節 | 受け口の値は FlowValue（node と memberName だけ）で、evaluateValue は node を普通の式として評価する。第 2 節の「配列の分割代入の要素 → 外部か不明で、候補へはたどらない」を、評価の側が見分ける目印が定まっていない。目印がないと、`const [a] = useSrcHook()` の初期値の式が呼び出しとして戻り値の受け口へたどられ、辺が増える。 | FlowValue に目印の項目（memberName と同じ位置づけ）を足す、とエンティティに書く。目印のある値は、式を外部か不明かだけで評価する。 | New |
| R-11 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.1 の 4 つめの段落と functional-spec.md の第 2 節 | 除外したファイルの変数で、初期値に関数がある宣言（`const handler = () => {}`）が「本体のない宣言は外部の印」に入るのか、今までどおり受け口をたどって外部の候補になるのか読み取れない。数え方は前の版と同じ和になるが、分類が実装者に任される。 | 除外したファイルの変数・プロパティは、今までどおり受け口をたどり、流れ込みがないときだけ外部の印にすると、1 文で決める。 | New |

> R-01 Reviewer note: 出どころの組み合わせの表に、PARTIAL の外部候補あり（外部 1＋1、前の版は未解決 1・外部 1）の行が入り、BR1.7 に「外部の印があって不明もあれば＋1 しない」が書かれた。BR1.7 の式と Resolver.expand の戻り値（units／externalCandidates／partial）を行ごとに突き合わせて、和が保たれることを確かめた。除外ファイルの本体のある実装は候補のままで、Q3 の混在は「1 つでもソースならソース」に決まった。ただし新しい指摘 1 の場合は和が崩れる。

> R-02 Reviewer note: BR1.3 と functional-spec の第 2 節で、配列の要素は外部の式なら外部の印、そうでなければ不明とし、ソースの候補へはたどらない。位置の列も持たない。辺は増えず FR1.5 と矛盾しない。実装の持ち方の細部は新しい指摘 2 に書いた。

> R-03 Reviewer note: 式は sanitize と同じ加工（200 コードポイント、制御文字は uXXXX）だけにし、Markdown のエスケープは入れないと決まった（BR2.2、entities の UnresolvedFileEntry）。src/core/display.ts の sanitize と tableCell の分け方と合っている。並べ替えも加工後の文字列で行う。

> R-04 Reviewer note: 後の版の CLI を fsa-out/ の下で動かし、できた result/unresolved.json の件数を読む流れになった（functional-spec 第 3 節、BR3.2 の 5、ComparisonResult.unresolvedFileCount）。

> R-05 Reviewer note: 列は record の at.getStart と同じ位置・同じ数え方（UTF-16、1 から）で UnresolvedCall に足すと決まった（BR2.1）。既存の CallSite の column の取り方と同じで、実装できる。

> R-06 Reviewer note: 並べ替えの変更で期待が変わる既存のテスト（e2e・graph・flow）を、コード生成で理由つきで直すと BR2.1 に書かれた。

> R-07 Reviewer note: BR1.7 の違反は、実行中には検出できず、比べの合否の 4 で確かめると書かれた。前の版のハッシュは取り出した worktree の HEAD から読む（BR3.1）ので、引数との食い違いは起きない。

> R-08 Reviewer note: ER 図から OriginKind を外し、ArrayElementSlot と FlowValue の関係だけにした。代替のテキストの説明も付いている。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| 検証ツール | 実行しなかった（この段階の定義に検証ツールの指定なし） | 代わりに、src/graph/callGraph.ts の Resolver.expand と record、src/graph/flowIndex.ts の evaluateValue と evaluateDeclarations、src/core/display.ts の sanitize を読み、規則と突き合わせた。 |

### Summary

前回の R-01 から R-08 は、どれも直っている。新しい懸念の中心は、配列の要素に足す流れ込みが、既定値や代入のある要素で「置き換えだけ」という約束を破る点（Major 1 件）。Major が 2 件以下なので READY とするが、コード生成の前に BR1.3 の範囲を決めておくと、合否 4 で割れずに済む。
