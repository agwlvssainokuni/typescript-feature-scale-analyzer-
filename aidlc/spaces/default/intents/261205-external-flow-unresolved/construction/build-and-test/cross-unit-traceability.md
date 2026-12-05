# 要求の網羅（Cross-Unit Traceability）

`aidlc engine sensor-traceability --stage build-and-test` の結果から作りました。

**判定：合格**（網羅していない要求は 0 件。ほかの単位に手渡した要求も 0 件）

| ID | 網羅 | 担当の段階 | 対象のファイル |
|---|---|---|---|
| FR1.1 | 済み | code-generation | src/graph/flowIndex.ts |
| FR1.2 | 済み | code-generation | src/graph/flowIndex.ts |
| FR1.3 | 済み | code-generation | src/graph/flowIndex.ts |
| FR1.4 | 済み | code-generation | src/graph/callGraph.ts |
| FR1.5 | 済み | code-generation | test/flow.test.ts |
| FR2.1 | 済み | code-generation | src/output/unresolvedJson.ts |
| FR2.2 | 済み | code-generation | src/output/unresolvedJson.ts |
| FR2.3 | 済み | code-generation | src/output/reportMarkdown.ts |
| FR2.4 | 済み | code-generation | src/cli.ts |
| FR3.1 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.2 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.3 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.4 | 済み | code-generation | samples/mastersmith2/compare.ts |
| NFR1 | 済み | code-generation | src/graph/callGraph.ts |
| NFR2 | 済み | code-generation | samples/mastersmith2/compare.ts |
| NFR3 | 済み | code-generation | samples/mastersmith2/compare.ts |
| NFR4 | 済み | code-generation | test/flow.test.ts |
| NFR5 | 済み | code-generation | test/e2e.test.ts |
