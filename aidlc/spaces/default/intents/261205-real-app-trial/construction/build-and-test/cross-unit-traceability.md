# 要求の網羅の確かめ（Cross-Unit Traceability）

`aidlc engine sensor-traceability --stage build-and-test` の結果から作った。この作業は Unit に分けていないので、すべて Code Generation の 1 回の実装で作られている。

**判定：pass**（網羅されていない ID は 0 件、別の Unit に渡したまま作られていない ID もない）。

| ID | 網羅 | 段階 | 対象のファイル |
|---|---|---|---|
| FR1.1 | 済み | code-generation | `src/input/entrypoints.ts` |
| FR1.2 | 済み | code-generation | `src/reach/reach.ts` |
| FR1.3 | 済み | code-generation | `test/input.test.ts` |
| FR2.1 | 済み | code-generation | `samples/mastersmith2/entrypoints.yaml` |
| FR2.2 | 済み | code-generation | `samples/mastersmith2/results.md` |
| FR2.3 | 済み | code-generation | `samples/mastersmith2/results.md` |
| FR2.4 | N/A | code-generation | 止まった箇所も要求に反する結果もなく、直す候補がなかった |
| FR3.1 | 済み | code-generation | `samples/mastersmith2/results.md` |
| FR3.2 | 済み | code-generation | `samples/mastersmith2/count-lines.ts` |
| FR3.3 | 済み | code-generation | `samples/mastersmith2/results.md` |
| FR4.1 | 済み | code-generation | `samples/mastersmith2/results.md` |
| NFR1 | 済み | code-generation | `samples/mastersmith2/results.md` |
| NFR2 | 済み | code-generation | `src/graph/callGraph.ts` |
| NFR3 | 済み | code-generation | `test/reach.test.ts` |
| NFR4 | 済み | code-generation | `samples/mastersmith2/results.md` |

網羅されていない要素：なし。
