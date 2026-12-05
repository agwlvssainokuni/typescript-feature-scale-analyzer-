# テストの結果（Test Results）

実行日：2026-12-05（UTC）。環境：macOS、Node.js v26.14.0、npm 11.21.3。リポジトリのルートで実行した。テストは Node.js の中で動く（ブラウザで確かめる対象はない）。

## ビルド

| コマンド | 結果 |
|---|---|
| `npm ci` | 成功（脆弱性 0 件） |
| `npx tsc --noEmit -p tsconfig.json` | 終了コード 0、型の誤り 0 件 |

## テスト

`unit-test-instructions.md` の「すべて」の行は、この作業で足したテストのコマンドを含むので、それだけを 1 回動かした。

| コマンド | 合計 | 通過 | 失敗 | スキップ |
|---|---:|---:|---:|---:|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | 42 | 42 | 0 | 0 |

## 実アプリでの実行（再実行）

`build-instructions.md` のコマンドで実行した。

- 終了コード 0、`real` 3.36 秒（Code Generation の実行では 6.20 秒。どちらも 600 秒の打ち切りに遠く及ばない）。
- ファイル 388 件、単位 1,308 件、機能 11 件、呼び出し箇所 2,431 件、総量の整合 OK、未解決の呼び出し 138 件、解析不可 0 件。`samples/mastersmith2/results.md` の数字と一致した。
- `count-lines.ts` の合計（code 43,120・comment 13,264・blank 3,593。内訳は `src` 32,513/10,608/2,706、`e2e` 9,957/2,453/839、設定 650/203/48）が、`reconciliation.json` の `grandTotals`（43,120・13,264・3,593）と一致した。
- `git -C <mastersmith2> status --porcelain` は実行の前後とも 0 行。
- `samples/` に `/Users/`・`/home/`・`C:\Users` は残っていない（検索の該当なし）。

## カバレッジ

poc の Minimal の方針に下限はないので、測っていない。

## 失敗の詳細

なし。
