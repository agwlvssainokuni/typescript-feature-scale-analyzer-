# 性能の確かめの手順（Performance Test Instructions）

## 目標（NFR2、BR3.4）

- 合否：mastersmith2 の解析が 600 秒以内に終わる。
- 参考：前の版の経過時間の 2 倍以内。超えたら、原因を記録する。

## 測り方

`fsa analyze` を `/usr/bin/time -p` で包んで動かし、`real` の秒数を読みます。命令は `integration-test-instructions.md` と同じです。

## 結果（2026-12-06）

| 測り方 | 前の版 | 後の版 |
|---|---:|---:|
| `fsa analyze`（2 回の `real`） | 4.2〜4.6 秒（前回の確かめ） | 3.97 秒・4.41 秒 |
| 比べのスクリプトの中 | 4.11 秒 | 3.52 秒 |

判定：合格。参考の値（2 倍）にも収まった。
