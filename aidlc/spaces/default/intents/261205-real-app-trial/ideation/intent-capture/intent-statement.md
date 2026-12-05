# 意図の文書（Intent Statement）

## 解く問題（Problem Statement）

- TypeScript 版 fsa の PoC を、手元の実際の React のアプリで試し、未解決の呼び出し・到達・性能・止まるケースを確かめる。[desc]
- その結果を、全範囲の作業の優先度を決める材料にする。[desc]

## 対象（Target Customer）

- 試す対象は、mastersmith2 の `frontend`（https://github.com/agwlvssainokuni/mastersmith2/tree/develop/frontend、ローカルのクローンは `/Users/agawa/Documents/project/git/mastersmith2/frontend`）である。[desc]
- 機能の登録にあるすべての画面を、登録の `featureId` ごとに 1 機能として定義して試す。[Q2]

## 成功の基準（Success Metrics）

| 基準 | 合格の条件 | Source |
|---|---|---|
| 解析し切る | アプリの全体の解析が止まらずに終わる | [Q3] |
| 数字の記録 | 総量の整合、機能ごとの規模、未到達・未帰属・解析不可の枠、未解決の呼び出しの件数と理由ごとの内訳、解析の時間を数字で記録する | [Q3] |
| 閾値 | 合否の閾値は置かず、記録と分析を成果とする | [Q3] |

## きっかけ（Initiative Trigger）

- 前の作業の PoC はフィクスチャでしか確かめておらず、全範囲の作業の優先度を決める材料を、実際のアプリでの結果から得るため。[desc]

## Initial Scope Signal

- 作業の進め方（workflow-selected）：`poc`。[scope]
- このアプリの起点を与えるため、エントリポイント定義で、ルートのパスに加えて画面の関数のシグネチャも起点に書けるようにする。[Q1]
- 解析が止まる・明らかに要求に反するなど、試すことを妨げる問題だけをこの作業で直し、ほかは記録して全範囲の作業に回す。[Q4]

## Assumptions & Open Questions

None.
