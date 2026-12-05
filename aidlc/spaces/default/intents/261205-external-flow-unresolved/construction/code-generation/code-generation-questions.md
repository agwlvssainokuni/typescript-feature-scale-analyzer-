# Code Generation Plan Approval

AI-DLC writes this file when it asks you to approve the plan. To answer here
instead of in chat, write your answer after `[Answer]:` and tell me in chat when you are done.

## Plan Approval

Approve the code plan?

- Builds: 外部から来た値の呼び出しを外部として数え直す処理、未解決の全件の `result/unresolved.json`、前後の比べのスクリプトの手直し
- Touches: `src/graph/flowIndex.ts`、`src/graph/callGraph.ts`、`src/output/`（新規 `unresolvedJson.ts`、`reportMarkdown.ts`）、`src/cli.ts`、`test/`（フィクスチャ `test/fixtures/flow-app/` の足し）、`samples/mastersmith2...
- Tests: 新しいテストは 2 ファイルで 16 件（外部の出どころと数え直し 10、全件のファイルと report 6）。既存のテストのうち、並びと件数の期待が変わるものを理由のコメントつきで直す
- 前提：
- 方法論は test-after（層ごとに実装してからテスト）、テストの量は Standard。

Full plan: aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/code-generation/code-generation-plan.md
Test instructions: aidlc/spaces/default/intents/261205-external-flow-unresolved/construction/code-generation/unit-test-instructions.md

[Approval Fingerprint]: sha256:v3:aaff9d3307128064bb3eff9566154ede916e846b1701d6c7c0b160489e6d4ac6
[Planned Source]: fa5d5be231493f92658d8d656d32cad2101cbb9596e2003f7807f0aa758e47ee

- A. Approve Plan
- B. Request Changes
- C. I'll edit the files

[Answer]: A. Approve Plan
