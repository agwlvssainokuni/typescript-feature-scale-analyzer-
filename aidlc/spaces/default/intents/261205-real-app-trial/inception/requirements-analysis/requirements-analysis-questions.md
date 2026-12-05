# 要求分析（Requirements Analysis）の質問

意図の文書（`ideation/intent-capture/intent-statement.md`）と、ツールのコードの知識（`aidlc/spaces/default/codekb/typescript-feature-scale-analyzer-/`）を踏まえた質問です。意図の整理のレビューで残った点（解析の対象の範囲、「止まる」の定義、直す問題の判断、分析のまとめ）をここで決めます。各質問に AI の推奨と理由を添えています。

対象のアプリについて分かっていること：

- 機能の登録（`src/features/*/registration.ts`）は 11 件（auth・dsl・groupadmin・invitation・mypermissions・preferences・registration・roleadmin・roletransfer・tables・useradmin）。
- `tsconfig.json` は `src` のほかに `e2e`（`*.e2e.ts` の 10 ファイル。ツールのテストのファイルの決まりに当たらないので数えられる）と設定のファイル（`vite.config.ts` など）を含む。

## Q1. [プロダクト] 解析の対象の範囲

`e2e` の Playwright のテストと設定のファイルを、計測の対象に含めますか。含めると、どの機能からも到達しないので `UNREACHED` の枠に入ります。

A. `tsconfig.json` のとおりに解析し（ツールは変えない）、`e2e` と設定のファイルの行数を結果の中で分けて記録する
B. ツールに除外の glob の指定（Java 版の `--exclude`）を足し、`src` だけを解析する
C. Not yet defined
X. Other (please specify)

推奨：A。試すことを妨げる問題ではないので、この作業ではツールを変えずに済ませ、どれだけ数字に効くかを記録すれば、全範囲の作業で除外の指定を足すかどうかの材料にもなるため。

[Answer]: A

## Q2. [プロダクト] 「止まる」の定義と時間の上限

成功の基準の「止まらずに解析し切る」を、観測できる形で決めます。

A. 終了コード 3（内部エラー）で終わるか、10 分を超えても終わらないことを「止まる」とする。一部のファイルを解析不可（`UNPARSED`）として飛ばして終わるのは止まったとみなさず、件数と理由を記録する
B. A に加えて、解析不可が 1 件でもあれば止まったとみなす
C. Not yet defined
X. Other (please specify)

推奨：A。解析不可は仕様どおりに枠へ入れて続ける動きなので、それ自体は記録すべき数字であり、止まったとは別に扱うのが要求（FR3.7）と合うため。10 分は Java 版の約 10 万行の目標で、このアプリ（約 600 ファイル）には十分な余裕がある。

[Answer]: A

## Q3. [プロダクト] 直す問題を誰がどう決めるか

この作業で直すのは「試すことを妨げる問題」だけと決めました。その判断のしかたを決めます。

A. 「止まる」（Q2）に当たるものと、前の作業の要求に明らかに反するものを AI が候補として挙げ、根拠を添えてあなたに示し、直すかどうかはあなたが決める
B. AI が判断して直し、何をなぜ直したかを分析のまとめに記録する
C. Not yet defined
X. Other (please specify)

推奨：A。直す範囲が広がると「材料を集める」ねらいからそれるので、線引きはあなたが決めるのがよいため。候補が出たときだけ 1 回確かめれば済む。

[Answer]: A

## Q4. [プロダクト] この作業の成果物

成功の基準の数字の記録に加え、何を成果物にしますか。

A. 数字の記録に加え、分析のまとめを出す：全範囲の作業の候補（前の作業の後に挙げた候補 2〜7）ごとに、この結果から見た優先度と根拠を書く
B. 数字の記録だけにする（優先度はあなたが数字を見て決める）
C. Not yet defined
X. Other (please specify)

推奨：A。この作業のねらいは優先度を決める材料を得ることで、数字から優先度への読み解きまでを成果にすると、次の作業をすぐ決められるため。

[Answer]: A

## Q5. [開発] 関数を起点に書くときの定義の形

エントリポイント定義で、画面の関数を起点に書けるようにします。書き方を決めます。

A. 機能に `units` の並びを足し、ツールのシグネチャの形（`<相対パス>#<名前>`。例：`src/features/useradmin/UserAdminPage.tsx#UserAdminPage`）で書く。機能ごとに `routes` と `units` のどちらか 1 つ以上があればよい。シグネチャに当たる単位がなければ、ルートと同じく警告を出して続ける
B. `routes` の要素に `path` の代わりに `unit` も書けるようにする
C. Not yet defined
X. Other (please specify)

推奨：A。ルートと関数は別のものなので項目を分けたほうが読み違えにくく、どちらか 1 つ以上という決まりで、ルートだけの今の定義もそのまま読めるため。

[Answer]: A

## Consolidated Summary Confirmation

- Q1：`tsconfig.json` のとおりに解析し（ツールは変えない）、`e2e` と設定のファイルの行数を結果の中で分けて記録する。
- Q2：終了コード 3 で終わるか、10 分を超えても終わらないことを「止まる」とする。解析不可として飛ばして終わるのは止まったとみなさず、件数と理由を記録する。
- Q3：直す問題の候補は AI が根拠を添えて挙げ、直すかどうかはあなたが決める。
- Q4：数字の記録に加え、全範囲の作業の候補 2〜7 ごとの優先度と根拠を書いた分析のまとめを出す。
- Q5：エントリポイント定義の機能に `units` の並び（`<相対パス>#<名前>` のシグネチャ）を足し、`routes` と `units` のどちらか 1 つ以上があればよいとする。当たる単位がなければ警告を出して続ける。

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
