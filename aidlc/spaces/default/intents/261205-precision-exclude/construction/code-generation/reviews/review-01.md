## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T14:06:38Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Minor | samples/mastersmith2/compare.ts > isValueHolderCall（BR3.5 の数え方） | 値の持ち手の呼び出しの判定が、引数・分割代入の要素・変数・クラスのプロパティ（PropertyDeclaration）だけを数える。実装へ広げる主な対象である、型のリテラルやインターフェースのメンバーの宣言（PropertySignature・MethodSignature。`props.onClick()` のうち props が型のリテラルやインターフェースで型付けされたもの）は数えない。BR3.5 の文言どおりではあるが、「単位への辺がないもの」の前後差が、広げた効き目の大部分を映さない。 | Build and Test で結果を読むときに、この数が型のメンバーの呼び出しを含まないことを書き添える。または参考として、型のメンバーの呼び出しを別の行で同じ関数の仕組みで数える。合否（BR3.3）は未到達の割合と退行の辺で決まるので、合否には影響しない。 | New |
| R-02 | Minor | samples/mastersmith2/compare.ts > runVersion の computeReach の呼び出し | 両方の版とも excludedFiles に空の集合を渡している。比べの除外に起点のファイルが入っていても入力の誤り（BR2.5）にならず、起点の単位が黙って無くなる。mastersmith2 の起点が除外に当たるかどうかを比べでは確かめていない。 | Build and Test で、エントリポイント定義の起点（units のシグネチャ・ルートの element）が COMPARISON_EXCLUDES のどれにも当たらないことを、結果の確認項目に 1 行足す。または後の版には除外の集合を渡し、起点の誤りが出たら比べを止める。 | New |
| R-03 | Minor | src/cli.ts > main（① の出力と computeReach の呼び出しの順）、test/e2e.test.ts > 起点が除外したファイルにある場合のテスト | 起点が除外したファイルにある誤り（BR2.5）は、① の行を標準出力に出し、呼び出しのグラフまで作ってから computeReach の中で見つかる。終了コード 1 のとき標準出力に ① が残る（構文の誤りのテストは標準出力が空であることを確かめているが、この誤りのテストは確かめていない）。実行のディレクトリを作る前に投げるので、出力先には何も作らない点は守れている。誤りの文には除外したファイルの名前が入っていることを確認した。 | 起点の確かめを ① の前（走査の直後と、ルートを読んだ直後）に移すか、移さない場合は、入力の誤りでも ① が出ることを code-summary に書き、テストで標準出力の期待を明示する。 | New |
| R-04 | Minor | src/graph/callGraph.ts > Resolver.expand、src/graph/flowIndex.ts > FlowIndex.build（継承の索引） | 継承の索引は除外していないファイルだけから作る（BR1.9 のとおり）ので、除外したファイルの中の implements・extends の子のクラスは候補にも外部にも数えない。BR1.4 の「除外したファイルにある実装は外部として数える」は、値の流れの候補にしか効かない。実装先が除外したファイルだけのインターフェースのメンバーは NO_IMPLEMENTATION のまま（前の版と同じ）になる。flow.test.ts のコメントには書いてあるが、利用者向けの report.md の算出方法には書いていない。 | 継承は除外したファイルの子を数えないことを、report.md の算出方法の「実装へ広げる」の文か code-summary に 1 行足す。挙動は変えなくてよい。 | New |
| R-05 | Minor | test/flow.test.ts（BR1.6・BR1.9 のテスト）、test/e2e.test.ts | 上限のテストは経由の段数の超過 1 件だけで、戻り値の段数（3）と候補の単位 50 件の超過は試していない。使い回し（上限に当たった結果は使い回さない）の正しさも、同じ入力を 2 回解析して一致するだけで、使い回しの有無を区別できない。決まった順のテストは同じプロセスの中の 2 回の比べで、ファイルの列挙の順が違う環境は試していない。e2e の NO_VALUE_FLOW の期待は、フィクスチャに react の型がないことによる（広げられない例）で、memo を通る広げの正の例は flow.test.ts 側にしかない。どのテストも常に通る形ではなく、実装を変えれば落ちることは確かめた。 | 戻り値の段数の上限と候補の上限を、小さいフィクスチャで 1 件ずつ足す。難しければ、Build and Test の mastersmith2 の結果（FLOW_LIMIT の件数、2 回走らせた辺の一致）で補うことを code-summary に書く。 | New |

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| node --test test/exclude.test.ts test/flow.test.ts test/graph.test.ts test/e2e.test.ts | PASS（35 件、失敗 0） | 規則 BR1〜BR2 の主な分岐に当たるテストが通っている。 |
| npx tsc --noEmit -p tsconfig.json | PASS（出力なし） | 型の誤りなし。 |

### Summary

BR1.1〜BR1.9 の実装（宣言の種類の判定、候補の和、BR1.6 で今までの辺を残す、候補の単位への結び付け、索引と並びの決まった順）と BR2（glob の確かめと当てはめ、除外したファイルを型の解決に残す、起点の誤り）は、読んだ範囲で規則どおりで、すでに解決していた辺を失う経路は見つからなかった（expand は今までの UNIT の宣言を baseline として必ず残し、上限でも baseline だけを返す）。compare.ts は両方の版に同じ段階で除外を当て、辺の集合を直接比べるので Build and Test の根拠に足りる。残る指摘はすべて Minor で、比べの数の読み方（型のメンバーを数えない点、起点の確認）と、起点の誤りの出力順、テストの網羅の補強。開発者が挙げた 4 つの逸脱と 3 つの未確定は、いずれも READY を妨げない。
