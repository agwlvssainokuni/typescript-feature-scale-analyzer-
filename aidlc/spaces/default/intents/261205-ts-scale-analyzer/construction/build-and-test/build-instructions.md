# ビルドの手順（Build Instructions）

上流：`construction/code-generation/code-generation-plan.md`・`construction/code-generation/unit-test-instructions.md`・`construction/code-generation/code-summary.md`。

## 必要なもの

- Node.js 24 以上（確かめた環境：Node.js v26.14.0、npm 11.21.3、macOS）。
- 環境変数・設定ファイル・常駐するサービスは要らない。

## 依存の導入

リポジトリのルートで実行する。`package-lock.json` の版（`typescript@6.0.3`・`yaml@2.9.1`）をそのまま入れる。

```bash
npm ci
```

## ビルド

TypeScript のソースは Node.js の型の除去でそのまま動くので、変換やまとめの手順はない。ビルドの確かめは型の確かめとする。

```bash
npx tsc --noEmit -p tsconfig.json
```

## 動作の確かめ

```bash
node src/cli.ts analyze --project-root test/fixtures/react-app --entrypoints test/fixtures/react-app/entrypoints.yaml --output-dir ./fsa-out
```

終了コード 0 で、標準出力の最後の要約に「総量の整合 OK」と出れば正常。出力は `fsa-out/<実行ID>/report.md` と `fsa-out/<実行ID>/result/reconciliation.json`（`fsa-out/` は Git の対象外）。

## よくある問題

| 症状 | 原因と直し方 |
|---|---|
| `SyntaxError` などで `.ts` を読めない | Node.js が 24 より古い。Node.js 24 以上にする |
| `Cannot find module 'typescript'` | 依存を入れていない。`npm ci` を実行する |
| 型の確かめで `node:fs` などが見つからない | `src/types/node-shim.d.ts` が消えている。`@types/node` は入れずに、この型の宣言で足している |
