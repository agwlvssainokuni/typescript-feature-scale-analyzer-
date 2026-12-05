# 業務の概要

## 目的

`fsa`（feature scale analyzer）は、React＋TypeScript のフロントエンドのプログラムについて、**機能ごとのコード規模**（code・comment・blank の物理行数）を数える CLI の PoC です（`package.json` の `description`）。利用者が「機能」と「その起点となる画面のルートのパス」を YAML で定義すると、ルートの `element` の部品から呼び出しをたどり、到達した関数の行を機能に割り当てます。

## 主な機能

| 機能 | 内容 | 主な場所 |
|---|---|---|
| 入力の確かめ | 引数・エントリポイント定義の YAML・対象ルートの `tsconfig.json` を確かめ、誤りを止めずに集めて示す | `src/cli.ts`、`src/input/`、`src/scan/` |
| ① 規模計測 | ファイルの物理行を code・comment・blank に分け、行を「単位」（関数）・単位の外・未帰属に振り分ける | `src/measure/` |
| ② 到達解析 | React Router のルート定義から起点を決め、型チェッカーで作った呼び出しのグラフを幅優先でたどる | `src/graph/`、`src/reach/` |
| ③ 按分と出力 | `EQUAL_REACH` 方式で行を機能と 3 つの枠に正確な分数で配り、総量の整合を確かめて `report.md` と `reconciliation.json` を書く | `src/allocation/`、`src/output/` |

## 業務の言葉

- **機能（feature）**：`featureId` と 1 つ以上のルートのパスで定義する、利用者から見たまとまり。
- **単位（unit）**：行の持ち主で、到達と按分の単位になる関数。シグネチャは `<相対パス>#<名前>`。
- **枠（bucket）**：機能に割り当てられない行の行き先。`UNREACHED`（未到達）・`UNATTRIBUTED`（未帰属）・`UNPARSED`（解析不可）。
- **総量の整合（reconciliation）**：各機能の合計＋3 つの枠＝全体総量が、正確な分数で成り立つか。成り立たなければ終了コード 2。

## この意図との関係

この意図（real-app-trial）は、この PoC を実際の React アプリ（このリポジトリの外）で試すことです。実アプリで結果を左右する前提（`tsconfig.json` の形、ルートの書き方、単位として認識する関数の形）は [architecture.md](architecture.md) の「設計の判断」と [code-quality-assessment.md](code-quality-assessment.md) の「実アプリで試すときの危険」にまとめます。
