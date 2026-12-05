## Review

**Verdict:** READY
**Reviewer:** aidlc-product-lead-agent
**Date:** 2026-12-05T11:13:21Z
**Iteration:** 1
**Verdict Dictated:** no

### Findings

| ID | Severity | Location | Finding | Required action | Status |
|---|---|---|---|---|---|
| R-01 | Major | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR3.3 / FR3.4 | 単位の定義が、React で多い書き方を黙って落としている。`export default () => {...}`（名前のない既定エクスポートのアロー関数）、`export default class`、`const Foo = memo(() => ...)` や `forwardRef(...)` や HOC で包んだコンポーネントは、FR3.3 の列挙のどれにも当たらない。FR3.4 の `default` は「無名の `export default function`」だけを扱う。この書き方のコンポーネントは単位にならず、その行は単位の外になり、中の呼び出しも拾われない。画面のコンポーネントが包まれていると、起点（FR5.2）が見つからず警告になる。PoC のねらい（React のアプリで到達をたどれるか）に直結する。 | これらを単位にする（名前の付け方を含む）か、PoC の範囲外として範囲外の節と未決の事項に書く。範囲外にする場合は、包まれたコンポーネントが単位にならず `UNREACHED` や単位の外の行になることを制約として明記する。 | New |
| R-02 | Major | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR4.2（単位を値として渡す参照） | 「呼び出さずに関数の名前を渡すもの」の範囲が決まっていない。例にあるのは JSX の属性値と呼び出しの引数だが、代入（`const h = submitOrder`）、`export { f }`、配列やオブジェクトの要素、`import` の名前は数えるのか分からない。数える場所の違いで到達と按分が変わるため、実装者が推測することになる。 | 数える位置を列挙する（例：呼び出しの引数、JSX の属性値の式）。それ以外の位置は数えないと明記し、フィクスチャに少なくとも 1 件ずつ含めて確かめる。 | New |
| R-03 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR1.2 / FR5.2 | 機能のルートのパスとルート定義の `path` を「一致する」とする比較の規則が未定義。`:id` などの動的な区間、`*`、パスの先頭や末尾の `/` の違い、`path` のない親（レイアウトのルート）の扱いがない。親のレイアウトのコンポーネントは起点にならず、その機能から到達しないことも書かれていない。 | 比較は結合したパス文字列の完全一致とし、動的な区間はそのまま文字列として比べると書く。レイアウトのルートは到達に入らない旨を前提に足す。 | New |
| R-04 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR4.1 / FR4.5 / 前提のフィクスチャ | フィクスチャは React の型を使わない前提だが、`react` から取り込んだ `useState` などの記号が決まらない場合の分類がない。`RECEIVER_UNKNOWN` に入ると未解決の一覧が膨らみ、外部の呼び出し（FR4.4）との境も曖昧になる。`npm install` していない解析対象でも同じことが起きる。 | 取り込み先のモジュールが解決できない呼び出しを外部と未解決のどちらに入れるかを決め、FR4.4 か FR4.5 に 1 行足す。 | New |
| R-05 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR4.6 / FR5.1 | 「単位の外の JSX は呼び出しにしない」とあるが、`<Routes>` を `App` コンポーネントの中に書く一般的な形では、`<Route element={<OrdersPage />}>` が `App` の呼び出し箇所（FR4.2）として数えられるのかが書かれていない。`App` が到達する場合に、機能の境界を越えた到達が生じうる。 | ルート定義の中の `element` の JSX は、単位の中にあっても呼び出し箇所に数えないと明記するか、数えることを許容してその影響をフィクスチャの期待値に書く。 | New |
| R-06 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > FR6.1 手順 3 / FR4.2 | 単位の外の行を分ける「比率」の基準（単位の行の code だけか、種類ごとか）が Java 11.6 を読まないと分からない。JSX の `<Foo.Bar>` のような名前空間・ドット付きのタグの扱いも書かれていない。 | 比率の基準を 1 文で本文に書く。ドット付きのタグは、右辺のメンバーの宣言に解決するか未解決とするかを決める。 | New |
| R-07 | Minor | aidlc/spaces/default/intents/261205-ts-scale-analyzer/inception/requirements-analysis/requirements.md > 2. 用語（機能） | 「機能」を「エントリポイント定義に書いた 1 つの単位」としているが、Q1 の決定ではルートのパスで指定する。用語と FR1.2・FR5.2 が食い違っている。 | 「機能：機能 ID とルートのパスで定義し、起点は 1 つ以上の単位」に直す。 | New |

### Summary

要求の追跡（`traceability.json` の ids と本文の見出しは一致）、合否の書き方、総量の整合の検証は具体的で、Q1〜Q9 の回答とも矛盾しない。実装は始められる。ただし、React の単位の網羅（包んだコンポーネント・無名の既定エクスポート）と値としての参照の範囲の 2 点は、実装前に決めておかないと PoC の到達の結果が信頼できなくなるため、承認の前に確認してほしい。
