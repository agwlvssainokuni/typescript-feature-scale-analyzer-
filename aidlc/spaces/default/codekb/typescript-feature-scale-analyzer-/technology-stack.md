# 技術の構成

| 区分 | 技術 | 版 | 用途 | 根拠 |
|---|---|---|---|---|
| 言語 | TypeScript | 6.0.3 | すべてのソースとテスト | `package.json`、`tsconfig.json` |
| 実行環境 | Node.js | 24 以上 | `.ts` を型を消して直接動かす（ビルドの段なし） | `package.json` の `engines` |
| モジュール | ESM | — | `"type": "module"`。`module`/`moduleResolution` は `nodenext` | `package.json`、`tsconfig.json` |
| 解析のライブラリ | `typescript`（コンパイラ API） | 6.0.3 | 構文解析、tsconfig の読み取り、`ts.Program` と型チェッカー（呼び出し先・値の流れ・継承の決定） | `src/scan/`・`src/measure/`・`src/graph/` |
| YAML | `yaml` | 2.9.1 | エントリポイント定義の字句（`Parser`）と文書（`parseDocument`）の解析 | `src/input/entrypoints.ts` |
| glob | 自前の実装 | — | `--exclude` の glob を正規表現にする（`compileGlob`） | `src/scan/exclude.ts` |
| テスト | `node:test`・`node:assert/strict` | Node に同梱 | 段ごとのテストと e2e | `test/*.test.ts` |
| 型の確かめ | `tsc --noEmit` | 6.0.3 | `npm run typecheck`（`src` と `test`。`samples` は対象外） | `package.json`、`tsconfig.json` |
| パッケージの管理 | npm | lockfileVersion 3 | 依存の固定 | `package-lock.json` |

## 解析の対象として想定する技術

コードは、対象のアプリ（`--project-root`）について次を前提にしています。

- TypeScript の `.ts`・`.tsx` と、直下の `tsconfig.json`。`.js`・`.jsx` は数えません。
- React
  - `react` から取り込んだ `memo`・`forwardRef` を、単位として認識します。
  - `useCallback`・`memo`・`forwardRef` は、値をそのまま返す既知の包みとして扱います（`React.` を付けたものを含む。`flowIndex.ts:34`）。
  - JSX の要素を、呼び出しとして数えます。
  - `useState`・`useNavigate` などの外部の関数は、特別には扱いません。戻り値は、ほかの外部の値と同じ「出どころ不明」になります。
- React Router（`createBrowserRouter`・`createHashRouter`・`createMemoryRouter`、`<Routes>`・`<Route>`）。取り込み元のモジュール名は確かめず、関数名・タグ名で見分けます。

## この意図にかかわる技術の制約

- 呼び出しの解決と値の流れは、`ts.Program` と型チェッカーだけで決めます。言語サービスは使いません。
- 外部の関数かどうかは、宣言のファイルで判断します（`flowIndex.ts:136-142`・`:330-348`）。
  - 宣言が `.d.ts` にあるか、プロジェクトのソース（対象のファイルと除外したファイル）の外にあれば、外部です。
  - 対象の型の宣言がなく `any` になる値（フィクスチャの react-app など）は、別の理由（any）で出どころ不明になります。

依存の詳細は [dependencies.md](dependencies.md) にあります。
