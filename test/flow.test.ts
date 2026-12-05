import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { scanProject } from "../src/scan/project.ts";
import { parseExcludePatterns } from "../src/scan/exclude.ts";
import { readSource } from "../src/measure/lines.ts";
import { measureFile } from "../src/measure/units.ts";
import { buildCallGraph, createAnalysisContext } from "../src/graph/callGraph.ts";
import type { CallGraph } from "../src/graph/callGraph.ts";
import { FLOW_MAX_CANDIDATES, FLOW_MAX_RETURN, FLOW_MAX_VIA } from "../src/graph/flowIndex.ts";
import { readRoutes } from "../src/graph/routes.ts";

const FIXTURE = path.join(import.meta.dirname, "fixtures", "flow-app");

function analyze(excludes: string[] = []): CallGraph {
  const scanned = scanProject(FIXTURE, parseExcludePatterns(excludes));
  const measurements = scanned.files.map((f) => measureFile(f.relativePath, readSource(f.absolutePath)));
  const ctx = createAnalysisContext(scanned, measurements);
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
  // 出どころの一部が外部の値で、残りの候補がすべて除外したファイルにあれば、辺なしの PARTIAL_FLOW
  assert.deepEqual(calleesAt(withoutHandlers, "src/components/Panel.tsx#Panel", 5), []);
  assert.deepEqual(unresolvedAt(withoutHandlers, "src/components/Panel.tsx", 5), ["PARTIAL_FLOW"]);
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

test("出どころの一部が外部の値なら、見つかった候補への辺を作ったうえで PARTIAL_FLOW を記録する（FR1.4）", () => {
  assert.deepEqual(calleesAt(graph, "src/components/Panel.tsx#Panel", 5), ["src/handlers.ts#closePanel"]);
  assert.deepEqual(unresolvedAt(graph, "src/components/Panel.tsx", 5), ["PARTIAL_FLOW"]);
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
