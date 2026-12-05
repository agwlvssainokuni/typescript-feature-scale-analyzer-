# ビルドの手順（Build Instructions）

このツールは、Node 26 の型の取り除き（type stripping）で TypeScript をそのまま動かします。ビルドの手順はありません。

## 前提

- Node 24 以上（確かめは Node 26 で行った）
- リポジトリの直下で `npm install` を済ませておく（依存は `typescript@6.0.3` と `yaml@2.9.1`）

## ビルドに当たる確かめ

```bash
npx tsc --noEmit -p tsconfig.json
```

`samples/mastersmith2/compare.ts` は `tsconfig.json` の対象の外で、動かすときに Node が型を取り除いて読み込みます。

## 前後の比べの準備

前の版の作業用のコピーが `.fsa-baseline/` にすでにあれば、`git worktree remove .fsa-baseline` で片付けてから取り出し直します。`.fsa-baseline/` は `.gitignore` に入っています。

```bash
git worktree add .fsa-baseline b3a09f9
```
