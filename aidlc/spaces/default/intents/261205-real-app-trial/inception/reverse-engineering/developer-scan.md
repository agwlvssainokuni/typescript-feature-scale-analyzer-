# 開発者のコードの走査（typescript-feature-scale-analyzer-）

- 走査の日：2026-12-05
- コミット：9c6aeef68823b8aab695c10c15caacbe4cd37144
- 走査の幅：このリポジトリ全体（初めての走査、NO_STORE）。深さ：Minimal
- 走査しなかったもの：実アプリ（mastersmith2/frontend、このリポジトリの外）。AI-DLC の導入物（`.claude/`・`aidlc/`・`.gitignore` の AI-DLC の区画）。テスト・ビルド・プログラムは一切動かしていない。

## Developer Code Scan Results

### Scan Coverage
- **Analyzed deeply**:
  - `src/`（すべての `.ts`：`cli.ts`、`core/`、`scan/`、`input/`、`measure/`、`graph/`、`reach/`、`allocation/`、`output/`、`types/node-shim.d.ts` は宣言の一覧だけ）
  - `test/e2e.test.ts`、`test/graph.test.ts`（主な部分）
  - `package.json`、`package-lock.json`（版の行）、`tsconfig.json`、`.gitignore`（AI-DLC の区画の外）
- **Skimmed only**:
  - `test/`（ほかのテストのファイルはテストの名前と取り込みだけ）
  - `test/fixtures/react-app/`（`entrypoints.yaml`・`tsconfig.json`・`router.tsx`・`App.tsx`・`pages/OrdersPage.tsx`・`lib/legacy.ts` を読み、残りは行数だけ）
  - `LICENSE`（Apache-2.0 であることだけ）
- **Left out**:
  - `node_modules/`（依存の導入先。`.gitignore` が除く）
  - `fsa-out/`（実行の出力先。`.gitignore` が除く。いまはない）
  - `.idea/`（IDE の設定）
  - `.claude/`、`aidlc/`、`aidlc.settings.local.json`（AI-DLC の導入物と作業場）

### Packages Found
- `typescript-feature-scale-analyzer`（0.1.0、private）— CLI のアプリ — TypeScript（Node.js が型を消して直接動かす）— React＋TypeScript のプログラムの機能ごとのコード規模（code・comment・blank の行）を数える `fsa` の PoC。パッケージは 1 つだけで、モノレポではない。

### Build System
- **Type**: npm（`package-lock.json` の lockfileVersion 3）。ビルドの段はない：Node.js 24 以上が `.ts` を直接動かす（`allowImportingTsExtensions`・`erasableSyntaxOnly`・`noEmit`）。
- **Config Files**: `package.json`（`bin.fsa` = `src/cli.ts`、scripts：`fsa`・`test`・`typecheck`）、`tsconfig.json`（`strict`、`module`/`moduleResolution` = `nodenext`、`types: []`、`test/fixtures` を除く）
- **Build Dependencies**: 内部の依存の向きは `cli → input・scan・measure・graph・reach・allocation・output → core`。循環はない（`graph/routes.ts → graph/callGraph.ts` の一方向、`reach → graph/routes` の一方向）。

### APIs Discovered
- CLI — `src/cli.ts` — サブコマンド 1 つ（`fsa analyze --project-root <dir> --entrypoints <yaml> [--output-dir <dir>]`、ほかに `--help`）。終了コードは 0（OK）・1（入力の誤り）・2（総量の整合 NG）・3（内部エラー）。
- 入力ファイルの形 — `src/input/entrypoints.ts` — エントリポイント定義の YAML（`schemaVersion`・`features[].featureId/description/routes[].path`）。
- 出力ファイルの形 — `src/output/` — `<出力先>/<実行ID>/report.md` と `<出力先>/<実行ID>/result/reconciliation.json` の 2 つ。
- HTTP などのネットワークの API はない。

### Frameworks & Libraries
- `typescript` — 6.0.3（固定）— 実行時の依存：コンパイラ API（構文解析・型チェッカー・tsconfig の読み取り）。`typecheck` の `tsc` にも使う。
- `yaml` — 2.9.1（固定）— 実行時の依存：エントリポイント定義の字句と文書の解析。
- Node.js 組み込み — `node:fs`・`node:path`・`node:crypto`・`node:url`・`node:os`・`node:test`・`node:assert/strict`。`@types/node` は入れず、手書きの `src/types/node-shim.d.ts` で型を与える。

### Test Coverage
- **Test Directories**: `test/`（8 ファイル、計 1,038 行、テストは 37 件）、フィクスチャ `test/fixtures/react-app/`（14 ファイル、`react-router-dom` を取り込むが入っていない前提）
- **Test Frameworks**: `node:test` と `node:assert/strict`（`npm test` が 8 ファイルを名前で並べて動かす）
- **Coverage Config**: なし（カバレッジの計測の設定・閾値はない）

### Code Quality Indicators
- **Linting**: なし（ESLint・Prettier などの設定はない）。型の確かめは `npm run typecheck`（`tsc --noEmit`、`strict`）。
- **CI/CD**: なし（`.github/` などのパイプラインのファイルはない）
- **Documentation**: README はない。ソースの JSDoc とコメントは日本語で丁寧（要求の ID `FR*`・`NFR*` と指摘の ID `R-01`・`R-03` を引いている）。

### Technical Debt Signals
- TODO・FIXME・HACK・`eslint-disable`・`ts-ignore` は 0 件。
- 二乗の探索：`src/graph/callGraph.ts:82` と `:113` で、ファイルごとに `measurements.find`・`scanned.files.find` を回す（ファイル数 n に対して O(n²)）。`ownerOf`（`callGraph.ts:295`）は節ごとに単位を線形に探す。実アプリの規模で遅くなりうる。
- 内部の API への依存：`src/measure/units.ts:233` が公開されていない `SourceFile.parseDiagnostics` を読む。TypeScript の版を上げると壊れうる。
- `src/types/node-shim.d.ts`（151 行）は Node の型の手書きの写し。使う API が増えるたびに手で足す必要がある。
- `TOOL_VERSION = "0.1.0"`（`src/output/reportMarkdown.ts:10`）が `package.json` の版と別に書かれている（重複）。
- 大きめのファイル：`src/graph/callGraph.ts`（378 行）、`src/measure/units.ts`（339 行）。責務は 1 つずつにまとまっており、神クラスではない。

## Handoff Summary
- **Intent-relevant finding**: 実アプリで結果を左右するのは「何をファイルとして拾うか」と「何を起点・単位として認識するか」の 2 点。(1) `scanProject`（`src/scan/project.ts:62-96`）は対象ルート直下の `tsconfig.json` の `fileNames` だけを使い、`references` をたどらない。Vite の雛形のような `files: []`＋`references` だけの `tsconfig.json` では対象が 0 件になり、誤りにならない（18003 を無視、`project.ts:80`）。(2) ルートは `createBrowserRouter`・`createHashRouter`・`createMemoryRouter` の第 1 引数の配列と `<Routes>` の中の `<Route>` だけを読み（`src/graph/routes.ts:28`・`:153-160`）、`path` は文字列リテラルだけ、起点は `element` の JSX だけ（`Component`・`lazy`・`useRoutes`・定数のパスは読まない）。(3) 単位は最上位の名前のある関数・変数に入れた関数（`memo`・`forwardRef` を含む）・既定のエクスポート・クラスのメンバーだけ（`src/measure/units.ts:165-229`）。`React.lazy` で包んだ変数は単位にならず、それを `element` にしたルートは `ELEMENT_NOT_UNIT` の警告になる。(4) 取り込み先のないモジュール（`node_modules` を入れていない）は外部の呼び出しとして数える（`callGraph.ts:228-232`）。
- **Risks / follow-up**: 実アプリの `tsconfig.json` の形、ルートの書き方（`lazy`・`Component`・定数のパス・`useRoutes`）、ファイル数（二乗の探索）を、試す前に確かめる必要がある。`.js`・`.jsx` は数えない（`project.ts:28`）。テストの除外は `.test.ts(x)`・`.spec.ts(x)`・`__tests__/` だけで、`*.stories.tsx` や生成されたコードは数える。フィクスチャは 12 ファイル・14 単位で、実アプリの規模での動作は確かめられていない。
