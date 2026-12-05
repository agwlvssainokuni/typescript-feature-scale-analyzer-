# 業務の規則（Rules）

```yaml
rules:
  # BR1: 出どころの種類と、外部として数え直す
  - id: BR1.1
    statement: 宣言から出どころの種類を決める
    category: calculation
    applies_to: 値の流れで参照に当たった記号の宣言の集合
    trigger: 値の式が記号（識別子・プロパティのアクセス・取り込み）を指すとき
    logic: |
      別名（import）は実体の記号にたどってから見る。
      IF 宣言が 1 つもない THEN 不明。
      IF 宣言のうち 1 つでもソース（計測の対象の、.d.ts でないファイル）にある THEN ソースの宣言だけを今までどおりたどり、外の宣言は見ない（Q3）。
      ELSE IF 宣言のうち 1 つでも除外したファイルにある THEN 外部（EXCLUDED_FILE）。
      ELSE 外部（EXTERNAL_VALUE）。外の値のプロパティ（`window.alert`、外部のオブジェクトのメソッド）も同じ。
    violation: なし（分類だけ）
    source: FR1.1, FR1.2
  - id: BR1.2
    statement: 呼び出しの結果の出どころを決める
    category: calculation
    applies_to: 値の式が関数の呼び出しのとき
    trigger: 値の流れのたどりの中
    logic: |
      既知の包み（useCallback・memo・forwardRef）は今までどおり最初の引数を見る。
      呼び出し先がソースの関数 THEN 今までどおり戻り値の受け口をたどる。
      呼び出し先の記号の宣言を BR1.1 で分類し、外部（EXTERNAL_VALUE か EXCLUDED_FILE）なら、戻り値は外部（EXTERNAL_CALL_RESULT か EXCLUDED_FILE）。
      呼び出し先の型が any、または宣言がない THEN 不明。
    violation: なし
    source: FR1.2
  - id: BR1.3
    statement: 配列の分割代入の要素を受け口にする
    category: calculation
    applies_to: 変数の宣言の配列の分割代入（`const [a, b] = e`）と、その入れ子
    trigger: 索引を作るとき
    logic: |
      要素ごとに受け口を作り、分割される値 e と位置の列を持たせる。要素の出どころは、e の出どころを次のように受け継ぐ。
      - e が外部（BR1.1・BR1.2）なら、要素も外部。例：`const [x, setX] = useState()` の setX、`const [a] = useExternal()`。
      - e がソースの関数の呼び出しなら、その関数の return の値をたどり、配列のリテラルならその位置の要素の式を値として見る。配列のリテラルでなければ不明。
      - e が配列のリテラルなら、その位置の要素の式を値として見る。
      - そのほか（any・識別子の先が分からないもの）は不明。
      飛ばした要素（`[, setX]`）は位置で対応させる。既定値（`[x = f]`）は出どころの 1 つに加える。残余要素（`...rest`）は不明。
    violation: なし
    source: FR1.3
  - id: BR1.4
    statement: オブジェクトの分割代入の要素
    category: calculation
    applies_to: オブジェクトの分割代入（`const { navigate: go } = e`）と、その入れ子
    trigger: 値の流れのたどりの中
    logic: |
      既存の、型のメンバーの宣言を受け口にする扱いをそのまま使う。メンバーの宣言を BR1.1 で分類し、すべて外部なら外部。
      別名は元のプロパティ名で対応させる。入れ子は内側までたどる。既定値は出どころの 1 つに加える。残余要素は不明。
      e が外部の呼び出しの結果で、メンバーの宣言が見つからないときは外部とする（`const { t } = useTranslation()` の t）。
    violation: なし
    source: FR1.2, FR1.3
  - id: BR1.5
    statement: 外部と不明を分けて持ち運ぶ
    category: constraint
    applies_to: 値の流れのたどりの結果（FlowResult）
    trigger: たどりの中と、受け口ごとの結果の使い回し
    logic: "外部の出どころは external に、本当に不明な出どころは unknown に記録する。外部を unknown に入れない。受け口ごとの使い回しの中身にも external を含める。上限（経由 5 段・戻り値 3 段・候補 50 件）と、上限に当たった結果を使い回さない約束は変えない"
    violation: なし
    source: FR1.1
  - id: BR1.6
    statement: 広げた結果の判定
    category: policy
    applies_to: 実装へ広げる対象の呼び出し
    trigger: 候補を集め終えたとき
    logic: "下の「出どころの組み合わせと結果」の表で決める"
    violation: 未解決として記録する
    source: FR1.4
  - id: BR1.7
    statement: 数え直しは置き換えだけ
    category: constraint
    applies_to: 外部の呼び出しの件数と未解決の件数
    trigger: 呼び出しを記録するとき
    logic: "前の版で NO_VALUE_FLOW か PARTIAL_FLOW だった呼び出しのうち、この作業で外部になるものは、未解決の 1 件を外部の 1 件に置き換えるだけとする。辺は作り直さない。ほかの呼び出しの外部の数え方（外部の候補の数を足す今の数え方）は変えない"
    violation: 内部エラー
    source: FR1.5

  # BR2: 未解決の全件のファイル
  - id: BR2.1
    statement: 未解決に列を持たせる
    category: calculation
    applies_to: 未解決の呼び出し
    trigger: 未解決を記録するとき
    logic: "呼び出しの式の始まりの列（1 から数える）を持たせる。呼び出し箇所の列と同じ数え方にする"
    violation: なし
    source: FR2.1
  - id: BR2.2
    statement: result/unresolved.json を書く
    category: policy
    applies_to: 実行のディレクトリ
    trigger: 出力のとき
    logic: |
      未解決の全件を、JSON の配列で書く。
      項目の順は reason・path・line・column・caller・expression。
      並べ方は path・line・column・expression・reason・caller の全順序。
      インデントは 2 つの空白、末尾に改行を付ける。文字列は JSON の標準のエスケープにする。式は report.md と同じく 120 字で切る。
      0 件でも `[]` を書く。実行のディレクトリは実行ごとに新しく作るので、前の実行のファイルは残らない。
    violation: 書けなければ内部の誤り（終了コード 2）。reconciliation.json は書かない
    source: FR2.1, FR2.2, NFR1
  - id: BR2.3
    statement: 書く順
    category: constraint
    applies_to: result/ の下のファイル
    trigger: 出力のとき
    logic: "report.md と unresolved.json を書いてから、最後に reconciliation.json を書く。reconciliation.json があれば unresolved.json もある"
    violation: 内部の誤り
    source: FR2.4
  - id: BR2.4
    statement: report.md の一覧は 50 件のまま
    category: policy
    applies_to: report.md の要確認の節
    trigger: 出力のとき
    logic: "理由ごとに 50 件で打ち切る。打ち切ったときは「ほかに N 件あります（全件は result/unresolved.json）」と書く。並べ方は unresolved.json と同じ順に合わせる"
    violation: なし
    source: FR2.3

  # BR3: 前後の比べ
  - id: BR3.1
    statement: 前の版の取り出しと除外
    category: policy
    applies_to: 比べのスクリプト（samples/mastersmith2/compare.ts）
    trigger: 比べを動かすとき
    logic: "前の版は、コード生成を始める前のコミットを git worktree で .fsa-baseline/ に取り出し直す。コミットのハッシュは引数で受け、結果に書く。両方の版に、同じ 7 つの除外を走査の段階で渡す"
    violation: 前の版が見つからなければ、使い方を示して終了コード 1
    source: FR3.1, FR3.2
  - id: BR3.2
    statement: 合否
    category: policy
    applies_to: 比べの結果
    trigger: 比べの後
    logic: |
      次の 5 つをすべて満たせば合格とする。満たさないものがあれば、どれかを結果に書き、依頼者が判断する。
      1. NO_VALUE_FLOW の件数が、前の版より少ない。
      2. 辺の集合（呼び出し元と呼び出し先の単位の組）が一致する。
      3. src の code の未到達と、機能ごとの規模（code）が、分数として完全に一致する。
      4. 未解決の件数と外部の呼び出しの件数の和が一致する。
      5. 後の版の result/unresolved.json の件数が、report.md の未解決の合計と一致する。
    violation: 結果に記録
    source: FR3.3
  - id: BR3.3
    statement: 結果の書き方
    category: policy
    applies_to: samples/mastersmith2/ の比べの結果
    trigger: 比べの後
    logic: "新しいファイルに書く。前回までの結果のファイルは変えない。手元の絶対パスは置き換える。mastersmith2 には書かない"
    violation: なし
    source: FR3.4, NFR3
  - id: BR3.4
    statement: 性能の基準
    category: constraint
    applies_to: mastersmith2 の解析
    trigger: Build and Test
    logic: "合否は 600 秒以内で決める。前の版の 2 倍は参考の値とし、超えたら原因を記録して依頼者が判断する"
    violation: 記録
    source: NFR2
```

## 出どころの組み合わせと結果（BR1.6）

| ソースの候補 | 外部の出どころ | 不明な出どころ | 辺 | 未解決の理由 | 外部の呼び出しの件数 |
|---|---|---|---|---|---|
| あり | あり・なし | なし | 候補の単位へ | なし | 今までどおり（外部の候補の数）。外部の出どころがあり、外部の候補がなければ 1 件 |
| なし | あり | なし | なし | なし | 1 件 |
| あり | あり・なし | あり | 候補の単位へ | `PARTIAL_FLOW` | 今までどおり |
| なし | あり・なし | あり | なし | `NO_VALUE_FLOW` | なし |
| なし | なし | なし（流れ込みがない） | なし | `NO_VALUE_FLOW` | なし |
| 上限に当たった | — | — | 今までの辺だけ | `FLOW_LIMIT` | なし |

表の 1 行目の「外部の候補がなければ 1 件」は、この作業で `PARTIAL_FLOW` から外れる呼び出しです。未解決の 1 件を外部の 1 件に置き換えるので、和は変わりません（BR1.7）。

## まとめ

| 群 | 規則 | 要求 |
|---|---|---|
| BR1 出どころの種類 | 宣言の分類（Q3）、呼び出しの結果、配列とオブジェクトの分割代入（Q1）、外部と不明を分ける、判定、置き換えだけ | FR1.1〜FR1.5 |
| BR2 全件のファイル | 列、書き方（Q2）、書く順、report.md は 50 件 | FR2.1〜FR2.4、NFR1 |
| BR3 比べ | 前の版と除外、5 つの合否、結果の書き方、性能の基準 | FR3.1〜FR3.4、NFR2、NFR3 |
