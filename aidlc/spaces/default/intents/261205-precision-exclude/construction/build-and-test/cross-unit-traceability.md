# 要求の網羅（Cross-Unit Traceability）

`aidlc engine sensor-traceability --stage build-and-test` の結果から作りました。

**判定：合格**（網羅していない要求は 0 件です。手渡しも 0 件です）

| ID | 網羅 | 担当の段階 | 対象のファイル |
|---|---|---|---|
| FR1.1 | 済み | code-generation | src/graph/callGraph.ts |
| FR1.2 | 済み | code-generation | src/graph/flowIndex.ts |
| FR1.3 | 済み | code-generation | src/graph/callGraph.ts |
| FR1.4 | 済み | code-generation | src/graph/callGraph.ts |
| FR1.5 | 済み | code-generation | src/graph/callGraph.ts |
| FR1.6 | 済み | code-generation | src/graph/flowIndex.ts |
| FR2.1 | 済み | code-generation | src/scan/exclude.ts |
| FR2.2 | 済み | code-generation | src/scan/exclude.ts |
| FR2.3 | 済み | code-generation | src/scan/project.ts |
| FR2.4 | 済み | code-generation | src/output/reportMarkdown.ts |
| FR3.1 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.2 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.3 | 済み | code-generation | samples/mastersmith2/compare.ts |
| FR3.4 | 済み | code-generation | samples/mastersmith2/compare.ts |
| NFR1 | 済み | code-generation | src/graph/callGraph.ts |
| NFR2 | 済み | code-generation | src/graph/flowIndex.ts |
| NFR3 | 済み | code-generation | samples/mastersmith2/compare.ts |
| NFR4 | 済み | code-generation | package.json |
| NFR5 | 済み | code-generation | src/scan/project.ts |

NFR2 は、コード生成の段階では「Build and Test で測る」として残していました。この段階で mastersmith2 の経過時間（4.2〜4.6 秒）を測り、目標に収まったので、コード生成の対応表を「済み」に直しました。
