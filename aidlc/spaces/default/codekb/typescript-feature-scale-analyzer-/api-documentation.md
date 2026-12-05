# API の文書

HTTP・GraphQL・gRPC などのネットワークの API はありません。外に見える面は CLI、入力ファイルの形、出力ファイルの形の 3 つです。内部の関数の面は [component-inventory.md](component-inventory.md) にあります。

## CLI

```text
fsa analyze --project-root <対象ルート> --entrypoints <エントリポイント定義> [--output-dir <出力先>]
fsa --help | fsa analyze --help
```

- 動かし方：`npm run fsa -- analyze ...`、または `node src/cli.ts analyze ...`（`package.json` の `bin.fsa` も `src/cli.ts`）。Node.js 24 以上。
- 引数：`--name value` と `--name=value` のどちらも可。知らない引数・値の欠け・くり返しは入力の誤り。引数の名前は `src/cli.ts:66` の `OPTIONS` に固定で、計測の対象を除く引数（`--exclude` など）はまだない。
  - `--project-root`（必須）：直下に `tsconfig.json` のあるディレクトリ。
  - `--entrypoints`（必須）：エントリポイント定義の YAML。
  - `--output-dir`（任意、既定 `./fsa-out`、作業ディレクトリからの相対）。
- 標準出力：段ごとの進み（①②③）と要約の行。標準エラー：入力の誤り（最大 20 件）・起点の警告・内部エラー。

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

- `units` のシグネチャは `--project-root` からの相対パス（`/` 区切り）で、定義のファイルの置き場所に左右されない。計測した単位のシグネチャに完全一致しなければ警告 `UNIT_NOT_FOUND`（誤りにしない）。
- 知らないキーは誤り。対象のファイルを指定・除外するキーはない。アンカー・別名・タグ・`%TAG`・2 つめ以降の文書は字句の段階で誤り。誤りは止めずに集め、行の順に示す。
- `path` は正規化（先頭の `/` を 1 つに、末尾の `/` を除く）したうえで、コードから読んだルートのパスと**完全一致**で照らす。`:id` などのパラメータも文字どおりに比べる。

## 出力：`<出力先>/<実行ID>/`

実行 ID は `yyyyMMddTHHmmssZ-<16 進 8 桁>`（UTC）。既にあれば別の乱数で最大 16 回作り直し、既存のディレクトリには書きません。すべて UTF-8・BOM なし・LF です。

- `report.md`：日本語。節は「1. 総量の整合」「2. 機能別の規模」（表示の値と内訳の正確な値）「3. 未到達・未帰属・解析不可の枠」「4. 要確認」（未解決の呼び出しを理由ごとに最大 50 件、解析できなかったファイル、起点が見つからなかった機能）「5. 算出方法」。
- `result/reconciliation.json`：キーの順が固定の JSON。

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

（値は形を示す例です。分数は `分子/分母`、整数なら分子だけの文字列です。）

- 未解決の呼び出しの理由：`RECEIVER_UNKNOWN`・`AMBIGUOUS`・`NO_IMPLEMENTATION`・`DYNAMIC`・`RESOLVER_ERROR`（`report.md` には理由ごとに最大 50 件）。決め方は [architecture.md](architecture.md) の「呼び出し先の決定」。外部とした呼び出しは件数（`externalCallCount`）だけで、一覧には出ない。
- 起点の警告の理由：`NO_ROUTE`・`ELEMENT_NOT_UNIT`・`UNIT_NOT_FOUND`（`units` の警告があるときだけ、`report.md` の列の名前が変わる）。
