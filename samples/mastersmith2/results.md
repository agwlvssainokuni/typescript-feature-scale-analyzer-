# 実アプリ（mastersmith2 の frontend）での確かめ — 結果と分析

TypeScript 版 fsa の PoC を、実際の React のアプリ mastersmith2 の `frontend` で動かした結果と、そこから見た全範囲の作業の優先度をまとめる。

- `<mastersmith2>`：mastersmith2 のローカルのクローン（`develop` のブランチ、コミット `e9155666`、作業ツリーに変更なし）
- `<repo>`：このリポジトリ
- 実行の日：2026-12-05（実行 ID `20261205T124636Z-c4723e14`）
- 環境：Node.js v26.14.0（型の除去で TypeScript をそのまま実行）、TypeScript 6.0.3、ツールの版 0.1.0

## 1. 実行のしかた

エントリポイント定義は [`entrypoints.yaml`](entrypoints.yaml)。`<mastersmith2>/frontend/src/features/*/registration.ts` の機能の登録 11 件を、登録の `featureId` ごとに 1 機能とし、`routes` の `screen` が遅延読み込みしている画面の関数を `units` に書いた（11 機能・17 画面。roleadmin の `RoleDetailPage` と tables の `BusinessDataFormPage` は、2 つのルートで使われているが 1 度だけ書いた）。画面が 1 つもない登録はなく、定義から外した機能はない。

```sh
# <repo> で実行
git -C <mastersmith2> status --porcelain        # 実行の前
/usr/bin/time -p perl -e 'alarm shift; exec @ARGV' 600 \
  node src/cli.ts analyze --project-root <mastersmith2>/frontend \
  --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out
git -C <mastersmith2> status --porcelain        # 実行の後
node samples/mastersmith2/count-lines.ts <mastersmith2>/frontend
```

### 実行の結果

| 項目 | 値 |
|---|---|
| 終了コード | 0 |
| 経過時間（`/usr/bin/time -p` の `real`） | 6.20 秒（user 5.19 秒、sys 0.41 秒） |
| 止まったか | 止まっていない（終了コード 3 でなく、600 秒の打ち切りにも達していない） |
| 標準エラー | なし（起点の警告 0 件） |
| 対象のファイル | 388 件（`src` 325・`e2e` 58・設定 5） |
| 単位 | 1308 件 |
| 呼び出し箇所（到達に使ったもの） | 2431 件 |
| 外部の呼び出し（到達にも未解決にも使わない） | 6886 件 |
| `git status --porcelain`（前・後） | どちらも空で同じ（NFR1） |

参考：`tsconfig.json` の `include` の配下の `.ts`・`.tsx` は 658 件あり、そのうちテストのファイル（`*.test.*`・`*.spec.*`）274 件と型の宣言 1 件はツールの決まりで対象から外れる。

参考（同じ部品を 1 つのプロセスで順に呼んで別に測った値。公式の経過時間は上の 6.20 秒）：走査 37 ms、規模計測 551 ms、呼び出しのグラフ 2416 ms、到達 1 ms。

## 2. 数字の記録

### 2.1 総量の整合（FR3.1）

| 行の種類 | 全体総量 | 行き先の合計 | 差 | 判定 |
|---|---:|---:|---:|---|
| code | 43120 | 43120.00 | 0 | OK |
| comment | 13264 | 13264.00 | 0 | OK |
| blank | 3593 | 3593.00 | 0 | OK |

総合の判定は OK。表示の値（小数第 2 位で四捨五入）の和は code で 43119.99、comment で 13264.01 となり、全体総量と ±0.01 違う（判定は正確な分数で行っている）。

### 2.2 機能ごとの規模と内訳（FR3.1）

表の値は `report.md` の表示の値（小数第 2 位で四捨五入）。暗黙の紐づけはこの版では常に 0。

| 機能 | code | comment | blank | 直接到達（code） | 按分で受け取った分（code） | 到達した単位 |
|---|---:|---:|---:|---:|---:|---:|
| auth | 453.47 | 255.59 | 56.70 | 283.00 | 170.47 | 50 |
| dsl | 2231.69 | 536.12 | 153.75 | 1821.00 | 410.69 | 72 |
| groupadmin | 1818.04 | 484.66 | 130.60 | 1542.00 | 276.04 | 40 |
| invitation | 1287.17 | 432.72 | 101.64 | 1007.00 | 280.17 | 61 |
| mypermissions | 484.94 | 114.23 | 39.87 | 313.00 | 171.94 | 13 |
| preferences | 1463.51 | 529.50 | 139.76 | 1013.00 | 450.51 | 78 |
| registration | 1037.98 | 395.87 | 95.05 | 717.00 | 320.98 | 60 |
| roleadmin | 3342.92 | 780.16 | 242.56 | 2731.00 | 611.92 | 77 |
| roletransfer | 1018.37 | 364.26 | 71.32 | 842.00 | 176.37 | 29 |
| tables | 7345.61 | 2290.66 | 454.32 | 5861.00 | 1484.61 | 243 |
| useradmin | 1713.90 | 616.35 | 143.06 | 1301.00 | 412.90 | 66 |
| **11 機能の合計** | **22197.61** | | | **17431.00** | **4766.61** | |

- 11 機能の code の合計 22197.61 のうち、直接到達が 17431（78.5%）、按分で受け取った分が 4766.61（21.5%）。
- 到達した単位は 1308 件中 577 件（44.1%）。そのうち 2 つ以上の機能が到達した（按分の対象の）単位は 83 件（到達した単位の 14.4%）。1 つの単位に到達した機能の数は最大 7（1 件）。内訳：1 機能 494 件、2 機能 24 件、3 機能 14 件、4 機能 25 件、5 機能 16 件、6 機能 3 件、7 機能 1 件。
- 正確な分数の内訳は `report.md` の「内訳（正確な値）」にある（例：tables の code は `2614448575016257737223/355919643713333700`）。

### 2.3 3 つの枠（FR3.1）

| 枠 | code | comment | blank |
|---|---:|---:|---:|
| 未到達（UNREACHED） | 20922.39 | 6463.89 | 1964.37 |
| 未帰属（UNATTRIBUTED） | 0 | 0 | 0 |
| 解析不可（UNPARSED） | 0 | 0 | 0 |

- 未到達の code は全体の 48.5%。そのうち e2e と設定のファイル（2.6 節）の 10607 を除いた `src` の分は 10315.39 で、`src` の code（32513）の 31.7%。
- 未到達の単位の、単位の中の code の内訳（単位の外の行の按分の分は含まない）：e2e 4801（292 単位）、`src/app` 2424（131 単位）、`src/features/*` の合計 2823、設定 405、`src/shared` 37、`src/svgFixtures.ts` 17。
- `src/app`（アプリの枠：ログインの状態・作業のロール・画面の枠など。60 ファイル、code 3762）は、機能の画面から呼ばれないので、単位の中の code の 2424（64.4%）が未到達になっている。

### 2.4 未解決の呼び出し（FR3.1・FR3.3）

| 理由 | 件数 | 割合 | `src` | `e2e` | 設定 |
|---|---:|---:|---:|---:|---:|
| RECEIVER_UNKNOWN | 1 | 0.7% | 1 | 0 | 0 |
| NO_IMPLEMENTATION | 135 | 97.8% | 100 | 34 | 1 |
| DYNAMIC | 2 | 1.4% | 0 | 2 | 0 |
| 合計 | 138 | 100% | 101 | 36 | 1 |

`AMBIGUOUS`・`RESOLVER_ERROR` は 0 件。

`src` の `NO_IMPLEMENTATION` 100 件を式の形で分けると（この節のための分類）：

| 形 | 件数 | 例 |
|---|---:|---|
| `ref.current.*`（最新の要求かを確かめる部品を ref に持つもの） | 34 | `latest.current.isLatest(generation)` |
| props・フックの戻り値の関数 | 26 | `tree.onSelect(node.id)`、`deletion.open({ key: row.key, label })` |
| 注入した API・ハンドラ（`api.*`・`handlers.*`・`provider.*`） | 16 | `api.switchWorkRole(roleId)` |
| `slowNotice.run(...)` | 11 | `slowNotice.run(() => api.deleteGroup(row.groupId))` |
| `*.invalidate()` | 8 | `load.invalidate()` |
| その他 | 5 | `temporal.Instant.fromEpochMilliseconds(epochSeconds * 1000)` |

いずれも、インターフェースや関数の型を持つ値を通した呼び出しで、型チェッカーがたどる宣言に本体がない（実装はほかの単位で、注入や props で渡される）ことによる。`NO_IMPLEMENTATION` が多いファイル：`src/features/roleadmin/useRolePermissions.ts` 11 件、`src/features/roletransfer/useRoleTransfer.ts` 10 件、`src/shared/tree/SharedTreeNodeItem.tsx` 7 件。

代表の例（ファイル・行・式）：

| 理由 | ファイル | 行 | 式 |
|---|---|---:|---|
| NO_IMPLEMENTATION | `src/app/work-role/WorkRoleProvider.tsx` | 226 | `api.switchWorkRole(roleId)` |
| NO_IMPLEMENTATION | `src/features/roleadmin/useRolePermissions.ts` | 191 | `columnsLoad.current.isLatest(generation)` |
| NO_IMPLEMENTATION | `src/features/tables/useRowWrite.ts` | 71 | `api.createRow(ref, definitionId, values)` |
| NO_IMPLEMENTATION | `src/shared/api-client/apiClient.ts` | 112 | `handlers?.getAccessToken()` |
| NO_IMPLEMENTATION | `src/shared/tree/SharedTreeNodeItem.tsx` | 124 | `tree.onSelect(node.id)` |
| NO_IMPLEMENTATION | `e2e/140-role-admin-accessibility.e2e.ts` | 124 | `route.setMock('GET', '/api/admin/roles', { status: 200, json: roleListWire() })` |
| RECEIVER_UNKNOWN | `src/features/tables/testing/renderTablesScreen.tsx` | 97 | `(options.wrap ?? ((routes: ReactElement) => routes))(routes)` |
| DYNAMIC | `e2e/support/businessDataMeasure.ts` | 108 | `w.__bizDone[name]?.()` |
| DYNAMIC | `e2e/support/u7Measure.ts` | 88 | `w.__u7Done[name]?.()` |

`report.md` は理由ごとに 50 件までしか一覧を出さないので、`NO_IMPLEMENTATION` の 85 件は `report.md` に出ていない。この節の分け方と残りの件数は、ツールの部品（走査・規模計測・呼び出しのグラフ）を同じ入力で呼び直して数えた。

### 2.5 解析不可のファイル（FR3.1）

0 件（理由なし）。388 件すべてを構文解析できた。

### 2.6 e2e と設定のファイルの行数（FR3.2）

`count-lines.ts` で、ツールと同じ対象ファイルの一覧を、ツールの行の分類で数えた。読めないファイルは 0 件。

| 区分 | ファイル | code | comment | blank |
|---|---:|---:|---:|---:|
| `e2e` | 58 | 9957 | 2453 | 839 |
| 設定のファイル | 5 | 650 | 203 | 48 |
| e2e と設定の計 | 63 | 10607 | 2656 | 887 |

| 設定のファイル | code | comment | blank |
|---|---:|---:|---:|
| `playwright-secret-check-reporter.ts` | 408 | 56 | 31 |
| `playwright.config.ts` | 103 | 55 | 5 |
| `vite.config.ts` | 23 | 22 | 2 |
| `vitest.config.ts` | 45 | 32 | 3 |
| `vitest.setup.ts` | 71 | 38 | 7 |

#### 突き合わせ

| 行の種類 | `src`（count-lines） | e2e と設定（count-lines） | 合計（count-lines） | ツールの全体総量（`grandTotals`） | 一致 | e2e と設定 ≦ 未到達の枠 |
|---|---:|---:|---:|---:|---|---|
| code | 32513 | 10607 | 43120 | 43120 | 一致 | 10607 ≦ 20922.39 |
| comment | 10608 | 2656 | 13264 | 13264 | 一致 | 2656 ≦ 6463.89 |
| blank | 2706 | 887 | 3593 | 3593 | 一致 | 887 ≦ 1964.37 |

ツールの走査が数えたファイルの外（「そのほか」の区分）は 0 件。

### 2.7 ツールの静的なルートの読み取り（参考の観察）

この作業では `routes` を書いていないので起点には使っていないが、ツールのルートの読み取りは 9 件のルートを見つけた。`src/main.tsx` の `/*`（`App`）と、`src/features/tables/testing/` のテスト用の部品（`renderTablesDataRouter.tsx`・`renderTablesScreen.tsx`）の 8 件で、本番の機能の登録 11 件のルートは 1 件もない（ルートを実行時に組み立てるため）。

また、`src` の中のテスト用の部品（`*/testing/*` と `src/svgFixtures.ts`）は、テストのファイルの名前の決まりに当たらないので対象に入っている：28 ファイル、code 2160（`src` の code の 6.6%）。

## 3. 止まったときの扱い（FR2.4）

止まらなかった（終了コード 0、6.20 秒）。前の作業の要求に明らかに反する結果も見つからなかった：

- 総量の整合は OK（差はすべて 0）で、`count-lines.ts` による独立の突き合わせとも一致した。
- 11 機能・17 個の起点のすべてが単位に当たり、警告は 0 件。
- 解析不可 0 件、内部エラーなし。

そのため、この作業で直す候補はない。上で見えた精度の問題（2.4 節の `NO_IMPLEMENTATION`）は、前の作業の範囲外（インターフェース経由の呼び出しの広げ、DI の暗黙の紐づけ）に当たり、要求の違反ではないので、次の分析のまとめで全範囲の作業に回す。

## 4. 分析のまとめ（FR4.1）

| 候補 | 優先度 | 根拠（2 節の数字） |
|---|---|---|
| 解析の精度の改善 | 高 | 未解決の呼び出し 138 件のうち `NO_IMPLEMENTATION` が 135 件（97.8%）、うち `src` が 100 件（2.4 節）。注入した API・props の関数・ref に持った部品など、インターフェースや関数の型を通した呼び出しで、その先の実装が到達に入らない。`src` の code の 31.7%（10315.39）が未到達（2.3 節）で、その一部はこの取りこぼしによると見られる。どの機能の規模にも直接効くので、最も優先する。 |
| 按分と入力を Java 版にそろえる | 中 | `src/app`（code 3762）は機能の画面から呼ばれず、単位の中の code の 2424（64.4%）が未到達の枠に入っている（2.3 節）。基盤コード定義と `PLATFORM` の枠があれば、アプリの枠を「未到達」と分けて示せる。按分で受け取った分は 11 機能の code の 21.5%（4766.61）、按分の対象の単位は 83 件（2.2 節）で、`CALL_COUNT` の按分にすると規模の約 5 分の 1 が動き得る。一方、関数を起点にする入力（`units`）はこの作業で足りた（起点 17 件すべてが当たり警告 0、1 節）。 |
| 出力と `report` コマンド | 中 | `report.md` は理由ごとに 50 件までなので `NO_IMPLEMENTATION` の 85 件が出ない（2.4 節）。理由の分け方・ディレクトリごとの未到達・ファイルごとの行数（2.3 節・2.6 節）は、ツールの部品を呼び直すかスクリプトを書かないと得られなかった。正確な分数の分母が 29 桁にもなり（未到達の code）、読む人には使いにくい。中間データと `json`・`csv` の出力があれば、この作業の手の計算は要らなくなる。 |
| `suggest-entrypoints` | 低 | 11 機能・17 画面の定義は登録のファイルから手で書け、起点はすべて警告なしに当たった（1 節）。ツールの静的なルートの読み取りが見つけたルート 9 件は、8 件がテスト用の部品、1 件が `App` で、本番の登録のルートは 0 件（2.7 節）。このアプリではルートからの提案は役に立たず、むしろ誤った起点を勧めるおそれがある。 |
| 品質の土台と配布 | 低 | 388 ファイル・43120 行（code）を 6.20 秒、終了コード 0、解析不可 0 件、内部エラーなしで解析できた（1 節・2.5 節）。テストは 42 件すべて通り、実アプリで止まる問題は出ていない。急ぐ理由は今回の結果からは見えない。 |
| 対象の広がり | 中 | e2e と設定のファイルが code の 10607（全体の 24.6%）を占め、すべて未到達の枠に入って、未到達の割合（48.5%）を押し上げている（2.3 節・2.6 節）。`src` の中のテスト用の部品 28 ファイル・code 2160 も対象に入る（2.7 節）。除外の glob やテストのコードの扱いの指定がほしい。一方、JavaScript・モノレポは今回の対象に要らず、性能も 388 ファイルで 6.20 秒（呼び出しのグラフが約 2.4 秒）なので、約 10 万行の目標は後でよい。 |

## 5. 残る事項

- `NO_IMPLEMENTATION` のうち、どれだけが本当に未到達を増やしているか（実装の単位が別の経路で到達しているか）は、この作業では数えていない。精度の改善の作業で、改善の前後の未到達の割合を比べるとよい。
- ツールの出力そのもの（`fsa-out/`）は Git に入れていない。同じ条件で計測し直すときは、1 節のコマンドを実行する。
