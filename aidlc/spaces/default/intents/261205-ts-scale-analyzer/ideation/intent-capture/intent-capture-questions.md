# 意図の整理（Intent Capture）の質問

あわせて受け取った Java 版 fsa の設計書（`java-feature-scale-analyzer/docs/spec/ja/` の 0〜20 章）を読んだうえで、TypeScript 版で何を引き継ぎ、何を変えるかを確かめる質問です。各質問に AI の推奨と理由を添えています。

## Sources

- [desc] Initial description: "長いので複数回に分けて入力します。後継のツールのTypeScript版を開発したい、というのが要求事項です。(TypeScriptプログラムの規模を計測するツール、という意図です)"
- [scope] Workflow-selected scope: `poc`.

## Q1. [プロダクト] TypeScript 版が解く問題と目的

Java 版 fsa は「Java のマルチモジュールのシステムについて、機能ごとの実際のコード規模（code・comment・blank）を、根拠を説明できる形で数える」ツールで、総量の整合・説明可能性・再現性の 3 つを守ります。TypeScript 版の目的をどう置きますか。

A. Java 版と同じ目的と 3 つの性質を、TypeScript のプログラムに対して実現する（機能の起点から呼び出しをたどり、メソッド・関数の単位で機能へ按分する）
B. 機能別の按分はせず、TypeScript のファイル・関数ごとの規模の計測だけを行う
C. Java 版の目的に加え、TypeScript 版ならではの目的もある（X に書いてください）
D. Not yet defined
X. Other (please specify)

推奨：A。設計書の目的・性質がそのまま当てはまり、「後継」という言い方とも合うため。

[Answer]: A

## Q2. [プロダクト] 計測の対象にするプログラム

解析の対象をどこまでにするかで、構文解析や呼び出しの解決の難しさが大きく変わります。（select all that apply）

A. TypeScript のソース（`.ts`・`.tsx`）
B. JavaScript のソース（`.js`・`.jsx`・`.mjs`・`.cjs`）
C. Java のソース（Java 版の機能もこのツールに取り込む）
D. Not yet defined
X. Other (please specify)

推奨：A だけ。PoC では対象を絞るほうが、確かめたいこと（後の Q4）に早く届くため。JavaScript は後の版で足せます。

[Answer]: A

## Q3. [プロダクト] 想定する解析対象のアプリの形

Java 版は「Spring Boot 4.2 の Maven・Gradle マルチモジュール」を想定し、エントリポイントの候補もそのアノテーションから拾います。TypeScript 版で主に想定するアプリはどれですか。

A. Node.js のサーバー側のアプリ（NestJS・Express など）
B. ブラウザ側のアプリ（React・Angular・Vue など）
C. A と B の両方を含むモノレポ（npm・pnpm・yarn の workspaces など）
D. Not yet defined
X. Other (please specify)

推奨：A。Java 版の「Controller からの到達」という考え方がそのまま移しやすく、NestJS ならデコレーターからエントリポイントの候補も拾えるため。

[Answer]: B

## Q4. [プロダクト] この PoC で確かめたいこと（成功の基準）

poc として進めるので、この版で何が確かめられたら成功とするかを決めます。

A. 小さなフィクスチャで、①規模計測 → ②到達解析 → ③按分と合算 → `report.md` が端から端まで動き、総量の整合が OK になること（Java 版の「最初の一本」に当たるもの）
B. A に加えて、ファイルごとの code・comment・blank が cloc と一致すること
C. A・B に加えて、実在の約 10 万行の TypeScript リポジトリを時間内（例：10 分）に解析できること
D. Not yet defined
X. Other (please specify)

推奨：A。TypeScript でも呼び出しをたどって総量の整合まで通せるかが最大の不確かさで、PoC で確かめる価値がいちばん高いため。cloc との一致と性能は次の段階で確かめれば足ります。

[Answer]: A

## Q5. [プロダクト] この最初の版でやらないこと

Java 版の初版は 3 つのコマンド（`analyze`・`report`・`suggest-entrypoints`）と 4 つの出力形式（`jsonl`・`json`・`csv`・`md`）をすべてそろえました。この最初の版で外すものを選んでください。（select all that apply）

A. `report`（中間データからの出し直し）と `suggest-entrypoints`（エントリポイントの候補）は作らない。`analyze` だけを作る
B. 出力形式は `md`（と、総量の整合の確かめに要るもの）だけにし、`jsonl`・`json`・`csv` は作らない
C. 配布の仕組み（リリースのワークフロー・NOTICE・依存の許可一覧など）は作らない
D. None（Java 版と同じ範囲をすべて作る）
X. Other (please specify)

推奨：A・B・C。PoC の目的（Q4）に要らないものを外すと、端から端までの一本に早く届くため。

[Answer]: D

## Q6. [プロダクト] 想定するブラウザ側のフレームワーク

Q3 で「ブラウザ側のアプリ」を選んだので、主に想定するフレームワークを決めます。機能の起点（画面・ルート・イベントの受け口など）の考え方と、PoC のフィクスチャの形がこれで決まります。

A. React（関数コンポーネント・フック、React Router など）
B. Angular（コンポーネント・サービス・DI、Angular Router）
C. Vue（Vue Router。`.vue` の単一ファイルコンポーネントを含む）
D. Not yet defined（特定のフレームワークに寄らない TypeScript のコードとして扱う）
X. Other (please specify)

推奨：A。利用が最も広く、コンポーネントもフックもふつうの TypeScript の関数なので、`.vue` のような独自のファイル形式を読まずに呼び出しをたどれるため。Angular は Java 版の DI・Service の考え方に近いので、それを重視するなら B も有力です。

[Answer]: A

## Q7. [プロダクト] 成功の基準（Q4）と最初の版の範囲（Q5）の関係

Q4 では「小さなフィクスチャで端から端まで動き、総量の整合が OK」を成功とし、Q5 では「Java 版と同じ範囲（3 つのコマンド・4 つの出力形式・配布の仕組み）をすべて作る」を選びました。poc の作業で全範囲まで作ると、成功の基準より作るものがずっと多くなります。どう扱いますか。

A. この作業で全範囲まで作る。ただし最初に端から端までの一本（Q4）を通して確かめ、その後で残りを広げる（Java 版の「最初の一本 → 各段階を深める」と同じ順）
B. この作業では端から端までの一本（Q4）までにし、全範囲は PoC の結果を見てから別の作業で作る
C. 成功の基準も全範囲に広げる（3 つのコマンド・4 つの出力形式・配布までそろって成功とする）
D. Not yet defined
X. Other (please specify)

推奨：B。poc の流れは段階が少なく、全範囲（特に React 向けの `suggest-entrypoints` と配布の仕組み）を一度に作ると、PoC で確かめたい「TypeScript で呼び出しをたどって総量の整合まで通せるか」の答えが遅れるため。全範囲で進めたい気持ちが強ければ A が次善です。

[Answer]: B

## Consolidated Summary Confirmation

- Q1：目的は Java 版と同じ。機能ごとのコード規模（code・comment・blank）を根拠つきで数え、総量の整合・説明可能性・再現性を守ることを、TypeScript のプログラムに対して実現する。
- Q2：計測の対象は TypeScript のソース（`.ts`・`.tsx`）だけ。JavaScript と Java は対象にしない。
- Q3・Q6：主に想定する解析対象は、ブラウザ側の React のアプリ。
- Q4：この PoC の成功は、小さなフィクスチャで ①規模計測 → ②到達解析 → ③按分と合算 → `report.md` が端から端まで動き、総量の整合が OK になること。
- Q5：ツール全体として外すものはない（最終的には Java 版と同じ範囲をめざす）。
- Q7：この作業は端から端までの一本までとする。全範囲は PoC の結果を見てから別の作業で作る。

Does this all look correct before I generate the artifact?

- Looks correct
- Request changes

[Answer]: Looks correct

## Assumption Confirmation

意図の文書と関係者の整理には、確かめていない次の前提が残っています。

- [assumption] 利用者と関係者は、Java 版の設計書（1.4 利用者と関係者）と同じとみなす。開発者本人が依頼者として範囲と優先度を決め、社内のチームのメンバー・PM・マネージャが結果を読み、上長・PMO・顧客は開発者や PM を通して根拠を受け取る。
- [assumption] Java 版の設計書（`java-feature-scale-analyzer/docs/spec/ja/` の 0〜20 章）を TypeScript 版の要求の出発点とし、Java に固有の規則（シグネチャの形、Maven・Gradle のモジュール、Spring の印、JavaParser など）は後の段階で TypeScript と React に合わせて読み替える。
- [assumption] React のアプリで何を「機能の起点」とするか（ルート、画面のコンポーネント、イベントの受け口など）は、まだ決まっていない。要求分析で決める。
- [assumption] 報告の頻度や伝え方の決まりは聞いていない。開発者本人が一人で進める作業なら、特別な決まりは要らないと見込む。

A. Accept assumptions
B. Convert to follow-up questions

推奨：A。どれも Java 版の設計書から自然に引ける前提か、後の要求分析で決める事項で、今ここで決めなくても進めるため。前提のままで残し、`[assumption]` の印は外しません。

[Answer]: A. Accept assumptions
