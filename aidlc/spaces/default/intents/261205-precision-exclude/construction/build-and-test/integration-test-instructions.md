# 結合のテストの手順（Integration Test Instructions）

## 自動のテスト（CLI と report の結合）

`test/e2e.test.ts` で、`main()` を同じプロセスの中で呼び、OS の一時ディレクトリに出力させて、次のことを確かめます。

- `--exclude` で外したファイルが計測と合計に入らず、総量の整合が OK になる。
- 誤ったパターンを渡すと終了コード 1 になり、標準出力は空のまま。
- 起点が除外に当たると終了コード 1 になり、標準出力は空で、出力先には何も作らない。
- `report.md` に、除外のパターン、継承による広げの注意、新しい未解決の理由が出る。

```bash
node --test test/e2e.test.ts
```

## 実アプリでの結合（mastersmith2、手で動かす）

```bash
node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir fsa-out/bt-a --exclude 'e2e/**' --exclude vite.config.ts --exclude vitest.config.ts --exclude vitest.setup.ts --exclude playwright.config.ts --exclude playwright-secret-check-reporter.ts --exclude 'src/**/testing/**'
```

確かめること：

- 総量の整合が OK になる。
- 同じ命令を 2 回動かすと、`report.md` は実行 ID と開始時刻の行だけが違い、`reconciliation.json` は `runId` だけが違う。

mastersmith2 は読むだけで、何も書き込みません。
