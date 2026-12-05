# テストの結果（Test Results）

実行日時：2026-12-05（UTC）。環境：macOS、Node.js v26.14.0、npm 11.21.3。すべてリポジトリのルートで実行した。テストは Node.js の中で動く（ブラウザで確かめる対象はない。ツールは CLI である）。

## ビルド

| コマンド | 結果 |
|---|---|
| `npm ci` | 成功（脆弱性 0 件） |
| `npx tsc --noEmit -p tsconfig.json` | 終了コード 0、型の誤り 0 件 |

## 単体と end-to-end のテスト

`unit-test-instructions.md` のコマンドは「すべて」の行と各行が同じテストを重ねて含むので、重ならない 1 つのコマンド（「すべて」の行）だけを 1 回動かした。

| コマンド | 合計 | 通過 | 失敗 | スキップ | 終了コード |
|---|---:|---:|---:|---:|---:|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | 37 | 37 | 0 | 0 | 0 |

内訳：core 5、input 4、scan 3、measure 7、graph 7、reach 2、allocation 4、e2e 5。失敗はない。

## フィクスチャでの実行（PoC の成功の基準）

```bash
node src/cli.ts analyze --project-root test/fixtures/react-app --entrypoints test/fixtures/react-app/entrypoints.yaml --output-dir ./fsa-out
```

標準出力：

```text
①規模計測が終わりました（ファイル 12 件、単位 14 件）
②到達解析が終わりました（機能 2 件、呼び出し箇所 10 件）
③按分と出力が終わりました（総量の整合 OK）
要約：総量の整合 OK、未解決の呼び出し 1 件、解析不可のファイル 0 件、出力先 <repo>/fsa-out/20261205T121040Z-de3ef082
```

終了コード 0。同じコマンドをもう一度動かし（実行 ID `20261205T121041Z-97506cea`）、実行 ID と開始時刻の行を除いて `report.md` と `result/reconciliation.json` を比べると一致した。実行の後、`git status --porcelain test/fixtures` は空だった（対象ルートは変わっていない）。

## カバレッジ

poc の Minimal の方針に行のカバレッジの下限はないので、測っていない。

## 失敗の詳細

なし。
