# テストの手順（Unit Test Instructions）

## テストの仕組み

- ランナー：Node.js の組み込みのテストランナー（`node --test`）。Node.js 24 以上で、`.ts` のテストを型の除去でそのまま動かす。
- 確かめ：`node:assert/strict`。
- 設定のファイルは要らない。テストは `test/` に置き、名前は `*.test.ts` とする。
- 準備：作業の前に一度、リポジトリのルートで `npm install` を実行する（`typescript` と `yaml` を入れる）。フィクスチャ（`test/fixtures/react-app/`）は `npm install` を要しない。

## このコードのテストの動かし方

この作業は Unit に分けないので、次のコマンドがこの作業のテストのすべてである。どれもリポジトリのルートからそのまま動かす。

| 対象 | コマンド |
|---|---|
| すべて | `node --test test/core.test.ts test/input.test.ts test/scan.test.ts test/measure.test.ts test/graph.test.ts test/reach.test.ts test/allocation.test.ts test/e2e.test.ts` |
| 共通の部品 | `node --test test/core.test.ts` |
| 入力と走査 | `node --test test/input.test.ts test/scan.test.ts` |
| 行の計測と単位 | `node --test test/measure.test.ts` |
| 呼び出しのグラフとルート | `node --test test/graph.test.ts` |
| 到達と按分 | `node --test test/reach.test.ts test/allocation.test.ts` |
| end-to-end | `node --test test/e2e.test.ts` |
| 型の確かめ | `npx tsc --noEmit -p tsconfig.json` |

最初のテスト（Step 2）の前に、`node --test test/core.test.ts` が動くことを確かめる。

## テストの量（Minimal）

要求ごとに 1 つ以上の確かめを置き、部品ごとに正しい場合を 1 つ以上と、誤り・境界の場合を 2 つ以上含める。合計で単体のテスト約 12 件（1 件の中に複数の確かめを含む）と end-to-end のテスト 4〜5 件とする。

| テストのファイル | 確かめる要求 |
|---|---|
| `test/core.test.ts` | FR6.3・FR6.5・NFR6 |
| `test/input.test.ts` | FR1.2・FR1.3 |
| `test/scan.test.ts` | FR2.1・FR2.2 |
| `test/measure.test.ts` | FR3.1〜FR3.7 |
| `test/graph.test.ts` | FR4.1〜FR4.6・FR5.1（根の `index` ルートが `/` になることを含む）・NFR4（出力しない・プラグインを読み込まない） |
| `test/reach.test.ts` | FR5.2〜FR5.5 |
| `test/allocation.test.ts` | FR6.1〜FR6.5 |
| `test/e2e.test.ts` | FR1.1・FR6.4・FR7.1〜FR7.5・NFR1・NFR2・NFR3 |

## カバレッジの目標

poc の作業で、Minimal の方針には行のカバレッジの下限がない（このスコープは新しいテストの下限を足さない）。参考として `node --test --experimental-test-coverage` で測れるが、合否には使わない。

## モックと差し替え

- モックのライブラリは使わない。
- 時刻と乱数（実行 ID）と、按分の結果の後処理は、CLI の関数に引数として渡せる作りにし、テストでは固定の値と、1 行を落とす細工を渡す。

## テストのデータ

- 行の計測の境界（CR・CRLF・BOM・読めないバイトなど）は、テストの中でバイト列として作り、Node.js の一時ディレクトリ（`fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"))`）に書いてから数える。
- 呼び出しのグラフの小さな例は、テストの中で一時ディレクトリに `tsconfig.json` と `.ts`・`.tsx` を書いて作る。
- end-to-end のテストはフィクスチャ `test/fixtures/react-app/` を読むだけにし、出力は一時ディレクトリに書く。フィクスチャの中に書かない。
