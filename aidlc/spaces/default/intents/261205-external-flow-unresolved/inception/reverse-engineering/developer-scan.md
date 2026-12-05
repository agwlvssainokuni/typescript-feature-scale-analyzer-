# 開発者のコード走査（261205-external-flow-unresolved）

- 走査の幅：焦点を絞った走査（FOCUSED）、深さは Standard
- 対象のリポジトリ：`typescript-feature-scale-analyzer-`（プロジェクトのルート）
- コミット：`b69ecfeab2643b50d12f96aa8a18f5b035c02ec9`
- 何も動かしていない（テスト・ビルドともに実行していない）。以下はソースを読んだ結果だけ。

## Developer Code Scan Results

### Scan Coverage
- **Analyzed deeply**:
  - src/graph/flowIndex.ts
  - src/graph/callGraph.ts
  - src/output/reportMarkdown.ts
  - src/output/runDirectory.ts
  - src/output/reconciliation.ts
  - src/cli.ts
  - samples/mastersmith2/compare.ts
  - samples/mastersmith2/results-precision-exclude.md
  - test/flow.test.ts
  - test/e2e.test.ts
  - test/fixtures/flow-app/
- **Skimmed only**:
  - src/scan/（exclude.ts・project.ts。公開の関数と見出しのコメントだけ）
  - src/input/（entrypoints.ts。公開の関数だけ）
  - src/reach/（reach.ts。公開の関数だけ）
  - src/graph/routes.ts（公開の関数だけ）
  - test/graph.test.ts（外部の呼び出しの数と未解決の並びの確かめの部分だけ）
  - test/ のそのほかのテストのファイル（ファイルの名前と行数だけ）
  - test/fixtures/react-app/（hooks/useList.ts・components/OrderRow.tsx・pages/OrdersPage.tsx だけ）
  - samples/mastersmith2/（results.md の冒頭・entrypoints.yaml の冒頭・count-lines.ts の冒頭）
  - src/core/display.ts（関数の名前だけ。スナップショットの範囲の外なので深くは読んでいない）
  - package.json・tsconfig.json・.gitignore
- **Left out**:
  - node_modules/（依存）
  - fsa-out/（ツールの出力。.gitignore の対象）
  - .fsa-baseline/（前の版の git worktree。.gitignore の対象）
  - .idea/（IDE の設定）
  - .claude/ と aidlc/（AI-DLC 自身）
  - src/measure/・src/allocation/・src/core/・src/types/（スナップショットの範囲の外）

### Packages Found
- typescript-feature-scale-analyzer（`fsa`）— Node の CLI アプリ（private、版 0.1.0）— TypeScript（Node 24 以上の型の除去でそのまま実行、`"type": "module"`）— TypeScript のプログラムの機能ごとのコード規模を数える PoC
  - src/scan/ — 対象ルートの走査と `--exclude` の glob（`scanProject`・`parseExcludePatterns`・`compileGlob`・`applyExcludes`）
  - src/input/ — エントリポイント定義の YAML の読み込み（`loadEntrypoints`）
  - src/measure/ — 行の分類と単位の計測（範囲の外）
  - src/graph/ — 型チェッカーの文脈・呼び出しのグラフ（callGraph.ts）・値の流れと継承の索引（flowIndex.ts）・React Router のルートの読み取り（routes.ts）
  - src/reach/ — 起点からの到達（`computeReach`）と除外した起点の確かめ
  - src/allocation/ — 按分と総量の整合（範囲の外）
  - src/output/ — 実行のディレクトリ・report.md・result/reconciliation.json
  - src/cli.ts — `fsa analyze` の入口。① 規模計測 → ② 到達解析 → ③ 按分と出力
  - samples/mastersmith2/ — 実アプリ mastersmith2 での確かめの補助スクリプト（compare.ts・count-lines.ts）・エントリポイント定義・結果の記録

### Build System
- **Type**: npm（ビルドの段はない。Node の型の除去で `.ts` をそのまま動かす。型の確かめは `tsc --noEmit`）
- **Config Files**: package.json、package-lock.json、tsconfig.json（`include: ["src", "test"]`、`exclude: ["test/fixtures", ...]`。samples/ は型の確かめの対象に入っていない）
- **Build Dependencies**: cli.ts → input・scan・measure・graph（callGraph → flowIndex）・reach・allocation・output。output/reportMarkdown.ts → graph/callGraph.ts（`UNRESOLVED_REASONS`）・graph/flowIndex.ts（上限の定数）・output/runDirectory.ts（`writeNewFile`）。samples/mastersmith2/compare.ts → src/scan/exclude.ts・src/input/entrypoints.ts・src/core/errors.ts を静的に、前後の版の src/ の 7 つのモジュールを動的な import で読む

### APIs Discovered
- CLI — src/cli.ts — サブコマンド 1 つ（`fsa analyze --project-root --entrypoints [--output-dir] [--exclude ...]`）。終了コード 0（OK）・1（入力の誤り）・2（総量の整合 NG）・3（内部エラー）
- 出力ファイル — src/output/ — 実行ごとに `<出力先>/<yyyyMMddTHHmmssZ>-<8 桁の 16 進>/` を作り、`report.md` と `result/reconciliation.json` の 2 つだけを書く
- 内部のモジュールの API — src/graph/callGraph.ts（`createAnalysisContext`・`buildCallGraph`・`Resolver`・`expressionText`・型 `UnresolvedReason`・`UnresolvedCall`・`CallGraph`）、src/graph/flowIndex.ts（`FlowIndex`・`FlowResult`・上限の定数・`KNOWN_WRAPPERS`）

### Frameworks & Libraries
- typescript — 6.0.3 — コンパイラ API（型チェッカー）で呼び出し先と値の流れを決める
- yaml — 2.9.1 — エントリポイント定義の読み込み
- node:test・node:assert/strict — Node 組み込み — テスト

### Test Coverage
- **Test Directories**: test/（10 本のテストのファイル）、test/fixtures/flow-app/（値の流れのフィクスチャ）、test/fixtures/react-app/（E2E のフィクスチャ。react の型の宣言を持たない）
- **Test Frameworks**: node:test（`npm test` は package.json の `scripts.test` にファイルを列挙して `node --test` で動かす）
- **Coverage Config**: なし

### Code Quality Indicators
- **Linting**: 設定のファイルなし（ESLint・Prettier の設定は見当たらない）。型の確かめは `npm run typecheck`（`tsc --noEmit`、strict）
- **CI/CD**: パイプラインのファイルなし
- **Documentation**: README なし。ソースの doc コメントは日本語で丁寧に書かれ、要求の ID（FR・BR・NFR）を引いている

### Technical Debt Signals
- 「出どころ不明」が 1 つの真偽値に潰れている：`FlowResult.unknown`（src/graph/flowIndex.ts:41）と `expand` の `unknown`（src/graph/callGraph.ts:352）は、外部の関数の戻り値・外部の値・リテラル・any の値・型チェッカーの例外・展開をすべて同じ `true` にする。理由を区別する情報が残らない。
- 配列の分割代入（`const [x, setX] = useState()`）の要素は、流れ込みの索引に何も入らない：`indexNode` は変数の宣言の名前が識別子のときだけ初期値を入れ（flowIndex.ts:470）、分割代入の要素は自分の既定の値（initializer）しか入れない（flowIndex.ts:473）。そのため `setX` の受け口は流れ込みが 0 件で、`unknown` も立たない。
- report.md の打ち切りの文が「この版では一覧のファイルを出しません」と書いている（src/output/reportMarkdown.ts:184）。今回の意図で変える文。
- compare.ts は前の版のコミット `b933824` を利用案内と誤りの文に固定で書き（compare.ts:6、388）、前の版は `--exclude` を持たない前提で走査の一覧から外す作り（compare.ts:224-228）になっている。
- e2e.test.ts は、実行のディレクトリの中が `report.md` と `result/reconciliation.json` の 2 つだけであることを確かめている（test/e2e.test.ts:166）。
- `stripParens`（callGraph.ts:147）と `stripExpression`（flowIndex.ts:64）がほぼ同じで、前者は型の表明（`<T>x`）を剥がさない。

## 焦点ごとの詳細

### 1. NO_VALUE_FLOW・PARTIAL_FLOW・EXTERNAL の決まり方（flowIndex.ts・callGraph.ts）

呼び出しのグラフ（`buildCallGraph`、callGraph.ts:471）は、単位の中の呼び出し・`new`・JSX ごとに `Resolver.resolveCallee`（callGraph.ts:248）で呼び出し先を決め、`record`（callGraph.ts:483）で結果を数える。

- `UNIT`：辺を 1 つ作る。
- `EXTERNAL`：`externalCallCount` を 1 足す（未解決にはしない）。
- `UNRESOLVED`：未解決を 1 件記録する。
- `EXPANDED`：`units` の各単位へ同じ位置の辺を作り、`external` の数を `externalCallCount` に足し、`reason` があれば未解決も 1 件記録する（callGraph.ts:498-504）。

`resolveCallee` は、呼び出し先の記号に宣言があり値の流れの索引があれば、まず `expand`（callGraph.ts:348）を試す。`expand` が `undefined` を返したときだけ、今までの判定（宣言が単位か、型が any か、`fromDeclarations` の EXTERNAL・AMBIGUOUS・NO_IMPLEMENTATION）に戻る。

`targetKindOf`（callGraph.ts:288）が広げる対象を決める：

- プロジェクトのソース（対象のファイルか除外したファイル）の宣言だけ。外部の依存・`.d.ts` の宣言は対象外。
- インターフェースのメンバー（INTERFACE_MEMBER）、型のリテラルのメンバー（TYPE_MEMBER）。
- 本体のない abstract・ambient のメソッド（ABSTRACT_METHOD）、上書きする子のあるメソッド（OVERRIDDEN_METHOD）。
- 単位でない、名前が識別子の仮引数・分割代入の要素・変数・クラスのプロパティ（VALUE_HOLDER）。ただし、分割代入の要素で、受け口のうち外部の依存の型のメンバーのものがあり、受け口の鍵が 1 つ以下で、既定の値がなければ対象外にする（callGraph.ts:312-315）。これで `const { data } = useQuery()` のような「オブジェクトの分割代入で外部の型のメンバーだけを受け口に持つもの」は今までどおり EXTERNAL になる。
- 配列の分割代入の要素（`const [x, setX] = useState()`）にはこの例外が効かない。`slotKeysOf` は親が `ObjectBindingPattern` のときだけ型のメンバーを足す（flowIndex.ts:170）ので、`setX` は自分の鍵だけを持ち `external` が立たない。そのため VALUE_HOLDER になる。

`expand` の結果（callGraph.ts:381-398）：

| 条件 | 結果 |
|---|---|
| 上限に当たった、または候補の単位が 50 を超えた | `EXPANDED`（今までの辺だけ）、`FLOW_LIMIT` |
| 候補の単位が 1 つ以上 | `EXPANDED`（辺を作る）、`unknown` なら `PARTIAL_FLOW` |
| 候補はあるが、すべてが除外したファイルか単位の外 | `EXPANDED`（外部 1 件）、`unknown` なら `PARTIAL_FLOW` |
| 候補が 0 で、継承だけの対象かつ `unknown` でない | `NO_IMPLEMENTATION` |
| 候補が 0 で、それ以外 | **`NO_VALUE_FLOW`**（辺も外部の数もなし） |

つまり NO_VALUE_FLOW は「候補が 0」のすべてを含む。中身は次の 2 つで、記録の上では区別できない。

1. 流れ込みが 1 件もない（`unknown` は `false`）。例：フィクスチャの `props.onPing()`（test/fixtures/flow-app/src/components/Panel.tsx:12）。**配列の分割代入の `setX(...)` もここに入る**（上の索引の欠け）。
2. 流れ込みはあるが、出どころがすべて「不明」（`unknown` は `true`）。

「出どころ不明」を立てる場所（すべて同じ `unknown = true`）：

| 場所 | 何が起きたとき | 外部の関数の戻り値か |
|---|---|---|
| flowIndex.ts:273（`evaluateExpression` の呼び出しの式） | 呼び出し先が対象のファイルの本体のある関数でない（`sourceFunctionOf` が undefined）。例：`const navigate = useNavigate()` | **はい**（ただし対象外のソースの関数・除外したファイルの関数・局所で決まらない呼び出しもここに入る） |
| flowIndex.ts:257-259 | 識別子・プロパティのアクセスの型が any | いいえ（型の情報がない） |
| flowIndex.ts:288-290 | リテラル・そのほかの式 | いいえ |
| flowIndex.ts:310 | 本体のある関数の宣言がプロジェクトのソースの外 | 外部の関数そのもの（戻り値ではない） |
| flowIndex.ts:319（`slotKeysOf` の external） | 受け口に外部の依存の型のメンバーが含まれる。例：`ext.close`（flow-app の OrderPage.tsx:19） | 外部の値（戻り値ではない） |
| flowIndex.ts:231・242・246・268・298・313・325 | 展開・メンバーが見つからない・宣言がない・オーバーロードだけ・そのほかの宣言 | いいえ |
| flowIndex.ts:215-218 | 型チェッカーの例外 | いいえ |
| callGraph.ts:359・369（`expand`） | 対象でない宣言が混ざる・受け口が外部の型のメンバーを含む | 場合による |

意図 (1) の対象（`useState` の更新関数・`navigate`）について：

- `navigate`（`const navigate = useNavigate()`）：変数の宣言の初期値として `useNavigate()` が索引に入り（flowIndex.ts:470）、`evaluateExpression` の呼び出しの枝で外部の関数と分かって `unknown` になる。候補が 0 なので NO_VALUE_FLOW。
- `setX`（`const [x, setX] = useState(...)`）：索引に流れ込みが入らず、`unknown` も立たないまま NO_VALUE_FLOW。**今の索引からは「外部の関数の戻り値」だと分からない**。配列の分割代入の要素から、親の変数の宣言の初期値（外部の呼び出し）をたどる手当てが要る。
- props で渡された `setX`（`onChange={setX}`）：props の受け口 → `setX` の識別子 → 分割代入の要素の受け口へ進み（flowIndex.ts:317-323）、そこで流れ込みが尽きる。同じく `unknown` は立たない。

`traceOne` は結果を受け口ごとにキャッシュする（flowIndex.ts:221）。`FlowResult` に新しい区別を足すときは、キャッシュの中身もそれに合わせて正しくなる必要がある。

### 2. report.md の 50 件の打ち切り（reportMarkdown.ts）

- `MAX_UNRESOLVED_PER_REASON = 50`（reportMarkdown.ts:15）。
- 「## 4. 要確認」→「### 未解決の呼び出し」で、理由ごとの件数の表のあと、`UNRESOLVED_REASONS` の順に理由ごとの節を出す。各節の表は `list.slice(0, 50)`（reportMarkdown.ts:179）。
- 50 件を超えると「ほかに N 件あります（この版では一覧のファイルを出しません）。」と書く（reportMarkdown.ts:183-185）。
- 列はファイル・行・呼び出し元・式。表のセルは `tableCell`（src/core/display.ts）で加工する。
- 未解決の並びは、`buildCallGraph` が相対パス・行・式・理由の順に並べ替えたもの（callGraph.ts:548-554）。
- 冒頭の「診断」の行（reportMarkdown.ts:80）とcli.ts の「要約」の行（cli.ts:225）に未解決の総数を出す。
- REASON_NOTES の NO_VALUE_FLOW の説明（reportMarkdown.ts:41）は「出どころがすべてたどれなかった呼び出し」を含む。外部として数え直すなら、この説明と「## 5. 算出方法」の外部の呼び出しの行（reportMarkdown.ts:218）の説明も合わせて直す対象になる。

### 3. result/ に書くもの（runDirectory.ts・reconciliation.ts・cli.ts）

- `createRunDirectory`（runDirectory.ts:48）が `<出力先>/<実行ID>/` を作る。既にあれば別の乱数で最大 16 回作り直す。
- `writeNewFile`（runDirectory.ts:80）は `wx` で新しく作るだけ（上書きしない）。CR を含むと内部エラー。下のディレクトリは作る。UTF-8・BOM なし・LF。
- 今 result/ に書くのは `result/reconciliation.json` だけ（reconciliation.ts:35）。キーの順は固定、2 つの空白の字下げ、末尾に改行。
- 書く順（cli.ts:206-219）：report.md → result/reconciliation.json。コメントに「reconciliation.json は結果の最後に書く（あれば結果が最後まで書けている）」とある。**新しい一覧のファイルは reconciliation.json より前に書く必要がある**（この約束を守るため）。
- 実行のディレクトリは到達解析のあとに作る（cli.ts:179）。入力の誤りでは何も作らない。
- `CallGraph.unresolved` には呼び出し元・式・理由・相対パス・行がそろっている（callGraph.ts:48-55）。列は持たない（呼び出し箇所 `CallSite` は持つ）。

### 4. compare.ts の前後の数え方

- 前の版は既定で `<repo>/.fsa-baseline/src`、後の版は `<repo>/src` を、それぞれ動的な import で読み込む（compare.ts:120-142）。
- 両方の版に同じ除外 `COMPARISON_EXCLUDES`（7 つ）を当てる。後の版は `scanProject(root, patterns)` に渡し、前の版は走査の一覧から外す（compare.ts:221-228）。後者では除外したファイルが `excludedFiles` に入らないので、前の版の値の流れの索引は除外したファイルの宣言を「プロジェクトのソース」と見ない。
- 数えるもの（compare.ts:215-274、`runVersion`）：対象のファイルの一覧・全体総量・src の code・src の code の未到達（src のファイルだけで按分し直した UNREACHED の枠）・理由ごとの未解決の数（`graph.unresolved` を数える）・値の持ち手の呼び出し（`countValueHolderCalls`。両方の版に同じ定義）・辺の集合（`呼び出し元 -> 呼び出し先`）・呼び出し箇所の数・`externalCallCount`・機能ごとの code と到達した単位・総量の整合・経過時間。
- 出力（compare.ts:322-372）：主な数字の表、理由ごとの未解決の表（前・後・合計）、機能ごとの規模、退行の辺（前にあって後にない辺）、効き目の合否。
- 効き目の合否の基準は固定で、「src の code の未到達の割合が下がり、退行の辺が 0 件」（compare.ts:325、370。前の意図の BR3.3）。
- 前回の結果（results-precision-exclude.md）：後の版で NO_VALUE_FLOW 670 件、先頭 50 件のうち 35 件が `useState` の更新関数、ほかに `navigate` など。外部の呼び出しは 2963 件。

## Handoff Summary
- **Intent-relevant finding**:
  - NO_VALUE_FLOW は `Resolver.expand` の最後の枝（src/graph/callGraph.ts:398）で、「候補が 0」のすべてに付く。出どころの理由は `FlowResult.unknown` の 1 つの真偽値（src/graph/flowIndex.ts:41）に潰れていて、外部の関数の戻り値・外部の値・any・リテラル・例外を区別できない。
  - `navigate`（`const navigate = useNavigate()`）は flowIndex.ts:273 で `unknown` が立って NO_VALUE_FLOW になる。
  - `useState` の更新関数（`const [x, setX] = useState()`）は、配列の分割代入の要素が流れ込みの索引に入らない（flowIndex.ts:470・473）。そのため `unknown` さえ立たず、「流れ込みがない」と同じ扱いになる（mastersmith2 の先頭 50 件のうち 35 件がこれ）。
  - 意図 (1) には、少なくとも次の 2 つが要る。
    - 出どころの種類を区別して運ぶこと（`FlowResult` に「外部の関数の戻り値だけ」の印を足すなど。traceCache の中身も合わせる）。
    - 配列の分割代入の要素から、親の初期値の外部の呼び出しへたどる手当て。
  - 意図 (2) について：
    - 打ち切りは src/output/reportMarkdown.ts:179・184 にある。
    - result/ に今あるのは reconciliation.json だけ（src/output/reconciliation.ts:35）。
    - 書き込みは `writeNewFile`（src/output/runDirectory.ts:80）を使う。
    - cli.ts:218 のコメントに従い、新しいファイルは reconciliation.json より前に書く。
- **Risks / follow-up**:
  - (a) compare.ts の効き目の合否の基準（compare.ts:325）は「未到達の割合が下がる」ことを求める。NO_VALUE_FLOW を外部に数え直しても辺は増えないので、未到達は変わらない見込み。今回の意図に合う基準（NO_VALUE_FLOW の減り・外部の呼び出しの増え・退行の辺 0 件・未到達が変わらないことなど）を要求で決め直す必要がある。
  - (b) compare.ts は前の版を `b933824`・`--exclude` なしと決め打ちしている（compare.ts:6、224-228、388）。今回の前の版（HEAD `b69ecfe` など）は `--exclude` を持つので、前の版にも `scanProject` に除外を渡すかどうかを決める必要がある。決めないと前後で除外したファイルの扱いが変わる。
  - (c) 「外部の関数の戻り値」の範囲は要求で決める必要がある。
    - `ext.close` のような外部の値（戻り値ではない。flowIndex.ts:319）を含めるか。
    - 外部の値と流れ込みのないものが混ざる場合をどうするか。
    - 対象でない・除外したファイルのソースの関数の戻り値（flowIndex.ts:337 は除外したファイルの関数も「外部」とみなす）をどうするか。
    - 一部だけ外部で残りに候補がある PARTIAL_FLOW を変えるか。
  - (d) NO_VALUE_FLOW を EXTERNAL に変えると `externalCallCount` が増え、未解決の総数が減る。次の確かめと説明は直す必要がある。
    - test/e2e.test.ts:120・320-322 の `NO_VALUE_FLOW（1 件）`。ただしこれは memo の props が any になる例なので、外部の戻り値ではない。
    - test/graph.test.ts:93 の外部の数 4。
    - REASON_NOTES の説明（reportMarkdown.ts:41）。
    - 算出方法の外部の呼び出しの説明（reportMarkdown.ts:218）。
  - (e) e2e.test.ts:166 は、実行のディレクトリの中が 2 つのファイルだけであることを確かめている。新しいファイルを足すと直す必要がある。NFR1（同じ入力から同じ出力）の確かめ（e2e.test.ts:132-157）にも、新しいファイルを足すのが自然。
  - (f) flow-app のフィクスチャの shims.d.ts は react に `useCallback`・`memo` しか宣言していない。`useState`・`useNavigate` 相当の外部の関数の戻り値の例を新しく足す必要がある。
  - (g) `UnresolvedCall` は列を持たない。全件のファイルに列が要るなら、型を広げる必要がある。
