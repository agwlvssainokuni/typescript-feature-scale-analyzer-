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
      IF 宣言のうち 1 つでもソース（計測の対象の、.d.ts でないファイル）にある THEN ソースの宣言は今までどおりたどる（Q3）。同じ記号の外の宣言は、今までの「不明」に代えて外部の印を付ける（無視はしない。BR1.7 の数え方に入れるため）。
      除外したファイルにある本体のある実装は、今までどおり候補に入れる（単位にならないので、外部の候補として 1 件ずつ数える今の扱いを変えない）。
      除外したファイルの本体のない宣言（変数・プロパティなど）と、ソースの外の宣言は、外部の印を付ける。外の値のプロパティ（`window.alert`、外部のオブジェクトのメソッド）も同じ。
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
      配列の分割代入の要素（入れ子の要素を含む）を受け口にし、流れ込む値として「分割される値の式」（いちばん外側の初期値の式）を索引に入れる。
      要素の出どころは、その式だけで決める。位置の列は持たない。
      - 式が外部の関数の呼び出しの結果か外部の値（BR1.1・BR1.2）なら、外部の印。例：`const [x, setX] = useState()` の setX、`const [, setX] = useState()`、`const [[a]] = useExternal()`。
      - それ以外（ソースの関数の呼び出し、配列のリテラル、any など）は不明。ソースの候補へはたどらないので、辺は増えない（要求 FR1.5 の「辺は増えも減りもしない」を守る。R-02 の (a)）。
      既定値は今の扱い（既定値の式を、識別子の要素への流れ込みとして索引に入れる）を変えない。残余要素は不明。
      ソースのフックが配列を返す場合（`return [fn, setFn]` や `return useState()`）は不明のまま残す。これは割り切りで、のちの改善の候補とする。
    violation: なし
    source: FR1.3
  - id: BR1.4
    statement: オブジェクトの分割代入の要素
    category: calculation
    applies_to: オブジェクトの分割代入（`const { navigate: go } = e`）と、その入れ子
    trigger: 値の流れのたどりの中
    logic: |
      既存の、型のメンバーの宣言を受け口にする扱いをそのまま使う。メンバーの宣言を BR1.1 で分類し、すべて外部なら外部の印。
      別名は元のプロパティ名で対応させる（既存のまま）。入れ子は内側までたどる。既定値は今の扱いを変えない。残余要素は不明。
      e が外部の呼び出しの結果で、メンバーの宣言が見つからないときは外部の印（`const { t } = useTranslation()` の t）。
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
    logic: |
      広げた呼び出し 1 件の外部の件数は、次の式で決める。
        外部の件数 = base（今の決まりで数える件数。下の表の注を参照） ＋ （外部の印があり、かつ未解決にならなかったなら 1、そうでなければ 0）
      外部の印は、前の版では「不明」として扱われていたものだけに付く（BR1.1〜BR1.4）。そのため、外部の印があって未解決にならなかった呼び出しは、前の版では必ず未解決（PARTIAL_FLOW か NO_VALUE_FLOW）の 1 件だった。式の「＋1」はその 1 件の置き換えで、未解決と外部の和は変わらない。
      外部の印があっても、不明もあって未解決に残る呼び出しは、＋1 しない（前の版と同じく未解決 1 件）。
      辺は作り直さない。
    violation: 実行中のツールでは検出できない。比べの合否の 4（未解決と外部の和が一致）で確かめる
    source: FR1.5

  # BR2: 未解決の全件のファイル
  - id: BR2.1
    statement: 未解決に列を持たせる
    category: calculation
    applies_to: 未解決の呼び出し
    trigger: 未解決を記録するとき
    logic: "呼び出し箇所と同じ位置（record に渡す at の getStart）から、同じ数え方（計測した本文の行の始まりからの UTF-16 のコード単位、1 から数える）で列を取る。未解決の並べ替えを path・line・column・expression・reason・caller に変えるので、report.md の要確認の一覧の並びも変わる。期待の変わる既存のテスト（test/e2e.test.ts・test/graph.test.ts・test/flow.test.ts の未解決の並びと件数を確かめるもの）は、コード生成で理由つきで直す"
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
      インデントは 2 つの空白、末尾に改行を付ける。文字列は JSON の標準のエスケープにする。
      式は、既存の sanitize と同じ加工（200 コードポイントで切って … を付け、制御文字を \uXXXX にする）だけをした文字列にする。Markdown 用の置き換え（| のエスケープ、改行の空白化）は入れない。path と caller は加工せずにそのまま書く。
      並べ方の比べは、この加工後の文字列で行う。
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
    logic: "前の版は、コード生成を始める前のコミットを git worktree で .fsa-baseline/ に取り出し直す。コミットのハッシュは引数で受けず、今までどおり取り出した worktree の HEAD から読んで結果に書く（引数と取り出し先の食い違いを起こさないため）。両方の版に、同じ 7 つの除外を走査の段階で渡す（前の版の scanProject も除外を受け取れる）"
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
      5. 後の版の CLI（fsa analyze）を同じ除外で、出力先を fsa-out/ の下（mastersmith2 の外）にして動かし、実際にできた result/unresolved.json の件数と、report.md の未解決の合計を読み比べて一致する。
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

`base` は、今の決まり（`Resolver.expand`）で数える外部の件数です。単位になる候補があれば「外部の候補の数」（単位にならない候補。除外したファイルの実装を含む）、単位になる候補がなく候補があれば 1、候補がなければ 0 です。

| 単位になる候補 | 単位にならない候補 | 外部の印 | 不明 | 辺 | 未解決の理由 | 外部の呼び出しの件数 | 前の版（未解決・外部） |
|---|---|---|---|---|---|---|---|
| あり | 0 以上 | なし | なし | 候補の単位へ | なし | base | 同じ |
| あり | 0 以上 | あり | なし | 候補の単位へ | なし | base ＋ 1 | `PARTIAL_FLOW` 1・base |
| なし | 1 以上 | なし | なし | なし | なし | 1 | 同じ |
| なし | 1 以上 | あり | なし | なし | なし | 1 ＋ 1 | `PARTIAL_FLOW` 1・1 |
| なし | 0 | あり | なし | なし | なし | 1 | `NO_VALUE_FLOW` 1・0 |
| あり | 0 以上 | あり・なし | あり | 候補の単位へ | `PARTIAL_FLOW` | base | 同じ |
| なし | 1 以上 | あり・なし | あり | なし | `PARTIAL_FLOW` | 1 | 同じ |
| なし | 0 | あり・なし | あり | なし | `NO_VALUE_FLOW` | 0 | 同じ |
| なし | 0 | なし | なし（流れ込みがない） | なし | `NO_VALUE_FLOW`（継承だけの対象なら `NO_IMPLEMENTATION`） | 0 | 同じ |
| 上限に当たった | — | — | — | 今までの辺だけ | `FLOW_LIMIT` | 0 | 同じ |

外部の印がある行で「＋1」になるのは、前の版で未解決の 1 件だった呼び出しだけです。その 1 件が外部の 1 件に置き換わるので、未解決と外部の和は変わりません（BR1.7）。外部の印がない行は、今の扱いを変えません。

## まとめ

| 群 | 規則 | 要求 |
|---|---|---|
| BR1 出どころの種類 | 宣言の分類（Q3）、呼び出しの結果、配列とオブジェクトの分割代入（Q1）、外部と不明を分ける、判定、置き換えだけ | FR1.1〜FR1.5 |
| BR2 全件のファイル | 列、書き方（Q2）、書く順、report.md は 50 件 | FR2.1〜FR2.4、NFR1 |
| BR3 比べ | 前の版と除外、5 つの合否、結果の書き方、性能の基準 | FR3.1〜FR3.4、NFR2、NFR3 |
