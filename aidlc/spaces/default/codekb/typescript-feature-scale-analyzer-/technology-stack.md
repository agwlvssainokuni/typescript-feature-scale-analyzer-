# 技術の構成

| 区分 | 技術 | 版 | 用途 | 根拠 |
|---|---|---|---|---|
| 言語 | TypeScript | 6.0.3 | すべてのソースとテスト | `package.json`、`tsconfig.json` |
| 実行環境 | Node.js | 24 以上 | `.ts` を型を消して直接動かす（ビルドの段なし） | `package.json` の `engines` |
| モジュール | ESM | — | `"type": "module"`、`module`/`moduleResolution` = `nodenext` | `package.json`、`tsconfig.json` |
| 解析のライブラリ | `typescript`（コンパイラ API） | 6.0.3 | 構文解析、tsconfig の読み取り、`ts.Program` と型チェッカー | `src/scan/`・`src/measure/`・`src/graph/` |
| YAML | `yaml` | 2.9.1 | エントリポイント定義の字句（`Parser`）と文書（`parseDocument`）の解析 | `src/input/entrypoints.ts` |
| テスト | `node:test`・`node:assert/strict` | Node に同梱 | 段ごとのテストと e2e | `test/*.test.ts` |
| 型の確かめ | `tsc --noEmit` | 6.0.3 | `npm run typecheck` | `package.json` |
| パッケージの管理 | npm | lockfileVersion 3 | 依存の固定 | `package-lock.json` |

## 解析の対象として想定する技術

対象のアプリ（`--project-root`）について、コードが前提にするもの：

- TypeScript の `.ts`・`.tsx`（`.js`・`.jsx` は数えない）と、直下の `tsconfig.json`
- React（`react` から取り込んだ `memo`・`forwardRef` を単位として認識、JSX の要素を呼び出しとして数える）
- React Router（`createBrowserRouter`・`createHashRouter`・`createMemoryRouter`、`<Routes>`・`<Route>`）。取り込み元のモジュール名は確かめず、関数名・タグ名で見分ける。

## この意図にかかわる技術の制約

- glob の照合のライブラリは依存にない。Node 24 の `path.matchesGlob`・`fs.globSync` を使うには、手書きの型 `src/types/node-shim.d.ts` に宣言を足す必要がある（今の `node:path` の宣言にはない）。
- 呼び出しの解決は `ts.Program` と型チェッカーだけで行い、言語サービス（`ts.createLanguageService`、`getImplementationAtPosition` など）は使っていない。

依存の詳細は [dependencies.md](dependencies.md) にあります。
