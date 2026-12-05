# テストの手順（Unit Test Instructions）

## テストの仕組み

- ランナー：Node.js の組み込みのテストランナー（`node --test`）。Node.js 24 以上。確かめは `node:assert/strict`。設定のファイルは要らない。
- 準備：リポジトリのルートで一度 `npm ci` を実行する。

## この作業のテストの動かし方

すべてリポジトリのルートからそのまま動かす。

| 対象 | コマンド |
|---|---|
| この作業で足すテスト（`units` の読み込みと起点） | `node --test test/input.test.ts test/reach.test.ts` |
| 既存を含むすべて（回帰の確かめ） | `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` |
| 型の確かめ | `npx tsc --noEmit -p tsconfig.json` |

## テストの量（Minimal）

要求 FR1.1〜FR1.3 ごとに 1 つ以上の確かめを置き、正しい場合と、誤り・境界の場合を 2 つ以上含める。

| テストのファイル | 足す確かめ | 要求 |
|---|---|---|
| `test/input.test.ts` | `units` だけ・`routes` だけ・両方の機能が読める。どちらもない機能、`#` のない値、同じ機能の中の重複が誤りになる | FR1.1・FR1.3 |
| `test/reach.test.ts` | 一致するシグネチャが `ENTRY_POINT` になる。一致しないシグネチャが警告になり、ほかの機能の解析が続く | FR1.2 |

実アプリでの実行（FR2〜FR4）はテストのコードではなく、計画の Step 7〜9 で手で行い、結果を `samples/mastersmith2/results.md` に記録する。

## カバレッジの目標

poc の Minimal の方針に行のカバレッジの下限はない。

## モックとテストのデータ

- モックのライブラリは使わない。
- 定義の YAML と小さな TypeScript のプロジェクトは、テストの中で一時ディレクトリ（`fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"))`）に書いて使う。
