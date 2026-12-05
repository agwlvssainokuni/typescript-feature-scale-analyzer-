# 単体テストの手順（Unit Test Instructions）

## 実行環境

- 実行の仕組み：Node 26 の `node --test`（型を取り除いてそのまま動かす）。新しく入れるものはない。
- 型チェック：`npx tsc --noEmit -p tsconfig.json`。
- フィクスチャ：`test/fixtures/flow-app/` に足す。外部の関数の型は、その中の `shims.d.ts` に宣言として足す。

## この作業のテストを動かす命令

リポジトリの直下から実行する。

```bash
node --test test/flow.test.ts test/output.test.ts test/graph.test.ts test/e2e.test.ts
```

```bash
npx tsc --noEmit -p tsconfig.json
```

既存のテストが緑のままかは、Build and Test で全体の命令（`package.json` の `test` に `test/output.test.ts` を足したもの）を動かして確かめる。

## テストの範囲と件数（Standard）

| ファイル | 部品 | 件数 | 中身 |
|---|---|---|---|
| `test/flow.test.ts`（足す分） | 外部の出どころと数え直し | 10 | 下の一覧のとおり |
| `test/output.test.ts`（新規） | 全件のファイルと report | 6 | 下の一覧のとおり |

`test/flow.test.ts` で確かめること：
- `setX` は外部になる。
- `navigate` は外部になる。
- 外部の値のメソッドは外部になる。
- 除外したファイルの値は外部になる。
- ソースと外の宣言が混ざるとき。
- `any` は `NO_VALUE_FLOW` のまま。
- 候補と外部が混ざると、外部は base ＋ 1 になり、未解決にならない。
- 外部と不明が混ざると `PARTIAL_FLOW` のまま。
- ソースのフックの配列の要素は不明のままで、辺は増えない。
- 既定値のある配列の要素は、今の扱いのまま。

`test/output.test.ts` で確かめること：
- 項目とその順。
- 並べ方（同じ行は列で分ける）。
- 0 件なら `[]` を書く。
- 式に `sanitize` が効く。
- CLI の書く順と、件数が一致すること。
- `report.md` の打ち切りの文。

各部品のテストは、正常な場合と、誤りや端の場合を 2 件以上含める。

## 期待する網羅の目安

- 範囲が refactor なので、行の網羅の下限はない。既存のテストを緑のまま保つ。
- 規則 BR1・BR2 のそれぞれに、少なくとも 1 件のテストを当てる。

## 模擬の扱い

型チェッカーは模擬にしない。フィクスチャの小さな TypeScript のプロジェクトを、本物のコンパイラーで読む。CLI のテストは、既存の e2e と同じく、`main()` を同じプロセスで呼び、OS の一時ディレクトリに書かせる。

## テストのデータ

`test/fixtures/flow-app/` に次のものを、それぞれ小さな部品として足す。
- 外部のフックの戻り値（配列の分割代入とオブジェクトの分割代入）
- 外部の値
- 除外するファイル（テストで `--exclude` を当てる）
- 宣言が混ざる記号
- ソースのフックの配列の戻り値
- 既定値のある配列の要素
