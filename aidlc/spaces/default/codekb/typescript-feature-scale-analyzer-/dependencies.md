# 依存

## 外部の依存

| パッケージ | 版（固定） | 種類 | 使う場所 | 備考 |
|---|---|---|---|---|
| `typescript` | 6.0.3 | 実行時 | `src/scan/project.ts`、`src/measure/lines.ts`・`units.ts`、`src/graph/callGraph.ts`・`routes.ts` | 公開されていない `SourceFile.parseDiagnostics` も読む（`units.ts:233`）。版を上げるときは要確認 |
| `yaml` | 2.9.1 | 実行時 | `src/input/entrypoints.ts` | `Parser`・`LineCounter`・`parseDocument` |

- `devDependencies` はありません。`@types/node` の代わりに `src/types/node-shim.d.ts` を使います（`tsconfig.json` の `types: []`）。
- Node.js の組み込み：`node:fs`・`node:path`・`node:crypto`・`node:url`・`node:os`（テスト）・`node:test`・`node:assert/strict`。
- ネットワーク・データベース・クラウドのサービスへの依存はありません。

## 内部の依存（部品の間）

| 部品 | 依存する部品 |
|---|---|
| `cli` | `core`・`input`・`scan`・`measure`・`graph`・`reach`・`allocation`・`output` |
| `input` | `core` |
| `scan` | `core` |
| `measure` | `core`・`scan` |
| `graph` | `core`・`scan`・`measure` |
| `reach` | `scan`・`graph`・`input`（型） |
| `allocation` | `core`・`scan`・`measure`（型） |
| `output` | `core`・`allocation`・`graph`・`reach`（型と定数） |
| `core` | なし |

`samples/mastersmith2/count-lines.ts` は `scan`（`scanProject`）・`measure`（`lines.ts`）・`core` に依存します（パッケージの部品ではない補助のスクリプト）。

循環の依存はありません。`compareStrings` が `scan` にあるため、`measure`・`graph`・`reach`・`allocation` が `scan` に依存しています（本来は `core` に置ける関数です）。図は [architecture.md](architecture.md) にあります。

## 解析の対象のアプリへの依存

`fsa` は対象のアプリの `node_modules` を必要としません。取り込み先が見つからないモジュール（例：フィクスチャの `react-router-dom`）からの記号は外部の呼び出しとして数え、到達にも未解決にも使いません（`src/graph/callGraph.ts:228-232`）。ただし `react` の型がないと `memo` で包んだ値は `any` になるため、宣言から単位を引く処理を先に行っています（`callGraph.ts:240-241`）。
