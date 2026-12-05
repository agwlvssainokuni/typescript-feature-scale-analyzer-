import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { scanProject } from "../src/scan/project.ts";
import { readSource } from "../src/measure/lines.ts";
import { measureFile } from "../src/measure/units.ts";
import { buildCallGraph, createAnalysisContext } from "../src/graph/callGraph.ts";
import { joinRoutePath, normalizeRoutePath, readRoutes } from "../src/graph/routes.ts";
import { computeReach } from "../src/reach/reach.ts";
import { InternalError } from "../src/core/errors.ts";

const TSCONFIG = JSON.stringify({
  compilerOptions: { jsx: "preserve", strict: true, target: "es2022", module: "esnext", moduleResolution: "bundler" },
  include: ["src"],
});

function analyze(files: Record<string, string>) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  try {
    for (const [rel, content] of Object.entries({ "tsconfig.json": TSCONFIG, ...files })) {
      const abs = path.join(dir, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
    }
    const scanned = scanProject(dir);
    const measurements = scanned.files.map((f) => measureFile(f.relativePath, readSource(f.absolutePath)));
    const ctx = createAnalysisContext(scanned, measurements);
    const routes = readRoutes(ctx);
    const graph = buildCallGraph(ctx, routes.excludedNodeKeys);
    return { routes, graph };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

const LIB = [
  "export function formatItem(x: number): string { return String(x); }",
  "export function submitOrder(): void {}",
  "export interface Api { save(): void }",
  "export class Store {",
  "  constructor() {}",
  "  load(): void {}",
  "}",
  "export class Plain {}",
  "",
].join("\n");

const PAGE = [
  'import { useState } from "react";',
  'import { formatItem, submitOrder, Store, Plain } from "./lib";',
  'import type { Api } from "./lib";',
  "function Child() { return <span />; }",
  "export function Page(props: { api: Api; any: any; obj: Record<string, () => void>; key: string }) {",
  "  const [v] = useState(0);",
  "  const items = [1, 2].map(formatItem);",
  "  const assigned = submitOrder;",
  "  const s = new Store();",
  "  s.load();",
  "  new Plain();",
  "  props.api.save();",
  "  props.any.run();",
  "  props.obj[props.key]();",
  "  return (",
  "    <div onClick={submitOrder}>",
  "      <Child />",
  "      <button onClick={() => submitOrder()} />",
  "    </div>",
  "  );",
  "}",
  "",
].join("\n");

test("呼び出し・new・JSX の子・ハンドラーの中の呼び出し・引数と属性の参照を数え、代入の参照は数えない（FR4.1〜FR4.3）", () => {
  const { graph } = analyze({ "src/lib.ts": LIB, "src/Page.tsx": PAGE });
  assert.deepEqual(
    graph.callSites.map((c) => [c.callerSignature, c.calleeSignature, c.line, c.kind]),
    [
      ["src/Page.tsx#Page", "src/lib.ts#formatItem", 7, "REFERENCE"],
      ["src/Page.tsx#Page", "src/lib.ts#Store.constructor", 9, "NEW"],
      ["src/Page.tsx#Page", "src/lib.ts#Store.load", 10, "CALL"],
      ["src/Page.tsx#Page", "src/lib.ts#submitOrder", 16, "REFERENCE"],
      ["src/Page.tsx#Page", "src/Page.tsx#Child", 17, "JSX"],
      ["src/Page.tsx#Page", "src/lib.ts#submitOrder", 18, "CALL"],
    ],
  );
});

test("react からの呼び出しとコンストラクタのないクラスの new は外部、決まらない呼び出しは理由つき（FR4.4・FR4.5）", () => {
  const { graph } = analyze({ "src/lib.ts": LIB, "src/Page.tsx": PAGE });
  // useState・map・new Plain()・String（lib の formatItem の中）が外部
  assert.equal(graph.externalCallCount, 4);
  assert.deepEqual(
    graph.unresolved.map((u) => [u.reason, u.line, u.expression, u.callerSignature]),
    [
      ["NO_IMPLEMENTATION", 12, "props.api.save()", "src/Page.tsx#Page"],
      ["RECEIVER_UNKNOWN", 13, "props.any.run()", "src/Page.tsx#Page"],
      ["DYNAMIC", 14, "props.obj[props.key]()", "src/Page.tsx#Page"],
    ],
  );
});

test("単位の外の呼び出しは数えない（FR4.6）", () => {
  const { graph } = analyze({
    "src/a.ts": "export function f() {}\nf();\nexport const x = [1].map(f);\nexport function g() { f(); }\n",
  });
  assert.deepEqual(graph.callSites.map((c) => [c.callerSignature, c.calleeSignature]), [["src/a.ts#g", "src/a.ts#f"]]);
  assert.equal(graph.externalCallCount, 0);
});

test("2 つの書き方のルートからパスと element の単位を読み、element の JSX は呼び出し箇所にしない（FR5.1・FR4.6）", () => {
  const { routes, graph } = analyze({
    "src/lib.ts": LIB,
    "src/Page.tsx": PAGE,
    "src/router.tsx": [
      'import { createBrowserRouter } from "react-router-dom";',
      'import { Page } from "./Page";',
      "function Layout() { return <div />; }",
      "export const router = createBrowserRouter([",
      "  {",
      "    element: <Layout />,",
      "    children: [",
      '      { path: "/orders/", element: <Page />, children: [{ index: true, element: (<Page />) }, { path: "new" }] },',
      "    ],",
      "  },",
      "]);",
      "",
    ].join("\n"),
    "src/App.tsx": [
      'import { Routes, Route } from "react-router-dom";',
      'import { Page } from "./Page";',
      "function Shell() { return <main />; }",
      "export function App() {",
      "  return (",
      "    <Routes>",
      '      <Route path="/" element={<Shell />}>',
      '        <Route path="customers" element={<Page />} />',
      "        <Route index element={<Page />} />",
      "      </Route>",
      "    </Routes>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });
  assert.deepEqual(
    routes.routes.map((r) => [r.path, r.relativePath, r.elementUnit?.signature]),
    [
      ["/", "src/App.tsx", "src/App.tsx#Shell"],
      ["/", "src/App.tsx", "src/Page.tsx#Page"],
      ["/customers", "src/App.tsx", "src/Page.tsx#Page"],
      ["/orders", "src/router.tsx", "src/Page.tsx#Page"],
      ["/orders", "src/router.tsx", "src/Page.tsx#Page"],
      ["/orders/new", "src/router.tsx", undefined],
    ],
  );
  // App の中の <Routes>・<Route> は外部の呼び出しで、element の <Page /> と <Shell /> は呼び出し箇所にならない
  assert.equal(graph.callSites.filter((c) => c.callerSignature === "src/App.tsx#App").length, 0);
});

test("根の index ルートと、根の path のないレイアウトの直下の index ルートは / になり、path: / の機能の起点になる（FR5.1・FR5.2、指摘 R-01）", () => {
  const { routes, graph } = analyze({
    "src/pages.tsx": [
      "export function Home() { return <div />; }",
      "export function Layout() { return <main />; }",
      "export function Dashboard() { return <section />; }",
      "export function Top() { return <p />; }",
      "export function Shell() { return <nav />; }",
      "",
    ].join("\n"),
    // オブジェクトの配列：根の index と、根の path のないレイアウトの直下の index
    "src/router.tsx": [
      'import { createBrowserRouter, createHashRouter } from "react-router-dom";',
      'import { Home, Layout, Dashboard } from "./pages";',
      "export const a = createBrowserRouter([{ index: true, element: <Home /> }]);",
      "export const b = createHashRouter([{ element: <Layout />, children: [{ index: true, element: <Dashboard /> }] }]);",
      "",
    ].join("\n"),
    // JSX：根の index と、根の path のないレイアウトの直下の index
    "src/App.tsx": [
      'import { Routes, Route } from "react-router-dom";',
      'import { Top, Shell, Layout } from "./pages";',
      "export function App() {",
      "  return (",
      "    <>",
      "      <Routes>",
      "        <Route index element={<Top />} />",
      "      </Routes>",
      "      <Routes>",
      "        <Route element={<Layout />}>",
      "          <Route index element={<Shell />} />",
      "        </Route>",
      "      </Routes>",
      "    </>",
      "  );",
      "}",
      "",
    ].join("\n"),
  });
  assert.deepEqual(
    routes.routes.map((r) => [r.path, r.relativePath, r.elementUnit?.signature]),
    [
      ["/", "src/App.tsx", "src/pages.tsx#Top"],
      ["/", "src/App.tsx", "src/pages.tsx#Shell"],
      ["/", "src/router.tsx", "src/pages.tsx#Home"],
      ["/", "src/router.tsx", "src/pages.tsx#Dashboard"],
    ],
  );
  // エントリポイント定義の path: / が 4 つのルートに一致し、その element の単位が起点になる（NO_ROUTE の警告は出ない）
  const reach = computeReach([{ featureId: "HOME", description: undefined, routes: [{ path: "/", line: 1 }] }], routes.routes, graph.callSites);
  assert.deepEqual(reach.warnings, []);
  assert.deepEqual(
    reach.reaches.filter((r) => r.reachKind === "ENTRY_POINT").map((r) => r.signature),
    ["src/pages.tsx#Dashboard", "src/pages.tsx#Home", "src/pages.tsx#Shell", "src/pages.tsx#Top"],
  );
});

/** ディレクトリの配下のすべてのファイルの相対パス（`/` 区切り、辞書順）。 */
function listFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const d of fs.readdirSync(path.join(dir, prefix), { withFileTypes: true })) {
    const rel = prefix === "" ? d.name : `${prefix}/${d.name}`;
    if (d.isDirectory()) out.push(...listFiles(dir, rel));
    else out.push(rel);
  }
  return out.sort();
}

test("tsconfig.json の plugins を読み込まず、出力のファイルを作らず、ホストの writeFile は内部エラーになる（NFR4、指摘 R-03）", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  try {
    const marker = path.join(dir, "PLUGIN_LOADED");
    const files: Record<string, string> = {
      "tsconfig.json": JSON.stringify({
        compilerOptions: {
          jsx: "preserve",
          strict: true,
          target: "es2022",
          module: "esnext",
          moduleResolution: "bundler",
          outDir: "dist",
          declaration: true,
          plugins: [{ name: "fsa-test-plugin" }],
        },
        include: ["src"],
      }),
      // 読み込まれたら目印のファイルを書くプラグイン。読み込まれなければ目印はできない。
      "node_modules/fsa-test-plugin/package.json": JSON.stringify({ name: "fsa-test-plugin", main: "index.js" }),
      "node_modules/fsa-test-plugin/index.js": `require("fs").writeFileSync(${JSON.stringify(marker)}, "loaded");\nmodule.exports = () => ({ create: (info) => info.languageService });\n`,
      "src/a.ts": "export function f(): number { return 1; }\nexport function g(): number { return f(); }\n",
    };
    for (const [rel, content] of Object.entries(files)) {
      const abs = path.join(dir, rel);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, content);
    }
    const before = listFiles(dir);

    const scanned = scanProject(dir);
    assert.equal(scanned.compilerOptions.plugins, undefined);
    const measurements = scanned.files.map((f) => measureFile(f.relativePath, readSource(f.absolutePath)));
    const ctx = createAnalysisContext(scanned, measurements);
    assert.equal(ctx.program.getCompilerOptions().plugins, undefined);
    assert.equal(ctx.program.getCompilerOptions().noEmit, true);
    const routes = readRoutes(ctx);
    const graph = buildCallGraph(ctx, routes.excludedNodeKeys);
    assert.deepEqual(graph.callSites.map((c) => [c.callerSignature, c.calleeSignature]), [["src/a.ts#g", "src/a.ts#f"]]);

    // プラグインは読み込まれず、dist などの出力のファイルもできない
    assert.equal(fs.existsSync(marker), false);
    assert.deepEqual(listFiles(dir), before);

    // ホストの writeFile が呼ばれたら内部エラーになり、ファイルはできない
    assert.throws(
      () => ctx.host.writeFile(path.join(dir, "dist", "a.js"), "x", false),
      (e: unknown) => e instanceof InternalError && /emit is not allowed/.test(e.message),
    );
    assert.deepEqual(listFiles(dir), before);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("パスの正規化と結合（FR5.1・FR5.2）", () => {
  assert.equal(normalizeRoutePath("orders/"), "/orders");
  assert.equal(normalizeRoutePath("//"), "/");
  assert.equal(joinRoutePath("/", "customers"), "/customers");
  assert.equal(joinRoutePath("/orders", ":id"), "/orders/:id");
});
