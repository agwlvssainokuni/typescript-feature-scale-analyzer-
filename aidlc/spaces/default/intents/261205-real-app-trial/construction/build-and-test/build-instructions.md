# ビルドの手順（Build Instructions）

上流：`construction/code-generation/code-generation-plan.md`・`construction/code-generation/unit-test-instructions.md`・`construction/code-generation/code-summary.md`。

## 必要なもの

- Node.js 24 以上（確かめた環境：Node.js v26.14.0、npm 11.21.3、macOS）。
- 実アプリでの実行には、mastersmith2 のクローン（以下 `<mastersmith2>`）。読むだけで、書き込みも依存の導入もしない。

## 依存の導入とビルド

```bash
npm ci
npx tsc --noEmit -p tsconfig.json
```

TypeScript のソースは Node.js の型の除去でそのまま動くので、変換の手順はない。ビルドの確かめは型の確かめとする。

## 実アプリでの実行

```bash
/usr/bin/time -p perl -e 'alarm shift; exec @ARGV' 600 node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out
node samples/mastersmith2/count-lines.ts <mastersmith2>/frontend
```

600 秒で打ち切る。前後で `git -C <mastersmith2> status --porcelain` が同じことを確かめる。出力の `fsa-out/` は Git の対象外。

## よくある問題

| 症状 | 原因と直し方 |
|---|---|
| `.ts` を読めない | Node.js が 24 より古い。24 以上にする |
| `Cannot find module 'typescript'` | `npm ci` を実行する |
| 起点の警告（`UNIT_NOT_FOUND`）が出る | `units` のシグネチャが対象ルートからの相対パスになっていない、または画面の関数の名前が変わった。`entrypoints.yaml` を直す |
