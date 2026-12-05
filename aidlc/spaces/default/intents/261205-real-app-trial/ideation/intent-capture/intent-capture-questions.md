# 意図の整理（Intent Capture）の質問

前の作業（`261205-ts-scale-analyzer`）で作った TypeScript 版 fsa の PoC を、実際の React のアプリ（mastersmith2 の `frontend`）で試す作業の質問です。対象のアプリを読んで分かったことを踏まえています。各質問に AI の推奨と理由を添えています。

対象のアプリを読んで分かったこと（質問の前提）：

- ルート定義は `createBrowserRouter([{ path: '*', element: <App /> }])` の 1 つだけで、画面の振り分けは機能の登録（`src/features/*/registration.ts` の `routes: [{ path, screen, layout, access }]`）と `decideRoute` で実行時に決まる。PoC のツールは、ソースに書かれた静的なルート定義から起点を探すので、このままでは機能の起点が見つからない。
- 画面のコンポーネントは `lazy(() => import('./UserAdminPage').then(...))` の形で遅延読み込みされる。
- `tsconfig.json` は 1 つで、`src` のほかに `e2e` と設定のファイル（`vite.config.ts` など）も含む。`node_modules` は入っている。

## Sources

- [desc] Initial description: "手元の React のアプリ（https://github.com/agwlvssainokuni/mastersmith2/tree/develop/frontend、ローカルのクローンは /Users/agawa/Documents/project/git/mastersmith2/frontend）で fsa analyze を試し、未解決の呼び出し・到達・性能・止まるケースを確かめて、全範囲の作業の優先度を決める材料にする。"
- [scope] Workflow-selected scope: `poc`.

## Q1. [プロダクト] このアプリで機能の起点をどう決めるか

このアプリでは静的なルート定義から起点が見つかりません。この作業で、機能の起点をどう与えますか。

A. エントリポイント定義で、ルートのパスに加えて画面の関数（`src/features/useradmin/UserAdminPage.tsx#UserAdminPage` のようなシグネチャ）も起点に書けるようにする（Java 版と同じ「人がセレクタで書く」形）
B. このアプリの機能の登録（`registration.ts` の `routes` の `path` と `screen`）を読み取る対応をツールに足す
C. ツールは変えず、ルートだけで試して「起点が見つからない」ことを結果として記録する
D. Not yet defined
X. Other (please specify)

推奨：A。小さな変更でどのアプリにも使え、このアプリの独自の登録の形に寄らずに済むため。B はこのアプリ専用の読み取りになり、C では到達も按分も確かめられない。

[Answer]: A

## Q2. [プロダクト] 試す機能の範囲

どの画面を機能として定義して試しますか。

A. 機能の登録（`src/features/*/registration.ts`）のすべての画面を、登録の `featureId` ごとに 1 機能として定義する
B. 主な画面を 2〜3 機能だけ定義する
C. Not yet defined
X. Other (please specify)

推奨：A。按分と未到達の量は、すべての機能を定義して初めて実際の姿になり、全範囲の作業の優先度を決める材料として確かなため。登録は数が限られているので、定義を書く手間も小さい。

[Answer]: A

## Q3. [プロダクト] この作業で確かめて記録すること（成功の基準）

この PoC の成功の基準を決めます。

A. アプリの全体を解析し切り（止まらずに終わる）、次を数字で記録する：総量の整合、機能ごとの規模、未到達・未帰属・解析不可の枠、未解決の呼び出しの件数と理由ごとの内訳、解析の時間。合否の閾値は置かず、記録と分析を成果とする
B. A に加えて、閾値を置く（例：未解決の呼び出しが呼び出し全体の 10% 以下、解析が 60 秒以内）
C. Not yet defined
X. Other (please specify)

推奨：A。今回は全範囲の作業の優先度を決める材料を集めるのがねらいで、閾値の根拠になる比べる相手がまだないため。

[Answer]: A

## Q4. [プロダクト] 見つかった問題への対処

解析で問題が見つかったとき、この作業でどこまで直しますか。

A. 記録だけにし、直しは全範囲の作業に回す
B. 解析が止まる・明らかに要求に反するなど、試すことを妨げる問題だけをこの作業で直し、ほかは記録して全範囲の作業に回す
C. 見つかった問題をこの作業ですべて直す
D. Not yet defined
X. Other (please specify)

推奨：B。止まる問題を直さないと残りの数字が取れない一方、精度の改善まで入れると「優先度を決める材料を集める」ねらいから外れるため。

[Answer]: B

## Consolidated Summary Confirmation

- Q1：エントリポイント定義で、ルートのパスに加えて画面の関数のシグネチャも起点に書けるようにする（このアプリのルートは実行時に決まるため）。
- Q2：機能の登録（`src/features/*/registration.ts`）のすべての画面を、`featureId` ごとに 1 機能として定義する。
- Q3：成功の基準は、アプリの全体を止まらずに解析し切り、総量の整合・機能ごとの規模・枠・未解決の呼び出しの件数と理由の内訳・解析の時間を数字で記録すること。合否の閾値は置かない。
- Q4：解析が止まる・明らかに要求に反するなど、試すことを妨げる問題だけをこの作業で直し、ほかは記録して全範囲の作業に回す。

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct
