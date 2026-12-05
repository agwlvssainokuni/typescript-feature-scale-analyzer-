# コード生成のまとめ（Code Summary）

計画 `code-generation-plan.md` の Step 1〜11 をすべて終えました。前の版は、コード生成を始める前のコミット `b3a09f9` です。

## 手順ごとに触ったファイル

| 手順 | 中身 | ファイル | コミット |
|---|---|---|---|
| Step 1 | テストの実行環境の確かめ | なし（計画と日誌だけ） | `dd3a268` |
| Step 2 | `FlowResult` に `external` を足し、宣言の分類（BR1.1）と呼び出しの結果（BR1.2）を外部と不明に分ける。使い回しにも `external` を含める | `src/graph/flowIndex.ts` | `ed34347` |
| Step 3 | 配列の分割代入の要素（入れ子を含む）を受け口に足す（BR1.3）。目印のある値は外部の印かどうかだけで評価する（R-10）。ほかの流れ込みがある要素には足さない（R-09）。オブジェクトの分割代入で、外部の呼び出しの結果のメンバーの宣言が見つからないものを外部にする（BR1.4） | `src/graph/flowIndex.ts` | `6f78266` |
| Step 4 | `Resolver.expand` を「出どころの組み合わせと結果」の表のとおりにする。外部の件数は base ＋（外部の印があって未解決にならなければ 1） | `src/graph/callGraph.ts` | `799b7da` |
| Step 5 | 外部の出どころのテストと、フィクスチャ | `test/flow.test.ts`、`test/fixtures/flow-app/src/types/shims.d.ts`、`test/fixtures/flow-app/src/external/`（`stateful.ts`・`values.ts`・`useExcluded.ts`・`excluded/extHandlers.ts`・`mixed.ts`・`anyFlow.ts`・`Drawer.tsx`・`pair.ts`）、`src/types/node-shim.d.ts` | `2dae32a` |
| Step 6 | 未解決に列を足し、並べ方を path・line・column・expression・reason・caller にする。report.md の打ち切りの文に全件のファイルの場所を書く | `src/graph/callGraph.ts`、`src/output/reportMarkdown.ts` | `459f375` |
| Step 7 | `result/unresolved.json` を書く。`reconciliation.json` より前に書く | `src/output/unresolvedJson.ts`（新規）、`src/cli.ts` | `c786c3d` |
| Step 8 | 全件のファイルと report のテスト | `test/output.test.ts`（新規）、`package.json` | `dd701d4` |
| Step 9 | 期待の変わる既存のテストを、理由のコメントつきで直す | `test/flow.test.ts`、`test/e2e.test.ts` | `3965ba1` |
| Step 10 | 前後の比べのスクリプト | `samples/mastersmith2/compare.ts` | `7f3ece2` |
| Step 11 | このまとめと `traceability.json` | `construction/code-generation/` の下 | このコミット |

依存は足していません。

## テストの結果

| 命令 | 件数 | 合格 | 不合格 |
|---|---:|---:|---:|
| この作業の単位の命令 `node --test test/flow.test.ts test/output.test.ts test/graph.test.ts test/e2e.test.ts` | 47 | 47 | 0 |
| 全体の `npm test`（`test/output.test.ts` を足したもの） | 84 | 84 | 0 |

- 前は 67 件でした。足したのは、`test/flow.test.ts` の 11 件（計画の 10 件と、和と辺の集合を前の版と比べる 1 件）と、`test/output.test.ts` の 6 件です。
- 型チェック `npx tsc --noEmit -p tsconfig.json` は通りました（誤り 0）。`samples/mastersmith2/compare.ts` は tsconfig の範囲の外なので、同じオプションで別に型チェックし、通ることを確かめました。

### 直した既存のテスト（Step 9）

| ファイル | テスト | 前の期待 | 今の期待と理由 |
|---|---|---|---|
| `test/flow.test.ts` | 出どころの一部が外部の値なら…（Panel の 5 行目） | `PARTIAL_FLOW` | 未解決なし。外部の値 `ext.close` を外部の出どころとして分けるので、候補と外部だけなら未解決にしない（表の 2 行目） |
| `test/flow.test.ts` | インターフェースの実装…（`src/handlers.ts` を除外したときの Panel の 5 行目） | `PARTIAL_FLOW` | 未解決なし。外部の件数は 1＋1（表の 4 行目） |
| `test/e2e.test.ts` | 実行の後に対象ルートが変わらず… | 実行のディレクトリのファイルは 2 つ | 3 つ（`result/unresolved.json` を必ず書く） |

`test/graph.test.ts` の期待は変わりませんでした。e2e の決定性のテストには、`unresolved.json` のバイト列が一致することを足しました。

## 未解決と外部の和を守る仕組みと、R-09 の割り切り

### 守っていること

外部の印は、前の版では「不明」か「流れ込みなし」として扱われていた出どころにだけ付けます。`expand` では、外部の印があって不明がない呼び出しだけを外部に 1 足します。このような呼び出しは、前の版では未解決（`PARTIAL_FLOW` か `NO_VALUE_FLOW`）の 1 件だったので、＋1 はその置き換えになります。辺の作り方は変えていません。

フィクスチャで、前の版（`b3a09f9` の src）の値を先に取り、テストで比べています（`test/flow.test.ts` の「数え直しの前後で、辺の集合と、未解決と外部の和が変わらない」）。

| 除外 | 前の版の和 | 後の版（未解決＋外部） | 辺の集合 |
|---|---:|---|---|
| なし | 23 | 9＋14＝23 | 一致（43 件） |
| `src/external/excluded/**` | 24 | 9＋15＝24 | 一致（42 件） |
| `src/handlers.ts` | 34 | 9＋25＝34 | 一致（26 件） |
| `src/services/fileStore.ts` | 23 | 9＋14＝23 | 一致（42 件） |

### R-09 の割り切り

配列の分割代入の要素に、ほかの流れ込み（既定値・代入）があるときは、分割される値を足さず、今の扱いのままにしました（例：`const [cb = logClick] = useState()` の `cb()` は、今までどおり `logClick` への辺だけで、外部に数えません）。前の版でこの呼び出しは未解決でなかったので、外部の印を付けると和が 1 増えるためです。その代わり、このような要素の外部の出どころは数えません。

### 残る危険（未決の事項）

R-09 は、同じ要素への流れ込みしか見ません。次のように、外部の印の付く値と、ソースの候補が、別の受け口を経てまとまる場合は、和が 1 増えます。

```ts
const [, setCount] = useState(0);      // setCount は外部の印
const g = flag ? setCount : saveOrder;  // 候補の saveOrder とまとまる
g();                                    // 前の版：saveOrder への辺だけ（未解決なし）／後の版：辺に加えて外部 ＋1
```

除外したファイルの流れ込みのない変数（R-11）が候補とまとまる場合も同じです。どちらも、前の版で「流れ込みなし」（何も足さない）だった出どころに外部の印が付くためです。`FlowResult` に印をもう 1 つ持てば防げますが、`entities.md` は `FlowResult` を candidates・external・unknown の 3 つに決めているので、この作業では入れていません。mastersmith2 で合否の 4 が満たされないときは、まずこの形を疑ってください（Build and Test で確かめます）。

## 計画・設計からのずれ

1. **外部でない配列の要素の評価**：設計は「不明」としますが、実装では不明の印も付けず、何も足しません。単独の呼び出しなら、どちらも `NO_VALUE_FLOW` で結果は同じです。不明の印を付けると、ほかの候補と混ざったときに前の版になかった `PARTIAL_FLOW` が増え、和が変わるためです。残余要素も同じ理由で受け口に足していません。
2. **書けないときの終了コード**：計画と BR2.2 は「内部の誤り（終了コード 2）」としますが、このツールの内部エラーは終了コード 3（`EXIT_INTERNAL_ERROR`）で、2 は総量の整合の NG に使われています。既存の約束を変えず、3 にしました。`reconciliation.json` を書かないことは設計どおりで、テストで確かめています。
3. **テストの件数**：`test/flow.test.ts` は計画の 10 件に、和と辺の集合を前の版と比べる 1 件を足して 11 件です。そのため `src/types/node-shim.d.ts` に `createHash` の型を足しました。
4. **`expand` の対象でない宣言**：ソースの外の宣言だけを外部の印にし、除外したファイルの本体のある実装はここでは今までどおり不明のままにしました（候補に加えると base が変わり、和が保てないため）。R-11 は `VALUE_HOLDER` と `TYPE_MEMBER` に当て、実装を持ちうる `INTERFACE_MEMBER` には当てていません。

## Build and Test へ渡すこと

- mastersmith2 での前後の比べは、まだ動かしていません。`.fsa-baseline/` を `b3a09f9` で取り出し直してから、`node samples/mastersmith2/compare.ts <対象ルート> samples/mastersmith2/entrypoints.yaml` を動かします。後の版の CLI は `fsa-out/compare-after/` に書きます。
- 比べのスクリプトの仕組みは、react-app のフィクスチャで後の版どうしを比べて確かめました（合否の 2〜5 が合格、1 は同じ版なので不合格）。
