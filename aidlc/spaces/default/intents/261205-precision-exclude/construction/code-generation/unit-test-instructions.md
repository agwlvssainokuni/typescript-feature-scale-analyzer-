# 単体テストの手順（Unit Test Instructions）

## 実行環境

- 実行の仕組みは Node 26 の `node --test` で、型を取り除いてそのまま動かす。新しく入れるものはない。
- 型チェックは `npx tsc --noEmit -p tsconfig.json` でする。
- フィクスチャは `test/fixtures/` に置く。新しく `test/fixtures/flow-app/` を足す。

## この作業のテストを動かす命令

リポジトリの直下から実行する。

```bash
node --test test/exclude.test.ts test/flow.test.ts test/graph.test.ts test/e2e.test.ts
```

```bash
npx tsc --noEmit -p tsconfig.json
```

既存のテストが緑のままかは、Build and Test で、全体の命令（`package.json` の `test` に新しいファイルを足したもの）を使って確かめる。

## テストの範囲と件数（Standard）

| ファイル | 部品 | 件数 | 中身 |
|---|---|---|---|
| `test/exclude.test.ts` | 除外 | 8 | 当てはめの正常（`**`・`*`・`?`・大文字と小文字）、誤り（空・使えない文字・先頭の `/` と `./`・段の一部の `**`）、当たらないパターンの警告 |
| `test/flow.test.ts` | 値の流れと継承 | 10 | props で渡す・分割代入・引数・変数・インターフェースの実装・abstract と上書き・`useCallback`・`PARTIAL_FLOW`・`NO_VALUE_FLOW`・`FLOW_LIMIT` で今までの辺が残る・同じ入力で同じ出力 |
| `test/e2e.test.ts`（足す分） | CLI と report の結合 | 4 | 除外で合計から外れて総量の整合が OK、誤ったパターンで終了コード 1、起点が除外に当たると終了コード 1、report.md に除外と新しい理由が出る |

各部品のテストは、正常な場合に加えて、誤りや端の場合を 2 件以上入れる。

## 期待する網羅の目安

- 範囲が refactor なので、行の網羅の下限はない。既存のテストは緑のまま保つ。
- 新しい部品（`src/scan/exclude.ts`・`src/graph/flowIndex.ts`）は、規則 BR1・BR2 のそれぞれに少なくとも 1 件のテストを当てる。

## 模擬の扱い

- 型チェッカーは模擬にせず、フィクスチャの小さな TypeScript のプロジェクトを本物のコンパイラーで読む（今のテストと同じ）。
- CLI の結合のテストは、子のプロセスで `node src/cli.ts` を動かし、一時的な出力先（`fsa-out/test-*`）に書く。

## テストのデータ

- `test/fixtures/flow-app/`：props のハンドラー、分割代入、引数の関数、変数の関数、インターフェースと `implements`、abstract のクラスと子、`useCallback`、6 段の連鎖、出どころが外部の値、流れ込みのない props を、それぞれ小さな部品として持つ。
- 除外の CLI のテストは、既存の `test/fixtures/react-app/` に `--exclude` を当てる。
