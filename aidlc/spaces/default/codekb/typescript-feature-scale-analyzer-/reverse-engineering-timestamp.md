# Reverse Engineering Timestamp

## Run Record

- Date: 2026-12-05
- Commit: 9c6aeef68823b8aab695c10c15caacbe4cd37144

このリポジトリ全体の初めての走査（NO_STORE、全体の走査、深さ Minimal）です。`src/` のすべてと設定のファイル、主なテストを深く読み、ほかのテストとフィクスチャは名前と一部の中身だけを読みました。`node_modules/`・`fsa-out/`・`.idea/` と AI-DLC の導入物は開いていません。テスト・ビルド・プログラムは動かしていません。

## Scope of Analysis

```yaml
scope_version: 1
kind: full
intent: real-app-trial
fingerprint: 8e8d92db035785b9dce78ec8b2673ecd7ed7e79f
analyzed:
  paths:
    - ./
  components:
    - cli
    - core
    - scan
    - input
    - measure
    - graph
    - reach
    - allocation
    - output
    - types
    - test
shallow:
  paths:
    - test/fixtures/react-app/
```
