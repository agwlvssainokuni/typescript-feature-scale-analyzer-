# 業務の概要

## 目的

`fsa`（feature scale analyzer）は、React＋TypeScript のフロントエンドのプログラムについて、**機能ごとのコード規模**（code・comment・blank の物理行数）を数える CLI の PoC です（`package.json` の `description`）。利用者が「機能」と「その起点となる画面のルートのパス」または「起点の関数のシグネチャ（`units`）」を YAML で定義すると、起点の部品・関数から呼び出しをたどり、到達した関数の行を機能に割り当てます。

## 主な機能

| 機能 | 内容 | 主な場所 |
|---|---|---|
| 入力の確かめ | 引数・エントリポイント定義の YAML・対象ルートの `tsconfig.json` を確かめ、誤りを止めずに集めて示す | `src/cli.ts`、`src/input/`、`src/scan/` |
| ① 規模計測 | ファイルの物理行を code・comment・blank に分け、行を「単位」（関数）・単位の外・未帰属に振り分ける | `src/measure/` |
| ② 到達解析 | React Router のルート定義と `units` のシグネチャから起点を決め、型チェッカーで作った呼び出しのグラフを幅優先でたどる | `src/graph/`、`src/reach/` |
| ③ 按分と出力 | `EQUAL_REACH` 方式で行を機能と 3 つの枠に正確な分数で配り、総量の整合を確かめて `report.md` と `reconciliation.json` を書く | `src/allocation/`、`src/output/` |

## 業務の言葉

- **機能（feature）**：`featureId` と、1 つ以上のルートのパスまたは起点の関数のシグネチャ（`units`）で定義する、利用者から見たまとまり。
- **未解決の呼び出し**：呼び出し先の単位が決まらなかった呼び出し。理由は `RECEIVER_UNKNOWN`・`AMBIGUOUS`・`NO_IMPLEMENTATION`・`DYNAMIC`・`RESOLVER_ERROR`。`NO_IMPLEMENTATION` は、インターフェースのメソッドや関数の型のプロパティのように本体のない宣言を指す呼び出し。
- **単位（unit）**：行の持ち主で、到達と按分の単位になる関数。シグネチャは `<相対パス>#<名前>`。
- **枠（bucket）**：機能に割り当てられない行の行き先。`UNREACHED`（未到達）・`UNATTRIBUTED`（未帰属）・`UNPARSED`（解析不可）。
- **総量の整合（reconciliation）**：各機能の合計＋3 つの枠＝全体総量が、正確な分数で成り立つか。成り立たなければ終了コード 2。

## この意図との関係

前の意図（real-app-trial）は、この PoC を実際の React アプリ mastersmith2 の frontend（このリポジトリの外）で試し、関数を起点にする入力 `units` を足しました。結果は `samples/mastersmith2/results.md` にあります。

この意図（precision-exclude）は、その結果で優先度が高かった 2 つを扱います。

- **解析の精度**：インターフェース・関数の型・props・ref を通した呼び出しを、ソースの実装の単位へ広げる。今は本体のない宣言で止まり `NO_IMPLEMENTATION` になる（mastersmith2 で未解決 138 件のうち 135 件、`src` で 100 件）。
- **対象の範囲**：`--exclude` の glob で計測の対象からファイルを除く。今は e2e・設定・`src` の中のテスト用の部品も対象に入り、未到達の割合を押し上げている（全体の code の 48.5%、`src` だけなら 31.7%）。

改善の前後で、mastersmith2 の `src` の未到達の割合と `NO_IMPLEMENTATION` の件数を比べます。コードから読み取れる現状と注意は [architecture.md](architecture.md) の「設計の判断」と [code-quality-assessment.md](code-quality-assessment.md) の「精度と対象の範囲」にまとめます。
