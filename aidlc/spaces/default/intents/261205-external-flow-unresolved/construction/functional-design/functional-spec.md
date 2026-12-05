# 振る舞いの仕様（Functional Spec）

エンティティは `entities.md`、規則は `rules.md` を正とします。ここでは処理の順を定めます。

## 1. 解析の流れ（変更のあるところ）

1. 索引を作るとき、配列の分割代入の要素を受け口として足し、流れ込む値をいちばん外側の初期値の式とする（BR1.3）。
2. 呼び出しのグラフを作るとき、広げる対象の呼び出しごとに値の流れをたどる（前回の BR1.2 の幅優先）。値を見るところで、出どころを次のように分ける（BR1.1・BR1.2・BR1.4・BR1.5）。
   - ソースの関数・メソッド・アロー関数 → 候補
   - 外部の関数の呼び出しの結果、外部の値、除外したファイルのもの → `external`
   - `any`・リテラル・残余要素・宣言のない記号・失敗 → `unknown`
3. 候補を単位に結び付け、出どころの組み合わせの表で結果を決める。外部の件数は「base ＋（外部の印があって未解決にならなければ 1）」（BR1.6・BR1.7）。
4. 未解決には、呼び出し箇所と同じ位置・同じ数え方で列を持たせ、並べ方を path・line・column・expression・reason・caller にする（BR2.1）。
5. 出力の順（BR2.3・BR2.4・BR2.2）。
   1. `report.md` を書く。理由ごとに 50 件まで載せ、打ち切ったら全件のファイルの場所を書き添える。
   2. `result/unresolved.json` を書く。
   3. 最後に `result/reconciliation.json` を書く。

## 2. 値を見るところ（BR1.1〜BR1.4）

```text
値を見る(v):
  v が関数の式・アロー関数・クラスの式            → 候補
  v が既知の包みの呼び出し                         → 最初の引数で 値を見る
  v が呼び出し f(...):
      f がソースの関数                             → 戻り値の受け口へ（今までどおり）
      f の宣言がすべて外か除外したファイル（BR1.1）→ external
      そのほか                                     → unknown
  v が識別子・プロパティのアクセス:
      型が any                                     → unknown
      宣言がない                                   → unknown
      各宣言について:
        ソースの宣言                               → 今までどおりたどる（本体のある実装は候補）
        除外したファイルの本体のある実装           → 候補（今までどおり。単位にならないので外部の候補）
        そのほかの外の宣言                         → external（今までの unknown に代える）
  v が条件の式                                     → 両方の枝で 値を見る
  v が配列の分割代入の要素（受け口）               → いちばん外側の初期値の式が external なら external、そうでなければ unknown（候補へはたどらない）
  そのほか（リテラル・残余要素など）               → unknown
```

- 外部の出どころはそこで止まり、先へはたどらない。
- `external` と `unknown` は別々に持ち、受け口ごとの使い回しにも両方を入れる（BR1.5）。

## 3. 前後の比べの流れ（BR3）

1. `git worktree add .fsa-baseline <前の版のコミット>` で取り出し直す（今ある `.fsa-baseline/` は片付けてから）。前の版のコミットのハッシュは、取り出した worktree の HEAD から読む。
2. `node samples/mastersmith2/compare.ts <対象ルート> <定義>` を実行する。
   - 両方の版に、同じ除外を `scanProject` に渡して動かす。
   - 次の数を、両方の版について同じ定義で数える：未解決の理由ごとの件数、外部の呼び出しの件数、未解決と外部の和、辺の集合、`src` の未到達、機能ごとの規模。
   - 後の版の CLI（`fsa analyze`）を同じ除外で、出力先を `fsa-out/` の下にして動かし、できた `result/unresolved.json` の件数と `report.md` の未解決の合計を読み比べる。
3. 5 つの合否を判定し、結果に書く（BR3.2）。
4. 結果を `samples/mastersmith2/` の新しいファイルに書く（BR3.3）。

## 4. エンティティの関係（`entities.md` から）

```mermaid
erDiagram
  FlowIndex ||--o{ ArrayElementSlot : indexes
  ArrayElementSlot ||--|| FlowValue : flows_from
  FlowValue }o--|| FlowResult : evaluated_into
  UnresolvedCall ||--|| UnresolvedFileEntry : written_as
```

<!-- Text fallback: 索引は配列の分割代入の要素の受け口を 0 個以上持つ。受け口には、分割される値の式が 1 つ流れ込む値として入る。流れ込む値は、たどりの結果（候補・external・unknown）に評価される。未解決の 1 件は、全件のファイルの 1 件として書かれる。OriginKind は説明とテストの名前のためだけで、図には入れない。 -->

## 5. 規則のまとめ（`rules.md` から）

| 群 | 内容 |
|---|---|
| BR1.1〜BR1.7 | 宣言の分類（1 つでもソースならソース、すべて外なら外部、宣言なしは不明）、呼び出しの結果、配列とオブジェクトの分割代入、外部と不明を分けて持つ、出どころの組み合わせの表、数え直しは置き換えだけ |
| BR2.1〜BR2.4 | 未解決の列、`result/unresolved.json` の書き方、`reconciliation.json` を最後に書く、`report.md` は 50 件のまま場所を書き添える |
| BR3.1〜BR3.4 | 前の版の取り出しと除外、5 つの合否、結果の書き方、性能は 600 秒で合否 |
