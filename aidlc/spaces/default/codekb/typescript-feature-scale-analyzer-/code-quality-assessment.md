# コードの品質の評価

## テスト

- `node:test` によるテストが 10 ファイル・67 件あります（`npm test`）。
  - 段ごとのテスト：core 5・input 7・scan 3・exclude 8・measure 7・graph 7・flow 13・reach 3・allocation 4。
  - CLI の e2e：10 件。
  - 前回の走査から増えたのは、exclude 8・flow 13・e2e 4。
- テストの名前には要求の ID（`FR1.4`・`BR1.6`・`NFR1` など）を書いているので、要求との対応がわかります。
- e2e は、時刻・乱数・作業ディレクトリを差し替えて、次を確かめます。
  - 決定性（NFR1）
  - 対象ルートを変えないこと（NFR3）
  - 終了コード 1 と 2
  - 実行のディレクトリの中のファイルの一覧
- カバレッジの計測の設定はありません。この走査では、テストを動かしていません。
- フィクスチャは小さなアプリ 2 つ（react-app・flow-app）だけです。外部の関数の戻り値（`useState` の更新関数・`useNavigate` の `navigate`）の例はありません。

## 静的な確かめ・CI・文書

| 項目 | 状態 |
|---|---|
| 型の確かめ | `npm run typecheck`（`tsc --noEmit`、`strict`）。`samples/` は対象外 |
| リンター・フォーマッター | なし（ESLint・Prettier の設定はない） |
| CI/CD | なし |
| README | なし（使い方は `fsa --help` と `report.md` の「5. 算出方法」だけ） |
| ソースのコメント | 良い：日本語の JSDoc が意図と要求の ID を書いている |

## 簡易の評価（good / fair / poor）

| 観点 | 評価 | 根拠 |
|---|---|---|
| 名前のわかりやすさ | good | 関数・型の名前が責務を表す |
| 関数の大きさ | fair | `parseEntrypoints`（約 125 行）、`readRoutes`、`buildCallGraph`、`renderReport`、`FlowIndex.indexNode` が長い（局所の関数で分けてはいる） |
| 誤りの扱い | good | `InputError` と `InternalError` を分け、各段で内部の検算をする。読めないファイルは `UNPARSED` として続ける。型チェッカーの例外は推測で辺を作らない |
| テストの有無 | good | すべての段にテストがある |
| 重複 | fair | 2 つの組がほぼ同じ中身を持つ。`TOOL_VERSION` も `package.json` と別に書かれている |
| 使われないコード | good | TODO・FIXME・抑止のコメントは見当たらない |

重複している組：

- `stripParens`（`callGraph.ts:147`）と `stripExpression`（`flowIndex.ts:64`）
- `UNRESOLVED_ORDER`（`compare.ts:40`）と `UNRESOLVED_REASONS`

## 技術的負債

1. **二乗の探索**：
   - `createAnalysisContext` が、ファイルごとに `measurements.find`・`scanned.files.find` を回す（`src/graph/callGraph.ts:104`・`:137`）。
   - `ownerOf`（`:461`）は、構文木の節ごとに単位を線形に探す。
2. **公開されていない API**：`SourceFile.parseDiagnostics`（`src/measure/units.ts:233`）。
3. **手書きの Node の型**：`src/types/node-shim.d.ts`。
4. **`compareStrings` の置き場**：`scan` にあり、関係のない部品が `scan` に依存する。
5. **剥がし方の違う 2 つの関数**：`stripParens`（`callGraph.ts:147`）は型の表明（`<T>x`）を剥がさない。`stripExpression`（`flowIndex.ts:64`）は剥がす。
6. **出どころ不明が 1 つの真偽値**：`FlowResult.unknown`（`flowIndex.ts:41`）に、外部の関数の戻り値・外部の値・any・リテラル・例外がまとめて入る。理由ごとに扱いを変えられない。
7. **配列の分割代入の索引の欠け**：`const [a, b] = f()` の要素は、流れ込みの索引に入らない（`flowIndex.ts:470`・`:473`）。
8. **比べのスクリプトの決め打ち**：`compare.ts` に、次の 3 つが固定で入っている。
   - 前の版のコミット `b933824`（`:6`・`:388`）
   - 「前の版は `--exclude` を持たない」こと（`:224-228`）
   - 効き目の基準（`:325`）

## 実アプリで試すときの危険

前の意図（実アプリでの確かめ）のときの記述を残しています。`src/scan/`・`src/graph/routes.ts`・`src/measure/` は、今回は一部だけを読みました。

| 危険 | 根拠 | 起こること |
|---|---|---|
| `tsconfig.json` が `references` だけの形（Vite の雛形など） | `src/scan/project.ts`（`references` をたどらない） | 対象のファイルが 0 件になり、誤りにならずに空の結果になる |
| ルートの `path` が定数・テンプレート・関数の結果 | `src/graph/routes.ts`（文字列リテラルだけ） | ルートが読めず、機能に `NO_ROUTE` の警告 |
| `Component`・`lazy` のルート、`React.lazy` の部品 | `routes.ts`（`element` だけ）、`src/measure/units.ts`（`lazy` は単位にしない） | 起点が決まらず `ELEMENT_NOT_UNIT`、到達が 0。mastersmith2 では `units` で起点を書いて避けている |
| `useRoutes` や独自のルートの仕組み | `routes.ts` | ルートが読めない |
| 相対のパスの子のルート | `routes.ts`（親とつなぐ） | 親のパスとつないで読むので、YAML には完全なパスを書く必要がある |
| `.js`・`.jsx` のファイル、`*.stories.tsx`・生成されたコード | `src/scan/project.ts` | 前者は数えない。後者は数える（`--exclude` で外せる） |
| `react` の型が解決できない | `src/graph/callGraph.ts:276-280`、`flowIndex.ts:256-260` | `any` の値の呼び出しが `RECEIVER_UNKNOWN`、値の流れでは出どころ不明になる |

## 外部の値の流れと未解決の全件（この意図 external-flow-unresolved）

### 前の意図の結果

前の意図の実アプリでの比べ（`samples/mastersmith2/results-precision-exclude.md`、298 ファイル）の結果です。

| 観点 | 数字（後の版） |
|---|---|
| `NO_VALUE_FLOW` | 670 件（未解決 675 件のうち）。一覧の先頭 50 件のうち 35 件は `useState` の更新関数（`setXxx(...)`）、ほかに `useNavigate` の `navigate` など |
| `PARTIAL_FLOW` | 1 件 |
| 外部の呼び出し | 2963 件 |
| `src` の code の未到達の割合 | 21.8%（前の版 26.9%） |
| 値の持ち手の呼び出しで単位への辺がないもの | 955 件（2072 件のうち） |

### コードの根拠

| 観点 | コードの根拠 |
|---|---|
| `NO_VALUE_FLOW` の決まり方 | `expand` の最後の枝（`callGraph.ts:398`）。候補が 0 で、「継承だけの対象かつ出どころ不明なし」でなければ、すべて `NO_VALUE_FLOW` になる。辺も外部の数も足さない |
| `navigate` が `NO_VALUE_FLOW` になる理由 | 変数の初期値 `useNavigate()` の呼び出し先が、対象のファイルの本体のある関数でない（`sourceFunctionOf` が undefined）。そのため出どころ不明になる（`flowIndex.ts:271-273`） |
| `setX` が `NO_VALUE_FLOW` になる理由 | 配列の分割代入の要素は、流れ込みの索引に入らない（`flowIndex.ts:470`・`:473`）。`slotKeysOf` も、配列の分割代入では型のメンバーを足さない（`:170`）。そのため受け口が空で、出どころ不明も立たない。`targetKindOf` の外部の例外（`callGraph.ts:312-315`）にも当たらない |
| 打ち切り | `MAX_UNRESOLVED_PER_REASON = 50`（`reportMarkdown.ts:15`）、`list.slice(0, 50)`（`:179`）、超えた分の文（`:184`） |
| `result/` の下に書くもの | `result/reconciliation.json` だけ（`reconciliation.ts:35`）。`writeNewFile` が下のディレクトリを作る（`runDirectory.ts:83`） |

### 改善するときの注意

- **出どころの区別を運ぶ**：外部として数えるには、「出どころがすべて外部の関数の戻り値」という区別を、`FlowResult` と `traceCache` で運ぶ必要がある。今の真偽値 1 つでは、`ext.close` のような外部の値（戻り値ではない。`flowIndex.ts:319`）と、any・リテラルとを分けられない。
- **範囲を要求で決める**：次の 4 つは、要求で決める必要がある。
  - 外部の値（戻り値ではない）を含めるか
  - 除外したファイルの関数の戻り値をどう扱うか（`sourceFunctionOf` は除外したファイルの関数も対象外とみなす。`flowIndex.ts:337`）
  - 外部と、流れ込みのないものが混ざる場合をどうするか
  - `PARTIAL_FLOW` を変えるか
- **変わる期待値**：`NO_VALUE_FLOW` を外部に変えると、外部の呼び出しの数が増え、未解決の総数が減る。次の期待値と説明が変わる可能性がある。
  - `test/e2e.test.ts:120`・`:320-322`。フィクスチャの 1 件は、memo の props が any になる例なので、外部の戻り値ではない。
  - `test/graph.test.ts:93`
  - `report.md` の説明（`reportMarkdown.ts:41`・`:218`）
- **全件のファイルを足すときの注意**：
  - `test/e2e.test.ts:166` の「実行のディレクトリの中は 2 つのファイルだけ」の確かめが変わる。
  - 書く順は、`reconciliation.json` より前にする（`cli.ts:218` の約束）。
  - 決定性の確かめ（`e2e.test.ts:132-157`）にも、新しいファイルを足すのが自然。
  - `UnresolvedCall` は列を持たないので、列が要るなら型を広げる必要がある。
- **前後の比べ**：
  - 効き目の基準を決め直す必要がある。`compare.ts` の今の基準は「未到達の割合が下がる」こと。外部として数え直しても辺は増えないので、未到達は変わらない見込み。
  - 前の版（この意図を始めたコミット）は `--exclude` を持つ。前の版の除外の当て方を、後の版とそろえるかを決める必要がある。そろえないと、除外したファイルの宣言の扱い（外部か、プロジェクトのソースか）が前後で変わる。
