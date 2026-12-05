# コードの品質の評価

## テスト

- `node:test` によるテストが 8 ファイル・37 件（`npm test`）。段ごとのテスト（core 5・input 4・scan 3・measure 7・graph 7・reach 2・allocation 4）と CLI の e2e 5 件。
- テストの名前に要求の ID（`FR1.2`・`NFR4` など）を書き、要求との対応がわかる。e2e は時刻・乱数・作業ディレクトリを差し替え、決定性（NFR1）・対象ルートを変えないこと（NFR3）・終了コード 1 と 2 を確かめる。
- カバレッジの計測の設定はない。この走査ではテストを動かしていない。
- フィクスチャは 12 ファイル・14 単位の小さなアプリだけで、実アプリの規模・書き方での確かめはない。

## 静的な確かめ・CI・文書

| 項目 | 状態 |
|---|---|
| 型の確かめ | `npm run typecheck`（`tsc --noEmit`、`strict`） |
| リンター・フォーマッター | なし（ESLint・Prettier の設定はない） |
| CI/CD | なし |
| README | なし（使い方は `fsa --help` と `report.md` の「5. 算出方法」だけ） |
| ソースのコメント | 良い：日本語の JSDoc が意図と要求の ID を書いている |

## 簡易の評価（good / fair / poor）

| 観点 | 評価 | 根拠 |
|---|---|---|
| 名前のわかりやすさ | good | 関数・型の名前が責務を表す |
| 関数の大きさ | fair | `parseEntrypoints`（約 125 行）、`readRoutes`、`buildCallGraph`、`renderReport` が長い（局所の関数で分けてはいる） |
| 誤りの扱い | good | `InputError` と `InternalError` を分け、各段で内部の検算をする。読めないファイルは `UNPARSED` として続ける |
| テストの有無 | good | すべての段にテストがある |
| 重複 | fair | `stripParens` が `callGraph.ts` と `routes.ts` に別の中身で 2 つ、`TOOL_VERSION` が `package.json` と別に書かれている |
| 使われないコード | good | TODO・FIXME・抑止のコメントは 0 件 |

## 技術的負債

1. **二乗の探索**：`createAnalysisContext` がファイルごとに `measurements.find`・`scanned.files.find` を回す（`src/graph/callGraph.ts:82`・`:113`）。`ownerOf`（`:295`）は構文木の節ごとに単位を線形に探す。
2. **公開されていない API**：`SourceFile.parseDiagnostics`（`src/measure/units.ts:233`）。
3. **手書きの Node の型**：`src/types/node-shim.d.ts`。
4. **`compareStrings` の置き場**：`scan` にあり、関係のない部品が `scan` に依存する。

## 実アプリで試すときの危険

この意図（実アプリでの確かめ）に直接かかわる、コードから読み取れる前提です。

| 危険 | 根拠 | 起こること |
|---|---|---|
| `tsconfig.json` が `references` だけの形（Vite の雛形など） | `src/scan/project.ts:78-96`（`references` をたどらない）、`:80`（18003 を無視） | 対象のファイルが 0 件になり、誤りにならずに空の結果になる |
| ルートの `path` が定数・テンプレート・関数の結果 | `src/graph/routes.ts:110`・`:137-138`（文字列リテラルだけ） | ルートが読めず、機能に `NO_ROUTE` の警告 |
| `Component`・`lazy` のルート、`React.lazy` の部品 | `routes.ts:112`（`element` だけ）、`src/measure/units.ts:101-110`（`lazy` は単位にしない） | 起点が決まらず `ELEMENT_NOT_UNIT`、到達が 0 |
| `useRoutes` や独自のルートの仕組み | `routes.ts:28`・`:153-160` | ルートが読めない |
| 相対のパスの子のルート | `routes.ts:116`・`:147`（親とつなぐ） | 親のパスとつないで読むので、YAML には完全なパスを書く必要がある |
| `.js`・`.jsx` のファイル、`*.stories.tsx`・生成されたコード | `src/scan/project.ts:24-35` | 前者は数えない、後者は数える |
| 大きなアプリ | 上の負債 1 | 時間がかかる可能性 |
| `react` の型が解決できない | `src/graph/callGraph.ts:240-245` | `any` の値の呼び出しが `RECEIVER_UNKNOWN` として未解決に増える |
