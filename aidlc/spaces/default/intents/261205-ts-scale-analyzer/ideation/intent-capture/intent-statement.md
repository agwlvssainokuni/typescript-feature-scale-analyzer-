# 意図の文書（Intent Statement）

## 解く問題（Problem Statement）

- 先行する Java 版のツール（Feature Scale Analyzer、fsa）の後継として、TypeScript のプログラムの規模を計測するツールを作る。[desc]
- ツールの目的は Java 版と同じとする。機能ごとの実際のコード規模（code・comment・blank の行数）を、根拠を説明できる形で数える。そのうえで、総量の整合・説明可能性・再現性の 3 つの性質を、TypeScript のプログラムに対して守る。[Q1]

## 対象とする利用の場面（Target Customer）

- 計測の対象は TypeScript のソース（`.ts`・`.tsx`）だけとする。JavaScript と Java のソースは対象にしない。[Q2]
- 主に想定する解析対象のアプリは、ブラウザ側の React のアプリとする。[Q3] [Q6]

## 成功の基準（Success Metrics）

この PoC は、次の 3 つがすべて成り立てば成功とする。[Q4]

| 基準 | 合格の条件 | Source |
|---|---|---|
| 端から端まで動く | 小さなフィクスチャに対して、①規模計測 → ②到達解析 → ③按分と合算 → `report.md` の出力が最後まで動く | [Q4] |
| 総量の整合 | 同じ実行で、総量の整合（各機能の合計 ＋ 枠の合計 ＝ 全体総量）が OK になる | [Q4] |
| 結果を確かめられる | `report.md` が出力され、その中で総量の整合の判定が OK と示される | [Q4] |

## きっかけ（Initiative Trigger）

- 既にある Java 版のツールの後継として、TypeScript 版を開発したいという要求である。[desc]

## 範囲の初期の見立て（Initial Scope Signal）

- 作業の進め方（workflow-selected）：`poc`。[scope]
- ツール全体として最終的に外すものはなく、最終的には Java 版と同じ範囲をめざす。[Q5]
- この作業で作るのは、端から端までの一本（成功の基準を満たす最小の形）までとする。全範囲は、PoC の結果を見てから別の作業で作る。[Q7]

## Assumptions & Open Questions

- [assumption] 利用者と関係者は、Java 版の設計書（1.4 利用者と関係者）と同じとみなす。開発者本人が依頼者として範囲と優先度を決め、社内のチームのメンバー・PM・マネージャが結果を読み、上長・PMO・顧客は開発者や PM を通して根拠を受け取る。
- [assumption] Java 版の設計書（`java-feature-scale-analyzer/docs/spec/ja/` の 0〜20 章）を TypeScript 版の要求の出発点とし、Java に固有の規則（シグネチャの形、Maven・Gradle のモジュール、Spring の印、JavaParser など）は後の段階で TypeScript と React に合わせて読み替える。
- [assumption] React のアプリで何を「機能の起点」とするか（ルート、画面のコンポーネント、イベントの受け口など）は、まだ決まっていない。要求分析で決める。
