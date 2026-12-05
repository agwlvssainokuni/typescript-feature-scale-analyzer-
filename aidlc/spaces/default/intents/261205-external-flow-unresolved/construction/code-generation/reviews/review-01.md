## Review

**Verdict:** READY
**Reviewer:** aidlc-architecture-reviewer-agent
**Date:** 2026-12-05T15:14:04Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | src/graph/callGraph.ts > Resolver の展開（`replaced = external && !unknown ? 1 : 0` の行）、src/graph/flowIndex.ts > evaluateDeclarations（`excludedWithoutFlows` の行）・slotKeysOf（BR1.4 の外部の印）・evaluateValue（`arrayElement`） | 開発者が報告した「外部の印とソースの候補が別の受け口で混ざると和が 1 増える」は、配列の要素だけの問題ではない。前の版が「不明」ではなく「流れ込みなし」として何も数えなかった外部の印は 3 つある。(a) 配列の分割代入の要素、(b) 除外したファイルの流れ込みのない変数・プロパティ（R-11）、(c) `const { t } = useTranslation()` のような宣言が見つからないメンバー（BR1.4）。この 3 つがソースの候補と同じ呼び出しに混ざると（例 `flag ? excludedVar : saveOrder`、`flag ? t : saveOrder`）、前の版は候補への辺だけで未解決も外部も 0 件だった。今の版は `replaced=1` で外部が 1 件増え、和が増えて BR1.7 と比べの合否 4 を破る。「不明が置き換わる」ときだけ +1 になる前提は、前の版が不明を立てた外部の印にしか成り立たない。フィクスチャにも、この混ざりを確かめるテストがない（Panel と Drawer は前の版が不明を立てた外部の値だけ）。辺は変わらないので合否 2 では見つからず、合否 4 でしか出ない。 | 「前の版が不明を立てた外部の印」と「前の版が何も数えなかった外部の印（上の (a)〜(c)）」を分けて持つ。後者は候補（units または candidates）が 0 件で不明もないときだけ +1 にし、候補があれば何も足さない。あわせて、`flag ? setCount : saveOrder`、`flag ? excludedVar : saveOrder`、`flag ? t : saveOrder` の 3 つをフィクスチャとテストに足し、前の版の値（和と辺）と比べる。Build and Test の合否 4 が通るまでは不変の約束は未確認として扱う。直さない場合は、mastersmith2 でその混ざりが 0 件であることを合否 4 とあわせて記録し、依頼者が受け入れる。 | New |
| R-02 | Minor | aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/functional-design/rules.md > BR1.3 logic | BR1.3 は「外部以外の配列の要素は不明」と書くが、実装（逸脱 1）は「何も足さない」。和を保つための正しい選択で、辺と和の不変にも合う。ただし設計と実装が食い違っていて、BR1.6 の表とも読み合わせにくい。残余要素・R-09（ほかの流れ込みがあれば足さない）も本文に出ていない。 | rules.md の BR1.3 を実装に合わせて直す（外部以外は何も足さず、前の版と同じ結果が残ること、残余要素と既定値のある要素の扱い）。逸脱 4（展開で外部の印を付ける範囲と R-11 の対象が VALUE_HOLDER と TYPE_MEMBER だけ）も BR1.1 に書く。 | New |
| R-03 | Minor | samples/mastersmith2/compare.ts > render の合否 2・合否 4 | 合否 2 は「呼び出し元->呼び出し先」の組の集合だけを比べ、呼び出し箇所の位置・種類（callSites の数は表に出すだけで判定しない）は見ていない。合否 4 は和の合計だけなので、理由をまたいだ入れ替わりは見えない（これは設計どおり）。また、不合格でも終了コードは 0 で、Build and Test は出力の文字を読むしかない。 | 合否 2 に、呼び出し箇所の数の一致を足す（または位置込みの集合で比べる）。総合が不合格のときは 0 以外の終了コードを返すと、Build and Test が機械で判定できる。 | New |

### 確かめたこと

- `node --test test/flow.test.ts test/output.test.ts test/graph.test.ts test/e2e.test.ts`：47 件すべて合格。`npx tsc --noEmit -p tsconfig.json`：エラーなし。
- 開発者の逸脱の評価。(1) 非外部の配列の要素に何も足さない：辺と和を保つために妥当（Minor の文書の食い違いのみ）。(2) unresolved.json の書き込み失敗は終了コード 3：cli.ts の既存の `EXIT_INTERNAL_ERROR = 3` と一致し、`EXIT_RECONCILIATION_NG = 2` と衝突しない。妥当。(3) 前の版の値（和・辺の数・辺の集合の SHA-256）と比べる追加テスト：4 つの除外の組で固定値と照合し、`[9, 14]` の確認も付く。常に通るテストではない。ただしフィクスチャが上の混ざりを含まないので、Major の穴は通る。(4) 展開で非展開の経路にだけ外部の印を付け、R-11 を VALUE_HOLDER と TYPE_MEMBER だけにかける：前の版が不明を立てた経路と対応していて、辺の作り方は変わらない。ただし R-11 側（上の (b)）が Major の穴の一部になっている。
- 前の版が不明を立てた外部の印（ソースの外の宣言、外部の呼び出しの戻り値、除外したファイルの本体のない宣言）は、不明と外部の置き換えで和が保たれることをコードの上でたどって確かめた（`replaced` の 3 つの分岐、候補あり・候補が単位にならない・候補 0 の各行）。
- 決まった順：`compareUnresolved` は相対パス・行・列・式（sanitize 後）・理由・呼び出し元の全順序で、report.md と unresolved.json が同じ関数を使う。列は呼び出し箇所と同じ `getStart` から取る。順序に実行ごとの揺れの余地は見当たらない。
- unresolved.json：キーの順は reason・path・line・column・caller・expression、字下げ 2、末尾の改行、0 件は `[]`。cli.ts は unresolved.json を reconciliation.json より前に書き、失敗すれば reconciliation.json を書かない（テストあり）。report.md は unresolved.json より前に書かれるので、書き込み失敗のときは report.md が存在しないファイルを指す。ただし終了コード 3 で失敗が表に出るので許容できる。
- compare.ts：前の版を worktree の HEAD から読み、両方の版に同じ除外を走査の段階で渡し、後の版の CLI を同じ除外で動かして unresolved.json の件数と report.md の合計を読み比べる。合否 1・3・4・5 の判定は適切。絶対パスは結果に書かない。

### Validation Tool Results

| Tool | Result | Interpretation |
|---|---|---|
| node --test（flow・output・graph・e2e） | 47 件合格・0 件失敗 | 書かれたテストは通る。ただし混ざりの場合を含まない。 |
| tsc --noEmit | エラーなし | 型は整合している。 |

### Summary

BR1〜BR3、unresolved.json の形式と書き込みの順、決まった順は設計どおりに実装されている。未解決と外部の和の不変の約束は、前の版が不明を立てた外部の印では成り立つ。しかし「何も数えなかった」外部の印（配列の要素・除外したファイルの流れ込みのない値・宣言が見つからないメンバー）が候補と混ざる場合は破れる。開発者が報告した混ざりは一例にすぎない。Major は 1 件で READY の範囲内だが、Build and Test の合否 4 を最初に見て、足りなければ上の直しを入れてほしい。
