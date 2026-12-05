# コードの構成

## ディレクトリの構成

```text
./
├── package.json          # パッケージ・bin・scripts・依存
├── package-lock.json
├── tsconfig.json         # strict、nodenext、noEmit。include は src と test、test/fixtures を除く
├── LICENSE               # Apache-2.0
├── src/
│   ├── cli.ts            # 入口（main と引数の解析。--exclude を含む）
│   ├── core/             # 分数・誤り・表示の加工
│   ├── input/            # エントリポイント定義の YAML
│   ├── scan/             # tsconfig.json とファイルの列挙（project.ts）、--exclude の glob（exclude.ts）
│   ├── measure/          # 行の分類（lines.ts）と単位・行の帰属（units.ts）
│   ├── graph/            # 型チェッカーと呼び出しのグラフ（callGraph.ts）、値の流れと継承の索引（flowIndex.ts）、ルート（routes.ts）
│   ├── reach/            # 幅優先の到達と、除外した起点の確かめ
│   ├── allocation/       # EQUAL_REACH の按分と総量の整合
│   ├── output/           # 実行のディレクトリ・report.md・result/reconciliation.json
│   └── types/            # node-shim.d.ts（Node の型の手書き）
├── test/
│   ├── *.test.ts         # 段ごとのテストと e2e（10 ファイル）
│   └── fixtures/
│       ├── react-app/    # 小さな React＋React Router のアプリ（react の型なし）
│       └── flow-app/     # 値の流れのフィクスチャ（props・引数・implements・abstract・上限・使い回し）
└── samples/mastersmith2/ # 実アプリでの確かめの定義・補助スクリプト・結果
    ├── entrypoints.yaml
    ├── count-lines.ts    # 行数の補助
    ├── compare.ts        # 前後の比べの補助
    ├── results.md        # real-app-trial の結果
    └── results-precision-exclude.md  # precision-exclude の比べの結果
```

## ファイルの分類

| 分類 | ファイル |
|---|---|
| Controller/Handler（入口） | `src/cli.ts` |
| Service/UseCase | `src/measure/units.ts`、`src/graph/callGraph.ts`、`src/graph/flowIndex.ts`、`src/graph/routes.ts`、`src/reach/reach.ts`、`src/allocation/allocate.ts` |
| Repository/DAO（ファイルの読み書き） | `src/scan/project.ts`、`src/input/entrypoints.ts`、`src/output/runDirectory.ts`、`src/output/reportMarkdown.ts`、`src/output/reconciliation.ts` |
| Utility/Helper | `src/core/fraction.ts`、`src/core/display.ts`、`src/core/errors.ts`、`src/measure/lines.ts`、`src/scan/exclude.ts` |
| Configuration | `package.json`、`tsconfig.json`、`src/types/node-shim.d.ts` |
| Test | `test/*.test.ts`（10 ファイル・67 件）、`test/fixtures/react-app/`・`test/fixtures/flow-app/`（フィクスチャ） |
| 補助・記録 | `samples/mastersmith2/` |

`samples/mastersmith2/` の補足：

- `count-lines.ts` は、`scanProject` と `lines.ts` を呼ぶ補助のスクリプトです。
- `compare.ts` は、前後の版の `src/` を動的な import で読む補助のスクリプトです。
- どちらも `tsconfig.json` の `include` の外にあるので、型の確かめの対象になっていません。

Model/Entity は専用のファイルを持ちません。各モジュールが、自分の結果の型（`FileMeasurement`・`CallGraph`・`UnresolvedCall`・`FlowResult`・`ReachResult`・`AllocationResult` など）を `interface` で公開します。一覧は [component-inventory.md](component-inventory.md) にあります。

## コードの型（パターン）

- **ESM＋`.ts` の拡張子つきの取り込み**：`import ... from "./core/errors.ts"`。型だけの取り込みは `import type`（`verbatimModuleSyntax`）。
- **型を消すだけで動く書き方**：`enum`・名前空間・引数のプロパティを使わない（`erasableSyntaxOnly`）。理由の一覧は、文字列のユニオン型（`UnresolvedReason`）と、並びの配列（`UNRESOLVED_REASONS`）で表す。
- **誤りの 2 種類**：
  - 利用者が直せる誤りは `InputError`。`InputIssue` の一覧（理由・ファイル・行・項目・直し方）を持つ。
  - 不変条件の破れは `InternalError`。
- **内部の検算**：各段で合計を確かめ、合わなければ `InternalError` にする。
  - 行数の合計（`lines.ts:190`）
  - 行の帰属の合計（`units.ts:295-299`）
  - 按分の内訳（`allocate.ts:156-161`）
- **推測で辺を作らない**：型チェッカーの例外は、索引ではその節の流れ込みをあきらめ、たどりでは出どころ不明にする（`flowIndex.ts:213-218`・`:419-423`）。呼び出し先の決定では `RESOLVER_ERROR` にする（`callGraph.ts:282-284`）。
- **依存の注入**：`CliEnvironment`・`RunIdSources` で、時刻・乱数・出力・按分の後処理を差し替える。
- **出力は 1 つの関数を通す**：`writeNewFile`（`runDirectory.ts:80`）が、`wx`・UTF-8・LF・CR の検査・下のディレクトリの作成をまとめて受け持つ。
- **日本語のコメントと文言**：JSDoc は要求の ID（`FR*`・`BR*`・`NFR*`）を引く。

## 規模

- `src/`：18 ファイル・3,769 行。
  - 最大は `graph/flowIndex.ts` の 571 行。次が `graph/callGraph.ts` の 556 行、`measure/units.ts` の 339 行、`input/entrypoints.ts` の 311 行。
- `test/`：10 ファイル・1,544 行（フィクスチャを除く）。
- 前回の走査から増えたファイル：
  - `graph/flowIndex.ts`・`scan/exclude.ts`
  - `test/flow.test.ts`・`test/exclude.test.ts`
  - `samples/mastersmith2/compare.ts`
