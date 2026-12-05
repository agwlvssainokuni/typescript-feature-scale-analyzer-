# コードの計画（Code Generation Plan）— 実アプリ（mastersmith2 の frontend）での確かめ

## Summary

- Builds: エントリポイント定義の `units`（関数を起点に書く）、mastersmith2 の定義と行数の補助スクリプト、実アプリでの実行と結果・分析のまとめ
- Touches: `src/input/entrypoints.ts`・`src/reach/reach.ts`・`src/cli.ts`・`src/output/reportMarkdown.ts`・`test/`・`samples/mastersmith2/`
- Tests: 単体のテスト 2〜3 件を足す（`units` の読み込みと起点の当てはめ）。既存の 37 件を通したままにする

## 前提として読むもの

- 要求：`aidlc/spaces/default/intents/261205-real-app-trial/inception/requirements-analysis/requirements.md`（FR1〜FR4、NFR1〜NFR4。各手順の「要求」はこの ID）
- ツールのコードの知識：`aidlc/spaces/default/codekb/typescript-feature-scale-analyzer-/`（特に `architecture.md`・`code-structure.md`・`code-quality-assessment.md`）
- この作業は Unit に分けない 1 回の実装とする。
- 対象のアプリ：`<mastersmith2>` ＝ `/Users/agawa/Documents/project/git/mastersmith2`。読むだけで、何も書かない（NFR1）。

## 実装の手順

方法は test-after（層を実装してから、その層のテストを書いて動かす）。

- [ ] Step 1：テストの実行の準備を確かめる。リポジトリのルートで `node --test test/input.test.ts test/reach.test.ts` が動き、既存のテストが通ることを確かめる。— 要求：NFR3
- [ ] Step 2：エントリポイント定義の `units` を実装する（`src/input/entrypoints.ts`）。機能に任意の `units`（文字列の並び）を足し、`routes` と `units` のどちらか 1 つ以上がなければ誤りにする。各値は空でない・空白を含まない・`#` を含むこと、同じ機能の中で重複しないことを確かめ、誤りはファイル・行・項目・直し方を示す。シグネチャの相対パスは解析の対象ルートからの相対（`/` 区切り）として扱う。— 要求：FR1.1・FR1.3
- [ ] Step 3：起点の当てはめを実装する（`src/reach/reach.ts`・`src/cli.ts`・`src/output/reportMarkdown.ts`）。`units` の各シグネチャに完全に一致する単位を `ENTRY_POINT` にする。一致しなければ、機能 ID とシグネチャを示す警告（例：`UNIT_NOT_FOUND`）を標準エラーと `report.md` の要確認の節に出し、解析を続ける（ルートが見つからないときと同じ扱い）。— 要求：FR1.2
- [ ] Step 4：`units` のテストを書いて動かす。`test/input.test.ts` に、`units` だけ・`routes` だけ・両方の機能が読めること、どちらもない機能・`#` のない値・重複が誤りになることを足す。`test/reach.test.ts` に、一致するシグネチャが起点になり、一致しないシグネチャが警告になって解析が続くことを足す。全テスト（既存の 37 件を含む）と `npx tsc --noEmit -p tsconfig.json` を通す。— 要求：FR1.1〜FR1.3・NFR3
- [ ] Step 5：mastersmith2 のエントリポイント定義を作る（`samples/mastersmith2/entrypoints.yaml`）。`<mastersmith2>/frontend/src/features/*/registration.ts` の 11 件を読み、登録の `featureId` ごとに 1 機能とし、`routes` の `screen` が `lazy(() => import('./X').then((m) => ({ default: m.X })))` で読み込む画面の関数を `units` に書く（例：`src/features/useradmin/UserAdminPage.tsx#UserAdminPage`）。1 つの機能の中では同じ画面を 1 度だけ書く。画面が 1 つもない登録は定義に入れず、理由を結果の文書に書く。— 要求：FR2.1
- [ ] Step 6：行数の補助スクリプトを作る（`samples/mastersmith2/count-lines.ts`）。対象ルートを引数で受け取り、ツールの走査と同じ対象ファイルの一覧（`src/scan/project.ts`）のそれぞれを、ツールの行の分類（`src/measure/lines.ts`）で数え、`src`・`e2e`・設定のファイル（`vite.config.ts`・`vitest.config.ts`・`vitest.setup.ts`・`playwright.config.ts`・`playwright-secret-check-reporter.ts`）・そのほかに分けた code・comment・blank の合計を出力する（要求の分析のレビューの指摘 R-06 への対応：`src` もこのスクリプトで数え、ツールの全体総量と独立に突き合わせる）。— 要求：FR3.2
- [ ] Step 7：実アプリで実行する。実行の前に `git -C <mastersmith2> status --porcelain` を記録する。`/usr/bin/time -p perl -e 'alarm shift; exec @ARGV' 600 node src/cli.ts analyze --project-root <mastersmith2>/frontend --entrypoints samples/mastersmith2/entrypoints.yaml --output-dir ./fsa-out` で、600 秒のタイムアウトを付けて実行し、終了コード・`real` の経過時間・標準出力と標準エラーを記録する。実行の後にもう一度 `git status --porcelain` を記録し、前と同じことを確かめる。`node samples/mastersmith2/count-lines.ts <mastersmith2>/frontend` も実行する。— 要求：FR2.2・FR2.3・NFR1・NFR2
- [ ] Step 8：止まったときの扱い。終了コード 3 で終わったか 600 秒で打ち切られたときは、ここで止め、直す候補を根拠（再現の手順・該当のコードの場所）とともにまとめて報告する（直すかどうかは依頼者が決める。この手順では直さない）。止まらなかったときは、前の作業の要求に明らかに反する結果（総量の整合が NG など）がないかを見て、あれば同じく候補として報告する。— 要求：FR2.4
- [ ] Step 9：結果と分析のまとめを書く（`samples/mastersmith2/results.md`）。数字の記録：総量の整合、機能ごとの規模と内訳、3 つの枠、未解決の呼び出しの件数と理由ごとの内訳と多い理由の代表の例（ファイル・行・式）、解析不可のファイルの件数と理由、経過時間、e2e・設定のファイルの行数の別の表と、`count-lines.ts` の合計とツールの全体総量の突き合わせ（code・comment・blank ごと）。分析のまとめ：全範囲の作業の候補 6 つ（解析の精度の改善、按分と入力を Java 版にそろえる、出力と `report` コマンド、`suggest-entrypoints`、品質の土台と配布、対象の広がり）ごとに、優先度（高・中・低）と、記録した数字の項目を 1 つ以上引いた根拠。手元の絶対パスは書かず、`<mastersmith2>` などに置き換える。— 要求：FR3.1〜FR3.3・FR4.1・NFR4
- [ ] Step 10：全テストと型の確かめをもう一度通し、`fsa-out/` の出力は Git に入れない（`.gitignore` の対象）。— 要求：NFR3

## 確かめること

- NFR1：Step 7 の前後の `git status --porcelain` が同じ。
- NFR2：前の作業のとおり、ツールはネットワークに接続せず、解析対象を動かさない（変更する部品はこれに関わらない）。
- NFR4：`samples/mastersmith2/` に `/Users/` などの絶対パスが残っていないことを検索で確かめる。

## 作らないもの

要求の「6. 範囲外」のとおり。機能の登録をツールが読み取ること、除外の glob、依頼者が直すと決めていない精度や性能の改善は作らない。
