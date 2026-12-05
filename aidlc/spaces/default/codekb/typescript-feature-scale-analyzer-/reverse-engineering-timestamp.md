# Reverse Engineering Timestamp

## Run Record

- Date: 2026-12-05
- Commit: 05cecd2e9c6cd46c6a76e32e3907b60ed7e778f7

意図 precision-exclude のための、範囲を絞った走査（STALE の CodeKB への FOCUSED の走査、深さ Standard）です。呼び出しの解決（`src/graph/`）、対象のファイルの選び方（`src/scan/`）、入力（`src/input/`）、到達（`src/reach/`）、入口（`src/cli.ts`）、テスト（`test/`）を深く読み、前回（real-app-trial、コミット 9c6aeef）からの `units` の対応を反映しました。`src/measure/`・`src/output/`・`src/types/`・`samples/mastersmith2/` は一部だけを読み、`src/core/`・`src/allocation/` は前回の記述のままです。前回の全体の走査（`./`）は今回は確かめ直していないので `shallow.paths` に移しました。`node_modules/`・`fsa-out/`・`.idea/` と AI-DLC の導入物は開いていません。テスト・ビルド・プログラムは動かしていません。

## Scope of Analysis

```yaml
scope_version: 1
kind: partial
intent: precision-exclude
fingerprint: 3427eba18b62049dbb34ddba4b6d1a6f37ec308a
analyzed:
  paths:
    - src/graph/
    - src/scan/
    - src/input/
    - src/reach/
    - src/cli.ts
    - test/
  components:
    - cli
    - scan
    - input
    - graph
    - reach
    - test
shallow:
  paths:
    - ./
    - src/measure/
    - src/output/
    - src/types/
    - samples/mastersmith2/
    - test/fixtures/react-app/
