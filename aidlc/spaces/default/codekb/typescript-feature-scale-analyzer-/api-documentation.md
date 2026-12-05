# API の文書

HTTP・GraphQL・gRPC などのネットワークの API はありません。外に見える面は、次の 4 つです。

- CLI
- 入力ファイルの形
- 出力ファイルの形
- 比べの補助スクリプト

内部の関数の面は [component-inventory.md](component-inventory.md) にあります。

## CLI

```text
fsa analyze --project-root <対象ルート> --entrypoints <エントリポイント定義> [--output-dir <出力先>] [--exclude <glob>]...
fsa --help | fsa analyze --help
```

- 動かし方：`npm run fsa -- analyze ...`、または `node src/cli.ts analyze ...`。`package.json` の `bin.fsa` も `src/cli.ts` です。Node.js 24 以上が要ります。
- 引数の書き方：`--name value` と `--name=value` のどちらも書けます。
  - 知らない引数・値の欠け・くり返しは入力の誤りです。ただし `--exclude` だけはくり返して書けます（`src/cli.ts:74-76`）。
  - `--project-root`（必須）：直下に `tsconfig.json` のあるディレクトリ。
  - `--entrypoints`（必須）：エントリポイント定義の YAML。
  - `--output-dir`（任意）：既定は `./fsa-out`。作業ディレクトリからの相対です。
  - `--exclude`（任意、何度でも）：対象ルートからの相対パス（`/` 区切り）の全体に当てる glob です。大文字と小文字を区別します。
    - `**` は 0 個以上のディレクトリ、`*` は `/` を含まない 0 文字以上、`?` は `/` 以外の 1 文字に当たります。
    - 書き方の誤りは、すべて集めて入力の誤りにします。
    - どのファイルにも当たらないパターンは、警告にして続けます。
- 標準出力：段ごとの進み（①②③）と要約の行です。要約には、未解決の呼び出しの総数と出力先を書きます（`cli.ts:225`）。
- 標準エラー：入力の誤り（最大 20 件）、除外の警告、起点の警告、内部エラーを書きます。

| 終了コード | 意味 |
|---|---|
| 0 | 総量の整合 OK |
| 1 | 入力の誤り（出力先には何も作らない） |
| 2 | 総量の整合 NG（結果はすべて書く） |
| 3 | 内部エラー（途中まで書いた実行のディレクトリを残す） |

## 入力：エントリポイント定義（YAML）

```yaml
schemaVersion: "1.0"          # 任意。1.x の文字列
features:                     # 必須。1 件以上
  - featureId: ORDERS         # 必須。[A-Za-z0-9_-]{1,64}、一意
    description: 受注一覧      # 任意。文字列
    routes:                   # routes と units の少なくとも一方。1 件以上
      - path: /orders         # 必須。空でない文字列
    units:                    # 任意。起点の関数のシグネチャ。1 件以上
      - src/pages/OrdersPage.tsx#OrdersPage   # <対象ルートからの相対パス>#<名前>、空白なし、機能の中で一意
```

- `units` のシグネチャ：
  - `--project-root` からの相対パス（`/` 区切り）で書きます。定義のファイルの置き場所には左右されません。
  - 計測した単位のシグネチャに完全一致しなければ、警告 `UNIT_NOT_FOUND` を出します（誤りにはしません）。
  - 起点のファイルが除外したファイルなら、入力の誤りです。
- YAML の書き方：
  - 知らないキーは誤りです。
  - アンカー・別名・タグ・`%TAG`・2 つめ以降の文書は、字句の段階で誤りにします。
  - 誤りは止めずに集め、行の順に示します。
- `path` は正規化してから、コードから読んだルートのパスと**完全一致**で照らします。正規化では、先頭の `/` を 1 つにし、末尾の `/` を除きます。

## 出力：`<出力先>/<実行ID>/`

実行 ID は `yyyyMMddTHHmmssZ-<16 進 8 桁>`（UTC）です。

- 同じ名前が既にあれば、別の乱数で最大 16 回作り直します。既存のディレクトリには書きません。
- すべてのファイルは `writeNewFile` で新しく作ります（`wx`）。UTF-8・BOM なし・LF で、CR を含めば内部エラーにします。
- 今書くファイルは次の 2 つだけです。e2e のテストがこれを確かめています（`test/e2e.test.ts:166`）。

### `report.md`（日本語）

1. 総量の整合
2. 機能別の規模（表示の値と、内訳の正確な値）
3. 未到達・未帰属・解析不可の枠
4. 要確認
   - 未解決の呼び出し：理由ごとの件数の表と、理由ごとの一覧。
     - 一覧は `MAX_UNRESOLVED_PER_REASON = 50` 件まで（`src/output/reportMarkdown.ts:15`・`:179`）。
     - 超えた分は「ほかに N 件あります（この版では一覧のファイルを出しません）。」と書くだけです（`:184`）。
     - 列は、ファイル・行・呼び出し元・式です。
     - `NO_VALUE_FLOW`・`PARTIAL_FLOW`・`FLOW_LIMIT` の節には、説明の文を付けます（`:40-44`）。
   - 解析できなかったファイル
   - 起点が見つからなかった機能
5. 算出方法
   - 実装へ広げる方法と上限
   - 外部の呼び出しの件数（`externalCallCount`）
   - 除外のパターンと、当たったファイルの数

冒頭の「診断」の行には、未解決の総数を書きます。

### `result/reconciliation.json`

キーの順が固定の JSON です（2 つの空白で字下げ、末尾に改行）。結果の最後に書くので、このファイルがあれば最後まで書けた印になります（`cli.ts:218-219`）。

```json
{
  "runId": "20261205T100000Z-1a2b3c00",
  "status": "OK",
  "grandTotals": { "code": 0, "comment": 0, "blank": 0 },
  "sumOfTargets": [
    { "target": "FEATURE", "featureId": "ORDERS", "bucket": null, "code": "10/3", "comment": "0", "blank": "0" },
    { "target": "BUCKET", "featureId": null, "bucket": "UNREACHED", "code": "0", "comment": "0", "blank": "0" }
  ],
  "diff": { "code": "0", "comment": "0", "blank": "0" },
  "displayRoundingNotes": [ { "lineClass": "CODE", "displayedSum": 9.99, "total": 10, "diff": 0.01 } ]
}
```

値は形を示す例です。分数は `分子/分母`、整数なら分子だけの文字列です。

### 未解決の呼び出しの理由

宣言の順（`UNRESOLVED_REASONS`、`callGraph.ts:22-31`）は次のとおりです。

1. `RECEIVER_UNKNOWN`
2. `AMBIGUOUS`
3. `NO_IMPLEMENTATION`
4. `DYNAMIC`
5. `RESOLVER_ERROR`
6. `NO_VALUE_FLOW`
7. `PARTIAL_FLOW`
8. `FLOW_LIMIT`

決め方は [architecture.md](architecture.md) の「呼び出し先の決定」と「実装へ広げた結果」にあります。

- 未解決の 1 件（`UnresolvedCall`）は、呼び出し元のシグネチャ・式の文・理由・相対パス・行を持ちます。列は持ちません。
- 外部とした呼び出しは件数（`externalCallCount`）だけで、一覧には出ません。

### 起点の警告の理由

`NO_ROUTE`・`ELEMENT_NOT_UNIT`・`UNIT_NOT_FOUND` の 3 つです。`units` の警告があるときだけ、`report.md` の列の名前が変わります。

## 比べの補助スクリプト：`samples/mastersmith2/compare.ts`

```text
git worktree add .fsa-baseline <コミット>
node samples/mastersmith2/compare.ts <対象ルート> <エントリポイント定義> [--baseline-dir <前の版のディレクトリ>]
```

- 前の版を読む場所は、既定で `<repo>/.fsa-baseline/src` です。後の版は `<repo>/src` です。どちらの部品も、動的な import で読みます。
- 両方の版に、同じ 7 つの除外（`COMPARISON_EXCLUDES`）を当てます。
- 結果は Markdown で標準出力に出します。前の版のコミットの ID は書きますが、手元の絶対パスは書きません。
- 終了コードは 0・1（使い方・入力の誤り・前の版がない）・3（内部エラー）です。
- 利用案内と誤りの文には、前の版のコミット `b933824` を固定で書いています（`compare.ts:6`・`:388`）。
