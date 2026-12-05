# 開発者のコードの走査（precision-exclude）

## Developer Code Scan Results

意図（解析の精度の改善と対象の範囲の指定）にかかわる範囲を絞って深く読んだ、FOCUSED の走査です。深さは Standard。既存の CodeKB（意図 real-app-trial、コミット 9c6aeef）は STALE で、その後 `units`（関数を起点にする入力）の対応が入りました（コミット 7145be3：`src/cli.ts`・`src/input/entrypoints.ts`・`src/reach/reach.ts`・`src/output/reportMarkdown.ts` とテスト）。テスト・ビルド・プログラムは動かしていません。

### Scan Coverage
- **Analyzed deeply**:
  - src/graph/（`callGraph.ts` 378 行・`routes.ts` 168 行）
  - src/scan/（`project.ts` 114 行）
  - src/input/（`entrypoints.ts` 311 行）
  - src/reach/（`reach.ts` 124 行）
  - src/cli.ts（215 行）
  - test/（`*.test.ts` 8 ファイル・42 件、`test/fixtures/react-app/` の主なファイル）
- **Skimmed only**:
  - src/measure/（`units.ts` の単位の認識の部分を行の番号で確かめただけ）
  - src/output/（`reportMarkdown.ts` の `units` の警告の列だけ）
  - src/types/（`node-shim.d.ts` の `node:path` の宣言だけ。`matchesGlob` の宣言はない）
  - src/core/・src/allocation/（前回の CodeKB の記述のまま。今回は開いていない）
  - samples/mastersmith2/（`results.md` の 2.3・2.4・2.7・4 節の数字、`count-lines.ts` と `entrypoints.yaml` の先頭）
  - ルートの `package.json`・`tsconfig.json`・`.gitignore`
- **Left out**:
  - node_modules/
  - fsa-out/
  - .idea/
  - AI-DLC の導入物（.claude/、aidlc/ のうち既存の CodeKB 以外、`.gitignore` の AI-DLC の節、aidlc.settings.local.json）

### Packages Found
- `typescript-feature-scale-analyzer`（bin `fsa`）— CLI の単一パッケージ — TypeScript（Node 24 で型を消して直接実行）— React＋TypeScript のアプリの機能ごとのコード規模を数える PoC

### Build System
- **Type**: npm（lockfileVersion 3）。ビルドの段なし（`node src/cli.ts`）
- **Config Files**: `package.json`、`package-lock.json`、`tsconfig.json`（`include: ["src","test"]`、`exclude: ["test/fixtures","node_modules"]`。`samples/` は型の確かめの外）
- **Build Dependencies**: `cli` → `input`・`scan`・`measure`・`graph`・`reach`・`allocation`・`output`。`graph` → `scan`・`measure`。`reach` → `graph`（`normalizeRoutePath`）・`input`（型）・`scan`（`compareStrings`）

### APIs Discovered
- CLI — `src/cli.ts` — サブコマンド 1（`analyze`）、引数 3（`--project-root`・`--entrypoints`・`--output-dir`）。`OPTIONS`（`cli.ts:66`）に固定で、`--exclude` はまだない
- 入力の YAML — `src/input/entrypoints.ts` — 最上位のキー 2（`schemaVersion`・`features`）、機能のキー 4（`featureId`・`description`・`routes`・`units`）。除外の指定のキーはない
- 内部の関数 — `scanProject`・`isTargetRelativePath`・`createAnalysisContext`・`Resolver.resolveCallee`・`Resolver.resolveReference`・`buildCallGraph`・`readRoutes`・`computeReach`

### Frameworks & Libraries
- typescript — 6.0.3 — コンパイラ API（tsconfig の読み取り、`ts.Program`、型チェッカー）。言語サービス（`getImplementationAtPosition` など）は使っていない
- yaml — 2.9.1 — エントリポイント定義の YAML
- glob のライブラリ — なし（`package.json` に依存がなく、`node-shim.d.ts` にも `path.matchesGlob`・`fs.globSync` の宣言がない）

### Test Coverage
- **Test Directories**: `test/`（8 ファイル・42 件：core 5・input 7・scan 3・measure 7・graph 7・reach 3・allocation 4・e2e 6）、`test/fixtures/react-app/`
- **Test Frameworks**: `node:test`・`node:assert/strict`
- **Coverage Config**: absent

### Code Quality Indicators
- **Linting**: なし（ESLint・Prettier の設定なし。`npm run typecheck` の `tsc --noEmit` だけ）
- **CI/CD**: なし
- **Documentation**: README なし。日本語の JSDoc が要求の ID を引く。TODO・FIXME・抑止のコメントは 0 件

### Technical Debt Signals
- 呼び出し先の決定が「宣言の構文の種類」だけで EXTERNAL と NO_IMPLEMENTATION を分ける（`src/graph/callGraph.ts:131-144`・`:181-199`）。本体のない宣言（`MethodSignature`・`PropertySignature`・`CallSignature`・`ConstructSignature`・本体のない関数・`abstract`／`declare`）は NO_IMPLEMENTATION、それ以外の単位でない宣言（引数・分割代入の束縛・変数・クラスのプロパティ）は**理由なしの EXTERNAL** になり、要確認にも出ない
- `createAnalysisContext` の二乗の探索（`callGraph.ts:82`・`:113`）、`ownerOf` の線形の探索（`:295-298`）
- `stripParens` が `callGraph.ts:123`（`!`・`as`・`satisfies` も外す）と `routes.ts:40`（括弧だけ）で 2 つ
- `compareStrings` が `scan` にある（`reach`・`graph` などが `scan` に依存）
- `scanProject` の対象の判定が固定の規則（`isTargetRelativePath`、`project.ts:24-35`）だけで、利用者が対象を絞る手段がない

## 呼び出しの解決の現状（意図の中心）

`buildCallGraph`（`callGraph.ts:305-378`）は、単位の中の `CallExpression`・`NewExpression`・JSX の開始の要素を `Resolver.resolveCallee` で決め、呼び出しの引数と JSX の属性の値を `resolveReference` で単位に当たるときだけ `REFERENCE` の辺にします。

`resolveCallee`（`:219-249`）の順：
1. 関数式・アロー関数・クラス式そのものは EXTERNAL。
2. 要素のアクセスの添え字がリテラルでなければ `DYNAMIC`。
3. 左端の識別子が取り込み先の見つからないモジュールの記号なら EXTERNAL。
4. 名前の節の記号（別名は解く）の宣言を `fromDeclarations` で分類。1 つの単位だけなら UNIT。
5. 単位でなければ、式の型が `any` なら `RECEIVER_UNKNOWN`、それ以外は `fromDeclarations` の結果（EXTERNAL・`AMBIGUOUS`・`NO_IMPLEMENTATION`）。
6. 例外は `RESOLVER_ERROR`。

`declTarget`（`:181-199`）：対象のファイルの外の宣言は EXTERNAL。単位の索引（`unitByDeclaration`、鍵は `nodeKey(相対パス, 宣言)`）に当たれば UNIT。クラスの宣言は `new` なら `constructor`、JSX なら `render` のメンバー。本体のない宣言は NO_IMPLEMENTATION、それ以外は EXTERNAL。

形ごとの今の扱い（コードからの読み取り。動かしてはいない）：

| 呼び出しの形 | 記号の宣言 | 今の結果 |
|---|---|---|
| `api.save()`（`api: Api`、`interface Api { save(): void }`） | `MethodSignature` | `NO_IMPLEMENTATION`（`test/graph.test.ts:97` が確かめる） |
| `props.onSelect(id)`（型リテラル・インターフェースの関数の型のプロパティ） | `PropertySignature` | `NO_IMPLEMENTATION` |
| `ref.current.isLatest(g)`（`useRef<Guard>` の `Guard` がインターフェース） | `MethodSignature` | `NO_IMPLEMENTATION` |
| `abstract` のメソッド・`declare function` | 本体なし | `NO_IMPLEMENTATION` |
| `load()`（引数 `load: () => T[]`） | `Parameter` | EXTERNAL（要確認に出ない） |
| `const { onSave } = props; onSave()` | `BindingElement` | EXTERNAL（要確認に出ない） |
| `const fn = props.onX; fn()` | `VariableDeclaration` | EXTERNAL |
| `this.cb()`（`private cb: () => void`） | `PropertyDeclaration` | EXTERNAL |
| `ref.current.focus()`（DOM） | `lib.dom.d.ts` | EXTERNAL（対象のファイルの外） |
| 単位をそのまま引数・JSX の属性に渡す `onClick={submitOrder}` | 単位 | `REFERENCE` の辺（渡した側から到達） |
| 単位を代入・オブジェクトのリテラル・戻り値で渡す | — | 辺にしない（`graph.test.ts:75` が「代入の参照は数えない」を確かめる） |

## 走査の対象の選び方の現状

- `scanProject`（`project.ts:46-102`）は対象ルート直下の `tsconfig.json` だけを読み、`parsed.fileNames` から `isTargetRelativePath` に通るもの（`.ts`・`.tsx`、`.d.ts`・`node_modules`・`__tests__`・`*.test|spec.ts(x)` を除く、対象ルートの外を除く）を辞書順に `files` にします。
- `programFiles` は `parsed.fileNames` のすべてで、型の解決のためにプログラムの根になります。計測の対象（`files`）とプログラムの根は別です。
- 除外の glob・利用者の指定はありません。`cli.ts` の `OPTIONS` は 3 つで固定、YAML にも対象のキーはありません。
- `samples/mastersmith2/count-lines.ts` も `scanProject` をそのまま呼ぶため、`scanProject` の引数を変えるとこの補助スクリプトにも影響します。

## Handoff Summary
- **Intent-relevant finding**: 本体のない宣言を指す呼び出しは、宣言の構文だけで `NO_IMPLEMENTATION` にされ（`src/graph/callGraph.ts:131-144`・`:194-196`）、実装の単位への辺を作らないので到達が止まります。実装を探す仕組み（インターフェースを実装するクラス・オブジェクト、関数の型の値として渡された単位）はありません。同じ「値を通した呼び出し」でも、宣言が引数・分割代入・変数・クラスのプロパティなら理由なしの EXTERNAL になり（`:197-198`）、`NO_IMPLEMENTATION` の件数に出ません。対象の選び方は `isTargetRelativePath` の固定の規則だけで（`src/scan/project.ts:27-35`）、除外の指定はありません。
- **Risks / follow-up**:
  - 実装への広げ（fan out）は、実装を「単位」に写す必要があります。単位は最上位の関数・`memo`／`forwardRef`・既定のエクスポート・最上位のクラスのメンバーだけなので（`src/measure/units.ts`）、オブジェクトのリテラルのメソッドや局所の関数の実装は、それを含む単位（`ownerOf` と同じ考え）に写すか、写せないものとして扱うかを決める必要があります。
  - mastersmith2 の `src` の `NO_IMPLEMENTATION` 100 件のうち、フックの戻り値・props の関数（26 件）などの実装は、すでに到達している単位の中の局所の関数であることが多いと見られ、広げても未到達の割合はあまり動かない可能性があります。改善の前後の比べ方（未到達の割合と `NO_IMPLEMENTATION` の件数）を要求で先に決めるとよいです（`samples/mastersmith2/results.md` 5 節）。
  - 広げ方の候補：TypeScript の言語サービスの `getImplementationAtPosition`（今は使っていない）か、型チェッカーで対象の単位・クラスのメンバーの型をインターフェースに照らすか。前者は精度が高い一方、`createAnalysisContext` のホストを言語サービスのホストに替える必要があり、性能（388 ファイルで呼び出しのグラフが約 2.4 秒）に効きます。
  - 引数・分割代入の EXTERNAL を広げの対象に入れるかを決める必要があります。入れると要確認の件数の意味（`NO_IMPLEMENTATION` の比べ方）が前後で変わります。
  - 広げた辺の種類：`CallKind`（`CALL`・`NEW`・`JSX`・`REFERENCE`）と `ReachKind`（`ENTRY_POINT`・`DIRECT`）に新しい値を足すと、`report.md`・テストの期待値（`graph.test.ts:75-102`、`e2e.test.ts:113-115` の `ORDERS` 7 単位・`CUSTOMERS` 5 単位・`NO_IMPLEMENTATION（1 件）`）が変わります。
  - 除外の glob：除外したファイルは計測の `files` から外しても、型の解決のため `programFiles` には残すのが自然です。その場合、除外したファイルの宣言は `declTarget` で EXTERNAL になります（`isTargetSourceFile`）。glob の照合は依存がないため、Node 24 の `path.matchesGlob` を使うなら `src/types/node-shim.d.ts` に宣言を足すか、自前の照合を書く必要があります。総量（`grandTotals`）が除外の分だけ減ることを、総量の整合と `count-lines.ts` の突き合わせで扱う必要があります。
