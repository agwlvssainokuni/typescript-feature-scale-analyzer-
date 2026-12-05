# コードのまとめ（Code Summary）— TypeScript 版 fsa の PoC

## 使い方

```bash
npm install
node src/cli.ts analyze --project-root test/fixtures/react-app --entrypoints test/fixtures/react-app/entrypoints.yaml --output-dir ./fsa-out
```

- 必要なもの：Node.js 24 以上（TypeScript のソースを型の除去でそのまま動かす。ビルドの手順はない）。
- 出力：`<出力先>/<実行ID>/report.md` と `<出力先>/<実行ID>/result/reconciliation.json`。
- 終了コード：0（総量の整合が OK）、1（入力の誤り）、2（総量の整合が NG）、3（内部エラー）。

## 作ったファイル・変えたファイル

| パス | 中身 |
|---|---|
| `package.json`・`package-lock.json` | 依存は `typescript@6.0.3` と `yaml@2.9.1` だけ（版を固定） |
| `tsconfig.json` | `strict`・`noEmit`・`nodenext`・`erasableSyntaxOnly`・`types: []` |
| `.gitignore`（人のファイル） | 末尾に `node_modules/` と `fsa-out/` の 2 行だけを足した（計画の Step 1） |
| `src/cli.ts` | 起動の入口・各段階の順番・進み具合と要約・誤りの表示・終了コード |
| `src/core/fraction.ts`・`display.ts`・`errors.ts` | 分数、表示の加工と `HALF_UP` の丸め、入力の誤りと内部エラー |
| `src/input/entrypoints.ts` | エントリポイント定義の YAML の読み込みと確かめ |
| `src/scan/project.ts` | `tsconfig.json` の読み込み（`plugins` は消して読む）と対象ファイルの列挙 |
| `src/measure/lines.ts`・`units.ts` | 行の分類、単位の収集とシグネチャ、行の帰属、解析不可 |
| `src/graph/callGraph.ts`・`routes.ts` | 型チェッカーによる呼び出し箇所・外部・未解決、ルート定義の読み取り |
| `src/reach/reach.ts` | 起点の決定と幅優先のたどり |
| `src/allocation/allocate.ts` | `EQUAL_REACH` の按分、単位の外の行の比率、枠、内訳、総量の整合、丸めの注記 |
| `src/output/runDirectory.ts`・`reconciliation.ts`・`reportMarkdown.ts` | 実行のディレクトリ、`reconciliation.json`、`report.md` |
| `src/types/node-shim.d.ts` | 使っている Node.js の API だけの型の宣言（`@types/node` を入れないため） |
| `test/*.test.ts`（8 ファイル） | 単体と end-to-end のテスト 35 件 |
| `test/fixtures/react-app/` | React のフィクスチャ（ルート 2 形式・2 画面・memo・共有のフック・未到達の関数など 12 ファイルと、除外を確かめる `.d.ts`・`.test.ts`） |

## 実装の主な判断

- **TypeScript 6.0.3 のコンパイラ API**：7.x はネイティブ版で JavaScript から使える API を持たないため、6.x を使う。
- **コメントの範囲**：構文木の各字句の前のコメントの範囲（`forEachLeadingCommentRange`）だけから集める。後ろのコメントは次の字句の前の空白類に含まれるので、これで全部を覆える。JSX のテキストの中の `//` をコメントと読み違えないよう、JSX のテキストからは探さない。
- **`memo` の判定**：取り込み文のモジュール名が `react` であることで判定する（要求の分析のレビューの指摘 R-08 への対応）。`react` を入れていないと包んだコンポーネントの型が `any` になるため、呼び出し先の宣言が単位に当たればそれを使い、当たらないときだけ `any` の判定をする。
- **構文の誤りの取り出し**：`SourceFile` の `parseDiagnostics` を使う。公開されていない項目なので、TypeScript の版を上げるときに壊れるおそれがある。
- **シグネチャの細部**：static の getter は `<クラス名>.static:get:<名前>`。計算したメンバー名は空白を除いて書く。
- **読めないファイル**：行数 0 の解析不可にし、理由は `cannot read file: <例外の名前>`（Java 版 7.11 に合わせた）。
- **report.md の細部**：2 節に内訳の正確な分数の表、3 節に枠の正確な値の列、4 節に起点が見つからなかった機能の表を置く。未解決の呼び出しが 50 件を超えたら「ほかに N 件」とだけ書く。
- **テストのための差し込み**：`main(argv, env)` に、時刻・乱数・按分の結果の後処理（`postAllocate`）・標準出力と標準エラー・作業ディレクトリを渡せる。

## テストの結果

| コマンド | 結果 |
|---|---|
| `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` | 37 件中 37 件が通過（core 5、input 4、scan 3、measure 7、graph 7、reach 2、allocation 4、e2e 5） |
| `npx tsc --noEmit -p tsconfig.json` | 誤り 0 件 |
| `grep -rnE "node:http\|node:net\|node:https\|child_process\|fetch\(\|\.emit\(\|plugins" src/` | `src/scan/project.ts` の `delete compilerOptions.plugins;`（plugins を読み込まないための行）だけ |

フィクスチャでの実行：ファイル 12 件、単位 14 件、呼び出し箇所 10 件、未解決の呼び出し 1 件（`props.format(...)` が `NO_IMPLEMENTATION`）、総量の整合 `OK`、終了コード 0。到達した単位は `ORDERS` が 7、`CUSTOMERS` が 5。

カバレッジは測っていない（poc の Minimal の方針に行のカバレッジの下限はない）。

## レビューの指摘への対応（ゲートで依頼された変更）

- **根の `index` ルート（指摘 R-01）**：`src/graph/routes.ts` で `index` のルートのパスも正規化し、根の `index` ルートと、根のレイアウトの直下の `index` ルートが `/` になるようにした。`test/graph.test.ts` に、オブジェクトの配列と JSX の 2 つの書き方の 4 つの場合が `/` になり、`path: /` の機能の起点に当たるテストを足した。
- **NFR4 のテスト（指摘 R-03）**：`test/graph.test.ts` に、`plugins` を書いた `tsconfig.json` のプロジェクトを解析してもプラグインが読み込まれず出力のファイルもできないこと、ホストの `writeFile` を呼ぶと内部エラーになることのテストを足した。このテストのために、`src/graph/callGraph.ts` の `AnalysisContext` にコンパイラのホスト（`host`）の項目を足した（動きは変えていない）。
- **注意（指摘 R-02）**：`react` を入れていない対象では、`useState` の戻り値の `setA(1)` のように、取り込めない関数の戻り値から出た値の呼び出しが `any` の型になり、`RECEIVER_UNKNOWN` の未解決になると見込まれる（要求 FR4.4 は取り込めない記号への呼び出しだけを外部とするので、要求どおりの動き）。実際のアプリで試すと未解決が増えるおそれがある。
- **注意（指摘 R-04）**：型の誤りで同じ名前の関数宣言が重なるファイルがあると、シグネチャの重複で内部エラー（終了コード 3）になり、実行全体が止まる（要求 FR3.4 どおり）。PoC の結果を見て、解析不可として続けるかを全範囲の作業で決める。

## 書いたが動かしていないテスト

なし。書いたテストはすべて動かした。CI はこの作業にない（範囲外）。

## 計画と違うところ

- `src/types/node-shim.d.ts` を足した（計画の依存に `@types/node` がなく、`tsc --noEmit` が `node:fs` などを解決できないため）。`@types/node` を正式な依存にするかは、全範囲の作業で決める。
- 計画の Step 7 はコメントの範囲を前と後ろの両方の関数で集めるとしていたが、前のコメントの関数だけにした（上の判断のとおり）。
- 関数の型の props の呼び出し（`props.onX()`）は、要求 FR4.5 のとおり `NO_IMPLEMENTATION` の未解決になる。React のアプリでは件数が増えやすい（実際のアプリで試すときに注意）。
