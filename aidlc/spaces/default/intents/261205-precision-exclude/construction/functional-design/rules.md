# 業務の規則（Rules）

```yaml
rules:
  # BR1: 実装へ広げる対象と候補
  - id: BR1.1
    statement: 広げる対象の呼び出しを見分ける
    category: policy
    applies_to: 単位の中の呼び出しの式
    trigger: 型チェッカーが呼び出し先の宣言を求めたとき
    logic: "IF 宣言が本体のないもの（インターフェース・型のリテラルのメンバー、関数の型） THEN targetKind=BODYLESS_DECLARATION。IF 宣言が引数・分割代入の要素・変数・クラスのプロパティ THEN VALUE_HOLDER。IF 宣言が本体のあるクラスのメソッドで、ソースに上書きか implements がある THEN OVERRIDABLE_METHOD。それ以外は今までどおり"
    violation: なし（分類だけ）
    source: FR1.1
  - id: BR1.2
    statement: 値の流れで候補を集める
    category: calculation
    applies_to: BODYLESS_DECLARATION と VALUE_HOLDER の呼び出し
    trigger: BR1.1 で対象と分かったとき
    logic: "呼び出し先の記号へ値が流れ込む場所（代入・引数・JSX の属性・戻り値）をソースから集め、流れ込む値が関数・メソッド・アロー関数ならそれを候補にする。値が別の記号なら、その記号への流れ込みをさらにたどる（経由は 5 段、関数の戻り値は 3 段まで）。同じ記号に戻ったらその枝をやめる"
    violation: 上限に当たれば BR1.6
    source: FR1.2
  - id: BR1.3
    statement: 継承で候補を集める
    category: calculation
    applies_to: OVERRIDABLE_METHOD と、インターフェースのメソッドの呼び出し
    trigger: BR1.1 で対象と分かったとき
    logic: "親のクラスのメソッドなら、本体があれば親の実装と、上書きしているソースのすべての子の実装を候補にする。インターフェースのメソッドなら、それを implements するソースのすべてのクラスの実装を候補にする"
    violation: 1 つもなければ BR1.5
    source: FR1.2
  - id: BR1.4
    statement: 候補を単位に結び付ける
    category: calculation
    applies_to: 候補の実装
    trigger: 候補が決まったとき
    logic: "IF 実装が単位 THEN その単位。ELSE IF 実装が単位の中（オブジェクトのリテラルのメソッド、関数の中の関数）THEN それを含む単位。IF 実装が除外したファイルにある THEN 単位なし（外部の呼び出しとして数える）。同じ単位は 1 つにまとめ、単位ごとに呼び出し箇所を 1 つ作る"
    violation: なし
    source: FR1.3, FR1.5, FR2.3
  - id: BR1.5
    statement: 広げた結果の判定
    category: policy
    applies_to: 広げる対象の呼び出し
    trigger: 候補を集め終えたとき
    logic: "IF 候補の単位が 1 つ以上 AND 出どころをすべてたどれた THEN 未解決にしない。IF 候補の単位が 1 つ以上 AND 出どころの一部がたどれない（外部の値・any・型チェッカーの失敗）THEN 辺を作り、PARTIAL_FLOW の未解決も記録する。IF 候補が 0 で BODYLESS_DECLARATION か継承 THEN NO_IMPLEMENTATION。IF 候補が 0 で VALUE_HOLDER THEN NO_VALUE_FLOW。IF 候補がすべて除外したファイルにある THEN 外部の呼び出し"
    violation: 未解決として記録する
    source: FR1.4, FR1.6
  - id: BR1.6
    statement: 上限
    category: constraint
    applies_to: 値の流れのたどり
    trigger: 経由の段数が 5、戻り値の段数が 3、候補が 50 を超えたとき
    logic: "その呼び出しの辺を作らず、FLOW_LIMIT の未解決として記録する"
    violation: FLOW_LIMIT
    source: FR1.4, NFR2
  - id: BR1.7
    statement: 決まった順
    category: constraint
    applies_to: 作った呼び出し箇所と未解決
    trigger: 出力の前
    logic: "相対パス・行・列・呼び出し先・呼び出し元の順に並べる。候補を集める順に結果が左右されない"
    violation: 内部エラー
    source: NFR1

  # BR2: 除外
  - id: BR2.1
    statement: glob の確かめ
    category: validation
    applies_to: --exclude の値
    trigger: 引数を読んだとき
    logic: "空・[ ] { } \\ を含む・空の段・先頭の /・./ や ../ の段・段の一部としての ** のどれかなら入力の誤り（終了コード 1、直し方つき）"
    violation: 終了コード 1
    source: FR2.2
  - id: BR2.2
    statement: glob の当てはめ
    category: calculation
    applies_to: 対象ルートからの相対パス（/ 区切り）
    trigger: ファイルの一覧を作ったとき
    logic: "** は 0 個以上の段、* は / を含まない 0 文字以上、? は / 以外の 1 文字、ほかはその文字。パスの全体に当て、大文字と小文字を区別する。どれかのパターンに当たれば excluded=true"
    violation: なし
    source: FR2.1
  - id: BR2.3
    statement: 除外したファイルの扱い
    category: policy
    applies_to: excluded=true のファイル
    trigger: 計測・到達・按分の前
    logic: "行数・単位・到達・按分・全体総量のどれにも入れない。型の解決のプログラムには残す"
    violation: なし
    source: FR2.3, NFR5
  - id: BR2.4
    statement: 当たらないパターンの警告
    category: validation
    applies_to: --exclude のパターン
    trigger: 当てはめの後
    logic: "IF 当たったファイルが 0 THEN 綴りの誤りの疑いとして警告を標準エラーと report.md に出す"
    violation: 警告（続ける）
    source: FR2.2
  - id: BR2.5
    statement: 除外に当たる起点
    category: validation
    applies_to: エントリポイント定義の起点（units のシグネチャ、ルートの element の単位）
    trigger: 起点を決めるとき
    logic: "IF 起点のファイルが excluded THEN 入力の誤り（終了コード 1）。直し方は除外のパターンを見直すか、起点を外す"
    violation: 終了コード 1
    source: FR2.3
  - id: BR2.6
    statement: 使った除外を記録する
    category: policy
    applies_to: report.md の算出方法の節
    trigger: 出力のとき
    logic: "使った除外のパターンを書いた順に並べる"
    violation: なし
    source: FR2.4

  # BR3: 比べ
  - id: BR3.1
    statement: 同じ定義で数える
    category: calculation
    applies_to: 前の版と後の版の mastersmith2 の解析
    trigger: 比べの補助のスクリプトを動かしたとき
    logic: "前の版は作業開始のコミットを git worktree で fsa-out/baseline/ に取り出す。両方の版の部品を直接呼び、同じ除外（e2e/**、設定のファイル 5 つ、src/**/testing/**）に当たるファイルを外して、src の code の未到達の割合、未解決の理由ごとの件数、宣言が引数・分割代入・変数・プロパティにある関数の呼び出しで単位への辺がないものの件数、機能ごとの規模、総量の整合、経過時間を数える"
    violation: なし
    source: FR3.1, FR3.2
  - id: BR3.2
    statement: 退行の確かめ
    category: validation
    applies_to: 前の版と後の版の辺（呼び出し元と呼び出し先の単位の組）
    trigger: 比べのとき
    logic: "除外に当たるファイルが端の辺を両方から外したうえで、前の版にあって後の版にない辺を数える。0 であること"
    violation: 結果に記録し、依頼者が判断する
    source: FR3.4
  - id: BR3.3
    statement: 効き目の合否
    category: policy
    applies_to: 比べの結果
    trigger: 比べの後
    logic: "IF 後の版の src の未到達の割合 < 前の版 AND 退行が 0 THEN 効き目あり。ELSE 原因（どの種類の呼び出しが広がらなかったか）を結果に記録し、依頼者が判断する"
    violation: 記録と判断
    source: FR3.4
  - id: BR3.4
    statement: 結果の書き方
    category: policy
    applies_to: samples/mastersmith2/ の比べの結果
    trigger: 比べの後
    logic: "手元の絶対パスは <mastersmith2> などに置き換える。mastersmith2 には書かない"
    violation: なし
    source: FR3.3, NFR3
```

## まとめ

| 群 | 規則 | 要求 |
|---|---|---|
| BR1 実装へ広げる | 対象の見分け、値の流れ、継承、単位への結び付け、判定、上限、決まった順 | FR1.1〜FR1.6、NFR1、NFR2 |
| BR2 除外 | glob の確かめと当てはめ、除外したファイルの扱い、当たらない警告、起点の確かめ、記録 | FR2.1〜FR2.4、NFR5 |
| BR3 比べ | 同じ定義、退行の確かめ、効き目の合否、結果の書き方 | FR3.1〜FR3.4、NFR3 |
