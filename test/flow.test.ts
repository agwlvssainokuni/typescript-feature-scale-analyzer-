import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import ts from "typescript";
import { scanProject } from "../src/scan/project.ts";
import { parseExcludePatterns } from "../src/scan/exclude.ts";
import { readSource } from "../src/measure/lines.ts";
import { measureFile } from "../src/measure/units.ts";
import { Resolver, buildCallGraph, createAnalysisContext } from "../src/graph/callGraph.ts";
import type { AnalysisContext, CallGraph } from "../src/graph/callGraph.ts";
import { FLOW_MAX_CANDIDATES, FLOW_MAX_RETURN, FLOW_MAX_VIA, FlowIndex } from "../src/graph/flowIndex.ts";
import { readRoutes } from "../src/graph/routes.ts";

const FIXTURE = path.join(import.meta.dirname, "fixtures", "flow-app");

function contextOf(excludes: string[] = []): AnalysisContext {
  const scanned = scanProject(FIXTURE, parseExcludePatterns(excludes));
  const measurements = scanned.files.map((f) => measureFile(f.relativePath, readSource(f.absolutePath)));
  return createAnalysisContext(scanned, measurements);
}

function analyze(excludes: string[] = []): CallGraph {
  const ctx = contextOf(excludes);
  return buildCallGraph(ctx, readRoutes(ctx).excludedNodeKeys);
}

const graph = analyze();

/** 呼び出し元の単位から、ある行の CALL・JSX の辺の呼び出し先（辞書順）。 */
function calleesAt(g: CallGraph, caller: string, line: number): string[] {
  return g.callSites
    .filter((c) => c.callerSignature === caller && c.line === line && c.kind !== "REFERENCE")
    .map((c) => c.calleeSignature)
    .sort();
}

function unresolvedAt(g: CallGraph, file: string, line: number): string[] {
  return g.unresolved.filter((u) => u.relativePath === file && u.line === line).map((u) => u.reason);
}

test("props で渡したハンドラー：JSX の属性から型のリテラルのメンバーへ流れ込んだ関数へ広げる（FR1.1・FR1.2・FR1.3）", () => {
  assert.deepEqual(calleesAt(graph, "src/components/Button.tsx#Button", 5), ["src/handlers.ts#saveOrder"]);
  assert.deepEqual(unresolvedAt(graph, "src/components/Button.tsx", 5), []);
});

test("分割代入の props：分割される値の型のメンバーを受け口にして広げる（FR1.1・BR1.8）", () => {
  assert.deepEqual(calleesAt(graph, "src/components/Link.tsx#Link", 8), ["src/handlers.ts#cancelOrder"]);
  assert.deepEqual(unresolvedAt(graph, "src/components/Link.tsx", 8), []);
});

test("引数の関数と変数の関数：実引数から仮引数へ、条件の式の両方の値から変数へ広げる（FR1.1・FR1.2・FR1.5）", () => {
  assert.deepEqual(calleesAt(graph, "src/lib/run.ts#runTwice", 5), ["src/handlers.ts#logClick"]);
  // 1 つの呼び出しの式から候補が 2 つあれば、同じ位置の辺を 2 つ作る
  const sites = graph.callSites.filter((c) => c.callerSignature === "src/lib/run.ts#pickHandler" && c.kind === "CALL");
  assert.deepEqual(
    sites.map((c) => [c.calleeSignature, c.line, c.column]),
    [
      ["src/handlers.ts#cancelOrder", 15, 3],
      ["src/handlers.ts#saveOrder", 15, 3],
    ],
  );
});

test("インターフェースの実装：オブジェクトのリテラルのメソッドは含む単位へ、implements のクラスはそのメソッドへ。除外したファイルの実装は外部（FR1.2・FR1.3・FR2.3）", () => {
  assert.deepEqual(calleesAt(graph, "src/services/store.ts#readAll", 15), [
    "src/services/fileStore.ts#FileStore.load",
    "src/services/store.ts#createMemoryStore",
  ]);
  assert.deepEqual(unresolvedAt(graph, "src/services/store.ts", 15), []);

  // implements のクラスのファイルを除外すると、継承の索引に入らないので候補にならず、残りの候補への辺だけを作る（BR1.9）
  const withoutFileStore = analyze(["src/services/fileStore.ts"]);
  assert.deepEqual(calleesAt(withoutFileStore, "src/services/store.ts#readAll", 15), ["src/services/store.ts#createMemoryStore"]);
  assert.deepEqual(unresolvedAt(withoutFileStore, "src/services/store.ts", 15), []);

  // 流れ込む関数が除外したファイルにあれば、辺を作らず外部の呼び出しとして数える（未解決にはしない。BR1.4・BR1.5）
  const withoutHandlers = analyze(["src/handlers.ts"]);
  assert.deepEqual(calleesAt(withoutHandlers, "src/components/Button.tsx#Button", 5), []);
  assert.deepEqual(unresolvedAt(withoutHandlers, "src/components/Button.tsx", 5), []);
  assert.ok(withoutHandlers.externalCallCount > graph.externalCallCount);
  // 出どころの一部が外部の値（ext.close）で、残りの候補がすべて除外したファイルにあれば、辺なし。
  // 期待を直した（外部から来た値の数え直し、BR1.6）：前は外部の値を不明として PARTIAL_FLOW にしていたが、
  // 今は外部の値を「たどれた」とみなすので未解決にせず、外部の呼び出しを 1＋1 件と数える（表の 4 行目）。
  assert.deepEqual(calleesAt(withoutHandlers, "src/components/Panel.tsx#Panel", 5), []);
  assert.deepEqual(unresolvedAt(withoutHandlers, "src/components/Panel.tsx", 5), []);
});

test("abstract のメソッドは上書きする子へ、本体のある親のメソッドは親への今までの辺を残して上書きする子へ広げる（FR1.1・BR1.3）", () => {
  assert.deepEqual(calleesAt(graph, "src/services/shapes.ts#Shape.describe", 6), [
    "src/services/shapes.ts#Circle.area",
    "src/services/shapes.ts#Square.area",
  ]);
  // Square は Shape.describe を受け継ぐだけなので、同じ実装は 1 つにまとまる
  assert.deepEqual(calleesAt(graph, "src/services/shapes.ts#describeAll", 27), [
    "src/services/shapes.ts#Circle.describe",
    "src/services/shapes.ts#Shape.describe",
  ]);
});

test("useCallback で包んだ値は最初の引数の関数を見て、それを含む単位へ広げる（BR1.2・BR1.4）", () => {
  // useCallback の中のアロー関数は OrderPage の中にあるので、いちばん内側の単位 OrderPage への辺になる
  assert.deepEqual(calleesAt(graph, "src/components/IconButton.tsx#IconButton", 5), ["src/pages/OrderPage.tsx#OrderPage"]);
  assert.deepEqual(unresolvedAt(graph, "src/components/IconButton.tsx", 5), []);
});

test("出どころの一部が外部の値なら、見つかった候補への辺を作り、未解決にせず外部に数える（FR1.4、外部から来た値の BR1.6）", () => {
  assert.deepEqual(calleesAt(graph, "src/components/Panel.tsx#Panel", 5), ["src/handlers.ts#closePanel"]);
  // 期待を直した（外部から来た値の数え直し）：前は外部の値 ext.close を出どころ不明として PARTIAL_FLOW を記録していた。
  // 今は外部の値を外部の出どころとして分けるので、候補と外部だけなら未解決にしない（表の 2 行目。外部の件数は test の後半で確かめる）。
  // 不明が混ざって PARTIAL_FLOW のままになる場合は、Drawer.tsx の件で確かめる。
  assert.deepEqual(unresolvedAt(graph, "src/components/Panel.tsx", 5), []);
});

test("流れ込みのない props の関数は NO_VALUE_FLOW で、辺を作らない（FR1.4・FR1.6）", () => {
  assert.deepEqual(calleesAt(graph, "src/components/Panel.tsx#Silent", 12), []);
  assert.deepEqual(unresolvedAt(graph, "src/components/Panel.tsx", 12), ["NO_VALUE_FLOW"]);
  const u = graph.unresolved.find((x) => x.reason === "NO_VALUE_FLOW")!;
  assert.equal(u.expression, "props.onPing()");
  assert.equal(u.callerSignature, "src/components/Panel.tsx#Silent");
});

test(`経由が ${FLOW_MAX_VIA} 段を超える連鎖は FLOW_LIMIT になり、広げた辺は作らず今までの辺は残る（BR1.6）`, () => {
  assert.deepEqual(calleesAt(graph, "src/services/deep.ts#start", 19), ["src/services/deep.ts#Runner.run"]);
  assert.deepEqual(unresolvedAt(graph, "src/services/deep.ts", 19), ["FLOW_LIMIT"]);
  // reuse.ts の callNear は deepTarget へ届くので、start からの辺だけを確かめる（指摘 R-05 でフィクスチャを足したため）
  assert.ok(!graph.callSites.some((c) => c.callerSignature === "src/services/deep.ts#start" && c.calleeSignature === "src/handlers.ts#deepTarget"));
});

test(`戻り値が ${FLOW_MAX_RETURN} 段を超える連鎖は FLOW_LIMIT になり、広げた辺は作らず今までの辺は残る（BR1.6、指摘 R-05）`, () => {
  assert.deepEqual(calleesAt(graph, "src/services/returns.ts#launch", 28), ["src/services/returns.ts#Worker.run"]);
  assert.deepEqual(unresolvedAt(graph, "src/services/returns.ts", 28), ["FLOW_LIMIT"]);
  assert.ok(!graph.callSites.some((c) => c.callerSignature === "src/services/returns.ts#launch" && c.calleeSignature === "src/handlers.ts#deepTarget"));
});

test(`候補の単位が ${FLOW_MAX_CANDIDATES} を超えると FLOW_LIMIT になり、広げた辺は 1 つも作らず今までの辺は残る（BR1.6、指摘 R-05）`, () => {
  // 受け口 Hook.go へ h00〜h50 の 51 個が流れ込み、今までの辺 Station.go とあわせて候補の単位は 52
  assert.deepEqual(calleesAt(graph, "src/services/fanout.ts#dispatch", 10), ["src/services/fanout.ts#Station.go"]);
  assert.deepEqual(unresolvedAt(graph, "src/services/fanout.ts", 10), ["FLOW_LIMIT"]);
  assert.ok(!graph.callSites.some((c) => c.callerSignature === "src/services/fanout.ts#dispatch" && /#h\d\d$/.test(c.calleeSignature)));
});

test("使い回しの区別：上限に当たった呼び出しの途中の受け口の結果を、別の呼び出しが受け継がない（BR1.9、指摘 R-05）", () => {
  // 受け口 t2 は、遠い呼び出し callFar（p から 4 段目で t2 に届き、その先の 2 段で経由 5 段を超える）と、
  // 近い呼び出し callNear（t2 から直に始まり、2 段で deepTarget に届く）の両方から届く。
  // たどりの結果を使い回すのは、呼び出し先の受け口から経由 0・戻り値 0 で始めて上限に当たらなかった結果だけで、
  // 途中で届いた受け口の結果は使い回さない。だから解析の順（ファイルの中の位置の順）によらず、
  // 遠い呼び出しは FLOW_LIMIT、近い呼び出しは候補に届く。組 1（遠いのが先）と組 2（近いのが先）の両方で確かめる。
  assert.deepEqual(calleesAt(graph, "src/services/reuse.ts#callFar", 16), []);
  assert.deepEqual(unresolvedAt(graph, "src/services/reuse.ts", 16), ["FLOW_LIMIT"]);
  assert.deepEqual(calleesAt(graph, "src/services/reuse.ts#callNear", 20), ["src/handlers.ts#deepTarget"]);
  assert.deepEqual(unresolvedAt(graph, "src/services/reuse.ts", 20), []);

  assert.deepEqual(calleesAt(graph, "src/services/reuse.ts#callNear2", 33), ["src/handlers.ts#logClick"]);
  assert.deepEqual(unresolvedAt(graph, "src/services/reuse.ts", 33), []);
  assert.deepEqual(calleesAt(graph, "src/services/reuse.ts#callFar2", 37), []);
  assert.deepEqual(unresolvedAt(graph, "src/services/reuse.ts", 37), ["FLOW_LIMIT"]);
});

test("同じ入力を 2 回解析すると、呼び出し箇所・未解決・外部の数が一致し、決まった順に並ぶ（NFR1・BR1.7）", () => {
  const again = analyze();
  assert.equal(JSON.stringify(again), JSON.stringify(graph));
  const keys = graph.callSites.map((c) => [c.relativePath, c.line, c.column, c.calleeSignature, c.callerSignature]);
  const sorted = [...keys].sort((a, b) => {
    for (let i = 0; i < a.length; i++) {
      const x = a[i]!;
      const y = b[i]!;
      if (x !== y) return x < y ? -1 : 1;
    }
    return 0;
  });
  assert.deepEqual(keys, sorted);
});

// ---- 外部の出どころと数え直し（BR1.1〜BR1.7、FR1.1〜FR1.5） ----

/** 1 つの呼び出しを決めた結果を、比べやすい形にしたもの。 */
interface Outcome {
  kind: string;
  units: string[];
  external: number;
  reason: string | undefined;
}

/** あるファイルのある行で始まる、最初の呼び出しの式を解決する（外部の件数を呼び出しごとに確かめるため）。 */
function outcomeAt(ctx: AnalysisContext, flow: FlowIndex, file: string, line: number): Outcome {
  const sf = ctx.sourceFiles.find((s) => s.relativePath === file)!.sourceFile;
  let call: ts.CallExpression | undefined;
  const visit = (n: ts.Node): void => {
    if (call) return;
    if (ts.isCallExpression(n) && sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1 === line) {
      call = n;
      return;
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  assert.ok(call, `${file}:${line} に呼び出しがありません`);
  const r = new Resolver(ctx, flow).resolveCallee(call.expression, "CALL");
  if (r.kind === "EXPANDED") return { kind: r.kind, units: r.units.map((u) => u.signature), external: r.external, reason: r.reason };
  return { kind: r.kind, units: r.kind === "UNIT" ? [r.unit.signature] : [], external: r.kind === "EXTERNAL" ? 1 : 0, reason: r.kind === "UNRESOLVED" ? r.reason : undefined };
}

const baseCtx = contextOf();
const baseFlow = FlowIndex.build(baseCtx);
const outcome = (file: string, line: number): Outcome => outcomeAt(baseCtx, baseFlow, file, line);
/** 前の版では未解決の 1 件だった呼び出しが、外部の呼び出し 1 件に置き換わった結果。 */
const EXTERNAL_ONLY: Outcome = { kind: "EXPANDED", units: [], external: 1, reason: undefined };

test("外部のフックの配列の要素 setX(...) は、穴あき・入れ子の要素も含めて外部になる（BR1.3、FR1.2・FR1.3）", () => {
  assert.deepEqual(outcome("src/external/stateful.ts", 8), EXTERNAL_ONLY); // setCount(count + 1)
  assert.deepEqual(outcome("src/external/stateful.ts", 13), EXTERNAL_ONLY); // const [, setOnly] の setOnly("")
  assert.deepEqual(outcome("src/external/stateful.ts", 18), EXTERNAL_ONLY); // const [[inner]] の inner()
  for (const line of [8, 13, 18]) assert.deepEqual(unresolvedAt(graph, "src/external/stateful.ts", line), []);
});

test("外部の関数の戻り値 navigate(...) は外部になる（BR1.2、FR1.2・FR1.4）", () => {
  assert.deepEqual(outcome("src/external/stateful.ts", 23), EXTERNAL_ONLY);
  assert.deepEqual(unresolvedAt(graph, "src/external/stateful.ts", 23), []);
  assert.deepEqual(calleesAt(graph, "src/external/stateful.ts#useGo", 23), []);
});

test("外部の値のメソッドを入れた変数の呼び出しは外部になる（BR1.1、FR1.2）", () => {
  assert.deepEqual(outcome("src/external/values.ts", 6), EXTERNAL_ONLY);
  assert.deepEqual(unresolvedAt(graph, "src/external/values.ts", 6), []);
});

test("除外したファイルの値（流れ込みのない変数）は外部になり、除外しなければ今までどおり単位への辺になる（BR1.1・R-11、FR1.2）", () => {
  const ctx = contextOf(["src/external/excluded/**"]);
  const excluded = buildCallGraph(ctx, readRoutes(ctx).excludedNodeKeys);
  assert.deepEqual(outcomeAt(ctx, FlowIndex.build(ctx), "src/external/useExcluded.ts", 5), EXTERNAL_ONLY);
  assert.deepEqual(unresolvedAt(excluded, "src/external/useExcluded.ts", 5), []);
  assert.deepEqual(calleesAt(graph, "src/external/useExcluded.ts#runExcluded", 5), ["src/external/excluded/extHandlers.ts#onExcluded"]);
});

test("同じ記号にソースと外の宣言が混ざると、ソースの候補へ辺を作り、外の宣言の分を外部に 1 足す（BR1.1・BR1.6）", () => {
  assert.deepEqual(outcome("src/external/mixed.ts", 11), { kind: "EXPANDED", units: ["src/handlers.ts#saveOrder"], external: 1, reason: undefined });
  assert.deepEqual(calleesAt(graph, "src/external/mixed.ts#fireAll", 11), ["src/handlers.ts#saveOrder"]);
  assert.deepEqual(unresolvedAt(graph, "src/external/mixed.ts", 11), []);
});

test("any が出どころの呼び出しは、外部にせず NO_VALUE_FLOW のまま（FR1.4、範囲外の確かめ）", () => {
  assert.deepEqual(outcome("src/external/anyFlow.ts", 4), { kind: "EXPANDED", units: [], external: 0, reason: "NO_VALUE_FLOW" });
  assert.deepEqual(unresolvedAt(graph, "src/external/anyFlow.ts", 4), ["NO_VALUE_FLOW"]);
});

test("候補と外部が混ざると辺を作り、外部は base ＋ 1 で未解決にしない（BR1.6・BR1.7 の表の 2 行目と 4 行目）", () => {
  // 候補 closePanel は単位なので base は 0、外部の値 ext.close の分を 1 足す
  assert.deepEqual(outcome("src/components/Panel.tsx", 5), { kind: "EXPANDED", units: ["src/handlers.ts#closePanel"], external: 1, reason: undefined });
  // closePanel のファイルを除外すると、単位にならない候補 1 件で base は 1、外部の値の分を足して 2
  const ctx = contextOf(["src/handlers.ts"]);
  assert.deepEqual(outcomeAt(ctx, FlowIndex.build(ctx), "src/components/Panel.tsx", 5), { kind: "EXPANDED", units: [], external: 2, reason: undefined });
});

test("候補・外部・不明（any）が混ざると、PARTIAL_FLOW のままで外部は base のまま（BR1.6 の表の 6 行目）", () => {
  assert.deepEqual(outcome("src/external/Drawer.tsx", 8), { kind: "EXPANDED", units: ["src/handlers.ts#closePanel"], external: 0, reason: "PARTIAL_FLOW" });
  assert.deepEqual(unresolvedAt(graph, "src/external/Drawer.tsx", 8), ["PARTIAL_FLOW"]);
});

test("ソースのフックが返す配列の要素は、候補へたどらず NO_VALUE_FLOW のままで、辺は増えない（BR1.3・R-10）", () => {
  assert.deepEqual(outcome("src/external/pair.ts", 11), { kind: "EXPANDED", units: [], external: 0, reason: "NO_VALUE_FLOW" });
  assert.deepEqual(calleesAt(graph, "src/external/pair.ts#usePairFirst", 11), []);
  assert.deepEqual(unresolvedAt(graph, "src/external/pair.ts", 11), ["NO_VALUE_FLOW"]);
});

test("既定値のある配列の要素は分割される値を足さず、今までどおり既定値の候補への辺だけになる（BR1.3・R-09）", () => {
  assert.deepEqual(outcome("src/external/pair.ts", 16), { kind: "EXPANDED", units: ["src/handlers.ts#logClick"], external: 0, reason: undefined });
  assert.deepEqual(calleesAt(graph, "src/external/pair.ts#useWithDefault", 16), ["src/handlers.ts#logClick"]);
  assert.deepEqual(unresolvedAt(graph, "src/external/pair.ts", 16), []);
});

test("数え直しの前後で、辺の集合と、未解決と外部の和が変わらない（BR1.7、FR1.5）", () => {
  // 前の版（コード生成を始める前のコミット b3a09f9 の src）で、このフィクスチャを解析した値。
  // 辺の集合は「呼び出し元->呼び出し先」の重なりを除いて辞書順に並べ、改行でつないだ文字列の SHA-256 の先頭 16 桁。
  const previous: { excludes: string[]; sum: number; edges: number; digest: string }[] = [
    { excludes: [], sum: 23, edges: 43, digest: "993415ea44ee3535" },
    { excludes: ["src/external/excluded/**"], sum: 24, edges: 42, digest: "49d5e52f0fccc421" },
    { excludes: ["src/handlers.ts"], sum: 34, edges: 26, digest: "66dfdd2c7b3e0eb6" },
    { excludes: ["src/services/fileStore.ts"], sum: 23, edges: 42, digest: "7b413e58fa0df355" },
  ];
  for (const p of previous) {
    const g = p.excludes.length === 0 ? graph : analyze(p.excludes);
    const edges = [...new Set(g.callSites.map((c) => `${c.callerSignature}->${c.calleeSignature}`))].sort();
    const digest = createHash("sha256").update(edges.join("\n")).digest("hex").slice(0, 16);
    assert.equal(g.unresolved.length + g.externalCallCount, p.sum, `未解決と外部の和：${p.excludes.join(",")}`);
    assert.equal(edges.length, p.edges, `辺の数：${p.excludes.join(",")}`);
    assert.equal(digest, p.digest, `辺の集合：${p.excludes.join(",")}`);
  }
  // 数え直しが効いていること（前の版の除外なしは未解決 16・外部 7）
  assert.deepEqual([graph.unresolved.length, graph.externalCallCount], [9, 14]);
});
