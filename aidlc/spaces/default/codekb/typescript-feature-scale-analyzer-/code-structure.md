# コードの構成

## ディレクトリの構成

```text
./
├── package.json          # パッケージ・bin・scripts・依存
├── package-lock.json
├── tsconfig.json         # strict、nodenext、noEmit、test/fixtures を除く
├── LICENSE               # Apache-2.0
├── src/
│   ├── cli.ts            # 入口（main と引数の解析）
│   ├── core/             # 分数・誤り・表示の加工
│   ├── input/            # エントリポイント定義の YAML
│   ├── scan/             # tsconfig.json とファイルの列挙
│   ├── measure/          # 行の分類（lines.ts）と単位・行の帰属（units.ts）
│   ├── graph/            # 型チェッカーと呼び出しのグラフ（callGraph.ts）、ルート（routes.ts）
│   ├── reach/            # 幅優先の到達
│   ├── allocation/       # EQUAL_REACH の按分と総量の整合
│   ├── output/           # 実行のディレクトリ・report.md・reconciliation.json
│   └── types/            # node-shim.d.ts（Node の型の手書き）
├── test/
│   ├── *.test.ts         # 段ごとのテストと e2e
│   └── fixtures/react-app/  # 小さな React＋React Router のアプリ
└── samples/mastersmith2/ # 実アプリでの確かめの定義（entrypoints.yaml）・行数の補助（count-lines.ts）・結果（results.md）
```

## ファイルの分類

| 分類 | ファイル |
|---|---|
| Controller/Handler（入口） | `src/cli.ts` |
| Service/UseCase | `src/measure/units.ts`、`src/graph/callGraph.ts`、`src/graph/routes.ts`、`src/reach/reach.ts`、`src/allocation/allocate.ts` |
| Repository/DAO（ファイルの読み書き） | `src/scan/project.ts`、`src/input/entrypoints.ts`、`src/output/runDirectory.ts`、`src/output/reportMarkdown.ts`、`src/output/reconciliation.ts` |
| Utility/Helper | `src/core/fraction.ts`、`src/core/display.ts`、`src/core/errors.ts`、`src/measure/lines.ts` |
| Configuration | `package.json`、`tsconfig.json`、`src/types/node-shim.d.ts` |
| Test | `test/*.test.ts`（8 ファイル・42 件）、`test/fixtures/react-app/`（フィクスチャ） |
| 補助・記録 | `samples/mastersmith2/`（`count-lines.ts` は `scanProject` と `lines.ts` を呼ぶ補助のスクリプト。`tsconfig.json` の `include` の外なので型の確かめの対象でない） |

Model/Entity は専用のファイルを持たず、各モジュールが自分の結果の型（`FileMeasurement`・`CallGraph`・`ReachResult`・`AllocationResult` など）を `interface` で公開します。一覧は [component-inventory.md](component-inventory.md) にあります。

## コードの型（パターン）

- **ESM＋`.ts` の拡張子つきの取り込み**：`import ... from "./core/errors.ts"`。型だけの取り込みは `import type`（`verbatimModuleSyntax`）。
- **型を消すだけで動く書き方**：`enum`・名前空間・引数のプロパティを使わない（`erasableSyntaxOnly`）。
- **誤りの 2 種類**：利用者が直せる誤りは `InputError`（`InputIssue` の一覧：理由・ファイル・行・項目・直し方）、不変条件の破れは `InternalError`。
- **内部の検算**：行数の合計（`lines.ts:190`）、行の帰属の合計（`units.ts:295-299`）、按分の内訳（`allocate.ts:156-161`）を各段で確かめ、合わなければ `InternalError`。
- **依存の注入**：`CliEnvironment`・`RunIdSources` で時刻・乱数・出力を差し替える。
- **日本語のコメントと文言**：JSDoc は要求の ID（`FR*`・`NFR*`）を引く。

## 規模

`src/` は 16 ファイル・2,752 行（最大は `graph/callGraph.ts` の 378 行、次が `measure/units.ts` の 339 行と `input/entrypoints.ts` の 311 行）、`test/` は 8 ファイル・1,171 行（フィクスチャを除く）。前回の走査から `units` の対応で `cli.ts`・`input/entrypoints.ts`・`reach/reach.ts`・`output/reportMarkdown.ts` が増えた。
