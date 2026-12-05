# 安全の確かめの手順（Security Test Instructions）

手元で動かす CLI で、ネットワーク・認証・秘密の情報は扱いません。この作業で増えた出力は `result/unresolved.json` だけです。

| 項目 | どう確かめるか | 結果 |
|---|---|---|
| 出力の中身の安全 | 式は `sanitize` で 200 コードポイントに切り、制御文字を `\uXXXX` にしてから、JSON の標準のエスケープで書く（`test/output.test.ts`）。解析対象のコードの文字列が、JSON の構造を壊さない | 通った |
| 対象の外に書かない | 出力は `--output-dir` の下の、新しく作る実行のディレクトリにだけ書く（`wx` で書くので、既存のファイルを上書きしない）。mastersmith2 は読むだけ | 通った |
| 結果の公開 | 比べの結果（`samples/mastersmith2/results-external-flow-unresolved.md`）に、手元の絶対パスを書いていない | 通った |
| 秘密の情報 | 新しい設定・鍵・トークンはない | 該当なし |
