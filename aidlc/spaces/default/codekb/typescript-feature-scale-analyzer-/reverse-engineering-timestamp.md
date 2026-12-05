# Reverse Engineering Timestamp

## Run Record

- Date: 2026-12-05
- Commit: b69ecfeab2643b50d12f96aa8a18f5b035c02ec9

意図 external-flow-unresolved のための走査です。既存の CodeKB は STALE でした。今回は範囲を絞った走査（FOCUSED）で、深さは Standard です。

深く読んだもの：

- 値の流れの索引（`src/graph/flowIndex.ts`）
- 呼び出し先の決定（`src/graph/callGraph.ts`）
- 出力（`src/output/`）
- 入口（`src/cli.ts`）
- 前後の比べのスクリプト（`samples/mastersmith2/compare.ts`）と前回の比べの結果（`samples/mastersmith2/results-precision-exclude.md`）
- 値の流れと E2E のテスト（`test/flow.test.ts`・`test/e2e.test.ts`・`test/fixtures/flow-app/`）

一部だけ読んだもの：

- `src/scan/`・`src/input/`・`src/reach/`・`src/graph/routes.ts`（公開の関数）
- `test/` のそのほかのテスト

前回の意図（precision-exclude）で深く読んだ範囲は、今回は確かめ直していないので `shallow.paths` に移しました。`src/measure/`・`src/allocation/`・`src/core/`・`src/types/` の記述は前回のままです。

`node_modules/`・`fsa-out/`・`.fsa-baseline/`・`.idea/` と AI-DLC の導入物は開いていません。テスト・ビルド・プログラムは動かしていません。

## Scope of Analysis

```yaml
scope_version: 1
kind: partial
intent: external-flow-unresolved
fingerprint: 3491807e1571fd6f744616228135eafffa7814d8
analyzed:
  paths:
    - src/graph/flowIndex.ts
    - src/graph/callGraph.ts
    - src/output/
    - src/cli.ts
    - samples/mastersmith2/compare.ts
    - samples/mastersmith2/results-precision-exclude.md
    - test/flow.test.ts
    - test/e2e.test.ts
    - test/fixtures/flow-app/
  components:
    - cli
    - graph
    - output
    - samples
shallow:
  paths:
    - src/graph/
    - src/scan/
    - src/input/
    - src/reach/
    - test/
    - src/measure/
    - src/types/
    - src/core/
    - samples/mastersmith2/
    - test/fixtures/react-app/
```
