# アーキテクチャ

## Architecture Analysis

### System Overview

1 つのプロセスで最後まで動く、単一パッケージの CLI です。`src/cli.ts` の `main` が入力の確かめ → ①規模計測 → ②到達解析 → ③按分と出力 の順に各モジュールを呼びます。ネットワーク・データベース・常駐のプロセスはありません。外界との接点は、読み取り専用の対象ルート、エントリポイント定義の YAML、新しく作る出力先の実行のディレクトリの 3 つです。

### Architectural Style

モノリシックな **パイプライン（パイプとフィルター）** 型です。各段は前の段の結果を値で受け取り、次の段へ値を返します（例：`allocate` は構文木を使わず、計測と到達の結果だけを受け取る：`src/allocation/allocate.ts:13-27`）。副作用（ファイルの書き込み）は `src/output/` に閉じ、時刻・乱数・標準出力は `CliEnvironment`（`src/cli.ts:27-35`）として外から差し替えられます。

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
  input --> core[core]
  scan --> core
  measure --> core
  graph --> core
  allocation --> core
  output --> core
```

文の代わり：`cli` がすべての段を呼ぶ。`graph` は `measure`（単位・行）と `scan`（tsconfig の設定）に、`reach` は `graph/routes` のパスの正規化に、`allocation` は `measure` の型に、`output` は `allocation`・`graph`・`reach` の型に依存する。すべての段が `core`（分数・誤り・表示の加工）を使う。循環はない。各部品の責務は [component-inventory.md](component-inventory.md) を見てください。

### Data Flow

1. 引数 → `EntrypointDefinition`（機能と起点のパス）
2. 対象ルート → `ScannedProject`（対象のファイルの一覧と、`plugins` を消し `noEmit` にしたコンパイラの設定）
3. 各ファイル → `FileMeasurement`（行の分類、単位、単位の中・外・未帰属の行数）
4. `ScannedProject`＋計測 → `AnalysisContext`（`ts.Program` と型チェッカー、宣言から単位への索引）→ `RouteTable` と `CallGraph`
5. 機能（`routes` と `units`）＋ルート＋呼び出し箇所＋全単位のシグネチャ → `ReachResult`（単位ごとの到達した機能の集合と警告）
6. 計測＋到達 → `AllocationResult`（正確な分数）→ `Reconciliation`
7. → `report.md`、最後に `result/reconciliation.json`（あれば最後まで書けた印）

### Key Design Decisions

- **正確な分数**：按分は `bigint` の既約分数（`src/core/fraction.ts`）で計算し、表示のときだけ小数第 2 位で HALF_UP に丸める。許容誤差なしで総量の整合を判定できる。
- **出力しない・プラグインを読まない**：`tsconfig.json` の `plugins` を消し、`noEmit` にし、コンパイラのホストの `writeFile` を内部エラーにする（`src/scan/project.ts:98-101`、`src/graph/callGraph.ts:99-101`）。対象ルートを変えない。
- **決定的な出力**：すべての一覧を相対パス・シグネチャの辞書順（ロケールによらない `compareStrings`）に並べる。実行ごとに変わるのは実行 ID と開始時刻だけ。
- **信頼できない入力**：YAML のアンカー・別名・タグ・複数の文書を字句の段階で拒み、表示する値は制御文字・双方向の制御を `\uXXXX` にし 200 コードポイントで切る（`src/core/display.ts`）。
- **既存の実行を上書きしない**：実行のディレクトリは `recursive` なしの `mkdir` で作り、ファイルは `wx` で書く（`src/output/runDirectory.ts`）。
- **起点と単位の認識の範囲（実アプリで重要）**：
  - ファイル：対象ルート直下の `tsconfig.json` の `fileNames` のうち `.ts`・`.tsx`（`.d.ts`・`*.test|spec.ts(x)`・`__tests__`・`node_modules` を除く、`src/scan/project.ts:27-35`）。`references` はたどらない。利用者が除外を指定する手段（glob）はない。計測の対象（`files`）とは別に、`fileNames` のすべてを型の解決のためのプログラムの根（`programFiles`）にする（`project.ts:101`）。
  - ルート：`createBrowserRouter`・`createHashRouter`・`createMemoryRouter` の第 1 引数のオブジェクトの配列と、`<Routes>` の中の `<Route>`。`path` は文字列リテラル、起点は `element` の JSX のタグだけ。
  - 単位：最上位の名前のある関数宣言、変数に入れた関数（`react` の `memo`・`forwardRef` で包んだものを含む）、既定のエクスポートの関数、最上位のクラスのメンバー。
  - 起点：ルートの `element` の単位に加え、機能の `units` に書いたシグネチャが全単位のシグネチャに完全一致すれば起点にする（一致しなければ `UNIT_NOT_FOUND` の警告、`src/reach/reach.ts:91-94`）。
  - 呼び出し：単位の中の呼び出し・`new`・JSX の要素、呼び出しの引数と JSX の属性の値にある単位の参照。取り込み先のないモジュールは外部。代入・オブジェクトのリテラル・戻り値で渡した単位は辺にしない。
  - **呼び出し先の決定（この意図の中心）**：記号の宣言の構文の種類だけで決める（`src/graph/callGraph.ts:181-216`）。単位の索引に当たれば UNIT、本体のない宣言（`MethodSignature`・`PropertySignature`・呼び出し／構築のシグネチャ・本体のない関数・`abstract`／`declare`）なら `NO_IMPLEMENTATION`、それ以外（引数・分割代入・変数・クラスのプロパティ・単位でない局所の関数）は EXTERNAL。インターフェースや関数の型の先にある実装を探す処理はなく、`NO_IMPLEMENTATION` と「値を通した」EXTERNAL の呼び出しでは到達がそこで止まる。詳しくは下の図「呼び出し先の決定」。

### Improvement Opportunities

- `tsconfig.json` の `references` をたどる、または対象の tsconfig を指定できるようにする。
- ルートの `Component`・`lazy`・`useRoutes`・定数のパスへの対応。
- `createAnalysisContext` の二乗の探索を索引に置き換える（[code-quality-assessment.md](code-quality-assessment.md)）。
- インターフェース・関数の型・props・ref を通した呼び出しを、実装の単位（実装するクラスのメンバー、値として渡された単位、実装を含む単位）へ広げる。候補は TypeScript の言語サービスの `getImplementationAtPosition`、または型チェッカーで単位の型をインターフェースに照らす方法（この意図）。
- 計測の対象を glob で除く `--exclude`（この意図）。除いたファイルも型の解決のためにプログラムには残すのが自然で、そのとき除いたファイルの宣言は対象の外として EXTERNAL になる。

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
  U->>C: fsa analyze --project-root --entrypoints
  C->>I: YAML を読み確かめる
  I-->>C: EntrypointDefinition または InputError
  C->>S: tsconfig.json を読みファイルを列挙
  S-->>C: ScannedProject
  loop 対象のファイルごと
    C->>M: 行の分類と単位
    M-->>C: FileMeasurement
  end
  C->>O: createRunDirectory
  C->>G: createAnalysisContext, readRoutes, buildCallGraph
  G-->>C: RouteTable, CallGraph
  C->>R: 機能ごとに起点から幅優先
  R-->>C: ReachResult と警告
  C->>A: allocate, reconcile
  A-->>C: AllocationResult, Reconciliation
  C->>O: writeReport, writeReconciliation
  C-->>U: 要約と終了コード 0 または 2
```

文の代わり：利用者が `fsa analyze` を動かすと、`cli.main` はまず入力を確かめ（誤りなら終了コード 1 で出力先には何も作らない）、ファイルごとに計測してから実行のディレクトリを作る。続いてプログラムを組み立ててルートと呼び出しのグラフを作り、機能ごとに到達をたどり、按分と総量の整合を求めて `report.md`、最後に `reconciliation.json` を書く。整合が OK なら 0、NG なら 2 を返す。予期しない例外は 3 で、途中まで書いた実行のディレクトリを残す。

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

文の代わり：機能の `units` の各シグネチャは全単位のシグネチャと完全一致で照らし、なければ `UNIT_NOT_FOUND` の警告、あれば起点にする。機能の各パスを正規化してルートの表と完全一致で照らし、ルートがなければ `NO_ROUTE`、`element` のタグが単位に当たらなければ `ELEMENT_NOT_UNIT` の警告を出して続ける。当たった単位を起点（距離 0）にし、呼び出し箇所の辺を幅優先でたどって、単位ごとに到達した機能の集合を作る。

### 呼び出し先の決定（`Resolver.resolveCallee`）

```mermaid
flowchart TD
  C[呼び出しの式] --> D{関数式 アロー関数 クラス式か}
  D -- はい --> X1[EXTERNAL]
  D -- いいえ --> E{添え字がリテラルでないか}
  E -- はい --> U1[DYNAMIC]
  E -- いいえ --> F{左端が取り込み先のないモジュールか}
  F -- はい --> X2[EXTERNAL]
  F -- いいえ --> G{宣言が 1 つの単位に当たるか}
  G -- はい --> UNIT[UNIT 辺を作る]
  G -- いいえ --> H{式の型が any か}
  H -- はい --> U2[RECEIVER_UNKNOWN]
  H -- いいえ --> I{宣言の分類}
  I -- 複数の候補 --> U3[AMBIGUOUS]
  I -- 本体のない宣言 --> U4[NO_IMPLEMENTATION]
  I -- 対象の外 または そのほか --> X3[EXTERNAL]
```

文の代わり：関数式などそのものの呼び出しは外部、リテラルでない添え字は `DYNAMIC`、取り込み先のないモジュールの記号は外部。記号の宣言が 1 つの単位に当たれば辺を作る。当たらなければ、型が `any` なら `RECEIVER_UNKNOWN`、候補が複数なら `AMBIGUOUS`、本体のない宣言（インターフェースのメソッド・関数の型のプロパティなど）なら `NO_IMPLEMENTATION`、対象のファイルの外の宣言や引数・変数などの単位でない宣言は外部とする。例外は `RESOLVER_ERROR`。`UNIT` 以外では辺を作らないので、到達はそこで止まる。
