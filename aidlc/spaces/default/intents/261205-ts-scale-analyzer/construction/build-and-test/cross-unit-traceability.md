# 要求の網羅の確かめ（Cross-Unit Traceability）

`aidlc engine sensor-traceability --stage build-and-test` の結果から作った。この作業は Unit に分けていないので、すべて Code Generation の 1 回の実装で作られている。

**判定：pass**（網羅されていない ID は 0 件、別の Unit に渡したまま作られていない ID もない）。

| ID | 網羅 | 段階 | 実装のファイル |
|---|---|---|---|
| FR1.1 | 済み | code-generation | `src/cli.ts` |
| FR1.2 | 済み | code-generation | `src/input/entrypoints.ts` |
| FR1.3 | 済み | code-generation | `src/input/entrypoints.ts` |
| FR2.1 | 済み | code-generation | `src/scan/project.ts` |
| FR2.2 | 済み | code-generation | `src/scan/project.ts` |
| FR3.1 | 済み | code-generation | `src/measure/lines.ts` |
| FR3.2 | 済み | code-generation | `src/measure/lines.ts` |
| FR3.3 | 済み | code-generation | `src/measure/units.ts` |
| FR3.4 | 済み | code-generation | `src/measure/units.ts` |
| FR3.5 | 済み | code-generation | `src/measure/units.ts` |
| FR3.6 | 済み | code-generation | `src/measure/units.ts` |
| FR3.7 | 済み | code-generation | `src/measure/units.ts` |
| FR4.1 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR4.2 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR4.3 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR4.4 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR4.5 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR4.6 | 済み | code-generation | `src/graph/callGraph.ts` |
| FR5.1 | 済み | code-generation | `src/graph/routes.ts` |
| FR5.2 | 済み | code-generation | `src/reach/reach.ts` |
| FR5.3 | 済み | code-generation | `src/reach/reach.ts` |
| FR5.4 | 済み | code-generation | `src/reach/reach.ts` |
| FR5.5 | 済み | code-generation | `src/reach/reach.ts` |
| FR6.1 | 済み | code-generation | `src/allocation/allocate.ts` |
| FR6.2 | 済み | code-generation | `src/allocation/allocate.ts` |
| FR6.3 | 済み | code-generation | `src/core/fraction.ts` |
| FR6.4 | 済み | code-generation | `src/allocation/allocate.ts` |
| FR6.5 | 済み | code-generation | `src/core/display.ts` |
| FR7.1 | 済み | code-generation | `src/output/runDirectory.ts` |
| FR7.2 | 済み | code-generation | `src/output/reconciliation.ts` |
| FR7.3 | 済み | code-generation | `src/output/reportMarkdown.ts` |
| FR7.4 | 済み | code-generation | `src/cli.ts` |
| FR7.5 | 済み | code-generation | `src/cli.ts` |
| NFR1 | 済み | code-generation | `src/cli.ts` |
| NFR2 | 済み | code-generation | `src/output/reportMarkdown.ts` |
| NFR3 | 済み | code-generation | `src/output/runDirectory.ts` |
| NFR4 | 済み | code-generation | `src/graph/callGraph.ts` |
| NFR5 | 済み | code-generation | `src/output/reconciliation.ts` |
| NFR6 | 済み | code-generation | `src/core/display.ts` |
| NFR7 | 済み | code-generation | `test/e2e.test.ts` |

網羅されていない要素：なし。
