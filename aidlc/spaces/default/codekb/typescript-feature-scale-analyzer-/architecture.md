# アーキテクチャ

## Architecture Analysis

### System Overview

1 つのプロセスで最後まで動く、単一パッケージの CLI です。`src/cli.ts` の `main` は、次の順に各モジュールを呼びます。

1. 入力の確かめ
2. ①規模計測
3. ②到達解析
4. ③按分と出力

ネットワーク・データベース・常駐のプロセスはありません。外界との接点は次の 3 つです。

- 読み取り専用の対象ルート
- エントリポイント定義の YAML
- 新しく作る出力先の実行のディレクトリ

### Architectural Style

モノリシックな **パイプライン（パイプとフィルター）** 型です。

- 各段は、前の段の結果を値で受け取り、次の段へ値を返します。例えば `allocate` は構文木を使わず、計測と到達の結果だけを受け取ります（`src/allocation/allocate.ts:13-27`）。
- 副作用（ファイルの書き込み）は `src/output/` に閉じています。
- 時刻・乱数・標準出力・按分の後処理は、`CliEnvironment`（`src/cli.ts:29-37`）として外から差し替えられます。

### Component Relationships

```mermaid
flowchart LR
  cli[cli] --> input[input]
  cli --> scan[scan]
  cli --> measure[measure]
  cli --> graph[graph]
  cli --> reach[reach]
  cli --> allocation[allocation]
  cli --> output[output]
  graph --> measure
  graph --> scan
  reach --> graph
  allocation --> measure
  output --> allocation
  output --> graph
  output --> reach
  output --> scan
  input --> core[core]
  scan --> core
  measure --> core
  graph --> core
  allocation --> core
  output --> core
  samples[samples] -.-> scan
  samples -.-> input
  samples -.-> core
```

文の代わり：

- `cli` がすべての段を呼ぶ。
- `graph` は `measure`（単位・行）と `scan`（tsconfig の設定）に依存する。`graph` の中では、`callGraph.ts` の `Resolver` が `flowIndex.ts` の `FlowIndex` を使う。
- `reach` は `graph/routes` のパスの正規化に依存する。
- `allocation` は `measure` の型に依存する。
- `output` は `allocation`・`graph`・`reach` の型と定数、`scan/exclude` の警告の文に依存する。
- すべての段が `core`（分数・誤り・表示の加工）を使う。
- `samples/mastersmith2/compare.ts` は `scan/exclude`・`input`・`core` を静的に取り込む。前後の版の `src/` の 7 つのモジュールは、動的な import で読む（点線）。
- 循環はない。

各部品の責務は [component-inventory.md](component-inventory.md) を見てください。

### Data Flow

1. 引数 → `EntrypointDefinition`（機能と起点）と、確かめ済みの `--exclude` のパターン
2. 対象ルート → `ScannedProject`
   - `files`：計測の対象
   - `excludedFiles`：除外したファイル
   - `programFiles`：プログラムの根。除外したファイルも残す
   - `excludeMatches`：パターンごとの当たった数
   - コンパイラの設定
3. 各ファイル → `FileMeasurement`（行の分類、単位、単位の中・外・未帰属の行数）
4. `ScannedProject`＋計測 → `AnalysisContext`。`ts.Program`、型チェッカー、宣言から単位への索引、対象のファイルと除外したファイルの相対パスの索引を持つ。
5. `AnalysisContext` → `RouteTable`
6. `AnalysisContext` → `FlowIndex`（流れ込みと継承の索引。1 度だけ作る）→ `CallGraph`。`CallGraph` は、呼び出し箇所・未解決の呼び出し・`externalCallCount` を持つ。
7. 機能＋ルート＋呼び出し箇所＋全単位のシグネチャ → `ReachResult`
8. 計測＋到達 → `AllocationResult`（正確な分数）→ `Reconciliation`
9. 実行のディレクトリを作る → `report.md`。最後に `result/reconciliation.json` を書く（このファイルがあれば、最後まで書けた印）。

### Key Design Decisions

- **正確な分数**：按分は `bigint` の既約分数（`src/core/fraction.ts`）で計算します。表示のときだけ小数第 2 位で HALF_UP に丸めます。許容誤差なしで総量の整合を判定できます。
- **出力しない・プラグインを読まない**：`tsconfig.json` の `plugins` を消し、`noEmit` にします。コンパイラのホストの `writeFile` は内部エラーにします（`src/graph/callGraph.ts:123-125`）。対象ルートを変えません。
- **決定的な出力**：すべての一覧を、相対パス・シグネチャの辞書順に並べます（ロケールによらない `compareStrings`）。
  - 未解決は、相対パス・行・式・理由の順（`callGraph.ts:548-554`）。
  - 流れ込みの一覧は、相対パス・位置・メンバーの名前の順（`flowIndex.ts:119-121`）。
  - 実行ごとに変わるのは、実行 ID と開始時刻だけです。
- **信頼できない入力**：YAML のアンカー・別名・タグ・複数の文書を、字句の段階で拒みます。表示する値は、制御文字と双方向の制御を `\uXXXX` にし、200 コードポイントで切ります（`src/core/display.ts`）。
- **既存の実行を上書きしない**：実行のディレクトリは `recursive` なしの `mkdir` で作り、ファイルは `wx` で書きます（`src/output/runDirectory.ts:70`・`:84`）。入力の誤りでは何も作りません。実行のディレクトリは、到達解析が終わってから作ります（`src/cli.ts:179`）。
- **除外したファイルの扱い**：除外したファイルも、型の解決のためにプログラムの根に残します。値の流れの索引では「プロジェクトのソース」として受け口の鍵にします（`flowIndex.ts:126-129`）。ただし、候補の単位にはしません。除外したファイルの中の候補は外部として数えます（`callGraph.ts:322-325`）。
- **実装へ広げる（値の流れ）**：
  - 呼び出し先の宣言が値の持ち手なら、ソースの中でその受け口へ実際に流れ込む関数の値を候補にします（`callGraph.ts:348-399`、`flowIndex.ts`）。implements・extends の子のクラスの実装も候補にします。
    - 値の持ち手の種類：インターフェース・型のリテラルのメンバー、引数、分割代入の要素、変数、クラスのプロパティ、abstract のメソッド、上書きのあるメソッド。
    - 流れ込み：代入・実引数・JSX の属性・オブジェクトのリテラル・戻り値・展開。
  - 受け口の鍵は、宣言のノードの相対パスと位置です。たどりは幅優先で行います。
  - 上限は経由 5 段・戻り値 3 段・候補 50 件です（`flowIndex.ts:29-31`）。上限に当たらなかった受け口の結果は使い回します（`traceCache`）。
  - 既知の包み（`useCallback`・`memo`・`forwardRef`）は、最初の引数をそのまま見ます。
  - 推測で辺を作りません。たどれない値は「出どころ不明」とします。
- **出どころ不明は 1 つの真偽値**：`FlowResult.unknown`（`flowIndex.ts:41`）と `expand` の `unknown`（`callGraph.ts:352`）は、次のどれでも同じ `true` になります。理由の区別は残りません。
  - 外部の関数の呼び出しの戻り値（`flowIndex.ts:273`。例：`const navigate = useNavigate()`）
  - 外部の型のメンバー（`:319`）
  - any の値（`:257`）
  - リテラル・そのほかの式（`:289`）
  - 展開（`:242`）
  - 型チェッカーの例外（`:217`）
- **配列の分割代入は索引に入らない**：`indexNode` は、変数の宣言の名前が識別子のときだけ初期値を入れます（`flowIndex.ts:470`）。分割代入の要素は、自分の既定の値しか入れません（`:473`）。そのため、`const [x, setX] = useState()` の `setX` の受け口は流れ込みが 0 件で、`unknown` も立ちません。
- **起点と単位の認識の範囲**：
  - ファイル：対象ルート直下の `tsconfig.json` の `fileNames` のうち、`.ts`・`.tsx` を対象にする。`.d.ts`・`*.test|spec.ts(x)`・`__tests__`・`node_modules` は除く。`--exclude` の glob に当たったファイルも計測から外す。`references` はたどらない。
  - ルート：`createBrowserRouter`・`createHashRouter`・`createMemoryRouter` の第 1 引数のオブジェクトの配列と、`<Routes>` の中の `<Route>`。`path` は文字列リテラル、起点は `element` の JSX のタグだけ。
  - 単位：最上位の名前のある関数宣言、変数に入れた関数（`memo`・`forwardRef` で包んだものを含む）、既定のエクスポートの関数、最上位のクラスのメンバー。
  - 起点：ルートの `element` の単位に加え、機能の `units` に書いたシグネチャが全単位のシグネチャに完全一致すれば起点にする。起点が除外したファイルにあれば、入力の誤り（終了コード 1）。
  - 呼び出し：単位の中の呼び出し・`new`・JSX の要素と、呼び出しの引数・JSX の属性の値にある単位の参照（`callGraph.ts:516-535`）。取り込み先のないモジュールは外部。

### Improvement Opportunities

- `tsconfig.json` の `references` をたどる、または対象の tsconfig を指定できるようにする。
- ルートの `Component`・`lazy`・`useRoutes`・定数のパスに対応する。
- `createAnalysisContext` の二乗の探索を、索引に置き換える（[code-quality-assessment.md](code-quality-assessment.md)）。
- **（この意図）出どころの種類を区別して運ぶ**：`FlowResult` に「外部の関数の戻り値だけ」の印を足すなどして、`expand` の最後の枝で `NO_VALUE_FLOW` と外部を分ける。配列の分割代入の要素から、親の変数の宣言の初期値（外部の呼び出し）へたどる手当ても要る。
- **（この意図）未解決の全件を `result/` の下にファイルで出す**：`report.md` の 50 件の打ち切りの文（`reportMarkdown.ts:184`）を、そのファイルを指す文に直す。

## Interaction Diagrams

### fsa analyze の 1 回の実行

```mermaid
sequenceDiagram
  participant U as 利用者
  participant C as cli.main
  participant I as input.loadEntrypoints
  participant S as scan.scanProject
  participant M as measure.measureFile
  participant G as graph
  participant R as reach.computeReach
  participant A as allocation
  participant O as output
  U->>C: fsa analyze --project-root --entrypoints --exclude
  C->>C: parseArgs と parseExcludePatterns
  C->>I: YAML を読み確かめる
  I-->>C: EntrypointDefinition または InputError
  C->>S: tsconfig.json を読みファイルを列挙して除外を当てる
  S-->>C: ScannedProject
  C->>R: checkExcludedEntryPoints units
  loop 対象のファイルごと
    C->>M: 行の分類と単位
    M-->>C: FileMeasurement
  end
  C->>G: createAnalysisContext, readRoutes
  C->>R: checkExcludedEntryPoints routes
  C->>G: buildCallGraph FlowIndex.build を含む
  G-->>C: CallGraph
  C->>R: 機能ごとに起点から幅優先
  R-->>C: ReachResult と警告
  C->>O: createRunDirectory
  C->>A: allocate, reconcile
  A-->>C: AllocationResult, Reconciliation
  C->>O: writeReport のあと writeReconciliation
  C-->>U: 要約と終了コード 0 または 2
```

文の代わり：

1. 利用者が `fsa analyze` を動かすと、`cli.main` は引数と `--exclude` の glob を確かめる。
2. YAML を読み、対象ルートを走査して除外を当てる。当たらないパターンは警告にする。
3. 起点の `units` が除外したファイルにないかを確かめる。
4. ファイルごとに計測する。
5. プログラムを組み立ててルートを読み、ルートの起点も確かめる。入力の誤りなら、終了コード 1 で出力先には何も作らない。
6. 値の流れの索引を 1 度だけ作り、呼び出しのグラフを作る。
7. 機能ごとに到達をたどる。
8. ここで初めて実行のディレクトリを作る。
9. 按分と総量の整合を求め、`report.md`、最後に `result/reconciliation.json` を書く。
10. 整合が OK なら 0、NG なら 2 を返す。予期しない例外は 3 で、途中まで書いた実行のディレクトリを残す。

### 起点の決定と到達（②の中）

```mermaid
flowchart TD
  FU0[機能の units のシグネチャ] --> UM{全単位のシグネチャに一致するか}
  UM -- しない --> W3[警告 UNIT_NOT_FOUND]
  UM -- する --> B
  F[機能の routes の path] --> N[normalizeRoutePath]
  N --> M{一致するルートがあるか}
  M -- ない --> W1[警告 NO_ROUTE]
  M -- ある --> E{element が単位に当たるか}
  E -- 当たらない --> W2[警告 ELEMENT_NOT_UNIT]
  E -- 当たる --> B[起点の単位 距離 0]
  B --> BFS[呼び出し箇所を幅優先でたどる]
  BFS --> FU[featuresByUnit]
```

文の代わり：

- 機能の `units` の各シグネチャを、全単位のシグネチャと完全一致で照らす。なければ `UNIT_NOT_FOUND` の警告、あれば起点にする。
- 機能の各パスを正規化し、ルートの表と完全一致で照らす。ルートがなければ `NO_ROUTE`、`element` のタグが単位に当たらなければ `ELEMENT_NOT_UNIT` の警告を出して続ける。
- 当たった単位を起点（距離 0）にし、呼び出し箇所の辺を幅優先でたどる。単位ごとに、到達した機能の集合を作る。

### 呼び出し先の決定（`Resolver.resolveCallee`、callGraph.ts:248-285）

```mermaid
flowchart TD
  C[呼び出しの式] --> D{関数式 アロー関数 クラス式か}
  D -- はい --> X1[EXTERNAL]
  D -- いいえ --> E{添え字がリテラルでないか}
  E -- はい --> U1[DYNAMIC]
  E -- いいえ --> F{左端が取り込み先のないモジュールか}
  F -- はい --> X2[EXTERNAL]
  F -- いいえ --> P{広げる対象の宣言があるか}
  P -- ある --> EXP[expand の結果 EXPANDED]
  P -- ない --> G{宣言が 1 つの単位に当たるか}
  G -- はい --> UNIT[UNIT 辺を作る]
  G -- いいえ --> H{式の型が any か}
  H -- はい --> U2[RECEIVER_UNKNOWN]
  H -- いいえ --> I{宣言の分類}
  I -- 複数の候補 --> U3[AMBIGUOUS]
  I -- 本体のない宣言 --> U4[NO_IMPLEMENTATION]
  I -- 対象の外 または そのほか --> X3[EXTERNAL]
```

文の代わり：

- 関数式などそのものの呼び出しは外部にする。リテラルでない添え字は `DYNAMIC`、取り込み先のないモジュールの記号は外部にする。
- 記号の宣言のうちに広げる対象（`targetKindOf`）が 1 つでもあれば、`expand` の結果を返す。
- 広げる対象がなければ、今までどおりに決める。
  - 宣言が 1 つの単位に当たれば辺を作る。
  - 型が `any` なら `RECEIVER_UNKNOWN`。
  - 候補が複数なら `AMBIGUOUS`。
  - 本体のない宣言なら `NO_IMPLEMENTATION`。
  - 対象のファイルの外の宣言などは外部。
- 例外は `RESOLVER_ERROR`。
- 外部の依存の型のメンバーだけを受け口に持つ「オブジェクトの」分割代入の要素は、広げる対象にしない。今までどおり外部になる（`callGraph.ts:312-315`）。「配列の」分割代入の要素は、この例外に当たらず広げる対象になる。

### 実装へ広げた結果（`Resolver.expand`、callGraph.ts:348-399）

```mermaid
flowchart TD
  T[広げる対象の宣言ごとに受け口をたどる] --> L{上限に当たったか または 候補の単位が 50 を超えたか}
  L -- はい --> FL[今までの辺だけ FLOW_LIMIT]
  L -- いいえ --> U{候補の単位が 1 つ以上か}
  U -- はい --> E1[辺を作る unknown なら PARTIAL_FLOW]
  U -- いいえ --> C{候補はあるか}
  C -- ある すべて除外したファイルか単位の外 --> E2[外部 1 件 unknown なら PARTIAL_FLOW]
  C -- ない --> I{継承だけの対象で unknown でないか}
  I -- はい --> NI[NO_IMPLEMENTATION]
  I -- いいえ --> NV[NO_VALUE_FLOW 辺も外部の数もなし]
```

文の代わり：

- 上限に当たったか、候補の単位が 50 を超えたら、今までの辺だけを残して `FLOW_LIMIT` を記録する。
- 候補の単位があれば辺を作る。出どころ不明が混ざれば `PARTIAL_FLOW` も記録する。
- 候補はあるがすべて除外したファイルか単位の外なら、外部 1 件に数える（不明が混ざれば `PARTIAL_FLOW`）。
- 候補が 0 のとき：
  - 継承だけの対象で不明がなければ `NO_IMPLEMENTATION`。
  - それ以外はすべて `NO_VALUE_FLOW`。流れ込みがないものと、出どころがすべて不明なもの（外部の関数の戻り値を含む）が、ここで同じ扱いになる。この意図が変える分かれ目。
