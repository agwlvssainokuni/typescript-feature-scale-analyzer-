# ビルドの手順（Build Instructions）

このツールは、Node 26 の型の取り除き（type stripping）で TypeScript をそのまま動かします。ビルドの手順はありません。

## 前提

- Node 24 以上（確かめは Node 26 でした）
- リポジトリの直下で `npm install` を済ませておく（依存は `typescript@6.0.3` と `yaml@2.9.1`）

## ビルドに当たる確かめ

リポジトリの直下から実行します。

```bash
npx tsc --noEmit -p tsconfig.json
```

`samples/mastersmith2/compare.ts` は `tsconfig.json` の対象外です。動かすと、Node が型を取り除いて読み込みます。

## 前後の比べの準備

```bash
git worktree add .fsa-baseline b933824
```

`.fsa-baseline/` は `.gitignore` に入っていて、Git の対象になりません。片付けるときは `git worktree remove .fsa-baseline` を実行します。
