# 結合のテストの手順（Integration Test Instructions）

## 自動のテスト（CLI・report・全件のファイルの結合）

次のテストは、`main()` を同じプロセスで呼び、OS の一時ディレクトリに書かせます。

- `test/output.test.ts`
  - `reconciliation.json` が最後に書かれること。
  - `unresolved.json` の件数が `report.md` の未解決の合計と一致すること。
  - 打ち切ったときの文に、全件のファイルの場所が出ること。
- `test/e2e.test.ts`
  - 実行のディレクトリのファイルの構成。
  - 未解決の並び。

```bash
node --test test/output.test.ts test/e2e.test.ts
```

## 実アプリでの結合（mastersmith2、手で動かす）

```bash
node samples/mastersmith2/compare.ts <mastersmith2>/frontend samples/mastersmith2/entrypoints.yaml
```

```bash
node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir fsa-out/bt2-a --exclude 'e2e/**' --exclude vite.config.ts --exclude vitest.config.ts --exclude vitest.setup.ts --exclude playwright.config.ts --exclude playwright-secret-check-reporter.ts --exclude 'src/**/testing/**'
```

確かめること：

- 比べのスクリプトの 5 つの合否が、すべて合格になる。
- 同じ命令を 2 回動かしたとき：
  - `result/unresolved.json` はバイト列が一致する。
  - `report.md` は、実行 ID と開始時刻の行だけが違う。

mastersmith2 は読むだけで、書き込みはしません。
