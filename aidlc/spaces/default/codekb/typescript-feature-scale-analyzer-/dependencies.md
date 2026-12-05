# 依存

## 外部の依存

| パッケージ | 版（固定） | 種類 | 使う場所 | 備考 |
|---|---|---|---|---|
| `typescript` | 6.0.3 | 実行時 | `src/scan/project.ts`、`src/measure/lines.ts`・`units.ts`、`src/graph/callGraph.ts`・`flowIndex.ts`・`routes.ts`、`samples/mastersmith2/compare.ts` | 公開されていない `SourceFile.parseDiagnostics` も読む（`units.ts:233`）。版を上げるときは要確認 |
| `yaml` | 2.9.1 | 実行時 | `src/input/entrypoints.ts` | `Parser`・`LineCounter`・`parseDocument` |

- `devDependencies` はありません。`@types/node` の代わりに `src/types/node-shim.d.ts` を使います（`tsconfig.json` の `types: []`）。
- Node.js の組み込みとして、次を使います。
  - `node:fs`・`node:path`・`node:crypto`・`node:url`
  - `node:os`（テスト）
  - `node:test`・`node:assert/strict`
- ネットワーク・データベース・クラウドのサービスへの依存はありません。

## 内部の依存（部品の間）

| 部品 | 依存する部品 |
|---|---|
| `cli` | `core`・`input`・`scan`・`measure`・`graph`・`reach`・`allocation`・`output` |
| `input` | `core` |
| `scan` | `core` |
| `measure` | `core`・`scan` |
| `graph` | `core`・`scan`・`measure`（`callGraph.ts` → `flowIndex.ts`。`flowIndex.ts` は `AnalysisContext` の型だけを `callGraph.ts` から取り込む） |
| `reach` | `scan`・`graph`・`input`（型） |
| `allocation` | `core`・`scan`・`measure`（型） |
| `output` | `core`・`allocation`・`graph`（`UNRESOLVED_REASONS`・`UnresolvedCall`・上限の定数）・`reach`（`describeWarning`）・`scan`（`unmatchedWarning`） |
| `core` | なし |
| `samples`（`compare.ts`） | `scan`（`exclude.ts`）・`input`・`core`。前後の版の `src/` の 7 モジュールは動的な import で読む |
| `samples`（`count-lines.ts`） | `scan`・`measure`（`lines.ts`）・`core` |

依存の注意：

- 循環の依存はありません。`graph` の中の `flowIndex.ts` → `callGraph.ts` は、型だけの取り込み（`import type`）です。
- `compareStrings` が `scan` にあるため、`measure`・`graph`・`reach`・`allocation` が `scan` に依存しています。本来は `core` に置ける関数です。
- 図は [architecture.md](architecture.md) にあります。

## 解析の対象のアプリへの依存

`fsa` は、対象のアプリの `node_modules` を必要としません。

- 取り込み先が見つからないモジュール（例：フィクスチャの `react-router-dom`）からの記号は、外部の呼び出しとして数えます（`src/graph/callGraph.ts:257-261`）。到達にも未解決にも使いません。
- `react` の型がないと、`memo` で包んだ値は `any` になります。そのため、宣言から単位を引く処理を、型が any かの判定より先に行います（`callGraph.ts:276-277`）。
- 値の流れでは、`any` の値は出どころ不明です（`flowIndex.ts:256-260`）。
- 対象のアプリの `node_modules` に型があるとき：
  - `useState`・`useNavigate` などの宣言は `.d.ts` にあるので、外部とみなします。
  - `const navigate = useNavigate()` は、戻り値が外部と分かったうえで出どころ不明になります。
  - `const [x, setX] = useState()` の `setX` は、流れ込みの索引に何も入りません（[architecture.md](architecture.md)）。
