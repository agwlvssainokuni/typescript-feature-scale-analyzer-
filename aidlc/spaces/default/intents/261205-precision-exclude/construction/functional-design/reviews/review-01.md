## Review

**Verdict:** NOT-READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T13:32:59Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-00 | Major | aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/functional-spec.md > review findings table | The reviewer's findings table could not be read, so its rows are not listed here: the findings report could not be read: the New findings table header is, ID, Severity, Location, Finding, Required action, Status, ; it must be, Severity, Location, Finding, Required action, (an extra ID column is allowed). Write the whole review again with the required Prior findings and New findings tables | Address the reviewer's findings as written below this table. | Unresolved |

**The reviewer's findings, as written:**

> **Prior findings**
>
> | ID | Now | Severity | Note |
> |---|---|---|---|
>
> **New findings**
>
> | ID | Severity | Location | Finding | Required action | Status |
> |---|---|---|---|---|---|
> | R-01 | Major | aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/rules.md > BR1.2、functional-spec.md > 2. 値の流れのたどり | 「呼び出し先の記号 S へ値が流れ込む場所」の求め方が、TypeScript の型チェッカーでどの記号を突き合わせるのか決まっていない。呼び出し先の宣言は、分割代入の要素（`({ onClick }) => onClick()`）、引数（`cb()`）、プロパティの宣言（`props.onClick()`）のどれかになる。一方、流れ込む場所は JSX の属性名の記号（props の型のメンバー）、関数の呼び出しの引数（位置で対応する仮引数。展開・省略・rest もある）、代入の左辺であり、宣言の側の記号とは同じものではない。分割代入の要素から props の型のメンバーへの対応付け、仮引数と実引数の位置の対応付け、ジェネリクスで具体化した型のメンバーが合成された記号になる点、`Pick`・交差型・ユニオンの型のメンバーの対応付けが書かれていない。このままでは実装する人が推測で決めることになり、効き目の中心（FR1.2）の取りこぼしと、構造が合うだけの誤った候補の両方が起こりうる。 | 突き合わせの鍵（記号そのものか、宣言のノードの集合か）と、宣言の種類ごと（分割代入の要素・仮引数・プロパティの宣言・クラスのプロパティ・変数）に、どの流れ込む場所を対応させるかの表を決める。仮引数は呼び出しの引数の位置、props のメンバーは JSX の属性と props の型のメンバー、というように書く。ジェネリクス・交差型・ユニオンの扱いと、扱わない場合の結果（`PARTIAL_FLOW` か `NO_VALUE_FLOW`）も決める。 | New |
> | R-02 | Major | functional-spec.md > 1. 解析の流れ 5、2. 値の流れのたどり、rules.md > BR1.2・BR1.3 | 流れ込む場所と、親子・`implements` の関係を、呼び出しの式ごとに集めるのか、解析の前に 1 度の走査で索引にするのかが書かれていない。呼び出しごとにプログラム全体を走査すると、呼び出し数 × ノード数になり、NFR2（前の版 3〜6 秒の 10 倍以内）を守れない。さらに、`buildCallGraph` の走査は単位の中だけを見ているが、値の流れ込みはモジュールの最上位（単位の外のオブジェクトのリテラルや定数）にもあり、継承の索引も単位の外のクラスの宣言を見る必要がある。どのファイルのどの範囲を索引に入れるか（除外したファイルの中の流れ込みは入れるのか、入れないのか）も決まっていない。呼び出し先の記号ごとの結果を使い回すかも決まっていない。 | 解析の流れに「走査 1 回で、流れ込む場所の索引（対象の記号 → 場所のリスト）と継承の索引（親 → 子・`implements` するクラス）を作る」段階を足す。索引に入れる範囲（単位の外、除外したファイル、`.d.ts`）を決める。呼び出し先の記号ごとの結果を使い回す方針と、性能の見積もり（走査 1 回の追加分）を書く。 | New |
> | R-03 | Major | rules.md > BR1.1・BR1.2・BR1.3・BR1.5、functional-spec.md > 1. の 5.3 | 継承の広げが、規則の間で食い違い、足りない場合がある。(a) インターフェースのメソッドは、BR1.1 では `BODYLESS_DECLARATION`（BR1.2 の値の流れで集める）だが、BR1.3 と spec の 5.3 では継承で集めるとされ、どちらで集めるか決まらない。オブジェクトのリテラルで実装されるものと `implements` するクラスの両方があるときは、両方の和にする必要がある。(b) 本体のない（abstract・`declare`）クラスのメソッドは、BR1.1 の 3 分類のどれにも入らず「今までどおり」の `NO_IMPLEMENTATION` のままだが、FR1.1 の 3 つ目の項目は、子の上書きがあるクラスのメソッドを広げる対象にしている。(c) 継承の探し方が決まっていない：`extends` と `implements` を何段までたどるか、インターフェースの `extends`、親から受け継いだ実装（子が上書きせず親の実装をそのまま持つクラス）を実装とするかどうか。 | BR1.1 の分類を、インターフェースのメソッド・abstract のメソッド・本体のあるメソッドごとに、どの規則（BR1.2 か BR1.3 か、両方か）で集めるかを 1 つの表にして、spec の 5.3 と合わせる。継承は、型チェッカーで子の型から該当のメンバーを求める（受け継いだ実装を含む）、段数の上限なしで推移的にたどる、と決める。両方で集める場合は和を取ると書く。 | New |
> | R-04 | Minor | rules.md > BR1.6、BR1.3 | 上限に当たると「その呼び出しの辺を作らず」とあるが、継承の対象（本体のあるメソッド）は今でも親の実装への辺がある。子が 50 を超えるクラスで上限に当たると、前の版にあった辺が消えて、BR3.2 の退行になる。 | 継承の対象では、上限に当たっても今までの辺（親の実装）は残し、`FLOW_LIMIT` の未解決だけを足す、と決める。 | New |
> | R-05 | Major | rules.md > BR3.1、functional-spec.md > 3. 比べの流れの 3 | 前の版に除外を当てる方法が曖昧である。「補助のスクリプトの側で外す」が、数字を出した後でファイルを外すのか、ツールの入力の段階（走査・計測の一覧）で外すのかで、結果が変わる。後からだと、前の版では、除外したファイルの中の単位（`testing/**` の補助など）を経由する辺で到達が決まるため、後の版（除外したファイルに単位がなく、辺が切れる）と未到達の割合の定義がそろわない。BR3.2 の退行の確かめも同じ理由で食い違い、実際には退行でない差が出るおそれがある。 | 前の版の走査の結果（`scanProject` の `files` と計測の一覧）から、除外に当たるファイルを取り除いてから `createAnalysisContext` 以降を動かす（プログラムの根には残す）、と決める。新しい版の `--exclude` と同じ意味になることを、spec の 3 に書く。 | New |
> | R-06 | Minor | rules.md > BR1.2 | 値が `useCallback(fn, deps)`・`memo(Component)`・`forwardRef(...)` などの外部の関数の呼び出しの戻り値になる場合は、「戻り値をたどる」の対象が外部の宣言のため、たどれず `PARTIAL_FLOW` になる。React のコードでは、ハンドラーやコンポーネントがこれらで包まれることが多く、取りこぼしが残るおそれがある（効き目の合否に直接響く）。 | 値をそのまま返す既知の包み方（引数の最初の関数を返すもの）の扱いを決める（たどるか、`PARTIAL_FLOW` のままにして比べで確かめるか）。決めない場合は、比べの結果にその原因の件数を出すと書く。 | New |
> | R-07 | Minor | rules.md > BR1.2・BR1.7、functional-spec.md > 2. 値の流れのたどり | 擬似コードの「見た記号の集合 V」は呼び出し 1 つの間ずっと共有されるので、深さの上限があると結果が走査の順に依存する（短い経路で届く記号を先に長い経路で見ると、上限の扱いになって、後の短い経路は V により打ち切られる）。BR1.7 の「候補を集める順に結果が左右されない」と合わない。BR1.2 は「同じ記号に戻ったらその枝をやめる」と、経路上の循環だけを指しているが、spec は全体で共有する V になっている。 | 幅優先で記号ごとの最小の段数を持つ、または V を経路ごとにして記号ごとの結果を使い回す、のどちらかに決め、BR1.2 と spec をそろえる。 | New |
> | R-08 | Minor | functional-spec.md > 4. エンティティの関係、entities.md > ExpandedCall | ER 図の `ExpandedCall }o--\|\| UnresolvedCall` は向きと数が逆（1 つの呼び出しが 0 または 1 の未解決を持つ）。`ExpandedCall.outcome` の `RESOLVED`・`EXTERNAL` は未解決の理由ではないが、`UnresolvedCall.reason` の `NO_IMPLEMENTATION` と `outcome` が対応する表がなく、候補の一部だけが除外したファイルにある場合の結果（BR1.5 は全部が除外のときだけ）も決まっていない。 | ER 図の数を `ExpandedCall \|\|--o\| UnresolvedCall` に直し、`outcome` と `reason` の対応表と、候補の一部が除外したファイルにある場合の結果を決める。 | New |
> | R-09 | Minor | rules.md > BR3.1、functional-spec.md > 3. 比べの流れ | 前の版の呼び出しのグラフが出すのは外部の呼び出しの件数（`externalCallCount`）だけで、BR3.1 の「宣言が引数・分割代入・変数・プロパティにある関数の呼び出しで単位への辺がないもの」の件数は、前の版の部品から出せない。`compare.ts` が `Resolver` を使って走査を自前でやり直す必要があるが、その走査を前後の版で同じ定義にする方法が書かれていない。あわせて、(a) 前の版を取り出す先 `fsa-out/baseline/` は、ツールの既定の出力先でもあるので、出力先との衝突がないか確かめる、(b) 前の版は `node_modules` を持たないので `typescript` を上の階層から見つける前提になる、(c) 作業開始のコミットの ID を結果に書かないと再現できない。 | `compare.ts` の走査と、宣言の種類の分類を 1 つの関数にして前後の版に当てる、と決める。取り出す先の衝突・依存の見つけ方・コミットの ID の記録を書く。 | New |
> | R-10 | Minor | rules.md > BR1.1、既存の `src/graph/callGraph.ts` の `resolveCallee` | 既存の `resolveCallee` は、宣言が単位に当たらないときに、式の型が `any` なら先に `RECEIVER_UNKNOWN` を返す。BR1.1 の分類はこの判定の前なのか後なのかが決まっていない。また、宣言が複数（オーバーロード・インターフェースの併合）のとき（`fromDeclarations` の `AMBIGUOUS`）の扱いも書かれていない。 | 広げる対象の判定を `resolveCallee` のどこに置くか（`any` の判定の前か後か、複数の宣言のときは対象にするか）を決める。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| なし | この段階の定義には検証のツールが指定されていない | 参照の確かめは、要求の FR1.1〜FR3.4 と traceability.json の対応を目で突き合わせた。FR は 14 件すべて BR に対応しており、欠けは見つからなかった |

### Summary

要求との対応は取れているが、中心の部分（値の流れの記号の突き合わせ、索引と性能、継承の分類）が、TypeScript の型チェッカーで実装する人が推測せずに作れる細かさになっていない。あわせて、前の版に除外を当てる段階が曖昧で、比べの定義がそろわないおそれがある。この 4 点（R-01、R-02、R-03、R-05）を直せば READY に近づく。
