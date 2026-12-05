# 業務の概要

## 目的

`fsa`（feature scale analyzer）は、React＋TypeScript のフロントエンドのプログラムについて、**機能ごとのコード規模**（code・comment・blank の物理行数）を数える CLI の PoC です（`package.json` の `description`）。

利用者は、次の 2 つを YAML で定義します。

- 「機能」
- 機能の起点。画面のルートのパス、または起点の関数のシグネチャ（`units`）

ツールは、起点の部品・関数から呼び出しをたどり、到達した関数の行を機能に割り当てます。

## 主な機能

| 機能 | 内容 | 主な場所 |
|---|---|---|
| 入力の確かめ | 引数・エントリポイント定義の YAML・対象ルートの `tsconfig.json` を確かめる。`--exclude` の glob も確かめる。誤りは止めずに集めて示す | `src/cli.ts`、`src/input/`、`src/scan/` |
| ① 規模計測 | ファイルの物理行を code・comment・blank に分ける。行を「単位」（関数）・単位の外・未帰属に振り分ける | `src/measure/` |
| ② 到達解析 | React Router のルート定義と `units` のシグネチャから起点を決める。型チェッカーと値の流れの索引で作った呼び出しのグラフを、幅優先でたどる | `src/graph/`、`src/reach/` |
| ③ 按分と出力 | `EQUAL_REACH` 方式で、行を機能と 3 つの枠に正確な分数で配る。総量の整合を確かめ、`report.md` と `result/reconciliation.json` を書く | `src/allocation/`、`src/output/` |

## 業務の言葉

- **機能（feature）**：利用者から見たまとまり。`featureId` と、1 つ以上のルートのパスまたは起点の関数のシグネチャ（`units`）で定義する。
- **単位（unit）**：行の持ち主で、到達と按分の単位になる関数。シグネチャは `<相対パス>#<名前>`。
- **未解決の呼び出し**：呼び出し先の単位が決まらなかった呼び出し。理由は 8 つある。
  - 今までの理由：`RECEIVER_UNKNOWN`・`AMBIGUOUS`・`NO_IMPLEMENTATION`・`DYNAMIC`・`RESOLVER_ERROR`
  - 実装へ広げることで加わった理由：`NO_VALUE_FLOW`・`PARTIAL_FLOW`・`FLOW_LIMIT`
- **実装へ広げる**：呼び出し先が値の持ち手のときに、ソースの中で実際に流れ込む関数とその子のクラスの実装を候補にして、辺を作ること。値の持ち手には、インターフェース・型のメンバー、引数、分割代入の要素、変数、クラスのプロパティ、abstract のメソッドなどがある。
- **外部の呼び出し**：対象のファイルの外の宣言や、単位でないものへの呼び出し。件数（`externalCallCount`）だけを数え、到達にも未解決にも使わない。
- **除外（`--exclude`）**：glob に当たったファイルを、計測・到達・按分・全体総量から外す。型の解決にだけ使う。
- **枠（bucket）**：機能に割り当てられない行の行き先。`UNREACHED`（未到達）・`UNATTRIBUTED`（未帰属）・`UNPARSED`（解析不可）の 3 つ。
- **総量の整合（reconciliation）**：「各機能の合計＋3 つの枠＝全体総量」が正確な分数で成り立つか。成り立たなければ終了コード 2。

## これまでの意図

- **real-app-trial**：実アプリ mastersmith2 の frontend で PoC を試した。関数を起点にする入力 `units` を足した。結果は `samples/mastersmith2/results.md`。
- **precision-exclude**：2 つを入れた。
  - 実装へ広げること（`src/graph/flowIndex.ts`）
  - `--exclude`（`src/scan/exclude.ts`）

  mastersmith2 の `src` の未到達の割合は 26.9% から 21.8% に下がった。一方で `NO_VALUE_FLOW` が 670 件現れた。結果は `samples/mastersmith2/results-precision-exclude.md`。

## この意図（external-flow-unresolved）との関係

前の意図の結果で、次の改善の候補として残った 2 つを扱います。

1. **外部の関数の戻り値**：値の出どころがすべて外部の関数の戻り値なら、`NO_VALUE_FLOW` にせず外部の呼び出しとして数える。例は `useState` の更新関数や `useNavigate` の `navigate`。mastersmith2 の `NO_VALUE_FLOW` の先頭 50 件のうち 35 件が `useState` の更新関数だった。
2. **未解決の全件**：未解決の呼び出しの全件を `result/` の下にファイルで出す。今の `report.md` は、理由ごとに 50 件までしか載せない。

効き目は、mastersmith2 で前後を比べて確かめます（`samples/mastersmith2/compare.ts`）。コードから読み取れる現状と注意は、次の 2 か所にまとめています。

- [architecture.md](architecture.md) の「実装へ広げる（値の流れ）」
- [code-quality-assessment.md](code-quality-assessment.md) の「外部の値の流れと未解決の全件（この意図）」
