# コードの品質の評価

## テスト

- `node:test` によるテストが 8 ファイル・42 件（`npm test`）。段ごとのテスト（core 5・input 7・scan 3・measure 7・graph 7・reach 3・allocation 4）と CLI の e2e 6 件。`units` の対応で input 3・reach 1・e2e 1 が増えた。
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
5. **呼び出し先の分類が宣言の構文だけ**：本体のない宣言は `NO_IMPLEMENTATION`、引数・分割代入・変数・クラスのプロパティの宣言は理由なしの外部（`src/graph/callGraph.ts:194-198`）。後者は要確認にも件数の内訳にも出ないので、値を通した呼び出しの取りこぼしが `NO_IMPLEMENTATION` の件数より大きい可能性がある。
6. **`stripParens` の 2 つの中身**：`callGraph.ts:123`（`!`・`as`・`satisfies` も外す）と `routes.ts:40`（括弧だけ）。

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

## 精度と対象の範囲（この意図 precision-exclude）

前の意図の実アプリ（mastersmith2 の frontend、388 ファイル）の結果（`samples/mastersmith2/results.md`）と、コードから読み取れる原因です。

| 観点 | 数字（前の意図の結果） | コードの根拠 |
|---|---|---|
| `NO_IMPLEMENTATION` | 未解決 138 件のうち 135 件（97.8%）、`src` で 100 件。形は `ref.current.*` 34・props とフックの戻り値の関数 26・注入した API とハンドラ 16・そのほか 24 | 本体のない宣言（インターフェースのメソッド・関数の型のプロパティ）で止まる（`callGraph.ts:131-144`・`:194-196`）。実装を探す処理がない |
| 未到達の割合 | 全体の code の 48.5%、`src` だけで 31.7%（10315.39） | 上の取りこぼしと、機能の画面から呼ばれないアプリの枠（`src/app`） |
| 対象の広がり | e2e と設定のファイルが code の 10607（全体の 24.6%）、`src` の中のテスト用の部品 28 ファイル・code 2160 | 対象の判定が `isTargetRelativePath` の固定の規則だけ（`src/scan/project.ts:27-35`）で、除外の指定がない |

改善するときの注意：

- 実装へ広げても、実装が単位でない（オブジェクトのリテラルのメソッド・フックの中の局所の関数）ことが多い。そうした実装はそれを含む単位（多くはすでに到達しているフック・部品）に写すことになり、未到達の割合が大きく動かない可能性がある。`results.md` 5 節の「どれだけが本当に未到達を増やしているかは数えていない」はこのため。
- 引数・分割代入の外部の扱いを変えると、`NO_IMPLEMENTATION` の件数の意味が前後で変わる。比べる数字の定義を先に決めておく。
- 広げた辺の種類（`CallKind`・`ReachKind`）を足すと、`test/graph.test.ts:75-102` と `test/e2e.test.ts:113-115` の期待値が変わる。
- 除外したファイルを計測の対象から外すと総量（`grandTotals`）が変わる。プログラムの根（`programFiles`）には残さないと、除外したファイルの型に頼る呼び出しが `any` になり `RECEIVER_UNKNOWN` が増える。
