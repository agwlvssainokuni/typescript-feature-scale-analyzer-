# 要求分析（Requirements Analysis）の質問

意図の文書（`ideation/intent-capture/intent-statement.md`）で決めたこと（目的は Java 版と同じ、対象は TypeScript、想定は React のアプリ、この作業は端から端までの一本まで）を前提に、Java 版の設計書（`java-feature-scale-analyzer/docs/spec/ja/`）の規則を TypeScript と React に読み替えるための質問です。意図の整理のレビューで残った指摘（PoC で確かめる性質、フィクスチャの中身、作らないものの線引き）もここで決めます。各質問に AI の推奨と理由を添えています。

## Q1. [プロダクト] React のアプリで「機能の起点」をどう指定するか

Java 版では、エントリポイント定義に `型の FQCN#メソッド名(引数)` のセレクタを人が書き、そのメソッドを起点にします。React のアプリでは何を起点として書けるようにしますか。

A. 任意の関数・メソッドを人がセレクタで指定する（画面のコンポーネント関数・イベントのハンドラーなど、何を起点にするかは利用者が決める。Java 版と同じ考え方）
B. React Router のルート定義（`path` と `element`）を起点の単位にし、ルートのパスで指定する
C. A と B の両方を書けるようにする
D. Not yet defined
X. Other (please specify)

推奨：A。React のコンポーネントもフックもふつうの関数なので、Java 版と同じ「人がセレクタで書く」形でそのまま扱え、この作業で作らない `suggest-entrypoints` にも頼らずに済むため。ルートでの指定は全範囲の作業で足せます。

[Answer]: B

## Q2. [プロダクト] JSX の要素を呼び出しとして数えるか

React では、画面のコンポーネントが子のコンポーネントを `<OrderList items={items} />` のように JSX で使います。これを `OrderList` の関数の呼び出しとみなさないと、画面から子のコンポーネントへ到達をたどれません。

A. JSX の要素 `<Foo ... />` を、`Foo` の関数（またはクラスのコンポーネントの `render`）の呼び出しとして数える。`div` などの組み込みの要素は数えない
B. JSX の要素は呼び出しとして数えない（ふつうの関数の呼び出しだけをたどる）
C. Not yet defined
X. Other (please specify)

推奨：A。数えないと、画面のコンポーネントから使っている子のコンポーネントがすべて未到達になり、機能別の規模が意味を持たなくなるため。

[Answer]: A

## Q3. [プロダクト] この作業で作るものと作らないもの

この作業は端から端までの一本までと決めました。Java 版の機能のうち、どこまでをこの作業に入れますか。

A. 最小の一本：`analyze` のコマンドだけ。入力はエントリポイント定義（YAML）だけ。按分は `EQUAL_REACH` だけ。枠は `UNREACHED`・`UNATTRIBUTED`・`UNPARSED`（基盤コード定義は作らない）。出力は `report.md` と総量の整合の結果（`reconciliation.json`）だけ
B. A に加えて、基盤コード定義（`PLATFORM` の枠）と `CALL_COUNT` の按分も作る
C. A に加えて、中間データの保存（`intermediate/`）と `jsonl`・`csv` の出力も作る
D. Not yet defined
X. Other (please specify)

推奨：A。Java 版の「最初の一本」もこの形（`EQUAL_REACH` で按分した `report.md`、`PLATFORM` と `UNPARSED` はフィクスチャに含めない）で、PoC で確かめたいことに必要十分なため。B・C は全範囲の作業で足せます。

[Answer]: A

## Q4. [プロダクト] PoC で確かめる性質

目的には総量の整合・説明可能性・再現性の 3 つを掲げましたが、成功の基準は総量の整合だけでした（意図の整理のレビューの指摘 R-01）。この PoC でどこまで確かめますか。

A. 総量の整合だけを確かめる（説明可能性と再現性は全範囲の作業で確かめる）
B. 総量の整合に加え、最低限の説明可能性と再現性も確かめる。説明可能性は、`report.md` に機能ごとの内訳（直接到達・按分で受け取った分・暗黙の紐づけ）と未解決の呼び出しの一覧が出ること。再現性は、同じフィクスチャを 2 回実行して、実行 ID と時刻を除いて `report.md` が一致すること
C. 3 つの性質を Java 版と同じ水準ですべて確かめる
D. Not yet defined
X. Other (please specify)

推奨：B。どちらも小さな追加で確かめられ、3 つの性質が TypeScript でも成り立つ見込みを PoC の時点で示せるため。

[Answer]: B

## Q5. [プロダクト] PoC のフィクスチャに含めるもの

成功の基準の「小さなフィクスチャ」の中身を決めます（レビューの指摘 R-02）。（select all that apply）

A. 2 つの画面（機能）が、同じフックか共通の関数を共有する（按分の分数が出る。例：2 機能で等しく 1/2 ずつ）
B. 画面のコンポーネントから JSX で使う子のコンポーネントと、イベントのハンドラーから呼ぶ関数（JSX とハンドラーの到達）
C. どこからも呼ばれない関数（`UNREACHED`）と、ファイル末尾のコメント（`UNATTRIBUTED`）
D. 構文エラーのファイル（`UNPARSED`）
X. Other (please specify)

推奨：A・B・C。按分・React に特有の到達・2 つの枠をひととおり通せ、規模は 10 ファイル程度に収まるため。`UNPARSED` は Java 版の最初の一本でも外しており、全範囲の作業で足せます。

[Answer]: A, B, C

## Q6. [開発] 按分の単位（Java 版の「メソッド」に当たるもの）

Java 版はメソッドとコンストラクタの単位で行を機能へ分けます。TypeScript では関数の書き方が多いため、どれを 1 つの単位（行の持ち主）にするかを決めます。単位にしない関数（コールバックなどの中のアロー関数）は、囲む単位の行になり、中の呼び出しも囲む単位のものになります（Java 版のラムダと同じ扱い）。

A. 名前のある関数を単位にする：関数宣言、クラスのメソッドとコンストラクタ・getter・setter、変数に代入した関数式とアロー関数（`const Foo = () => {...}`）。どれもファイルの最上位かクラスのメンバーのもの
B. A に加えて、オブジェクトリテラルのメソッド（`{ save() {...} }`）とプロパティに代入したアロー関数も単位にする
C. 関数宣言とクラスのメソッドだけを単位にする（変数に代入したアロー関数は単位にしない）
D. Not yet defined
X. Other (please specify)

推奨：A。React のコンポーネントとフックは `const Foo = () => ...` の形が多く、C だと多くの画面がメソッド外の行になってしまう。B はオブジェクトの中の関数の名前の付け方を決める手間が増えるので、全範囲の作業に回すのがよいため。

[Answer]: A

## Q7. [開発] ツールの実装と、呼び出し先の決め方

Java 版は Java 25 で作り、構文解析と型の解決に JavaParser とその symbol solver を使い、受け手の型が分からない呼び出しは推測せず未解決として記録します。TypeScript 版はどうしますか。

A. ツールを TypeScript（Node.js の LTS）で作り、TypeScript のコンパイラ API（構文木と型チェッカー）で構文を読み、呼び出し先を決める。対象の `tsconfig.json` を読んで型を解決し、決まらない呼び出しは推測せず未解決とする（Java 版と同じ方針）
B. ツールは Java 25 のまま作り、TypeScript の構文解析だけを別の仕組みで行う
C. ツールを TypeScript で作るが、構文だけを読む部品（Babel・SWC など）を使い、呼び出し先は名前で探す
D. Not yet defined
X. Other (please specify)

推奨：A。TypeScript の型チェッカーは Java 版の symbol solver に当たり、インポートをまたいだ呼び出しやメソッドの呼び出し先を正確に決められるため。C は名前での推測になり、Java 版が避けた「誤った到達で規模が膨らむ」ことが起きやすいため。

[Answer]: A

## Q8. [プロダクト] ルート定義の書き方（Q1 で「ルートで指定」を選んだため）

起点をルートで指定するには、ツールが対象のソースからルート定義を読み取る必要があります。React Router のルート定義には主に 2 つの書き方があります。この作業でどちらを読めるようにしますか。

A. オブジェクトの配列で書く形：`createBrowserRouter([{ path: "/orders", element: <OrdersPage /> }, ...])`（`children` の入れ子を含む）
B. JSX で書く形：`<Routes><Route path="/orders" element={<OrdersPage />} /></Routes>`（入れ子の `<Route>` を含む）
C. A と B の両方
D. Not yet defined
X. Other (please specify)

推奨：A。React Router が今勧めている書き方（データルーター）で、`path` と `element` を値として読み取りやすく、PoC で確かめるには十分なため。B は全範囲の作業で足せます。

[Answer]: C

## Q9. [プロダクト] ルートのどこを機能の起点にするか

エントリポイント定義には「機能 ID と、その機能のルートのパス（1 つ以上）」を書く形を考えています。そのルートの何を起点（到達の距離 0）にしますか。

A. ルートの `element` に書いたコンポーネントの関数だけ（例：`element: <OrdersPage />` なら `OrdersPage`）
B. A に加えて、ルートの `loader`・`action` に書いた関数も起点にする
C. Not yet defined
X. Other (please specify)

推奨：A。画面のコンポーネントから JSX とハンドラーをたどれば、その画面の処理の大半に届くため。`loader`・`action` はデータルーターを使うアプリでだけ現れるので、全範囲の作業で足せば十分です。

[Answer]: A

## Consolidated Summary Confirmation

- Q1：機能の起点は React Router のルートで指定する。エントリポイント定義には、機能 ID と、その機能のルートのパス（1 つ以上）を書く。
- Q8：ルート定義は、オブジェクトの配列の形（`createBrowserRouter([...])`、`children` を含む）と JSX の形（`<Routes><Route .../></Routes>`、入れ子を含む）の両方を読む。
- Q9：起点にするのは、ルートの `element` に書いたコンポーネントの関数だけ（`loader`・`action` は起点にしない）。
- Q2：JSX の要素 `<Foo />` を `Foo` の関数（クラスなら `render`）の呼び出しとして数える。組み込みの要素は数えない。
- Q6：按分の単位は名前のある関数（関数宣言、クラスのメソッド・コンストラクタ・getter・setter、変数に代入した関数式とアロー関数。最上位かクラスのメンバーのもの）。ほかの関数は囲む単位の行と呼び出しになる。
- Q7：ツールは TypeScript（Node.js の LTS）で作り、TypeScript のコンパイラ API の構文木と型チェッカーで呼び出し先を決める。対象の `tsconfig.json` を読み、決まらない呼び出しは推測せず未解決とする。
- Q3：この作業は最小の一本。`analyze` だけ、入力はエントリポイント定義（YAML）だけ、按分は `EQUAL_REACH` だけ、枠は `UNREACHED`・`UNATTRIBUTED`・`UNPARSED`（基盤コード定義なし）、出力は `report.md` と `reconciliation.json`。
- Q4：総量の整合に加え、最低限の説明可能性（`report.md` に機能ごとの内訳と未解決の一覧）と再現性（同じフィクスチャの 2 回の実行で、実行 ID と時刻を除き `report.md` が一致）を確かめる。
- Q5：フィクスチャには、2 つの画面が共有するフックか関数、JSX の子のコンポーネントとハンドラーから呼ぶ関数、どこからも呼ばれない関数、ファイル末尾のコメントを含める（構文エラーのファイルは含めない）。

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
